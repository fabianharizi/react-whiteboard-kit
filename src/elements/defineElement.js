// The single entry every element type — built-in or third-party — is declared
// through. `rectangle`, `oval`, `line`, `text` and `path` all register with this
// exact call, so the built-ins ARE the API's own test suite: if a built-in can't
// be expressed as a definition, the definition shape is incomplete.
//
// Its job is to (a) be the one seam a public `<Whiteboard elementTypes={[...]}>`
// grow from, and (b) fail loudly at registration rather than deep inside a render
// when a definition is malformed.
//
// A definition:
//   type       string, unique — the discriminator stored on every element.
//   render     (el, ctx) => JSX. `ctx` is { selected, editing, getElement }.
//              Invoked INSIDE a component of its own (components/Elements), one
//              per element, keyed by uuid — so it re-renders only when its own
//              element, selection or edit session changes.
//              PREFER returning a component element, as every built-in does, and
//              keep hooks inside that component: eslint's rules-of-hooks can't
//              tell that a lowercase `render` is a component body, so hooks
//              written directly here work at runtime but your linter will object.
//              READING OTHER ELEMENTS: if render uses `ctx.getElement`, the type
//              must declare `connector` — that's the declared signal for "my
//              render depends on other elements", and without it the element
//              won't re-render when the ones it reads change.
//              Box-shaped types build their positioning bag with boxFrame() and
//              spread it; self-positioning SVG types (line, path) ignore it and
//              own their own <svg> frame. This split is why `frame` is a helper a
//              definition opts into, not something the engine forces on render.
//   geometry   name of a geometry kind ("box" | "segment" | "path"); geometryOf
//              resolves it to the kind's transform/bounds implementation.
//   schema     ordered list of Properties-panel fields. Each entry is either a
//              built-in field NAME (resolved against the panel's FIELDS catalog)
//              or an inline field DEFINITION object — that's what lets a custom
//              element expose a control the engine never heard of.
//   defaults   create-time properties; the drawing tools read these so no created
//              element's initial properties are hardcoded in a tool.
//   bindable   may a connector endpoint attach to it. Defaults to false.
//   tool       creation affordance: { icon, label, shortcut, create }. `label` is
//              OPTIONAL and is what the toolbar shows; without it the TYPE id is
//              capitalised, which is an internal name rather than a human one
//              (`path` is the pen; `flowchart-node` would read
//              "Flowchart-node"). `create` names the
//              drawing gesture, and the toolbar and tool activation are both
//              derived from it. Every gesture serves any type that asks for it —
//              the engine commits an element of YOUR type with YOUR `defaults`.
//              What the gesture decides is the SHAPE of the properties it writes,
//              which is the contract to design your type around:
//                "box"   startX/startY/endX/endY, the two dragged corners.
//                         Wants geometry: "box".
//                "text"  the same two corners; differs only in the click-without-
//                         drag default size, and that the result is editable.
//                "line"  startX/startY/endX/endY plus startBinding/endBinding,
//                         each `{ uuid, side }` or null. Wants geometry: "segment"
//                         and a `connector` facet to resolve them.
//                "pen"   `points`, an array of world { x, y }. Wants
//                         geometry: "path", the only kind that measures a list.
//   preview    OPTIONAL. How this type looks as a drag ghost, in one of two forms:
//              an OBJECT of property overrides merged over `defaults` and drawn by
//              this type's own `render` (spread PREVIEW_STYLE from ./preview to
//              match the engine's ghost chrome), or a FUNCTION (el, ctx) => JSX
//              with the same signature as `render`, when the ghost should draw
//              something other than the element itself. Omit it and the ghost IS
//              the element, rendered from `defaults` — WYSIWYG, and the default.
//   editing    OPTIONAL. `{ property }` — declares the type EDITABLE IN PLACE and
//              names the property a double-click edits. Without it, a
//              double-click does nothing.
//              Two things used to be hardcoded instead, and both were wrong for
//              anything but the built-in text: `Whiteboard` gated editing on
//              `type === "text"`, and `Board` wrote every edit to a property
//              literally called `content`. So the sticky-note EXAMPLE, which
//              holds its words in `text`, couldn't be edited by double-clicking
//              it — and lifting only the gate would have written to the wrong
//              property.
//              The engine decides WHEN a session is live and where the write
//              goes; the definition's `render` decides what an editor LOOKS like,
//              via `ctx.editing` (`{ uuid, onChange(value), onEnd() }`), handed
//              only to the element the session names.
//   connector  OPTIONAL. For an element defined by its attachments (a line): the
//              { refs, resolve, bake, rebind } the engine calls (as the registry
//              methods built in createRegistry.js) to resolve endpoints and keep
//              bindings honest across delete and copy/paste, never a type check.

export default function defineElement(def) {
  if (!def || typeof def !== "object") {
    throw new Error("defineElement: expected a definition object")
  }
  if (!def.type) {
    throw new Error("defineElement: a definition needs a `type`")
  }
  if (typeof def.render !== "function") {
    throw new Error(`defineElement(${def.type}): \`render\` must be a function`)
  }

  return {
    bindable: false,
    schema: [],
    defaults: {},
    ...def,
  }
}
