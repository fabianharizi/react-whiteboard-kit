import { describe, it, expect } from "vitest"
import {
  MIN_ZOOM, MAX_ZOOM, clampZoom,
  toBoard, boardToWorld, clientToWorld, zoomAround, readableZoom,
} from "./camera"

// The bug this module exists to kill: client coordinates were treated as board
// coordinates, so everything absolute landed off by the board's position in the
// viewport. A board at the origin hides it completely, which is why the demo
// never showed it — so every conversion here is asserted at an OFFSET board.

const cam = (x, y, zoom) => ({ x, y, zoom })
const rect = (left, top) => ({ left, top })

const AT_ORIGIN = rect(0, 0)
// A board under a 64px header, inset 220px by a sidebar.
const OFFSET = rect(220, 64)

describe("toBoard", () => {
  it("is the identity for a board at the viewport origin", () => {
    expect(toBoard(30, 40, AT_ORIGIN)).toEqual({ x: 30, y: 40 })
  })

  it("subtracts the board's position in the viewport", () => {
    expect(toBoard(230, 74, OFFSET)).toEqual({ x: 10, y: 10 })
  })

  // getBoundingClientRect already folds scroll into left/top, so a scrolled
  // page needs no separate handling — it just arrives as a different rect.
  it("handles a board scrolled above the viewport", () => {
    expect(toBoard(10, 10, rect(0, -500))).toEqual({ x: 10, y: 510 })
  })
})

describe("boardToWorld", () => {
  it("is the identity with no pan and no zoom", () => {
    expect(boardToWorld(10, 20, cam(0, 0, 1))).toEqual({ x: 10, y: 20 })
  })

  it("removes the pan", () => {
    expect(boardToWorld(110, 220, cam(100, 200, 1))).toEqual({ x: 10, y: 20 })
  })

  it("divides by the zoom", () => {
    expect(boardToWorld(100, 50, cam(0, 0, 2))).toEqual({ x: 50, y: 25 })
  })

  it("applies the pan before the zoom, not after", () => {
    // pan 100, zoom 2: board 300 is world (300-100)/2 = 100, not 300/2-100 = 50.
    expect(boardToWorld(300, 300, cam(100, 100, 2))).toEqual({ x: 100, y: 100 })
  })
})

describe("clientToWorld", () => {
  it("agrees with boardToWorld when the board is at the origin", () => {
    expect(clientToWorld(300, 300, AT_ORIGIN, cam(100, 100, 2)))
      .toEqual(boardToWorld(300, 300, cam(100, 100, 2)))
  })

  // THE regression test. Same pixel of the board, two different page layouts:
  // the world point must be identical. This failed before the fix.
  it("gives the same world point wherever the board sits on the page", () => {
    const camera = cam(400, 300, 1.5)

    const atOrigin = clientToWorld(10, 10, AT_ORIGIN, camera)
    const offset = clientToWorld(10 + 220, 10 + 64, OFFSET, camera)

    expect(offset).toEqual(atOrigin)
  })

  it("composes offset, pan and zoom together", () => {
    // client (320, 164) → board (100, 100) → world ((100-50)/2) = 25
    expect(clientToWorld(320, 164, OFFSET, cam(50, 50, 2))).toEqual({ x: 25, y: 25 })
  })

  it("reaches negative world coordinates above and left of the origin", () => {
    expect(clientToWorld(220, 64, OFFSET, cam(100, 100, 1))).toEqual({ x: -100, y: -100 })
  })
})

describe("clampZoom", () => {
  it("passes a value inside the range through", () => {
    expect(clampZoom(1)).toBe(1)
  })

  it("clamps both ends", () => {
    expect(clampZoom(0)).toBe(MIN_ZOOM)
    expect(clampZoom(-5)).toBe(MIN_ZOOM)
    expect(clampZoom(1000)).toBe(MAX_ZOOM)
  })
})

describe("zoomAround", () => {
  // This invariant IS what "zoom at the cursor" means, so it's asserted
  // directly rather than checking the arithmetic that implements it.
  it("keeps the world point under the anchor exactly where it was", () => {
    const before = cam(400, 300, 1)
    const anchor = { x: 137, y: 291 }

    const wasUnderAnchor = boardToWorld(anchor.x, anchor.y, before)
    const after = zoomAround(before, anchor.x, anchor.y, 3.25)

    const nowUnderAnchor = boardToWorld(anchor.x, anchor.y, after)
    expect(nowUnderAnchor.x).toBeCloseTo(wasUnderAnchor.x, 10)
    expect(nowUnderAnchor.y).toBeCloseTo(wasUnderAnchor.y, 10)
  })

  it("holds the anchor through a zoom out as well", () => {
    const before = cam(-250, 90, 4)
    const anchor = { x: 40, y: 600 }

    const wasUnderAnchor = boardToWorld(anchor.x, anchor.y, before)
    const after = zoomAround(before, anchor.x, anchor.y, 0.5)

    expect(boardToWorld(anchor.x, anchor.y, after).x).toBeCloseTo(wasUnderAnchor.x, 10)
    expect(boardToWorld(anchor.x, anchor.y, after).y).toBeCloseTo(wasUnderAnchor.y, 10)
  })

  it("takes the requested zoom", () => {
    expect(zoomAround(cam(0, 0, 1), 0, 0, 2).zoom).toBe(2)
  })

  it("clamps the zoom, and still holds the anchor at the clamped value", () => {
    const before = cam(10, 10, 1)
    const after = zoomAround(before, 100, 100, 9999)

    expect(after.zoom).toBe(MAX_ZOOM)
    expect(boardToWorld(100, 100, after).x).toBeCloseTo(boardToWorld(100, 100, before).x, 10)
  })

  it("leaves the camera untouched when the zoom doesn't change", () => {
    const before = cam(400, 300, 2)
    const after = zoomAround(before, 50, 50, 2)

    expect(after).toEqual(before)
  })

  it("does not mutate the camera it was given", () => {
    const before = cam(400, 300, 1)
    zoomAround(before, 10, 10, 4)
    expect(before).toEqual(cam(400, 300, 1))
  })
})

describe("readableZoom", () => {
  it("leaves the zoom alone when the text already reads 16px on screen", () => {
    expect(readableZoom(16, 1)).toBe(1)
    expect(readableZoom(14, 2)).toBe(2)
  })

  it("zooms in just enough for small text to reach 16px on screen", () => {
    expect(readableZoom(16, 0.5)).toBe(1)
    expect(readableZoom(14, 1) * 14).toBeCloseTo(16, 9)
  })

  it("never zooms out", () => {
    expect(readableZoom(40, 3)).toBe(3)
  })

  it("stops at the camera's limit for tiny text", () => {
    expect(readableZoom(0.5, 1)).toBe(MAX_ZOOM)
  })

  it("does nothing with an unreadable font size", () => {
    expect(readableZoom(NaN, 0.7)).toBe(0.7)
    expect(readableZoom(0, 0.7)).toBe(0.7)
  })
})
