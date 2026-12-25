import { describe, it, expect } from "vitest"
import { createLongPress, LONG_PRESS_SLOP } from "./longPress"

// A hand-cranked timer: `fire()` runs whatever is scheduled, as if the delay
// had passed.
function harness() {
  const fired = []
  let scheduled = null
  const lp = createLongPress((x, y, data) => fired.push({ x, y, data }), {
    setTimer: (fn) => { scheduled = fn; return fn },
    clearTimer: (t) => { if (scheduled === t) scheduled = null },
  })
  return { lp, fired, fire: () => scheduled?.(), isScheduled: () => scheduled !== null }
}

describe("createLongPress", () => {
  it("fires where the finger is holding, with what was pressed", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 40, 60, "node")
    fire()
    expect(fired).toEqual([{ x: 40, y: 60, data: "node" }])
    expect(lp.pending()).toBe(false)
  })

  it("forgives a fingertip's drift", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 0, 0)
    lp.move(1, LONG_PRESS_SLOP - 1, 0)
    fire()
    expect(fired.length).toBe(1)
  })

  it("is called off by moving further than that: it's a pan", () => {
    const { lp, fired, fire, isScheduled } = harness()
    lp.down(1, 0, 0)
    lp.move(1, LONG_PRESS_SLOP + 1, 0)
    expect(isScheduled()).toBe(false)
    fire()
    expect(fired.length).toBe(0)
  })

  it("is called off by lifting early: it's a tap", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 0, 0)
    lp.up(1)
    fire()
    expect(fired.length).toBe(0)
  })

  it("is called off by a second finger: it's a pinch", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 0, 0)
    lp.down(2, 100, 0)
    fire()
    expect(fired.length).toBe(0)
  })

  it("doesn't start again on the finger left behind after a pinch", () => {
    const { lp, fired, fire, isScheduled } = harness()
    lp.down(1, 0, 0)
    lp.down(2, 100, 0)
    lp.up(1)
    expect(isScheduled()).toBe(false)
    fire()
    expect(fired.length).toBe(0)
  })

  it("times a fresh press once every finger has lifted", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 0, 0)
    lp.down(2, 100, 0)
    lp.up(1)
    lp.up(2)
    lp.down(3, 5, 5)
    fire()
    expect(fired).toEqual([{ x: 5, y: 5, data: undefined }])
  })

  it("ignores another finger's movement", () => {
    const { lp, fired, fire } = harness()
    lp.down(1, 0, 0)
    lp.move(7, 500, 500)
    fire()
    expect(fired.length).toBe(1)
  })
})

describe("createLongPress reset", () => {
  it("cancels a pending press and forgets the fingers", () => {
    const { lp, fired, fire, isScheduled } = harness()
    lp.down(1, 0, 0)
    lp.down(2, 50, 0)
    lp.reset()
    expect(isScheduled()).toBe(false)
    lp.down(3, 0, 0)          // counts as the FIRST finger again
    fire()
    expect(fired.length).toBe(1)
  })
})
