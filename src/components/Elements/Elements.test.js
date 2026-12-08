import { describe, it, expect } from "vitest"
import { createElement as h, useState } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createRegistry, BUILTIN_ELEMENTS } from "../../elements"
import defineElement from "../../elements/defineElement"
import { boxFrame } from "../../elements/frame"
import { RegistryProvider } from "../../elements/RegistryContext"
import Elements from "./Elements"
import sticky from "../../elements/sticky"
import sameElement from "./sameElement"

// The content layer. What's worth pinning here is the contract between the
// engine and a definition's `render`: what it's handed, that a type the engine
// has never seen works, and that a connector sees its siblings.
//
// Note on scope: the memoisation this layer added can't be observed through
// static rendering, which renders once. The same goes for the hook-ordering
// crash item 9 describes, which needs a RE-render with a changed element count.
// What's asserted below is the contract; the structure that fixes the ordering
// (one component instance per element, keyed by uuid) is plain in the source.

const widget = defineElement({
  type: "widget",
  geometry: "box",
  defaults: { label: "hi" },
  render: (el, ctx) => h(
    "div",
    {
      ...boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected }),
      className: ctx.selected ? "widget sel" : "widget",
    },
    el.properties.label,
  ),
})

// A type whose render calls a hook DIRECTLY — the thing that used to be a
// latent crash, because render ran in a loop inside the board's own render.
const stateful = defineElement({
  type: "stateful",
  geometry: "box",
  render: (el) => {
    // This is the point of the test: `render` is invoked as a component body by
    // ElementHost, so the hook is legal at runtime. The rule can't see that,
    // because a lowercase `render` doesn't look like a component to it — which is
    // itself worth knowing, and is why defineElement tells consumers to keep
    // their hooks in a component they return instead.
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const [n] = useState(el.properties.seed ?? 0)
    return h("div", { ...boxFrame(el.properties, { uuid: el.uuid }), className: "stateful" }, `n=${n}`)
  },
})

const registry = createRegistry([...BUILTIN_ELEMENTS, widget, stateful, sticky])

const render = (content, selectedElements = [], editing = null) => renderToStaticMarkup(
  h(RegistryProvider, { value: registry },
    h(Elements, { content, selectedElements, editing }))
)

const box = (type, uuid, x = 0, extra = {}) => ({
  type, uuid,
  properties: { startX: x, startY: 0, endX: x + 100, endY: 100, ...extra },
})

describe("rendering through definitions", () => {
  it("renders each element by its own type", () => {
    const html = render([box("rectangle", "r1"), box("oval", "o1"), box("widget", "w1")])
    expect(html).toContain('data-uuid="r1"')
    expect(html).toContain('data-uuid="o1"')
    expect(html).toContain('class="widget"')
  })

  it("renders elements in content order, which is z-order", () => {
    const html = render([box("rectangle", "first"), box("rectangle", "second")])
    expect(html.indexOf('data-uuid="first"')).toBeLessThan(html.indexOf('data-uuid="second"'))
  })

  // A document can outlive the type set that produced it.
  it("renders nothing for an unregistered type, without throwing", () => {
    expect(() => render([box("gone", "g1")])).not.toThrow()
    expect(render([box("gone", "g1"), box("rectangle", "r1")])).toContain('data-uuid="r1"')
  })
})

describe("the render ctx", () => {
  it("tells exactly the selected elements that they're selected", () => {
    const html = render([box("widget", "a"), box("widget", "b", 200)], ["b"])
    // One plain, one selected — the flag is derived here, never stored.
    expect(html).toContain('class="widget"')
    expect(html).toContain('class="widget sel"')
  })

  it("hands the edit session only to the element it names", () => {
    const session = { uuid: "t2", onChange: () => {}, onEnd: () => {} }
    const html = render(
      [box("text", "t1", 0, { content: "first" }), box("text", "t2", 200, { content: "second" })],
      ["t2"],
      session,
    )
    // The editing element becomes a textarea; the other stays static text.
    expect(html).toContain("<textarea")
    expect(html).toContain("first")
    expect((html.match(/<textarea/g) ?? []).length).toBe(1)
  })
})

// Item 9: a definition's render may call hooks, because it now runs inside a
// component instance of its own rather than in a loop in the board's render.
describe("hooks inside a definition's render", () => {
  it("works for a single element", () => {
    expect(render([box("stateful", "s1", 0, { seed: 7 })])).toContain("n=7")
  })

  it("keeps each element's state its own", () => {
    const html = render([
      box("stateful", "s1", 0, { seed: 1 }),
      box("stateful", "s2", 200, { seed: 2 }),
      box("stateful", "s3", 400, { seed: 3 }),
    ])
    expect(html).toContain("n=1")
    expect(html).toContain("n=2")
    expect(html).toContain("n=3")
  })

  it("mixes with hookless types in any order", () => {
    expect(() => render([
      box("rectangle", "r1"),
      box("stateful", "s1", 200, { seed: 5 }),
      box("widget", "w1", 400),
    ])).not.toThrow()
  })
})

// A connector's geometry comes from the elements it attaches to, which is the
// one case that genuinely depends on the rest of the document.
describe("connectors resolving against siblings", () => {
  const target = (x) => box("rectangle", "t", x)
  const line = {
    type: "line", uuid: "l",
    properties: {
      startX: 400, startY: 400, endX: 9, endY: 9,
      startBinding: null,
      endBinding: { uuid: "t", side: "left" },
    },
  }

  it("renders the line against its target rather than its stored coords", () => {
    const html = render([target(0), line])
    expect(html).toContain("<svg")
    // Stored endX is 9; the target's left anchor is (0, 50), so 9 is never used.
    expect(html).not.toContain("--x:9px")
  })

  // The real assertion: move the target and the line's rendered box moves with
  // it, which only happens if render read the live content.
  it("follows the target when the target moves", () => {
    const near = render([target(0), line])
    const far = render([target(500), line])
    expect(far).not.toBe(near)
  })

  it("falls back to stored coords when the binding dangles", () => {
    expect(() => render([line])).not.toThrow()
  })
})

// Item 10: this decision table IS the memoisation. Static rendering renders
// once and so can't observe a skipped re-render, but the rule that decides it is
// a pure function, so it gets asserted directly.
describe("sameElement — when an element may skip re-rendering", () => {
  const el = { type: "rectangle", uuid: "r1", properties: {} }
  const plain = { type: "rectangle" }          // stands in for a definition
  const connector = { type: "line", connector: {} }
  const render = () => null
  const getElement = () => undefined

  const props = (over = {}) => ({
    render, definition: plain, element: el,
    selected: false, editing: null, getElement,
    ...over,
  })

  it("skips when nothing it reads changed", () => {
    expect(sameElement(props(), props())).toBe(true)
  })

  it("re-renders when its own element changed", () => {
    expect(sameElement(props(), props({ element: { ...el } }))).toBe(false)
  })

  it("re-renders when it gains or loses selection", () => {
    expect(sameElement(props(), props({ selected: true }))).toBe(false)
  })

  it("re-renders when an edit session starts or ends", () => {
    expect(sameElement(props(), props({ editing: { uuid: "r1" } }))).toBe(false)
  })

  it("re-renders when the definition or its render changes", () => {
    expect(sameElement(props(), props({ definition: { type: "rectangle" } }))).toBe(false)
    expect(sameElement(props(), props({ render: () => null }))).toBe(false)
  })

  // THE point of the whole exercise. getElement's identity changes whenever ANY
  // element in the document changes; an ordinary type doesn't care, so dragging
  // one shape must not re-render the other two thousand.
  it("skips an ordinary type when only OTHER elements changed", () => {
    expect(sameElement(props(), props({ getElement: () => undefined }))).toBe(true)
  })

  // ...but a connector's geometry comes from the elements it joins, so it does.
  it("re-renders a connector when any element changed", () => {
    const a = props({ definition: connector })
    const b = props({ definition: connector, getElement: () => undefined })
    expect(sameElement(a, b)).toBe(false)
  })

  it("still skips a connector when nothing changed at all", () => {
    const a = props({ definition: connector })
    expect(sameElement(a, { ...a })).toBe(true)
  })
})

// Audit item 12. Text hardcoded white, which made `--wb-surface` a half-truth:
// a light surface left every text element invisible. The fix is a three-level
// var() chain, and what's asserted here is the part that enables it — an element
// with no stored colour must emit NO custom property, so the stylesheet falls
// through to the theme token instead of to white.
describe("text colour follows the theme until it's set", () => {
  const text = (uuid, extra = {}) => ({
    type: "text", uuid,
    properties: { startX: 0, startY: 0, endX: 200, endY: 50, content: "hi", ...extra },
  })

  it("emits no --color when the element stores none", () => {
    expect(render([text("t1")])).not.toContain("--color")
  })

  it("emits the element's own colour when it has one", () => {
    expect(render([text("t2", { color: "#ff0000" })])).toContain("--color:#ff0000")
  })

  // Document data wins over the theme: an element that recorded a colour keeps
  // it, which is why the chain checks --color first.
  it("keeps a stored colour even when it is white", () => {
    expect(render([text("t3", { color: "#ffffff" })])).toContain("--color:#ffffff")
  })
})

// The `editing` facet. A custom type can now be edited in place, which the
// sticky-note example couldn't be: activation was gated on `type === "text"` and
// every edit was written to a property literally called "content".
describe("in-place editing for a custom type", () => {
  const note = (uuid, extra = {}) => ({
    type: "sticky", uuid,
    properties: { startX: 0, startY: 0, endX: 200, endY: 150, text: "a note", ...extra },
  })

  const session = (uuid) => ({ uuid, onChange: () => {}, onEnd: () => {} })

  it("renders the note as static text when no session is open", () => {
    const html = render([note("s1")])
    expect(html).toContain("a note")
    expect(html).not.toContain("<textarea")
  })

  it("renders an editor when the session names it", () => {
    const html = render([note("s1")], ["s1"], session("s1"))
    expect(html).toContain("<textarea")
    expect(html).toContain("a note")
  })

  it("leaves the other notes alone", () => {
    const html = render([note("s1"), note("s2")], ["s2"], session("s2"))
    expect((html.match(/<textarea/g) ?? []).length).toBe(1)
  })

  // A type with no `editing` facet draws nothing special even if a session
  // somehow named it — the facet is what makes a type editable, not the session.
  it("does nothing for a type that declares no editing facet", () => {
    const box = { type: "widget", uuid: "w1", properties: { startX: 0, startY: 0, endX: 10, endY: 10 } }
    expect(render([box], ["w1"], session("w1"))).not.toContain("<textarea")
  })
})
