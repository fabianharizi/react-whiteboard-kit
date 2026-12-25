import { useCallback, useEffect, useRef, useState } from "react";
import { createLongPress } from "../methods/longPress";

// Owns the right-click menu's open state and decides WHICH menu a click means.
// Rendering lives in ContextMenu.jsx; the contents table lives in contextMenus.js.
//
// The listener goes on the board viewport (same shape as useCamera's wheel
// handler) with a latest-ref so it attaches once yet always sees fresh props.
//
// Nothing here has to coordinate with the tools for a RIGHT-click: usePointer
// drops non-left buttons outright (`e.button !== 0`), so it can't start a
// marquee, move a selection, or commit a draw.
//
// A LONG PRESS is the finger's right-click, and it does have to coordinate,
// because the press is an ordinary left-button touch that a tool has already
// started on (a pan, a pending tap). When it fires, `session.abandonAll()`
// cancels that, so lifting the finger afterwards neither selects, deselects nor
// commits a draw.

export default function useContextMenu(boardRef, { selectionActive, selectedElements, selectElements, getElement, toWorld }, session) {
  // { x, y, kind, type, world } | null.
  //   kind  — "canvas" | "single" | "multi", what was right-clicked
  //   type  — element type, single only; picks that type's menu
  //   world — world point under the cursor, for a future "paste here"
  const [contextMenu, setContextMenu] = useState(null);

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  const latest = useRef(null);
  useEffect(() => { latest.current = { selectionActive, selectedElements, selectElements, getElement, toWorld }; });

  useEffect(() => {
    const board = boardRef.current;

    // Which menu a press at (x, y) on `target` means, and open it. Shared by
    // the right-click and the long press, so the two can't disagree.
    const openAt = (target, clientX, clientY) => {
      const { selectionActive, selectedElements, selectElements, getElement, toWorld } = latest.current;

      const uuid = target?.closest?.("[data-uuid]")?.getAttribute("data-uuid") ?? null;

      // A selected element is COVERED by the SelectionBox, which carries no
      // data-uuid — without this the click would read as empty canvas and
      // wipe the very selection the user right-clicked to act on.
      const onChrome = !uuid && !!target?.closest?.("[data-selection-box]");

      const typeOf = (id) => getElement(id)?.type;
      const forSelection = () => selectedElements.length > 1
        ? { kind: "multi" }
        : { kind: "single", type: typeOf(selectedElements[0]) };

      let context;
      if (!selectionActive) {
        // A drawing tool is active, and App deselects on every render while one
        // is. Selecting here would be undone a tick later and leave a "single"
        // menu acting on nothing — so offer the canvas menu and touch nothing.
        context = { kind: "canvas" };
      } else if (uuid && !selectedElements.includes(uuid)) {
        // Right-clicking something unselected selects it first, so the menu
        // and the selection chrome always agree about the target.
        selectElements([uuid]);
        context = { kind: "single", type: typeOf(uuid) };
      } else if (uuid || (onChrome && selectedElements.length)) {
        context = forSelection();
      } else {
        selectElements([]);
        context = { kind: "canvas" };
      }

      setContextMenu({ x: clientX, y: clientY, ...context, world: toWorld(clientX, clientY) });
    };

    // Fingers currently on the board, so a touch's own `contextmenu` can be
    // told apart from a mouse's.
    let touches = 0;

    const handleContextMenu = (e) => {
      e.preventDefault();          // ours, not the browser's
      // Android fires `contextmenu` for a long press too, and iOS doesn't. The
      // timer below handles both, so a touch's native one is ignored, or
      // Android would open the menu twice.
      if (touches > 0 || e.pointerType === "touch") return;
      openAt(e.target, e.clientX, e.clientY);
    };

    // After a long press opens the menu, the finger still has to lift, and the
    // `click` that follows lands wherever the finger is, which is now ON the
    // menu (it opens under the finger). Without this, lifting would choose
    // whatever item happened to be there.
    let swallowClick = false;

    const longPress = createLongPress((x, y, target) => {
      session.abandonAll();
      swallowClick = true;
      // A small buzz where the platform offers one (Android): the menu
      // appearing under a finger is easy to miss. iOS has no web vibration.
      navigator.vibrate?.(10);
      openAt(target, x, y);
    });

    const onDown = (e) => {
      if (e.pointerType !== "touch") return;
      touches += 1;
      swallowClick = false;
      longPress.down(e.pointerId, e.clientX, e.clientY, e.target);
    };
    const onMove = (e) => {
      if (e.pointerType === "touch") longPress.move(e.pointerId, e.clientX, e.clientY);
    };
    // Not every platform sends that click after a long press, so the flag
    // lapses shortly after the lift rather than eating some later, real click.
    let clickTimer = null;

    const onUp = (e) => {
      if (e.pointerType !== "touch") return;
      touches = Math.max(0, touches - 1);
      longPress.up(e.pointerId);
      if (swallowClick) {
        clearTimeout(clickTimer);
        clickTimer = setTimeout(() => { swallowClick = false; }, 400);
      }
    };
    const onClick = (e) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.preventDefault();
      e.stopPropagation();
    };

    // Capture phase on the board for the press, for useTouchGestures' reason:
    // usePointer stops propagation. Window for the rest, so a finger that
    // drifts off the board or whose node unmounts still ends the press.
    board.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { capture: true });
    window.addEventListener("pointerup", onUp, { capture: true });
    window.addEventListener("pointercancel", onUp, { capture: true });
    window.addEventListener("click", onClick, { capture: true });

    board.addEventListener("contextmenu", handleContextMenu);
    return () => {
      longPress.reset();
      clearTimeout(clickTimer);
      board.removeEventListener("contextmenu", handleContextMenu);
      board.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointermove", onMove, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
      window.removeEventListener("pointercancel", onUp, { capture: true });
      window.removeEventListener("click", onClick, { capture: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Any camera move would leave the menu pointing at the wrong place, so a
  // wheel anywhere dismisses it. Capture phase: useCamera's own wheel handler
  // is non-passive and would otherwise run first.
  useEffect(() => {
    if (!contextMenu) return;
    const onWheel = () => setContextMenu(null);
    window.addEventListener("wheel", onWheel, { capture: true });
    window.addEventListener("blur", onWheel);
    window.addEventListener("resize", onWheel);
    // The keyboard opening or closing resizes the VISIBLE area without
    // resizing the window, so a menu placed for the old one could end up
    // behind the keyboard.
    window.visualViewport?.addEventListener("resize", onWheel);
    return () => {
      window.removeEventListener("wheel", onWheel, { capture: true });
      window.removeEventListener("blur", onWheel);
      window.removeEventListener("resize", onWheel);
      window.visualViewport?.removeEventListener("resize", onWheel);
    };
  }, [contextMenu]);

  return {
    "contextMenu": contextMenu,
    "closeContextMenu": closeContextMenu
  };
}
