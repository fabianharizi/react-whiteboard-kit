import { describe, it, expect } from "vitest"
import { placePanel } from "./placement"

const view = { left: 0, top: 0, right: 400, bottom: 800 }
const size = { width: 180, height: 240 }
const at = (x, y) => ({ x, y, flipX: x, flipY: y })

describe("placePanel", () => {
  it("opens right and down from the pointer when it fits", () => {
    expect(placePanel(at(50, 60), size, view)).toEqual({ x: 50, y: 60 })
  })

  it("flips left at the right edge", () => {
    expect(placePanel(at(300, 60), size, view).x).toBe(300 - 180)
  })

  it("flips up at the bottom edge", () => {
    expect(placePanel(at(50, 700), size, view).y).toBe(700 - 240)
  })

  it("flips against a submenu's own edges, not the pointer", () => {
    const want = { x: 380, y: 100, flipX: 250, flipY: 120 }
    expect(placePanel(want, size, view).x).toBe(250 - 180)
  })

  it("stays a margin inside when neither side fits", () => {
    const tall = { width: 180, height: 900 }
    expect(placePanel(at(50, 300), tall, view).y).toBe(8)
  })

  // The M6 case: keyboard up, only the top 380px visible. Against the window
  // this menu would open at y=300 and run 160px under the keyboard.
  it("fits the VISIBLE area, not the window", () => {
    const keyboardUp = { left: 0, top: 0, right: 400, bottom: 380 }
    const { y } = placePanel(at(50, 300), size, keyboardUp)
    expect(y + size.height).toBeLessThanOrEqual(380 - 8)
  })

  it("respects a visible area that has scrolled down", () => {
    const shifted = { left: 0, top: 300, right: 400, bottom: 700 }
    expect(placePanel(at(50, 100), size, shifted).y).toBe(308)
  })
})
