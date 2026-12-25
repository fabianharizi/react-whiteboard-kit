import { useState, useRef, useEffect } from "react";
import { clampZoom, clientToWorld, zoomAround, MIN_ZOOM, MAX_ZOOM } from "../methods/camera";
import { pinchCamera } from "../methods/pinch";

// The camera owns the viewport: pan (x, y) and zoom. The world div is rendered
// with `translate(x, y) scale(zoom)` INSIDE the board, so pan is in BOARD space
// — relative to the board element's top-left, not the viewport's.
//
// That distinction is the whole reason this hook measures the board. Pointer
// events report client (viewport) coordinates, so every absolute conversion has
// to subtract the board's own position first. The arithmetic lives in
// methods/camera.js, which documents the three spaces and is unit-tested; this
// file is only the React state, the DOM measurement, and the wheel listener.
//
// Deltas (panBy) need no conversion: a difference of two client points equals
// the difference of the same two board points.

const WHEEL_ZOOM_SPEED = 0.002;   // exp(-deltaY * k): ~1.22x per wheel notch

export default function useCamera(boardRef) {
  const [camera, setCameraState] = useState({ x: 0, y: 0, zoom: 1 });

  // Live mirror for event handlers (wheel, pointer) — render uses the state,
  // handlers read the ref. The single writer below keeps them in sync.
  const cameraRef = useRef(camera);
  const setCamera = (next) => {
    cameraRef.current = typeof next === "function" ? next(cameraRef.current) : next;
    setCameraState(cameraRef.current);
  };

  // Where the board currently sits in the viewport. Read per call rather than
  // cached: it changes with layout, page scroll and any ancestor moving, and
  // there is no single event that covers all three. One getBoundingClientRect
  // per conversion is a cheap read when layout is clean, which it is at the
  // start of a pointer handler.
  //
  // A zero rect when the board is gone reproduces the old behaviour rather than
  // throwing — toWorld used to touch no DOM at all, so a caller holding a stale
  // closure must not start crashing.
  const boardRect = () => boardRef.current?.getBoundingClientRect() ?? { left: 0, top: 0 };

  // CLIENT point (what a pointer event reports) → world point.
  const toWorld = (clientX, clientY) =>
    clientToWorld(clientX, clientY, boardRect(), cameraRef.current);

  const panBy = (dx, dy) => setCamera(cam => ({ ...cam, x: cam.x + dx, y: cam.y + dy }));

  // Multiply the zoom, anchored at a CLIENT point: the world point under that
  // pixel stays under it.
  const zoomByAt = (clientX, clientY, factor) => {
    const rect = boardRect();
    setCamera(cam => zoomAround(cam, clientX - rect.left, clientY - rect.top, cam.zoom * factor));
  };

  // One step of a two-finger pinch, given the finger pair before and after in
  // CLIENT coords. Converted once here so pinch.js stays in board space like
  // the rest of the camera maths.
  const pinchBy = (from, to) => {
    const rect = boardRect();
    const board = (p) => ({ x: p.x - rect.left, y: p.y - rect.top });
    setCamera(cam => pinchCamera(cam, from.map(board), to.map(board)));
  };

  // Absolute zoom, anchored at a CLIENT point.
  const zoomToAt = (clientX, clientY, zoom) => {
    const rect = boardRect();
    setCamera(cam => zoomAround(cam, clientX - rect.left, clientY - rect.top, zoom));
  };

  // Absolute zoom, anchored at the board's centre (buttons / shortcuts / reset).
  // offsetWidth/Height are already board-space, so they need no conversion.
  const zoomTo = (zoom) => {
    const board = boardRef.current;
    if (!board) return;
    setCamera(cam => zoomAround(cam, board.offsetWidth / 2, board.offsetHeight / 2, zoom));
  };

  // Start with the world origin (0,0) at the board's centre — where the old
  // scroll model centered its canvas, so existing content appears in place.
  useEffect(() => {
    const board = boardRef.current;
    setCamera({ x: board.offsetWidth / 2, y: board.offsetHeight / 2, zoom: 1 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wheel: plain = pan, shift = horizontal pan, ctrl/meta = zoom at the cursor
  // (browsers deliver trackpad pinch as ctrl+wheel). Non-passive so we can
  // suppress the browser's own scroll/page-zoom.
  useEffect(() => {
    const board = boardRef.current;

    const handleWheel = (e) => {
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        zoomByAt(e.clientX, e.clientY, Math.exp(-e.deltaY * WHEEL_ZOOM_SPEED));
      } else if (e.shiftKey) {
        // Mouse wheels only report deltaY; trackpads report deltaX directly.
        panBy(-(e.deltaX || e.deltaY), 0);
      } else {
        panBy(-e.deltaX, -e.deltaY);
      }
    };

    board.addEventListener("wheel", handleWheel, { passive: false });
    return () => board.removeEventListener("wheel", handleWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    "camera": camera,
    "panBy": panBy,
    "pinchBy": pinchBy,
    "zoomToAt": zoomToAt,
    "zoomTo": zoomTo,
    "toWorld": toWorld
  };
}

// Re-exported so callers that care about the zoom range don't reach into the
// math module. MIN_ZOOM/MAX_ZOOM/clampZoom live there because they're part of
// the same arithmetic the tests cover.
export { MIN_ZOOM, MAX_ZOOM, clampZoom };
