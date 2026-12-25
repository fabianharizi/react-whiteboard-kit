// The panel is schema-driven and now reads BOTH its fallback values and its
// position/size behaviour off the element definition, so what's worth pinning is
// that neither is a second source of truth: a path (which stores no corners) and
// a custom type (which the panel has never seen) both have to work.
import { describe, it, expect } from "vitest"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRegistry, BUILTIN_ELEMENTS } from "../../elements"
import defineElement from "../../elements/defineElement"
import { boxFrame } from "../../elements/frame"
import { RegistryProvider } from "../../elements/RegistryContext"
import Properties from "./Properties"

const widget = defineElement({
  type: "widget",
  geometry: "box",
  defaults: { label: "hello" },
  schema: ["position", "size", { key: "label", label: "Label", type: "textarea" }],
  render: (el) => h("div", boxFrame(el.properties, { uuid: el.uuid })),
})

const registry = createRegistry([...BUILTIN_ELEMENTS, widget])

const panel = (element) => renderToStaticMarkup(
  h(RegistryProvider, { value: registry },
    h(Properties, {
      selectedElements: [element.uuid],
      getElement: (id) => (id === element.uuid ? element : undefined),
      updateElements: () => {},
    }))
)

describe("Properties", () => {
  it("reads a box element's position/size from its corners", () => {
    const html = panel({ type: "rectangle", uuid: "r1", properties: { startX: 10, startY: 20, endX: 110, endY: 120 } })
    expect(html).toContain('value="10"')
    expect(html).toContain('value="20"')
    expect(html).toContain('value="100"')
  })

  // A path stores `points` and no corners at all. Same two fields, because both
  // go through the geometry kind rather than through a shape check.
  it("reads a path's position/size from its points", () => {
    const html = panel({ type: "path", uuid: "p1", properties: { points: [{ x: 10, y: 20 }, { x: 110, y: 120 }] } })
    expect(html).toContain('value="10"')
    expect(html).toContain('value="20"')
    expect(html).toContain('value="100"')
  })

  // rectangle's definition declares fill: "transparent". The panel used to keep
  // its own table saying "#ffffff", and the two silently disagreed.
  it("takes an absent property's value from the definition's defaults", () => {
    const html = panel({ type: "rectangle", uuid: "r2", properties: { startX: 0, startY: 0, endX: 10, endY: 10 } })
    expect(html).toContain("checkbox")                      // nullable fill, shown OFF
    expect(html).not.toContain('value="#ffffff" checked')
  })

  it("renders a custom type's inline field from its defaults", () => {
    const html = panel({ type: "widget", uuid: "w1", properties: { startX: 0, startY: 0, endX: 10, endY: 10 } })
    expect(html).toContain("hello")
  })
})

// Item 12: the colour is editable, not just themeable.
describe("text colour field", () => {
  it("offers a Color control for a text element", () => {
    const html = panel({
      type: "text", uuid: "t1",
      properties: { startX: 0, startY: 0, endX: 200, endY: 50, content: "hi" },
    })
    expect(html).toContain("Color")
    expect(html).toContain('type="color"')
  })

  // The swatch shows what's on screen rather than black, even though the element
  // stores nothing yet — that's the field `default` doing its job.
  it("shows white rather than black before a colour is picked", () => {
    const html = panel({
      type: "text", uuid: "t2",
      properties: { startX: 0, startY: 0, endX: 200, endY: 50, content: "hi" },
    })
    expect(html).toContain('value="#ffffff"')
  })
})

// The panel folds behind its header so it doesn't cover half a phone. Clicking
// can't be exercised under static rendering, but two things can: with no window
// (a server render) it must start OPEN, or the markup would ship without the
// fields; and the toggle must name the region it controls, for assistive tech.
describe("Properties collapse", () => {
  const rect = { type: "rectangle", uuid: "c1", properties: { startX: 0, startY: 0, endX: 10, endY: 10 } }

  it("starts open where there's no window to measure", () => {
    const html = panel(rect)
    expect(html).toContain('aria-expanded="true"')
    expect(html).toContain('data-collapsed="false"')
    expect(html).toContain('value="10"')
  })

  it("points the toggle at the fields it hides", () => {
    const html = panel(rect)
    const controls = html.match(/aria-controls="([^"]+)"/)?.[1]
    expect(controls).toBeTruthy()
    expect(html).toContain(`id="${controls}"`)
  })
})
