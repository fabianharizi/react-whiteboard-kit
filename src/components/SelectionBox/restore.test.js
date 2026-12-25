import { describe, it, expect } from "vitest"
import { restorePatch } from "./restore"
import { updateKey } from "../../utils/methods/contentState"

const members = [
  { uuid: "a", type: "rectangle", properties: { startX: 0, startY: 0, endX: 10, endY: 10, fill: "red" } },
  { uuid: "b", type: "path", properties: { points: [{ x: 1, y: 1 }], stroke: "blue" } },
]

describe("restorePatch", () => {
  it("writes nothing when the drag never moved", () => {
    expect(restorePatch(null, members)).toBe(null)
  })

  it("puts back the values from before the drag", () => {
    const written = [
      { uuid: "a", properties: { startX: 5, startY: 5, endX: 15, endY: 15 } },
      { uuid: "b", properties: { points: [{ x: 6, y: 6 }] } },
    ]
    expect(restorePatch(written, members)).toEqual([
      { uuid: "a", properties: { startX: 0, startY: 0, endX: 10, endY: 10 } },
      { uuid: "b", properties: { points: [{ x: 1, y: 1 }] } },
    ])
  })

  // The reason it exists: same elements x same properties is what lets the
  // restore coalesce into the drag's own history step. A whole-snapshot
  // restore opened a second step, and undoing it put the drag back.
  it("has exactly the drag's coalescing key", () => {
    const written = [{ uuid: "a", properties: { startX: 5, startY: 5, endX: 15, endY: 15 } }]
    expect(updateKey(restorePatch(written, members))).toBe(updateKey(written))
  })

  it("restores a property the drag cleared to what it was, even if absent", () => {
    const line = [{ uuid: "l", properties: { endX: 0, endY: 0 } }]
    const written = [{ uuid: "l", properties: { endX: 9, endY: 9, endBinding: null } }]
    expect(restorePatch(written, line)[0].properties).toEqual({ endX: 0, endY: 0, endBinding: undefined })
  })
})
