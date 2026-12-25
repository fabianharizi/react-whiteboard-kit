import { useRef, useEffect, useState } from "react";

// This hook wires pointerdown/move/up listeners on ref.current and delivers them to the consumer's callbacks while active is true. Reset on deactivation.

// Callback object  {
//                    active,
//                    cursor,
//                    onDown: (p, setCursor, event) => {...},
//                    onMove: (p, setCursor, event) => {...},
//                    onUp: (p, setCursor, event) => {...},
//                    onClick / onDblClick / onCancel
//                  }
//
// `p` is a flattened snapshot in SCREEN coords — that's what every tool wants,
// and it's deliberately the whole story for all of them but one. The raw
// `event` is passed as a third argument for the cases the snapshot can't cover:
// the pen tool needs `getCoalescedEvents()`, the sub-frame samples the browser
// batched into a single pointermove, without which fast strokes come out
// faceted. Reach for the snapshot first; the event is the escape hatch.

// Double-click is SYNTHESIZED from two clicks rather than taken from the native
// `dblclick` event: selecting an element mounts the SelectionBox overlay on top
// of it, so the two clicks of a double-click land on different DOM nodes owned
// by different usePointer instances. A per-instance (or native) double-click
// can't survive that hand-off — the record has to be shared.
const DOUBLE_MS = 400;
const DOUBLE_SLOP = 6;          // screen px — a double-click may drift slightly

// A finger is not a mouse. Two taps meant as ONE gesture land tens of pixels
// apart and a little further apart in time, so the 6px window above made
// double-tap effectively unreachable on touch — which meant double-tap-to-edit,
// the main thing anyone does to a sticky note, simply didn't work there.
const TOUCH_DOUBLE_MS = 500;
const TOUCH_DOUBLE_SLOP = 24;

// Which input PANS the canvas on a one-finger drag, and which draws a marquee.
//
// Touch pans: that's the Figma model the engine follows. A mouse marqueeing is
// obvious; a PEN marqueeing is the non-obvious half, and deliberate — a stylus
// is a drawing instrument, so making it pan would take the one input that most
// wants to draw and hand it the one gesture that can't.
export const pansOnDrag = (pointerType) => pointerType === "touch";

// ...but shared across the WHITEBOARD, not the module. That's what a session is:
// the state every usePointer on one canvas has to agree about, scoped so two
// whiteboards on a page can't see each other's. <Whiteboard> makes one and hands
// it to every tool hook and to SelectionBox.
//
// The state is CLOSED OVER rather than exposed as fields, for two reasons. The
// rules that read it (what pairs as a double-click, what counts as idle) belong
// with the state, not scattered across callers. And a session is handed around
// as a parameter — mutating a passed-in object's fields is what
// react-hooks/immutability rightly rejects, while calling a method that mutates
// its own closure is ordinary. Nothing here renders, so none of it is state.
export function createPointerSession() {
  // When and where the last click landed.
  let lastClick = { time: 0, x: 0, y: 0 };

  // How many pointer gestures are in flight on this canvas.
  let gestures = 0;

  // How to abandon each gesture in flight, registered by the usePointer that
  // holds it. A Set of functions rather than a count, because claiming the
  // camera has to REACH those gestures, not just know they exist.
  const abandoners = new Set();

  // Two fingers own the camera (see useTouchGestures) until the last one lifts.
  let cameraClaimed = false;

  // Iterates a copy: abandoning ends the gesture, which deletes from the Set.
  const abandonAll = () => {
    for (const abandon of [...abandoners]) abandon();
  };

  return {
    // Does this click pair with the previous one? Consumes the pair when it
    // does, so a third click opens a fresh one rather than chaining.
    //
    // `pointerType` widens both windows for a finger (see the constants above).
    // Omitted, it behaves as a mouse — which keeps every existing caller and
    // test honest about what they're describing.
    pairClick(x, y, now, pointerType) {
      const coarse = pansOnDrag(pointerType);
      const isDouble =
        now - lastClick.time < (coarse ? TOUCH_DOUBLE_MS : DOUBLE_MS)
        && Math.hypot(x - lastClick.x, y - lastClick.y) < (coarse ? TOUCH_DOUBLE_SLOP : DOUBLE_SLOP);

      lastClick = isDouble ? { time: 0, x: 0, y: 0 } : { time: now, x, y };
      return isDouble;
    },

    // `abandon` is optional so a bare count still works (and the tests that
    // only care about idleness can stay simple).
    beginGesture(abandon) {
      gestures += 1;
      if (abandon) abandoners.add(abandon);
    },
    endGesture(abandon) {
      gestures -= 1;
      if (abandon) abandoners.delete(abandon);
    },

    // Cancel every gesture in flight, so none of them commits. Each tool hears
    // onCancel and puts back whatever it showed or wrote. Used when something
    // else takes over the press: a pinch, or a long press opening the menu.
    abandonAll,

    // A second finger landed: the camera wins, and whatever the first finger
    // started is ABANDONED, not committed. Committing would leave a pinch's
    // stray rectangle or half-dragged shape behind, since the first finger was
    // already a gesture by the time the second arrived.
    claimCamera() {
      cameraClaimed = true;
      abandonAll();
    },
    releaseCamera() { cameraClaimed = false },
    // While true, no pointer gesture may start.
    cameraClaimed() { return cameraClaimed },

    // No gesture in flight. A gesture is an uncommitted transaction — a drag
    // snapshots geometry at pointerdown and writes "snapshot + total delta" on
    // every move — so undo asks before running (see useCommands).
    isIdle() { return gestures === 0 },
  };
}

// For a usePointer used outside a <Whiteboard>. Keeps a stray instance working
// rather than crashing; anything inside the engine passes its instance session.
const UNOWNED_SESSION = createPointerSession();

export default function usePointer(ref, callback, session = UNOWNED_SESSION) {
  const pointer = useRef({
    isDown: false,
    startX: 0,
    startY: 0,
    x: 0,
    y: 0,
    hasDragged: false,
    target: null,
    // Mouse until an event says otherwise, so a tool that branches on it before
    // any press behaves like the desktop rather than like a phone.
    pointerType: "mouse"
  });

  const latestCallback = useRef(callback);
  useEffect(() => { latestCallback.current = callback; });

  // True once this instance has seen the pointerdown of the current gesture. Guards
  // onClick against the stray `click` that fires when a tool activates mid-gesture
  // (e.g. a draw tool commits and switches to select, whose click listener then
  // catches the draw's trailing click with a stale target).
  const sawDown = useRef(false);

  // Whether this instance currently holds a counted gesture. A gesture has five
  // possible exits (pointerup, the missed-pointerup safety net, cancel, lost
  // capture, and the effect cleanup that runs on unmount or when `active` flips
  // off), several of which can fire for the same gesture — so the count is
  // guarded here rather than trusting any one of them to be the last word.
  const counted = useRef(false);

  // The pointer this instance captured, so an abandon can release it.
  const pointerId = useRef(null);

  // The session calls this when the camera is claimed mid-gesture. The tool
  // hears onCancel, the same as a browser pointercancel, and must undo whatever
  // it has shown or written so far. Clearing `sawDown` matters too: the finger
  // that started this gesture is still down, and its eventual `click` must not
  // select or deselect anything.
  //
  // Two halves, for the reason latestCallback has two. The session holds
  // `abandon` by identity between begin and end, so it must be stable
  // (useState's initialiser makes it once). What it DOES needs this render's
  // helpers, which are declared below and call `abandon` themselves, so the
  // body lives in a ref an effect refreshes. It can only run after a
  // pointerdown, by which time the effect has always run.
  const abandonBody = useRef(null);
  const [abandon] = useState(() => () => abandonBody.current?.());

  const beginGesture = () => {
    if (counted.current) return;
    counted.current = true;
    session.beginGesture(abandon);
  };

  const endGesture = () => {
    if (!counted.current) return;
    counted.current = false;
    session.endGesture(abandon);
  };

  // Cursor type handling

  const setCursor = (type) => {ref.current.style.cursor = type ?? latestCallback.current.cursor ?? 'default'}

  useEffect(() => {
    abandonBody.current = () => {
      const id = pointerId.current;
      if (id !== null && ref.current?.hasPointerCapture?.(id)) ref.current.releasePointerCapture(id);
      sawDown.current = false;
      endGesture();
      latestCallback.current.onCancel?.(
        pointer.current = { ...pointer.current, isDown: false },
        setCursor
      );
    };
  });

  // Gets starting position when pointer is down
  const handleDown = (e) => {
    if (!e.isPrimary || e.button !== 0 || !latestCallback.current.active) return;
    // Mid-pinch every finger belongs to the camera. A new touch is never
    // primary while others are down, so this is the belt to that braces.
    if (session.cameraClaimed()) return;

    e.stopPropagation();
    ref.current.setPointerCapture(e.pointerId)
    pointerId.current = e.pointerId;
    sawDown.current = true;
    beginGesture();

    latestCallback.current.onDown?.(
      pointer.current = {
        ...pointer.current,
        isDown: true,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        hasDragged: false,
        target: e.target,
        shiftKey: e.shiftKey,
        // The one thing every tool can branch on to tell a finger from a mouse
        // from a stylus. Carried on the snapshot rather than read from the event
        // so a tool sees it in onUp and onClick too, where the event may be a
        // plain MouseEvent (`click` only became a PointerEvent recently, and not
        // everywhere).
        pointerType: e.pointerType || "mouse",
    }, setCursor, e);
  };

  // Gets current position when pointer is dragging
  const handleMove = (e) => {
    if (!e.isPrimary || !latestCallback.current.active) return;

    // Missed pointerup safety net: if we still think we're dragging but no button
    // is held, capture was lost and the up never reached us. Finalize the gesture
    // instead of resuming a phantom drag on hover.
    if (pointer.current.isDown && e.buttons === 0) {
      endGesture();
      latestCallback.current.onUp?.(
        pointer.current = { ...pointer.current, isDown: false },
        setCursor,
        e
      );
      return;
    }

    // `target` is deliberately NOT updated here: while a pointer is captured every
    // move is retargeted to `ref`, so this would overwrite the real pointerdown
    // target (which onClick relies on) with the element.
    latestCallback.current.onMove?.(
      pointer.current = {
        ...pointer.current,
        x: e.clientX,
        y: e.clientY,
        hasDragged: pointer.current.isDown && Math.hypot(e.clientX - pointer.current.startX, e.clientY - pointer.current.startY) > 4,
        shiftKey: e.shiftKey,
        pointerType: e.pointerType || pointer.current.pointerType,
    }, setCursor, e)
  };

  // Sets isDown to false when pointer is up
  const handleUp = (e) => {
    if (!e.isPrimary || !latestCallback.current.active) return;

    if (ref.current.hasPointerCapture?.(e.pointerId)) ref.current.releasePointerCapture(e.pointerId);

    // Only finalize a gesture this instance started. A pointerup can arrive
    // without a matching pointerdown here — the press began on another element
    // (a UI button slid off), under another tool (switched away mid-press), or
    // with a non-left button that handleDown filtered — and firing onUp then
    // would hand the tool a stale pointer snapshot (phantom commits).
    if (!pointer.current.isDown) return;

    // Before onUp, not after: the gesture is over at this point, and a tool's
    // onUp legitimately writes history (a draw commits here). Ending first also
    // means a throwing callback can't leak the count.
    endGesture();

    latestCallback.current.onUp?.(
      pointer.current = {
        ...pointer.current,
        isDown: false
    }, setCursor, e)
  };

  // Capture can be lost for reasons other than pointerup (element detach, browser
  // intervention). Reset so a subsequent hover can't resume a phantom drag.
  const handleLostCapture = () => {
    endGesture();
    pointer.current = { ...pointer.current, isDown: false };
  };

  // The browser gave up on the pointer (a system gesture, a palm, the page
  // losing focus). The tool hears onCancel and undoes what it started.
  const handleCancel = (e) => {
    if (!e.isPrimary || !latestCallback.current.active) return;

    sawDown.current = false;
    endGesture();

    // Only a gesture this instance is running, for the reason handleUp gives.
    // It matters more here: onCancel PUTS THINGS BACK (a drag restores its
    // snapshot), so a cancel for some other press would revert an edit that
    // had already finished.
    if (!pointer.current.isDown) return;

    latestCallback.current.onCancel?.(
      pointer.current = {
        ...pointer.current,
        isDown: false
    }, setCursor)
  };

  // Gets starting position when pointer is clicked
  const handleClick = (e) => {
    if (!latestCallback.current.active) return;

    // Stop before the hasDragged short-circuit: the click that fires at the end of
    // a handle drag must not bubble to the board (it would deselect the element).
    e.stopPropagation();

    // Only act on a click whose pointerdown this instance actually saw; ignore a
    // stray click inherited from a gesture that started under another tool.
    const sawGesture = sawDown.current;
    sawDown.current = false;
    if (!sawGesture || pointer.current.hasDragged) return;

    // Second click of a pair, close enough in time and space? Consume the pair
    // (so a third click opens a fresh one) and report a double-click.
    // The type recorded at POINTERDOWN, not `e.pointerType`: a `click` is only
    // a PointerEvent in newer browsers, so reading it off this event would
    // silently fall back to mouse timings on the ones that matter most here.
    const isDouble = session.pairClick(e.clientX, e.clientY, performance.now(), pointer.current.pointerType);

    // Deliberately leaves isDown alone (false since the pointerup): a click is
    // not a gesture in progress, and re-marking it down would re-arm the
    // missed-pointerup safety net into a spurious onUp on the next hover move.
    const p = pointer.current = {
      ...pointer.current,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
    };

    // Falls back to onClick when this instance doesn't handle double-clicks, so
    // a double-click on plain canvas still behaves like an ordinary click.
    if (isDouble && latestCallback.current.onDblClick) latestCallback.current.onDblClick(p, setCursor);
    else latestCallback.current.onClick?.(p, setCursor);
  };


  useEffect(() => {
    if (!latestCallback.current.active) return;

    const element = ref.current;

    setCursor();

    element.addEventListener('pointerdown', handleDown);
    element.addEventListener('pointermove', handleMove);
    element.addEventListener('pointerup', handleUp);
    element.addEventListener('pointercancel', handleCancel);
    element.addEventListener('lostpointercapture', handleLostCapture);
    element.addEventListener('click', handleClick);

    return () => {
      // Unmount, or `active` flipping off mid-gesture. Either way the gesture
      // this instance was holding is over and its count must not leak.
      endGesture();
      pointer.current.isDown = false;
      sawDown.current = false;
      element.style.cursor = 'default';
      element.removeEventListener('pointerdown', handleDown);
      element.removeEventListener('pointermove', handleMove);
      element.removeEventListener('pointerup', handleUp);
      element.removeEventListener('pointercancel', handleCancel);
      element.removeEventListener('lostpointercapture', handleLostCapture);
      element.removeEventListener('click', handleClick);
    };

  }, [callback.active])
}