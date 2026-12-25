import { useEffect, useRef } from "react";
import { createPinchTracker } from "../methods/pinch";

// Two fingers on the board drive the camera: pinch to zoom, drag to pan.
//
// A hook of its own rather than more of usePointer, which is single-gesture on
// purpose and has ten call sites that depend on that. This one never competes
// with them for events. It listens in the CAPTURE phase, so it sees every touch
// before a tool's usePointer can stop propagation, and it never stops anything
// itself. The arbitration goes through the pointer session instead: when the
// second finger lands, `claimCamera` abandons whatever the first one started.
//
// The rules (when the camera takes over and when it lets go) live in
// methods/pinch.js, where they're unit-tested; this file is only the events.

export default function useTouchGestures(boardRef, { panBy, pinchBy }, session) {
  // The camera functions are rebuilt every render; the listeners are not.
  const camera = useRef({ panBy, pinchBy });
  useEffect(() => { camera.current = { panBy, pinchBy }; });

  useEffect(() => {
    const board = boardRef.current;
    const tracker = createPinchTracker();

    const onDown = (e) => {
      if (e.pointerType !== "touch") return;
      if (tracker.down(e.pointerId, e.clientX, e.clientY)) session.claimCamera();
    };

    const onMove = (e) => {
      if (e.pointerType !== "touch") return;
      const step = tracker.move(e.pointerId, e.clientX, e.clientY);
      if (!step) return;
      if (step.kind === "pan") camera.current.panBy(step.dx, step.dy);
      else camera.current.pinchBy(step.from, step.to);
    };

    const onUp = (e) => {
      if (e.pointerType !== "touch") return;
      if (tracker.up(e.pointerId)) session.releaseCamera();
    };

    // Down on the BOARD, so a finger on the toolbar or panel never counts
    // toward a pinch. Move and up on the WINDOW: a touch is implicitly captured
    // by the node it landed on, and if that node unmounts mid-gesture (a handle
    // whose selection changed, say) its later events stop arriving there. A
    // missed `up` would leave the tracker believing a finger is still down, and
    // the next single touch would read as a pinch.
    board.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { capture: true });
    window.addEventListener("pointerup", onUp, { capture: true });
    window.addEventListener("pointercancel", onUp, { capture: true });

    return () => {
      board.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointermove", onMove, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
      window.removeEventListener("pointercancel", onUp, { capture: true });
      // Unmounting mid-pinch must not leave the session locked.
      if (tracker.isActive()) session.releaseCamera();
    };
  }, [boardRef, session]);
}
