// The camera's coordinate math. No React, no DOM — the caller measures the board
// and passes the rect in, which is what makes any of this testable.
//
// THREE SPACES, and conflating two of them was a real bug for most of this
// project's life:
//
//   client  what a pointer event reports (`clientX/clientY`): relative to the
//           VIEWPORT, and affected by page scroll.
//   board   relative to the board element's own top-left corner. The camera's
//           pan lives in this space, because `.world` is absolutely positioned
//           inside `.board` and transformed from there.
//   world   where elements are stored. Independent of pan and zoom.
//
// `toWorld` used to take client coords and treat them as board coords. That is
// correct only while the board happens to sit at the viewport's top-left with no
// page scroll — which the demo does, so nothing caught it. Mount the whiteboard
// under a header and every draw, marquee, bind, rotation angle and
// cursor-anchored zoom lands off by the header's height. Drag DELTAS are
// differences, so they cancel the offset out and keep feeling right, which is
// exactly why it stayed hidden.

export const MIN_ZOOM = 0.1
export const MAX_ZOOM = 8

export const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))

// client → board. `rect` is a DOMRect (or anything with left/top);
// getBoundingClientRect already accounts for page scroll, so this does too.
export const toBoard = (clientX, clientY, rect) => ({
  x: clientX - rect.left,
  y: clientY - rect.top,
})

// board → world. The inverse of the CSS transform `translate(pan) scale(zoom)`.
export const boardToWorld = (boardX, boardY, camera) => ({
  x: (boardX - camera.x) / camera.zoom,
  y: (boardY - camera.y) / camera.zoom,
})

// client → world: the composition every caller actually wants, since pointer
// events speak client and elements are stored in world.
export function clientToWorld(clientX, clientY, rect, camera) {
  const b = toBoard(clientX, clientY, rect)
  return boardToWorld(b.x, b.y, camera)
}

// Re-anchor the camera at `zoom` so that the world point currently under
// `boardX/boardY` is still under it afterwards. That invariant IS the definition
// of a cursor-anchored zoom, and it's what the tests assert rather than the
// arithmetic that happens to implement it.
export function zoomAround(camera, boardX, boardY, zoom) {
  const z = clampZoom(zoom)
  const w = boardToWorld(boardX, boardY, camera)
  return { zoom: z, x: boardX - w.x * z, y: boardY - w.y * z }
}
