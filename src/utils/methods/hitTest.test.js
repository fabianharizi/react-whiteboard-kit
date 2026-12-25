import { describe, it, expect } from "vitest"
import { bindTargetAt } from "./hitTest"
import { createRegistry, BUILTIN_ELEMENTS } from "../../elements"

// Bind hit-testing had no tests at all (audit item 29) and M3 gave it a second
// pad, so the pad rules are pinned here along with the behaviour that was always
// expected of it: z-order, the bindable set, and testing in the target's own
// rotated frame.

const registry = createRegistry(BUILTIN_ELEMENTS)

// A box from (0,0) to (200,100) unless told otherwise, so the four sides are at
// different distances and "nearest side" has one unambiguous answer.
const box = (uuid, over = {}) => ({
  type: "rectangle",
  uuid,
  properties: { startX: 0, startY: 0, endX: 200, endY: 100, ...over },
})

const at = (x, y, ...rest) => bindTargetAt(registry, [box("r1")], { x, y }, ...rest)

describe("bindTargetAt", () => {
  it("finds nothing over empty canvas", () => {
    expect(bindTargetAt(registry, [], { x: 50, y: 50 })).toBe(null)
    expect(at(900, 900)).toBe(null)
  })

  it("names the target, the nearest side and that side's anchor", () => {
    // 10 from the left edge, 40 from the top: left wins.
    expect(at(10, 50)).toEqual({ uuid: "r1", side: "left", anchor: { x: 0, y: 50 } })
    expect(at(190, 50).side).toBe("right")
    expect(at(100, 5)).toEqual({ uuid: "r1", side: "top", anchor: { x: 100, y: 0 } })
    expect(at(100, 95).side).toBe("bottom")
  })

  it("ignores types that opted out of binding, so a line can't bind to a line", () => {
    const line = {
      type: "line",
      uuid: "l1",
      properties: { startX: 0, startY: 0, endX: 200, endY: 100 },
    }
    expect(bindTargetAt(registry, [line], { x: 100, y: 50 })).toBe(null)
  })

  it("scans topmost-first, because content order is z-order", () => {
    const stack = [box("under"), box("over")]
    expect(bindTargetAt(registry, stack, { x: 100, y: 50 }).uuid).toBe("over")
  })
})

describe("the bind pad", () => {
  it("accepts a drop just outside the border", () => {
    expect(at(-5, 50)).not.toBe(null)
  })

  it("is measured in SCREEN px, so zooming in tightens it in world units", () => {
    // 15 world px out: inside a 10-screen-px pad at 0.5x (20 world), outside it
    // at 2x (5 world). A pad that forgot to divide by zoom would hit both.
    expect(at(-15, 50, 0.5)).not.toBe(null)
    expect(at(-15, 50, 2)).toBe(null)
  })

  it("is 10px for a mouse and 24px for a finger", () => {
    expect(at(-15, 50, 1, false)).toBe(null)
    expect(at(-15, 50, 1, true)).not.toBe(null)
    expect(at(-15, 50, 1, true).side).toBe("left")
  })

  it("defaults to the mouse pad, so every existing call site still means what it said", () => {
    expect(at(-15, 50, 1)).toBe(null)
    expect(at(-15, 50)).toBe(null)
  })

  it("scales the coarse pad by zoom too", () => {
    // 24 screen px at 4x is 6 world px, so a fingertip's slack shrinks with the
    // zoom like the mouse's does rather than staying a fixed world distance.
    expect(at(-15, 50, 4, true)).toBe(null)
  })
})

describe("a rotated target", () => {
  // The 200x100 box turned 90 degrees covers world x 50..150, y -50..150.
  const turned = [box("r1", { rotation: 90 })]
  const hit = (x, y) => bindTargetAt(registry, turned, { x, y })

  it("is tested in its own frame rather than as an unrotated box", () => {
    // Inside the turned box, but well below the stored bottom of 100 — measured
    // as an axis-aligned box this point misses entirely.
    const r = hit(100, 140)
    expect(r).not.toBe(null)
    expect(r.uuid).toBe("r1")
  })

  it("rotates the anchor with the target", () => {
    const r = hit(100, 140)
    // Local (190, 50) is nearest the right side, whose midpoint (200, 50) turns
    // to (100, 150) -- a point on the visible edge, not on the stored one.
    expect(r.side).toBe("right")
    expect(r.anchor.x).toBeCloseTo(100)
    expect(r.anchor.y).toBeCloseTo(150)
  })

  it("still rejects a point outside the turned box", () => {
    expect(hit(100, 400)).toBe(null)
    // Inside the STORED box, outside the turned one.
    expect(hit(190, 50)).toBe(null)
  })
})
