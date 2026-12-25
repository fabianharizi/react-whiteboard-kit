import { describe, it, expect } from "vitest"
import { createPointerSession, pansOnDrag } from "./usePointer"

// The hook itself needs a DOM and isn't covered here. Its session is pure,
// though — and the session is where the two things worth pinning live: the
// double-click pairing rule, and the gesture count that undo consults.
//
// Timings use wide margins rather than the module's own constants (400ms / 6px),
// so the tests describe intent instead of restating the implementation.

describe("double-click pairing", () => {
  it("never pairs the first click", () => {
    expect(createPointerSession().pairClick(0, 0, 1000)).toBe(false)
  })

  it("pairs a second click that's close in time and space", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(102, 101, 1100)).toBe(true)
  })

  it("doesn't pair a click that comes too late", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(100, 100, 3000)).toBe(false)
  })

  it("doesn't pair a click that lands too far away", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(400, 400, 1100)).toBe(false)
  })

  // Otherwise a rapid triple-click would fire two double-clicks.
  it("consumes the pair, so a third rapid click starts over", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(100, 100, 1100)).toBe(true)
    expect(s.pairClick(100, 100, 1200)).toBe(false)
  })

  // A click that failed to pair still becomes the new reference point.
  it("re-arms from the click that didn't pair", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(400, 400, 1100)).toBe(false)
    expect(s.pairClick(401, 400, 1200)).toBe(true)
  })
})

describe("gesture tracking", () => {
  it("is idle with nothing in flight", () => {
    expect(createPointerSession().isIdle()).toBe(true)
  })

  it("stops being idle while a gesture runs", () => {
    const s = createPointerSession()
    s.beginGesture()
    expect(s.isIdle()).toBe(false)
    s.endGesture()
    expect(s.isIdle()).toBe(true)
  })

  // Not expected in practice (a pointer press is exclusive), but the count must
  // survive it rather than going idle on the first release.
  it("needs every gesture to end before it's idle again", () => {
    const s = createPointerSession()
    s.beginGesture()
    s.beginGesture()
    s.endGesture()
    expect(s.isIdle()).toBe(false)
    s.endGesture()
    expect(s.isIdle()).toBe(true)
  })
})

// The whole reason the session exists as a value instead of module state: two
// whiteboards on one page must not see each other's clicks or gestures.
describe("isolation between sessions", () => {
  it("doesn't pair clicks across two sessions", () => {
    const a = createPointerSession()
    const b = createPointerSession()
    a.pairClick(100, 100, 1000)
    expect(b.pairClick(100, 100, 1100)).toBe(false)
  })

  it("doesn't let one canvas's drag block the other's undo", () => {
    const a = createPointerSession()
    const b = createPointerSession()
    a.beginGesture()
    expect(a.isIdle()).toBe(false)
    expect(b.isIdle()).toBe(true)
  })
})

// M1. One finger pans the canvas (the Figma model); a mouse draws a marquee.
describe("pansOnDrag", () => {
  it("pans for a finger", () => {
    expect(pansOnDrag("touch")).toBe(true)
  })

  it("marquees for a mouse", () => {
    expect(pansOnDrag("mouse")).toBe(false)
  })

  // The deliberate half. A stylus is a drawing instrument, so panning with it
  // would take the input that most wants to draw and give it the one gesture
  // that can't. Anything that "simplifies" this to `!== "mouse"` breaks it.
  it("marquees for a STYLUS, not pans", () => {
    expect(pansOnDrag("pen")).toBe(false)
  })

  it("treats an unknown or missing type as a mouse", () => {
    expect(pansOnDrag(undefined)).toBe(false)
    expect(pansOnDrag("")).toBe(false)
  })
})

// M2. The double-tap windows are mouse-calibrated by default, which made
// double-tap-to-edit-text unreachable with a finger.
describe("double-tap on touch", () => {
  const tapTwice = (apart, after, type) => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000, type)
    return s.pairClick(100 + apart, 100, 1000 + after, type)
  }

  // Two taps 20px apart is an ordinary double-tap; 20px apart with a mouse is
  // two separate clicks.
  it("pairs taps a finger's distance apart", () => {
    expect(tapTwice(20, 120, "touch")).toBe(true)
    expect(tapTwice(20, 120, "mouse")).toBe(false)
  })

  it("allows a slightly longer gap between taps", () => {
    expect(tapTwice(2, 450, "touch")).toBe(true)
    expect(tapTwice(2, 450, "mouse")).toBe(false)
  })

  it("still refuses taps that are genuinely far apart", () => {
    expect(tapTwice(60, 120, "touch")).toBe(false)
  })

  it("still refuses taps that are genuinely slow", () => {
    expect(tapTwice(2, 900, "touch")).toBe(false)
  })

  // The pair is consumed on touch too, so a triple-tap doesn't fire twice.
  it("consumes the pair", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000, "touch")
    expect(s.pairClick(110, 100, 1100, "touch")).toBe(true)
    expect(s.pairClick(120, 100, 1200, "touch")).toBe(false)
  })

  it("defaults to mouse windows when no type is given", () => {
    const s = createPointerSession()
    s.pairClick(100, 100, 1000)
    expect(s.pairClick(120, 100, 1100)).toBe(false)
  })
})

describe("camera claim (two-finger arbitration)", () => {
  it("abandons every gesture in flight when the camera is claimed", () => {
    const s = createPointerSession()
    const abandoned = []
    const a = () => { abandoned.push("a"); s.endGesture(a) }
    const b = () => { abandoned.push("b"); s.endGesture(b) }
    s.beginGesture(a)
    s.beginGesture(b)

    s.claimCamera()
    expect(abandoned.sort()).toEqual(["a", "b"])
    expect(s.isIdle()).toBe(true)
  })

  it("doesn't abandon a gesture that already ended", () => {
    const s = createPointerSession()
    let calls = 0
    const a = () => { calls += 1 }
    s.beginGesture(a)
    s.endGesture(a)
    s.claimCamera()
    expect(calls).toBe(0)
  })

  it("holds the camera until released", () => {
    const s = createPointerSession()
    expect(s.cameraClaimed()).toBe(false)
    s.claimCamera()
    expect(s.cameraClaimed()).toBe(true)
    s.releaseCamera()
    expect(s.cameraClaimed()).toBe(false)
  })

  it("keeps a bare count working for callers with nothing to abandon", () => {
    const s = createPointerSession()
    s.beginGesture()
    s.claimCamera()
    expect(s.isIdle()).toBe(false)
    s.endGesture()
    expect(s.isIdle()).toBe(true)
  })

  it("doesn't reach into another whiteboard's gestures", () => {
    const one = createPointerSession()
    const two = createPointerSession()
    let calls = 0
    two.beginGesture(() => { calls += 1 })
    one.claimCamera()
    expect(calls).toBe(0)
    expect(two.cameraClaimed()).toBe(false)
  })
})

describe("abandonAll", () => {
  it("abandons every gesture in flight WITHOUT claiming the camera", () => {
    const s = createPointerSession()
    let calls = 0
    const a = () => { calls += 1; s.endGesture(a) }
    s.beginGesture(a)
    s.abandonAll()
    expect(calls).toBe(1)
    expect(s.isIdle()).toBe(true)
    expect(s.cameraClaimed()).toBe(false)
  })
})
