# react-whiteboard-kit

A whiteboard **engine** for React: the infinite canvas, selection, connectors, undo and touch gestures you'd otherwise spend months building, so your effort goes into whatever makes your app different.

Every object on the canvas is a **real DOM element**, not pixels on a `<canvas>`. So anything you can render in React (a rich text block, a chart, a form, a video) can be a whiteboard element, and you never write rendering or hit-testing code.

**[Live demo](https://fabianharizi.github.io/sketch-whiteboard/)** · [API reference](./docs/api.md) · [Custom element types](./docs/custom-elements.md) · [Content format](./docs/content-format.md)

> **Status: 0.x, pre-release.** Usable, tested, and typed, but the API may still change between minor versions until 1.0. See [Known limitations](#known-limitations).

## Features

- **Infinite canvas**: pan anywhere and zoom 10–800% around the cursor, with mouse, trackpad or touch.
- **Selection** of any number of elements, with group move, resize (Shift keeps proportions) and rotate (Shift snaps to 15°).
- **Connector lines** that stay attached to the shapes they join as those move, resize and rotate. Straight, curved or elbow routing, with arrowheads.
- **Built-in elements**: rectangle, oval, line, text and freehand pen.
- **Custom element types**: declare a component and a few lines of definition, and your type draws, selects, resizes, rotates, connects, undoes, copies and edits in place like a built-in.
- **Undo and redo** that treat one drag or one burst of typing as a single step.
- **Properties panel** generated from each type's schema, which your own types can extend with fields of their own.
- **Context menu** on right-click or long press, keyboard shortcuts (Ctrl or Cmd), and an accessible toolbar.
- **Touch first**: one finger pans, two fingers pinch, a long press opens the menu, and controls grow for a finger. The phone keyboard and iOS zoom quirks are handled for you.
- **Controlled or uncontrolled**, like a React `<input>`.
- **Themeable** through CSS variables. No network requests, no injected styles, no CSP exceptions.
- **TypeScript definitions** included. Works with React 18 and 19.

## Install

```bash
npm install react-whiteboard-kit
```

React 18 or 19 is a peer dependency.

## Quick start

```jsx
import { Whiteboard } from "react-whiteboard-kit";
import "react-whiteboard-kit/style.css";

export default function App() {
  return (
    <div style={{ position: "relative", height: "100dvh" }}>
      <Whiteboard onChange={(content) => console.log(content)} />
    </div>
  );
}
```

The board fills its parent, so give the parent a size. Use `100dvh` rather than `100vh`: on phones, `vh` includes the area behind the browser's address bar, which would push the toolbar off screen.

**Import the stylesheet.** The JavaScript doesn't inject any CSS, so without the import every element renders unpositioned. The board logs a console error naming the missing line if that happens.

## Controlled content

Without `content`, the board keeps its own state, starting from `defaultContent`. Pass `content` to control it. The prop is then exactly what renders, so an edit only appears if you store what `onChange` gives you:

```jsx
const [content, setContent] = useState([]);

<Whiteboard content={content} onChange={setContent} />;
```

That makes a few things trivial:

```jsx
// Read-only: never store an edit.
<Whiteboard content={content} />

// Limit the board to 50 elements: decline any edit past that.
<Whiteboard content={content} onChange={(next) => next.length <= 50 && setContent(next)} />

// Loading asynchronously: null means "controlled, nothing yet".
<Whiteboard content={loaded ?? null} onChange={setContent} />
```

A declined edit is rolled back, including its undo step. `onChange` only reports edits made on the board, never content you pass in. Passing a different document resets undo history.

`onSelectionChange(uuids)` reports the selected element ids.

## Saving and loading

Content is a plain JSON array of `{ type, uuid, properties }`. When you store it, wrap it in an envelope so a future format change has somewhere to hang a migration:

```js
localStorage.setItem("board", JSON.stringify({ version: 1, elements: content }));
```

The [content format](./docs/content-format.md) page covers the full shape, connector bindings, and what's guaranteed to stay stable.

## Custom element types

```jsx
import { Whiteboard, defineElement, boxFrame } from "react-whiteboard-kit";
import { StickyNote as StickyIcon } from "lucide-react";

const sticky = defineElement({
  type: "sticky",
  render: (el, ctx) => (
    <StickyNote
      properties={el.properties}
      editing={ctx.editing}
      frame={boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })}
    />
  ),
  geometry: "box",          // stored as two corners: move, resize and rotate for free
  bindable: true,           // lines can attach to it
  editing: { property: "text" },   // double-click to type into it
  defaults: { color: "#ffe066", text: "New note" },
  schema: ["position", "size", "rotation", { key: "color", label: "Color", type: "color" }],
  tool: { icon: StickyIcon, label: "Sticky note", shortcut: "n", create: "box" },
});

// Outside the component, so the array keeps its identity between renders.
const ELEMENT_TYPES = [sticky];

<Whiteboard elementTypes={ELEMENT_TYPES} />;
```

**[Building a custom element type](./docs/custom-elements.md)** walks through this sticky note from an empty file, including the component and its in-place editor. Every option is in the [API reference](./docs/api.md#defineelementdefinition).

## Theming

```jsx
<Whiteboard theme={{ accent: "#e11d48", surface: "#f8f8f6", grid: "#00000010", text: "#111111", handle: "#111111" }} />
```

Each key sets a `--wb-*` CSS variable on the board, so you can set the same variables from your own CSS instead. The canvas is fully themeable, light or dark. The [theme tokens](./docs/api.md#theme-tokens) are listed in the API reference.

## Fonts

The board loads no fonts. By default the text tool offers three system families (Sans, Serif, Mono) that need no network. If your page loads webfonts, tell the board about them:

```jsx
import { Whiteboard, SYSTEM_FONTS } from "react-whiteboard-kit";

// Your own HTML or CSS loads the faces; this only adds them to the picker.
const FONTS = [...SYSTEM_FONTS, "Inter", { family: "Lora", fallback: "serif" }];

<Whiteboard fonts={FONTS} />;
```

Like `elementTypes`, keep the array outside the component.

## Touch and mobile

The gesture model is Figma's: **one finger pans**, a tap selects, and dragging a selected element moves it. **Two fingers** pinch to zoom and pan, whatever tool is active. **Long press** opens the context menu, which carries delete, copy, paste, duplicate, select all, undo and redo. Double-tap edits text.

Behaviour follows the input, not the device: on a touchscreen laptop the mouse still draws a selection rectangle and a finger still pans, and a stylus draws rather than pans.

On a phone the zoom bar hides (pinching replaces it), the properties panel starts folded, and controls grow to finger size. When the keyboard opens, the edited element is panned back into view.

**iOS:** add `maximum-scale=1` to your viewport tag. Safari zooms the whole page when a small text field gets focus, and a whiteboard blocks the pinch that would undo it. The board already zooms its own canvas so editors read at 16px, but the meta tag is the backstop:

```html
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
```

## Keyboard

**Tools:** `V` select · `H` pan · `R` rectangle · `O` oval · `L` line · `T` text · `P` pen · hold `Space` to pan

**Commands:** `Delete` · `Ctrl+C` / `X` / `V` copy, cut, paste · `Ctrl+D` duplicate · `Ctrl+Z` / `Ctrl+Shift+Z` undo, redo · `Ctrl+=` / `Ctrl+-` / `Ctrl+0` zoom

Cmd works wherever Ctrl does. Shortcuts apply to the focused board only, so several boards can share a page, and they stand down while you type in a field. The board is reachable with Tab, and the toolbar is a labelled, arrow-key-navigable toolbar for screen readers.

## Known limitations

Planned, but not in 0.1:

- **No marquee selection on touch**, since one finger pans. Tap selects one element; *Select all* is in the long-press menu.
- **`elementTypes` only adds.** You can't remove or replace a built-in, so a board with only sticky notes isn't possible yet.
- **No z-order or grouping.** Elements stack in the order they were made. An unfilled shape can be pressed anywhere inside it, so one drawn on top of others covers them; draw frames first.
- **Copy and paste stay inside one board** and don't reach the system clipboard.
- **A small programmatic API.** You can't select, move the camera or zoom to fit from outside yet. `onChange` fires on every frame of a drag, with no separate end-of-drag event, so debounce if you save on change.
- **Light panels aren't available.** The canvas themes freely, but the toolbar, panel and menu are dark by design.
- **Line and pen-style custom types render their own SVG.** `boxFrame` positions box-shaped types only. See the end of the [custom element guide](./docs/custom-elements.md#things-to-know).
- **Geometry kinds are fixed** to `box`, `segment` and `path`.
- The selection rectangle tests unrotated bounds, curved and elbow lines are selected by their straight bounds, elbow routes don't avoid obstacles, and resizing a group scales text boxes but not font sizes.

## Development

```bash
npm install
npm run dev         # the demo app
npm test            # unit tests
npm run lint
npm run build       # the library, into dist/
npm run build:demo  # the demo app, into dist-demo/
```

How the engine is put together, and the rules for changing it, are in [docs/architecture.md](./docs/architecture.md).

## License

[MIT](./LICENSE)
