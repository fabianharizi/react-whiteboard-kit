import { describe, it, expect } from "vitest"
import { panIntoView, visibleRect } from "./viewport"

// A 390x844 phone with the keyboard covering everything below 460.
const visible = { left: 0, top: 0, right: 390, bottom: 460 }
const box = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h })

describe("panIntoView", () => {
  it("leaves alone an element the keyboard doesn't cover", () => {
    expect(panIntoView(box(40, 100, 200, 60), visible)).toEqual({ dx: 0, dy: 0 })
  })

  it("lifts an element out from under the keyboard, just enough", () => {
    // Bottom at 700; must end at 460 - 16 = 444.
    expect(panIntoView(box(40, 640, 200, 60), visible)).toEqual({ dx: 0, dy: -256 })
  })

  it("brings back an element above the visible area", () => {
    expect(panIntoView(box(40, -80, 200, 60), visible)).toEqual({ dx: 0, dy: 96 })
  })

  it("keeps the START of an element too tall to fit", () => {
    // 600 tall into a 428px window: the top goes to 16, the bottom stays cut.
    expect(panIntoView(box(40, 300, 200, 600), visible).dy).toBe(16 - 300)
  })

  it("handles the horizontal axis the same way", () => {
    expect(panIntoView(box(350, 100, 100, 40), visible).dx).toBe(374 - 450)
    expect(panIntoView(box(-30, 100, 100, 40), visible).dx).toBe(46)
  })

  it("measures against a visible area that has scrolled", () => {
    // iOS may shift the visual viewport down instead of shrinking it.
    const shifted = { left: 0, top: 300, right: 390, bottom: 760 }
    expect(panIntoView(box(40, 100, 200, 60), shifted)).toEqual({ dx: 0, dy: 216 })
  })
})

describe("visibleRect", () => {
  it("reads the visual viewport when there is one", () => {
    const win = { visualViewport: { offsetLeft: 0, offsetTop: 120, width: 390, height: 400 }, innerWidth: 390, innerHeight: 844 }
    expect(visibleRect(win)).toEqual({ left: 0, top: 120, right: 390, bottom: 520 })
  })

  it("falls back to the window without one", () => {
    expect(visibleRect({ innerWidth: 800, innerHeight: 600 })).toEqual({ left: 0, top: 0, right: 800, bottom: 600 })
  })

  it("survives no window at all", () => {
    expect(visibleRect(undefined)).toEqual({ left: 0, top: 0, right: 0, bottom: 0 })
  })
})
