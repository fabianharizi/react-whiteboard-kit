import { zoomAround } from "./camera"

// Two-finger camera control: the pure half of M4. Everything here is BOARD
// space (see camera.js); the hook converts client points before calling in.
//
// The model is "the canvas is stuck to your fingers". Zoom follows the change
// in spread, anchored at the midpoint, and the midpoint's own travel pans. Do
// both at once and the world point under each finger stays under that finger,
// which is what the tests assert rather than the arithmetic.

const distance = ([a, b]) => Math.hypot(b.x - a.x, b.y - a.y)
const midpoint = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

// One step of a pinch: the camera after the finger pair moved from `from` to
// `to`. Applied per pointermove from the previous positions rather than from
// the pinch's start, so a finger lifting and another landing mid-gesture
// (which swaps the pair) needs no re-basing.
export function pinchCamera(camera, from, to) {
  const before = distance(from)
  // Fingers landing on the same pixel give no spread to compare. Pan only.
  const factor = before > 0 ? distance(to) / before : 1

  const c0 = midpoint(from)
  const c1 = midpoint(to)

  // Zoom at the OLD midpoint first, then carry that point to the new one. The
  // order matters: zooming at the new midpoint would anchor a point the fingers
  // haven't reached yet. At a zoom limit the factor is clamped away and only the
  // pan remains, which is the right feel: the board stops growing but still
  // follows your hand.
  const zoomed = zoomAround(camera, c0.x, c0.y, camera.zoom * factor)
  return { ...zoomed, x: zoomed.x + c1.x - c0.x, y: zoomed.y + c1.y - c0.y }
}

// Tracks the fingers on the board and decides what they're doing to the camera.
//
// Nothing happens with ONE finger: that's an ordinary pointer gesture, which the
// tools own (a one-finger pan is the select tool's). The tracker takes over when
// a SECOND finger lands, and then keeps the camera until EVERY finger is up. A
// pinch that ends one finger at a time therefore turns into a one-finger pan
// rather than handing the last finger back to a tool halfway through a motion,
// which would start a marquee or a drawing from wherever it happened to be.
//
// down/up return true at the two transitions the caller has to act on (claim
// the camera, release it). move returns the step to apply, or null.
export function createPinchTracker() {
  // pointerId -> { x, y }. A Map keeps landing order, so "the first two" is
  // stable while extra fingers come and go.
  const fingers = new Map()
  let active = false

  const pair = () => [...fingers.values()].slice(0, 2)

  return {
    down(id, x, y) {
      fingers.set(id, { x, y })
      if (active || fingers.size < 2) return false
      active = true
      return true
    },

    move(id, x, y) {
      const prev = fingers.get(id)
      if (!prev) return null

      // Read the pair before AND after updating, so a third finger moving (one
      // that isn't in the pair) yields a step of zero rather than a jump.
      const from = pair()
      fingers.set(id, { x, y })
      if (!active) return null

      if (fingers.size === 1) return { kind: "pan", dx: x - prev.x, dy: y - prev.y }
      return { kind: "pinch", from, to: pair() }
    },

    // Also the path for pointercancel: a cancelled finger is a lifted one.
    up(id) {
      if (!fingers.delete(id)) return false
      if (!active || fingers.size > 0) return false
      active = false
      return true
    },

    isActive: () => active,
    count: () => fingers.size,
  }
}
