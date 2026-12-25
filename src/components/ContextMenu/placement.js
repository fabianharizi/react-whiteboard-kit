// Where a menu panel goes. Pure, so the flip-and-clamp rules are testable
// without a DOM, and so the area it fits into can be the VISIBLE one.
//
// `want` is { x, y, flipX, flipY }: where the panel would like its top-left,
// and the edges to flip against when it doesn't fit (the pointer's other side,
// or the parent row's for a submenu). `size` is the panel's measured
// { width, height }. `view` is the rect it must stay inside, in client coords:
// the visual viewport, not the window, because with the on-screen keyboard up
// the bottom of the window is behind the keyboard and a menu placed there
// can't be seen or tapped.
//
// Rules: open right/down from `want` if that fits, otherwise flip to end at
// flipX/flipY; then clamp so the panel stays `margin` px inside the view even
// when neither side fits (a tall menu on a short view).
export function placePanel(want, size, view, margin = 8) {
  const fitsRight = want.x + size.width <= view.right - margin
  const fitsBelow = want.y + size.height <= view.bottom - margin

  const clamp = (v, length, min, max) =>
    Math.max(min + margin, Math.min(v, max - length - margin))

  return {
    x: clamp(fitsRight ? want.x : want.flipX - size.width, size.width, view.left, view.right),
    y: clamp(fitsBelow ? want.y : want.flipY - size.height, size.height, view.top, view.bottom),
  }
}
