# API reference

Everything `react-whiteboard-kit` exports, and everything those exports accept. If it isn't on this page, it's internal and may change without notice.

```js
import { Whiteboard, defineElement, boxFrame, PREVIEW_STYLE, SYSTEM_FONTS } from "react-whiteboard-kit";
import "react-whiteboard-kit/style.css";
```

- [`<Whiteboard>`](#whiteboard)
- [`defineElement(definition)`](#defineelementdefinition)
- [`boxFrame(properties, options)`](#boxframeproperties-options)
- [`PREVIEW_STYLE`](#preview_style)
- [`SYSTEM_FONTS`](#system_fonts)
- [Built-in element types](#built-in-element-types)
- [Built-in panel fields](#built-in-panel-fields)
- [Commands and shortcuts](#commands-and-shortcuts)
- [Theme tokens](#theme-tokens)
- [TypeScript](#typescript)

---

## `<Whiteboard>`

The whiteboard. It fills its **positioned parent**, so give that parent a size:

```jsx
<div style={{ position: "relative", height: "100dvh" }}>
  <Whiteboard />
</div>
```

| Prop | Type | Default | |
|---|---|---|---|
| `defaultContent` | `Element[] \| null` | `[]` | Initial content of an **uncontrolled** board. Read once, on mount. |
| `content` | `Element[] \| null` | | Makes the board **controlled**. See below. |
| `onChange` | `(content: Element[]) => void` | | Called with the new content after every edit made on the board. |
| `onSelectionChange` | `(uuids: string[]) => void` | | Called when the selection changes. |
| `elementTypes` | `ElementDefinition[]` | `[]` | Custom element types, added to the built-ins. **Pass a stable array.** |
| `fonts` | `FontEntry[]` | `SYSTEM_FONTS` | Typefaces the text picker offers. **Pass a stable array.** |
| `theme` | `object` | | Design token overrides. See [Theme tokens](#theme-tokens). |
| `className` | `string` | | Added to the root element. |
| `style` | `CSSProperties` | | Merged onto the root element. |

### Controlled and uncontrolled

**Uncontrolled** (the default): the board owns its content. Seed it with `defaultContent` and listen with `onChange`.

**Controlled**: pass `content`, and the prop *is* what renders, like a controlled `<input>`. An edit only appears if you pass the new content back:

```jsx
const [content, setContent] = useState([]);
<Whiteboard content={content} onChange={setContent} />
```

That makes some things trivial:

- **Read-only board:** `<Whiteboard content={doc} />` with no `onChange`. Every edit is declined.
- **Veto or filter:** store only the edits you accept. `onChange={(next) => next.length <= 50 && setContent(next)}`
- **Async load:** `content={null}` means "controlled, nothing yet". Pass it before your data arrives. (`undefined` means uncontrolled.)

Details worth knowing:

- `onChange` fires for edits made **on the board** only, never for content you pass in, so storing what it gives you can't loop.
- A declined edit is rolled back completely, including its undo step.
- Passing a genuinely different document (not the one the board just emitted) resets undo history, since the old history describes a document you replaced.
- Switching between controlled and uncontrolled after mount isn't supported.
- Selection is the board's own in both modes. It's view state, not document state, and it's never saved.

### Stable arrays

`elementTypes` and `fonts` are dependencies of the board's internal registry. A new array on every render (`elementTypes={[myType]}` written inline) works, but rebuilds that registry on every render, including every frame of a drag. Hoist the array to module scope, or wrap it in `useMemo`.

### Content validation

In development, content the board didn't produce itself (on mount, and whenever a controlled board receives a replaced document) is checked for the shared structure: a registered `type`, a unique non-empty `uuid` and a `properties` object. Problems are logged to the console with the element named and the fix suggested. Nothing is repaired or dropped. The check is removed from production builds through the usual `process.env.NODE_ENV` replacement.

### Keyboard focus

The root is in the tab order and has `role="application"`, so screen readers pass keystrokes through to the board. Shortcuts only fire while that board (or something inside it) has focus, so several whiteboards can share a page.

---

## `defineElement(definition)`

Declares an element type. The five built-in types are declared with this same function. Returns the definition with defaults filled in, and throws if `type` or `render` is missing.

```js
const card = defineElement({
  type: "card",
  render: (el, ctx) => <Card {...el.properties} frame={boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })} />,
  geometry: "box",
  defaults: { title: "Untitled" },
  tool: { icon: CardIcon, label: "Card", shortcut: "c", create: "box" },
});
```

For a guided walkthrough, see [Building a custom element type](./custom-elements.md).

| Field | Required | |
|---|---|---|
| `type` | yes | Unique id, stored on every element of this type. |
| `render` | yes | `(element, ctx) => ReactNode`. Draws one element. |
| `geometry` | | `"box"` (default), `"segment"` or `"path"`. How the engine measures, moves, resizes and rotates it. |
| `defaults` | | Properties a newly drawn element starts with. |
| `schema` | | Which fields the properties panel shows, in order. |
| `tool` | | A toolbar button and drawing gesture. |
| `bindable` | | `true` lets line endpoints attach to it. Default `false`. |
| `editing` | | `{ property }`: double-click edits this property in place. |
| `preview` | | The drag ghost while drawing. |
| `connector` | | For types defined by their attachments, like a line. |

### `render(element, ctx)`

`element` is `{ type, uuid, properties }`. `ctx` is:

| | |
|---|---|
| `selected` | `boolean` |
| `editing` | The edit session if this element is being edited, else `null`: `{ uuid, onChange(value), onEnd() }`. |
| `getElement(uuid)` | Look up another element. If you use it, declare `connector` (below), or the element won't re-render when the one it reads changes. |

Each element's `render` runs inside a component of its own, memoised per element, so dragging one element doesn't re-render the rest. Hooks work, but **prefer returning a component and using hooks inside it**: lint rules can't tell that a function called `render` is a component.

The root node you render must carry `data-uuid={element.uuid}`. That's how the board finds which element was clicked. For box-shaped types, `boxFrame` sets it for you.

### `geometry`

| Kind | Stored as | Used by |
|---|---|---|
| `"box"` | Two corners: `startX`, `startY`, `endX`, `endY`, plus optional `rotation` (degrees) | rectangle, oval, text |
| `"segment"` | Two endpoints: `startX`, `startY`, `endX`, `endY` (direction matters) | line |
| `"path"` | `points`: an array of `{ x, y }` | pen |

All coordinates are world units. Naming a kind that doesn't exist throws when the board builds its registry. The set of kinds is closed in 0.1.

### `tool`

| | |
|---|---|
| `icon` | A component, rendered at the button's size. Any icon component works. |
| `label` | Toolbar name and tooltip. Defaults to the capitalised `type`. |
| `shortcut` | E.g. `"c"`, `"shift+k"`, `"mod+k"` (`mod` is Ctrl or Cmd). |
| `create` | The drawing gesture. It determines which properties a drawn element gets: |

| `create` | Writes | Wants |
|---|---|---|
| `"box"` | `startX`, `startY`, `endX`, `endY`. A click without dragging makes a 100×100 box. | `geometry: "box"` |
| `"text"` | The same corners. A click makes a wide 200×50 box. | `geometry: "box"` |
| `"line"` | The corners plus `startBinding` and `endBinding` (each `{ uuid, side }` or `null`). | `geometry: "segment"` and a `connector` |
| `"pen"` | `points`. A tap without a stroke draws nothing. | `geometry: "path"` |

The drawn element gets your `defaults` with the gesture's properties on top. After drawing, the board returns to the select tool.

### `schema`

An array of fields. Each entry is either the **name** of a [built-in field](#built-in-panel-fields) or an **inline field**:

```js
schema: [
  "position", "size", "rotation",
  { key: "color", label: "Color", type: "color" },
  { key: "priority", label: "Priority", type: "select", options: ["low", "high"] },
]
```

| Inline field | |
|---|---|
| `key` | The property it reads and writes. |
| `label` | Shown beside the control. |
| `type` | `"number"`, `"range"`, `"color"`, `"select"`, `"icons"`, `"iconSelect"` or `"textarea"`. |
| `default` | Shown when the element has no value for `key` (falls back to `defaults[key]`). |
| `min`, `max`, `step` | For `"number"` and `"range"`. |
| `nullable` | For `"color"`: adds a switch to turn the colour off (stores `null`). |
| `options` | For the choice types: strings, or `{ value, title?, icon? }`. May be a function of `{ fonts }`. |

Edits made in the panel go through undo history like any other edit.

### `editing`

```js
editing: { property: "text" }
```

Declares the type editable in place. Double-clicking (or double-tapping) an element of this type opens an edit session; the first click selects it. Your `render` receives it as `ctx.editing`; draw an editor, call `ctx.editing.onChange(value)` as the user types, and `ctx.editing.onEnd()` when they're done. The engine writes each value to `properties[property]`.

Focus your editor in an effect keyed on a **boolean** (`!!ctx.editing`), not on the session object: the session is a new object on every render, so keying on it re-runs the effect after every keystroke.

### `preview`

What's drawn while the user drags out a new element.

- **Omitted:** the ghost is the element itself, rendered from `defaults`. Usually what you want.
- **An object:** property overrides merged over `defaults`, drawn by your own `render`. Spread [`PREVIEW_STYLE`](#preview_style) to match the built-in dashed look.
- **A function** `(element, ctx) => ReactNode`, when the ghost should look different from the element (the built-in text type draws an empty dashed box).

### `connector`

For a type whose geometry depends on other elements, like a line attached to two shapes. Four functions; see the built-in line's source for a complete implementation.

| | |
|---|---|
| `refs(properties)` | The elements it's attached to, as `[{ key, uuid }]`. |
| `resolve(properties, getElement, geometryOf)` | Properties to overlay for rendering, computed from the attached elements. |
| `bake(properties, getElement, geometryOf)` | Properties that freeze its current resolved shape, used just before an attached element is deleted. |
| `rebind(properties, next)` | Properties with each attached uuid replaced by `next(uuid)` (`null` detaches). Used by copy and paste. |

Declaring `connector` is also what tells the engine to re-render the element when what it's attached to changes.

---

## `boxFrame(properties, options)`

Positioning for a **box-shaped** type. Spread the result onto your root node and read the CSS variables it sets:

```jsx
render: (el, ctx) => (
  <div className="card" {...boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })}>
    {el.properties.title}
  </div>
)
```

```css
.card {
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: var(--width);
  height: var(--height);
  rotate: var(--rotation);
}
```

Returns `{ style, "data-uuid", "data-selected" }`. `style` holds `--x`, `--y`, `--width`, `--height` (all `px`) and `--rotation` (`deg`), computed from the two stored corners whichever way round they are.

**The uuid comes from the element, not from `ctx`** (which doesn't have one). Without it, the element renders but can't be clicked.

To override part of the style, merge: `style={{ ...frame.style, "--width": "min-content" }}`.

Not for `"segment"` or `"path"` types: their rendered size depends on stroke width, curves and arrowheads, so they position their own `<svg>`.

---

## `PREVIEW_STYLE`

```js
{ strokeColor: "#0088aaaa", strokeWidth: 2, strokeStyle: "dashed" }
```

The built-in drag-ghost look, for spreading into an object-form `preview`: `preview: { ...PREVIEW_STYLE }`.

---

## `SYSTEM_FONTS`

```js
[
  { family: "Sans",  stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { family: "Serif", stack: 'Georgia, "Times New Roman", Times, serif' },
  { family: "Mono",  stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
]
```

The default `fonts`. System stacks, so nothing is downloaded. To add your own, extend it:

```jsx
const FONTS = [...SYSTEM_FONTS, "Inter", { family: "Lora", fallback: "serif" }];
<Whiteboard fonts={FONTS} />
```

A `fonts` entry is a family name (falls back to sans-serif), `{ family, fallback }`, or `{ family, stack }` with a full CSS stack.

**The engine never loads a font.** Declaring one only adds it to the picker. Loading it (a `<link>`, `@font-face`, a font package) is up to you. An element saved with a family you no longer declare still renders in that family if it's available, and isn't rewritten.

---

## Built-in element types

Always registered. `elementTypes` adds to them; it can't remove or replace them in 0.1.

| `type` | Tool | Geometry | Properties (with defaults) |
|---|---|---|---|
| `rectangle` | Rectangle `R` | box | corners, `fill: "transparent"`, `strokeColor: "#ffffff"`, `strokeWidth: 2`, `strokeStyle: "solid"`, `borderRadius: 0`, `opacity: 1`, `rotation: 0` |
| `oval` | Oval `O` | box | corners, `fill`, `strokeColor`, `strokeWidth`, `strokeStyle`, `opacity`, `rotation` (as rectangle) |
| `text` | Text `T` | box | corners, `content`, `fontFamily: "Sans"`, `fontSize: 16`, `fontWeight: "400"`, `fontStyle: "normal"`, `horizontal: "left"`, `vertical: "top"`, `rotation: 0`, optional `color` |
| `line` | Line `L` | segment | endpoints, `startBinding`, `endBinding`, `routing: "straight"`, `strokeColor: "#ffffff"`, `strokeWidth: 2`, `strokeStyle: "solid"`, `headStart: "none"`, `headEnd: "arrow"` |
| `path` | Pen `P` | path | `points`, `strokeColor: "#ffffff"`, `strokeWidth: 2`, `strokeStyle: "solid"`, `opacity: 1` |

Value sets: `strokeStyle` is `"solid" | "dashed" | "dotted"`. `routing` is `"straight" | "curved" | "elbow"`. `headStart` / `headEnd` are `"none" | "arrow"`. `horizontal` is `"left" | "center" | "right"`, `vertical` is `"top" | "middle" | "bottom"`. `fill` and `strokeColor` may be `null` (off).

Rectangles, ovals and text are `bindable`. A text element with no `color` follows the theme's `text` token. `text` is editable in place (`content`).

There are also two tools that aren't element types: **Select** `V` and **Move** `H` (drag to pan).

---

## Built-in panel fields

Names you can use in a `schema`:

| Name | Edits |
|---|---|
| `position` | X and Y of the element's top-left (any geometry). |
| `size` | Width and height (any geometry). |
| `start`, `end` | A segment's two endpoints. |
| `rotation` | `rotation`, in degrees. |
| `color` | `color` (text colour). |
| `fill` | `fill`, can be switched off. |
| `strokeColor` | `strokeColor`, can be switched off. |
| `strokeWidth` | `strokeWidth`, 0 to 50. |
| `strokeStyle` | `strokeStyle`. |
| `borderRadius` | `borderRadius`, 0 to 500. |
| `opacity` | `opacity`, 0 to 1. |
| `fontFamily` | `fontFamily`, from the board's `fonts`. |
| `fontSize` | `fontSize`, 1 to 400. |
| `fontWeight` | `fontWeight`. |
| `fontStyle` | `fontStyle` (normal or italic). |
| `horizontal`, `vertical` | Text alignment. |
| `align` | `horizontal` and `vertical` together on one row. |
| `routing` | `routing`. |
| `headStart`, `headEnd` | Arrowheads. |
| `content` | `content`, as a multi-line text box. |

---

## Commands and shortcuts

`mod` is Ctrl **or** Cmd on every platform; both always work. Shortcuts are ignored while typing in a text field.

| Command | Shortcut | Also in |
|---|---|---|
| Undo | `mod+Z` | context menu |
| Redo | `mod+Shift+Z`, `mod+Y` | context menu |
| Delete | `Delete`, `Backspace` | context menu |
| Copy | `mod+C` | context menu |
| Cut | `mod+X` | context menu |
| Paste | `mod+V` | context menu |
| Duplicate | `mod+D` | context menu |
| Select all | `mod+A` | context menu |
| Zoom in / out | `mod+=` / `mod+-` | zoom bar, context menu |
| Zoom to 100% | `mod+0` | zoom bar, context menu |
| Pan while held | `Space` | |

Tool shortcuts are single keys (see the table above). Undo and redo wait while a drag is in progress.

The context menu opens with a right-click, or a half-second long press on touch. Its contents depend on what was pressed: empty canvas, one element, or a multi-selection. Some entries (ordering, grouping, paste here) are visible but disabled in 0.1.

Copy and paste work within one board; they don't use the system clipboard yet.

---

## Theme tokens

Pass `theme={{ accent: "#e11d48" }}`, or set the CSS variables yourself on the board's root (through `className`/`style`, or any selector that reaches it). Each `theme` key sets `--wb-<key>`; a key already spelled `--wb-…` is used as-is.

| Key | Default | Controls |
|---|---|---|
| `accent` | `#6c6cff` | Selection outline, active tool, focus rings |
| `accent-soft` | 25% `accent` | Active tool background, the origin crosshair |
| `surface` | `#001010` | Canvas background |
| `grid` | `#ffffff07` | Grid lines |
| `text` | `#ffffff` | Text elements with no colour of their own |
| `handle` | `#ffffff` | Resize, endpoint and rotate handles |
| `bind` | `#22cc88` | The marker where a line endpoint will attach |
| `panel-bg` | `#ffffff22` | Toolbar, panel and zoom bar background |
| `panel-fg` | `#e8e8e8` | Panel text |
| `font` | system UI stack | The panels' typeface |

Everything drawn on the canvas follows these tokens, so a light `surface` works. The panels themselves are designed dark and don't fully re-theme in 0.1.

---

## TypeScript

Type definitions ship with the package. The main ones:

```ts
import type {
  WhiteboardProps, WhiteboardElement, WhiteboardContent,
  ElementDefinition, AnyElementDefinition, RenderContext, EditSession,
  FieldDefinition, ToolDefinition, CreateGesture, ConnectorFacet,
  FontEntry, WhiteboardTheme, Binding, BoxFrame,
} from "react-whiteboard-kit";
```

Type a definition by its properties:

```ts
type CardProps = { startX: number; startY: number; endX: number; endY: number; title: string };

const card = defineElement<CardProps>({ /* ... */ });

// A list of differently-typed definitions:
const TYPES: AnyElementDefinition[] = [card, otherType];
```

`editing.property` is checked against your properties, so a typo is a compile error.
