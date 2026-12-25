import { describe, it, expect } from "vitest"
import { pinchCamera, createPinchTracker } from "./pinch"
import { boardToWorld, MAX_ZOOM } from "./camera"

// pinchCamera is asserted by what a pinch FEELS like, "the canvas is stuck to
// your fingers": the world point under each finger before the step is still
// under that finger after it.

const cam = { x: 120, y: -40, zoom: 1.5 }
const close = (a, b) => {
  expect(a.x).toBeCloseTo(b.x, 9)
  expect(a.y).toBeCloseTo(b.y, 9)
}

describe("pinchCamera", () => {
  // No twist between the pairs: a pinch zooms and pans but doesn't rotate the
  // canvas, so a twisting pair can't keep both fingers pinned by design.
  it("keeps each world point under its finger while spreading", () => {
    const from = [{ x: 100, y: 200 }, { x: 300, y: 200 }]
    const to = [{ x: 40, y: 230 }, { x: 340, y: 230 }]
    const next = pinchCamera(cam, from, to)

    close(boardToWorld(to[0].x, to[0].y, next), boardToWorld(from[0].x, from[0].y, cam))
    close(boardToWorld(to[1].x, to[1].y, next), boardToWorld(from[1].x, from[1].y, cam))
  })

  it("zooms by the ratio of the spreads", () => {
    const next = pinchCamera(cam, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 0, y: 0 }, { x: 200, y: 0 }])
    expect(next.zoom).toBeCloseTo(3, 9)
  })

  it("pans without zooming when both fingers move together", () => {
    const next = pinchCamera(cam, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 30, y: -10 }, { x: 130, y: -10 }])
    expect(next).toEqual({ zoom: 1.5, x: 150, y: -50 })
  })

  it("only pans when the fingers start on the same pixel", () => {
    const next = pinchCamera(cam, [{ x: 50, y: 50 }, { x: 50, y: 50 }], [{ x: 60, y: 50 }, { x: 80, y: 50 }])
    expect(next.zoom).toBe(1.5)
    expect(Number.isFinite(next.x) && Number.isFinite(next.y)).toBe(true)
  })

  it("still follows the midpoint when the zoom is at its limit", () => {
    const top = { x: 0, y: 0, zoom: MAX_ZOOM }
    const from = [{ x: 0, y: 0 }, { x: 100, y: 0 }]
    const to = [{ x: 20, y: 40 }, { x: 320, y: 40 }]
    const next = pinchCamera(top, from, to)

    expect(next.zoom).toBe(MAX_ZOOM)
    // The midpoint's world point travels with the midpoint.
    close(boardToWorld(170, 40, next), boardToWorld(50, 0, top))
  })
})

describe("createPinchTracker", () => {
  it("leaves one finger to the tools", () => {
    const t = createPinchTracker()
    expect(t.down(1, 0, 0)).toBe(false)
    expect(t.move(1, 10, 10)).toBe(null)
    expect(t.isActive()).toBe(false)
  })

  it("claims the camera when the second finger lands, once", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    expect(t.down(2, 100, 0)).toBe(true)
    expect(t.down(3, 50, 50)).toBe(false)
    expect(t.isActive()).toBe(true)
  })

  it("reports a pinch step from the pair before and after the move", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    expect(t.move(2, 150, 0)).toEqual({
      kind: "pinch",
      from: [{ x: 0, y: 0 }, { x: 100, y: 0 }],
      to: [{ x: 0, y: 0 }, { x: 150, y: 0 }],
    })
  })

  it("gives a still step when a finger outside the pair moves", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    t.down(3, 50, 50)
    const step = t.move(3, 80, 90)
    expect(step.from).toEqual(step.to)
  })

  it("turns into a pan when one finger of the pinch lifts", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    expect(t.up(1)).toBe(false)
    expect(t.move(2, 110, 5)).toEqual({ kind: "pan", dx: 10, dy: 5 })
  })

  it("keeps the camera until the LAST finger lifts, in either order", () => {
    for (const order of [[1, 2], [2, 1]]) {
      const t = createPinchTracker()
      t.down(1, 0, 0)
      t.down(2, 100, 0)
      expect(t.up(order[0])).toBe(false)
      expect(t.up(order[1])).toBe(true)
      expect(t.isActive()).toBe(false)
      expect(t.count()).toBe(0)
    }
  })

  it("starts fresh after a pinch: the next single finger is a tool's again", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    t.up(1)
    t.up(2)
    expect(t.down(3, 0, 0)).toBe(false)
    expect(t.move(3, 10, 0)).toBe(null)
  })

  it("ignores an up or move for a finger it never saw", () => {
    const t = createPinchTracker()
    expect(t.up(9)).toBe(false)
    expect(t.move(9, 1, 1)).toBe(null)
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    expect(t.up(9)).toBe(false)
    expect(t.isActive()).toBe(true)
  })

  it("can pinch again after lifting back down to one finger", () => {
    const t = createPinchTracker()
    t.down(1, 0, 0)
    t.down(2, 100, 0)
    t.up(2)
    expect(t.down(3, 200, 0)).toBe(false)   // already holding the camera
    expect(t.move(3, 300, 0).kind).toBe("pinch")
  })
})
