// The VISIBLE part of the page, as opposed to the window.
//
// On a phone the two differ whenever the on-screen keyboard is up: the window
// (layout viewport) keeps its size and the keyboard covers its bottom half. Only
// `window.visualViewport` knows what's actually visible. Everything here is in
// CLIENT coordinates, the space getBoundingClientRect and pointer events use.

// The visible rectangle in client coords. visualViewport's offsets are measured
// from the layout viewport, which is exactly what client coords are relative
// to, so they carry straight over. Falls back to the window where the API is
// missing (old browsers, server render), which is also the right answer there.
export function visibleRect(win = globalThis.window) {
  const vv = win?.visualViewport
  if (vv) return { left: vv.offsetLeft, top: vv.offsetTop, right: vv.offsetLeft + vv.width, bottom: vv.offsetTop + vv.height }
  return { left: 0, top: 0, right: win?.innerWidth ?? 0, bottom: win?.innerHeight ?? 0 }
}

// How far to pan so `target` sits inside `visible`, `margin` px clear of its
// edges: { dx, dy }, both 0 when it already fits. A pan, not a scroll, because
// the canvas has nothing to scroll; positive moves the content right/down.
//
// Per axis, it moves only as far as needed, and never past the point where the
// target's START (top or left) would leave the view. So an element taller than
// what the keyboard leaves keeps its first line visible, which is where an
// editor's caret starts, rather than being centred with both ends cut off.
export function panIntoView(target, visible, margin = 16) {
  const axis = (start, end, min, max) => {
    const lo = min + margin
    const hi = max - margin
    if (end - start > hi - lo) return lo - start          // too big: align the start
    if (start < lo) return lo - start                      // off the start edge
    if (end > hi) return hi - end                          // off the end edge
    return 0
  }
  return {
    dx: axis(target.left, target.right, visible.left, visible.right),
    dy: axis(target.top, target.bottom, visible.top, visible.bottom),
  }
}
