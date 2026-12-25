// Audit item 22: a lone selected line used to be draggable from anywhere in its
// bounding box, including the empty triangles beside a diagonal stroke. Static
// markup can't press anything, so these pin the STRUCTURE the fix relies on:
// the box marks itself `bare` (which the CSS turns into pointer-events: none),
// and the drag target inside it is exactly the line's own hit stroke.
import { describe, it, expect } from "vitest"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { registry } from "../../elements"
import { RegistryProvider } from "../../elements/RegistryContext"
import { createPointerSession } from "../../utils/hooks/usePointer"
import SelectionBox from "./SelectionBox"
import Line from "../Line/Line"
import styles from "./SelectionBox.module.css"

const line = (properties) => ({
  type: "line",
  uuid: "line-1",
  properties: { startX: 0, startY: 0, endX: 200, endY: 120, strokeWidth: 2, routing: "straight", ...properties },
})

const rect = { type: "rectangle", uuid: "rect-1", properties: { startX: 0, startY: 0, endX: 100, endY: 50 } }

const render = (elements, interactive = true) => renderToStaticMarkup(
  h(RegistryProvider, { value: registry },
    h(SelectionBox, {
      elements, zoom: 1, interactive,
      toWorld: (x, y) => ({ x, y }),
      updateElements: () => {},
      session: createPointerSession(),
    }))
)

// The `d` of every <path> in a chunk of markup.
const paths = (markup) => [...markup.matchAll(/<path[^>]* d="([^"]+)"/g)].map(m => m[1])

describe("SelectionBox, lone line (audit item 22)", () => {
  it("marks the box bare, which is what stops it catching presses", () => {
    expect(render([line()])).toContain(styles.bare)
  })

  it("drags by a stroke that matches the line's own hit path", () => {
    for (const routing of ["straight", "curved", "elbow"]) {
      const el = line({ routing })
      const box = registry.boundsOf([el])
      const own = renderToStaticMarkup(h(Line, { uuid: el.uuid, properties: el.properties }))
      const ownBounds = own.match(/--x:([-\d.]+)px;--y:([-\d.]+)px/)
      // Both draw the same route; each offsets it by its own frame's corner.
      // Shift the line's hit path into the box's frame and compare.
      const [lineHit] = paths(own)
      const shift = (d, dx, dy) => d.replace(/(-?[\d.]+)[ ,](-?[\d.]+)/g, (_, x, y) => `${+x + dx} ${+y + dy}`)
      const inBox = shift(lineHit, +ownBounds[1] - box.left, +ownBounds[2] - box.top)
      const [drag] = paths(render([el]))
      expect(shift(drag, 0, 0), routing).toBe(inBox)
    }
  })

  it("doesn't draw the drag stroke when the selection isn't interactive", () => {
    expect(paths(render([line()], false))).toEqual([])
  })

  it("leaves a box-shaped selection's body draggable as before", () => {
    const markup = render([rect])
    expect(markup).not.toContain(styles.bare)
    expect(markup).not.toContain(styles.lineBody)
  })
})
