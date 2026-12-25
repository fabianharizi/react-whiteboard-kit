import { describe, it, expect } from "vitest"
import { createElement as h } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { Whiteboard, defineElement, boxFrame } from "./index"

// A mount smoke test through `react-dom/server`, from the PUBLIC entry — so it
// also checks the barrel actually exports a usable component. Effects don't run
// under static rendering, which is fine: what's being asserted here is that the
// render pass itself survives the prop shapes a host will realistically pass.
//
// `content={null}` is the one that matters. It used to throw on the very first
// render: null read as "controlled", and then every reader called `.map` on it.

const mount = (props) => renderToStaticMarkup(h(Whiteboard, props))

const rect = (uuid, x = 0) => ({
  type: "rectangle",
  uuid,
  properties: { startX: x, startY: 0, endX: x + 80, endY: 60 },
})

describe("mounting", () => {
  it("renders with no props at all", () => {
    expect(mount({})).toContain("<div")
  })

  it("renders uncontrolled with seeded content", () => {
    const html = mount({ defaultContent: [rect("r1")] })
    expect(html).toContain('data-uuid="r1"')
  })

  it("renders controlled with content", () => {
    const html = mount({ content: [rect("r1")], onChange: () => {} })
    expect(html).toContain('data-uuid="r1"')
  })

  it("renders controlled with an empty document", () => {
    expect(mount({ content: [], onChange: () => {} })).toContain("<div")
  })
})

// The regression. A host loading a document asynchronously has nothing to pass
// on the first render, and null is what it passes.
describe("content={null} while loading", () => {
  it("does not throw", () => {
    expect(() => mount({ content: null, onChange: () => {} })).not.toThrow()
  })

  it("renders an empty canvas rather than failing", () => {
    const html = mount({ content: null, onChange: () => {} })
    expect(html).toContain("<div")
    expect(html).not.toContain("data-uuid")
  })

  // The uncontrolled side takes the same shape of mistake.
  it("tolerates defaultContent={null} too", () => {
    expect(() => mount({ defaultContent: null })).not.toThrow()
  })

  it("still renders content once it arrives", () => {
    const html = mount({ content: [rect("late")], onChange: () => {} })
    expect(html).toContain('data-uuid="late"')
  })
})

describe("custom element types through the public surface", () => {
  const widget = defineElement({
    type: "widget",
    geometry: "box",
    defaults: { label: "hello" },
    render: (el, ctx) => h(
      "div",
      { ...boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected }), className: "widget" },
      el.properties.label,
    ),
  })

  const TYPES = [widget]

  it("renders a type the engine has never seen", () => {
    const html = mount({
      defaultContent: [{ type: "widget", uuid: "w1", properties: { startX: 0, startY: 0, endX: 10, endY: 10, label: "hi" } }],
      elementTypes: TYPES,
    })
    expect(html).toContain('class="widget"')
    expect(html).toContain("hi")
  })

  // An unregistered type renders nothing rather than throwing — a document can
  // outlive the type set that produced it.
  it("skips an element whose type isn't registered", () => {
    const html = mount({ defaultContent: [{ type: "gone", uuid: "g1", properties: {} }] })
    expect(html).not.toContain("g1")
  })
})

// Audit item 6: every drawing gesture serves any type that asks for it, not just
// the built-in that happens to use it. The COMMIT path runs inside pointer
// handlers and needs a DOM, so what's checked here is that such a type is
// registered and reachable — the toolbar offers it, with its own shortcut.
describe("custom types on non-box gestures", () => {
  const inked = defineElement({
    type: "inked",
    geometry: "path",
    render: () => null,
    tool: { icon: () => null, shortcut: "k", create: "pen" },
  })

  const joined = defineElement({
    type: "joined",
    geometry: "segment",
    render: () => null,
    tool: { icon: () => null, shortcut: "j", create: "line" },
    connector: { refs: () => [], resolve: () => ({}), bake: () => ({}), rebind: () => ({}) },
  })

  const TYPES = [inked, joined]

  it("offers a pen-gesture type in the toolbar with its shortcut", () => {
    expect(mount({ elementTypes: TYPES })).toContain('title="Inked (K)"')
  })

  it("offers a line-gesture type too", () => {
    expect(mount({ elementTypes: TYPES })).toContain('title="Joined (J)"')
  })

  it("keeps the built-in tools alongside them", () => {
    const html = mount({ elementTypes: TYPES })
    expect(html).toContain('title="Rectangle (R)"')
    // "Pen", not "Path": the type id is `path`, but the definition declares
    // `tool.label` so the toolbar shows the name every doc uses (audit item 32).
    expect(html).toContain('title="Pen (P)"')
  })
})

// Audit item 26. Static markup is exactly where accessible names live, so this
// is one corner of interaction that CAN be pinned without a DOM.
describe("keyboard and assistive-tech access", () => {
  it("puts the canvas in the tab order, named, as an application", () => {
    const html = mount()
    expect(html).toMatch(/<div[^>]*tabindex="0"[^>]*role="application"[^>]*aria-label="Whiteboard"/)
  })

  it("names the tools and says which one is active", () => {
    const html = mount()
    expect(html).toContain('role="toolbar" aria-label="Tools"')
    expect(html).toMatch(/aria-label="Select" aria-pressed="true"/)
    expect(html).toMatch(/aria-label="Rectangle" aria-pressed="false" aria-keyshortcuts="R"/)
  })

  it("names the zoom controls, with the level in the reset button's name", () => {
    const html = mount()
    expect(html).toContain('aria-label="Zoom in"')
    expect(html).toContain('aria-label="Zoom out"')
    expect(html).toMatch(/aria-label="Reset zoom, currently \d+%"/)
    // From the command, so `mod` reads as both modifiers, not a hardcoded Ctrl.
    expect(html).toContain('aria-keyshortcuts="Control+= Meta+="')
  })
})
