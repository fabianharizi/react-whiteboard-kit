# react-whiteboard-kit

A whiteboard **engine** for React — the canvas machinery you'd otherwise spend months rebuilding, so you can put your effort into whatever makes your app different.

Infinite pannable/zoomable canvas, multi-select with group transforms, connector lines that stay glued to the shapes they join, a properties panel, undo/redo that groups a drag into one step, and a command registry that keyboard shortcuts, buttons and menus all bind to. Written from scratch in React — no canvas library underneath.

> **Status: pre-alpha, packaged but not yet published.** It builds as an npm package (ESM and CommonJS, a separate stylesheet, TypeScript definitions) and mounts as a `<Whiteboard>` component, controlled or uncontrolled, with custom element types. It isn't on npm yet, and nothing here is API-stable. See [Roadmap](#roadmap).

---

## The core idea

Most canvas apps render to `<canvas>` or SVG: excellent for drawing, but everything on the surface is a picture. This canvas is built from **native DOM elements** in a transformed "world" div — every object is a real node with its own markup and styles, and the browser does all the coordinate mapping and hit-testing for you.

That has a practical payoff: any element type you can render as a DOM node — a rich text block, a chart, a form, a video — is a canvas element, with no bespoke rendering or hit-testing code.

## What's built

- **Camera viewport** — pan anywhere, zoom 10%–800% anchored at the cursor. Wheel pans, Shift+wheel pans horizontally, Ctrl/⌘+wheel (or trackpad pinch) zooms. On a touchscreen, one finger pans and two fingers pinch. The grid and origin crosshair stay 1px-crisp at any zoom.
- **Selection** — click or marquee, any number of elements. One selection box for any count, with move, proportional resize (Shift locks aspect) and rotation (Shift snaps to 15°).
- **Connector lines** — an endpoint binds to a shape's edge and stays glued through move, resize and rotate. Straight, curved or elbow routing with arrowheads. Bindings resolve at read time, so moving a shape re-routes its lines with no write cascade.
- **Undo / redo** — whole-snapshot history where writes coalesce by *which elements × which properties*, so one drag or one burst of typing is a single `Ctrl+Z`. Undo and redo stand down while a pointer gesture is in flight, so a drag can never be undone out from under itself.
- **Command registry** — every verb declared once as `{ id, label, shortcut, enabled, run }`. Shortcuts, the zoom bar and the context menu all bind to the same declaration; no surface contains behavior.
- **Context menu** — right-click, or a long press with a finger, with different menus for empty canvas, a single element (keyed by element type) and a multi-selection. Nested submenus, viewport-edge flipping, keyboard navigation.
- **Properties panel** — schema-driven live editing of the selected element's geometry and style, including a font picker and connector routing controls.
- **Element types** — rectangle, oval, line, text, and freehand ink. Three geometry kinds behind them (corner-box, directed segment, point list), each owning its own bounds/translate/resize/rotate, so a new kind is a new file rather than an edit to every transform.
- **Custom element types** — a type is a `defineElement({...})` definition: its component, geometry kind, property schema, create-defaults, toolbar tool and drag ghost. Register it through the `elementTypes` prop and it draws, selects, resizes, rotates, binds and previews like a built-in. All four drawing gestures (box, text, line, freehand) serve any type that asks for one, and connectors can bind to a type of any geometry kind. The sticky note in the demo is one, added with no engine edits.
- **Element rendering is memoised per element.** Dragging one shape re-renders that shape and any connector attached to it, not the whole document; panning and zooming don't touch the element layer at all.
- **Themeable canvas** — `accent`, `surface`, `grid`, `text`, `handle` and more as `--wb-*` CSS tokens, set through a `theme` prop or your own CSS. Text elements carry their own optional colour and otherwise follow the theme, so a light board stays readable.
- **Content you pass in is checked in development.** A duplicate uuid, an unregistered type or a missing `properties` is reported with the element named and the fix suggested, instead of failing somewhere deep in rendering. The check runs on mount and on content arriving from outside, never during an edit, and it drops out of production builds.
- **Freehand pen** — samples coalesced pointer events for sub-frame resolution and renders quadratics through point midpoints, so strokes stay smooth at speed instead of faceting.
- **Edit in place** — double-click a text element to type into it, and any custom type can opt in the same way by declaring which of its properties an edit writes. The sticky note in the demo does exactly that.

## Keyboard shortcuts

**Tools** — `V` select · `H` move · `R` rectangle · `O` oval · `L` line · `T` text · `P` pen · hold `Space` to pan momentarily, releasing returns to the previous tool

**Commands** — `Delete`/`Backspace` delete · `Ctrl+C` copy · `Ctrl+X` cut · `Ctrl+V` paste · `Ctrl+D` duplicate · `Ctrl+Z` / `Ctrl+Shift+Z` undo / redo · `Ctrl+=` / `Ctrl+-` / `Ctrl+0` zoom in / out / reset

**Cmd works wherever Ctrl does**, so these are native on a Mac; the engine accepts either rather than guessing your platform. On touch, see [Touch and mobile](#touch-and-mobile) — one finger pans and a tap selects.

---

## Architecture

React 19 + Vite. No state library, no router, CSS Modules. The guiding rule: **UI components are thin; all real behavior lives in custom hooks.**

- **`useCamera`** — owns `{ x, y, zoom }`. The Board is a clipping viewport div containing a world div with `transform: translate(pan) scale(zoom)`. Elements are stored in world coordinates and render untouched. `toWorld(screenX, screenY)` is the single conversion; drag deltas divide by zoom.
- **`usePointer`** — the event bridge: Pointer Events with capture, drag slop, and gesture ownership, so callbacks only fire for gestures that began on their own element.
- **Pointer session** — one per `<Whiteboard>`, shared by every `usePointer` on that canvas. It pairs the two clicks of a double-click (which land on different nodes once the selection box mounts over the element) and counts in-flight gestures, which is what lets undo stand down mid-drag. Two whiteboards on a page never see each other's clicks or gestures.
- **`useContent`** — elements plus selection, behind one internal writer with a live ref mirror so several writes in a tick each see the previous one's result. The undo stack (`methods/history.js`) and the state transitions (`methods/contentState.js`) are pure modules under unit test; the hook is what's left — React state, the mirror, and `onChange`. All operations are **plural-only** — a single element is a one-element array. Selection is a uuid list and the only source of truth; elements carry no `selected` flag, which is why a history snapshot can just be content.
- **`useCommands`** — the command registry above.
- **Tools** are hooks composing `usePointer`, all mounted unconditionally and gated by an `active` boolean.
- **`elements/`** — the element-type registry. Each type is a `defineElement({ type, render, geometry, schema, defaults, bindable, tool, preview, connector })` module, and the built-ins register through the same call a consumer will. Rendering, the property schema, geometry, connector behavior, the toolbar, tool activation and create-defaults all dispatch through it — no engine code switches on element type. A box-shaped type positions by spreading the engine-computed `boxFrame` (it never touches coordinates or the `data-uuid` hit-testing hook); lines and ink self-position, since their box is the rendered route. Adding a type is adding a definition. A definition's optional `preview` facet is its drag ghost — an object of property overrides drawn by the type's own `render`, or a function when the ghost isn't the element; omit it and the ghost *is* the element, rendered from its defaults.
- **`createRegistry` + `RegistryContext`** — the registry is a value, not a global: `createRegistry(definitions)` bundles every type-aware operation onto one object, and each `<Whiteboard>` builds its own from the built-ins plus the consumer's `elementTypes`. Child components read it via `useRegistry()`; the hooks and pure helpers that can't read context take it as an argument. Two whiteboards on a page can carry different type sets without leaking into each other.

## Install

```bash
npm install react-whiteboard-kit
```

React 18 or 19 is a peer dependency. Import the stylesheet once, anywhere in your app; the JavaScript doesn't inject styles, so without it every element renders unpositioned (the engine logs the missing line to the console in that case).

TypeScript definitions ship with the package. A typed element type is `defineElement<MyProps>({ ... })`, and a list of them is `AnyElementDefinition[]`.

## Usage

```jsx
import { Whiteboard, defineElement, boxFrame } from "react-whiteboard-kit";
import "react-whiteboard-kit/style.css";  // required — the JS does not inject styles

// A custom element type — a plain component plus a definition, no engine edits.
// `boxFrame` gives a box-shaped element its position, size, rotation and the
// hit-testing hook; the component just spreads it onto its root node.
const sticky = defineElement({
  type: "sticky",
  render: (el, ctx) => (
    <StickyNote properties={el.properties} frame={boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })} />
  ),
  geometry: "box",                        // reuse the built-in kind: move/resize/rotate for free
  bindable: true,                         // connector lines may attach to it
  defaults: { color: "#ffe066", text: "New note" },
  schema: [
    "position", "size", "rotation",       // built-in panel fields by name
    { key: "color", label: "Color", type: "color" },     // inline fields the panel never shipped with
    { key: "text", label: "Note", type: "textarea" },
  ],
  tool: { icon: StickyIcon, shortcut: "n", create: "box" },
  // No `preview`: the drag ghost is the note itself, rendered from `defaults`.
});

// Hoisted, not inline: `elementTypes` is a dependency of the instance registry,
// so a new array each render would rebuild it every frame. A module constant or
// useMemo — the same rule as any React dependency.
const ELEMENT_TYPES = [sticky];

function App() {
  return (
    // Fills its positioned parent. Uncontrolled: it owns content; onChange reports out.
    // (For controlled use, pass `content` instead of `defaultContent` and feed it back.)
    // 100dvh, not 100vh: on a phone, vh includes the area behind the browser's
    // address bar, which would put the toolbar out of reach.
    <div style={{ width: "100vw", height: "100dvh" }}>
      <Whiteboard
        defaultContent={[]}
        elementTypes={ELEMENT_TYPES}
        onChange={(content) => console.log(content.length, "elements")}
        onSelectionChange={(uuids) => console.log(uuids.length, "selected")}
        theme={{ accent: "#e11d48", surface: "#0b0b12" }}   // re-brand via CSS tokens
      />
    </div>
  );
}
```

Uncontrolled by default (`defaultContent` + `onChange`). Pass `content` for **controlled** use, which works the way a controlled `<input>` does: the prop is what renders, so the canvas only moves when you feed an edit back through `onChange`. Loading a document asynchronously? `content={null}` is controlled with an empty canvas, so you can pass it before the data lands; `undefined` means uncontrolled. Ignoring an edit, filtering it, or dropping it entirely — a read-only board — all work by simply not storing it. `onChange` fires on internal edits only, so content you pass in never echoes back out; replacing content from outside resets undo history, since the stack describes a document you discarded. Switching between controlled and uncontrolled mid-life isn't supported.

```jsx
const [content, setContent] = useState([]);

// Reject anything that would exceed a budget — the canvas simply won't move.
<Whiteboard content={content} onChange={(next) => next.length <= 50 && setContent(next)} />
```

**Fonts: the engine loads none.** It ships with system families that need no network, so it never makes a request a host didn't ask for. If you have loaded webfonts yourself, declare them so the text picker offers them:

```jsx
import { Whiteboard, SYSTEM_FONTS } from "react-whiteboard-kit";

// Your HTML or CSS puts the faces on the page; this only says they exist.
const FONTS = [...SYSTEM_FONTS, "Inter", { family: "Lora", fallback: "serif" }];

<Whiteboard fonts={FONTS} />
```

An element naming a family you no longer declare still renders as itself rather than being rewritten, because saved content outlives a font list. The panel and toolbar face is `--wb-font`, overridable through `theme`.

**Styles ship as a separate stylesheet**, imported once anywhere in your app. Nothing is injected at runtime, so you control when it loads and your own rules can override it afterwards — and it needs no `unsafe-inline` in your CSP. Forget the import and the canvas renders unpositioned; it will tell you so in the console.

`theme` overrides `--wb-*` design tokens (`accent`, `surface`, `grid`, `panel-bg`, `panel-fg`) that cascade to the panels and canvas — or set the same variables via `style`/CSS. Keyboard shortcuts are scoped to the focused instance, so several whiteboards coexist on one page. The canvas is reachable with Tab (with a focus ring for keyboard focus only), and the toolbar and zoom controls carry accessible names, the active tool's pressed state and their shortcuts; arrow keys move along the toolbar.

## Saving and loading

`content` is a plain array, and that is deliberately all the runtime API asks of you. For **storage**, wrap it — the engine doesn't read the wrapper, but you will be glad of it the first time the format changes:

```jsx
// Save
localStorage.setItem("board", JSON.stringify({ version: 1, elements: content }));

// Load, with somewhere to hang a migration later
const doc = JSON.parse(localStorage.getItem("board") ?? '{"version":1,"elements":[]}');
setContent(doc.version === 1 ? doc.elements : migrate(doc));
```

An element is `{ type, uuid, properties }`. `type` names a registered element type, `uuid` is any unique string (the engine treats it as opaque), and `properties` is that type's own data — two corners for box-shaped types, endpoints and bindings for a connector, a point list for ink. Nothing else is stored: selection is view state, and `selected` is derived at render rather than saved.

## Running locally

```bash
npm install
npm run dev         # the demo app, on a vite dev server
npm run build       # the library: dist/ (what gets published)
npm run build:demo  # the demo app: dist-demo/
npm run preview     # serve the demo build
npm run lint        # eslint
npm test            # vitest
```

---

## Roadmap

Toward an engine other people can build on:

- [x] Canvas foundation — camera, DOM elements, multi-select, resize/rotate, properties panel
- [x] Connector lines with edge binding
- [x] Command registry, shortcuts, context menu
- [x] Pluggable geometry kinds + freehand pen, with a unit-test suite over the geometry
- [x] **Element-type registry** — every type is a `defineElement({...})` module in `src/elements`, registered through the same call a consumer will use, so the built-ins dogfood the extension API. Rendering, the property schema (including inline, element-supplied fields), geometry, connector bindability and behavior, the toolbar, tool activation and create-defaults all dispatch through the definitions. What still checks `type` is UI-specific, not behavior dispatch: the lone-connector endpoint chrome and text edit-activation (both selection/interaction concerns). The `sticky` note is a worked example of a custom type — component, definition, toolbar tool and all — added with no engine edits.
- [x] **`<Whiteboard>` API** — a `<Whiteboard defaultContent content onChange elements theme>` component. Uncontrolled (`defaultContent`) or fully controlled (`content` is what renders, so an edit only lands if you feed it back — see Usage), with an `onChange` readout; custom element types through `elementTypes` (dogfooded by the `sticky` example, registered this way, not built in); re-branding through `theme` / `--wb-*` CSS tokens. Each instance owns an isolated registry via `createRegistry` + `RegistryContext`.
- [x] **Embeddability** — styles are scoped inside `Whiteboard.module.css` (no global `*`/`body` rules); the root fills its positioned parent rather than the viewport; keyboard shortcuts and the pointer session are per instance, so several whiteboards coexist on one page without sharing key handling or clicks; and pointer input is converted through the board's own rect, so it mounts anywhere — under a header, beside a sidebar, inside a scrolled container. The offset case is covered by tests that assert every pointer conversion against a board that isn't at the page's top-left.
- [x] **Controlled mode** — `content` is what renders, exactly like a controlled `<input>`, so vetoing, filtering and read-only boards work by doing nothing; a declined edit rolls back its undo step too.
- [x] **Embedding hardening** — board-relative pointer input, `touch-action` so touch gestures belong to the canvas, Ctrl *or* Cmd on every shortcut, shortcuts that stand down for a focused control, memoised per-element rendering, and a definition's `render` safe to call hooks in.
- [x] **Before 0.1** — dev-mode content validation, a colour property on text plus a themeable canvas, and human labels for tools.
- [x] **Packaging** — Vite library mode (ESM + CommonJS), an exports map with `style.css`, React 18/19 as a peer dependency, hand-written TypeScript definitions, MIT license. Verified by installing the packed tarball into fresh React 18 and React 19 apps.
- [ ] Publish 0.1.0
- [ ] Z-order operations and grouping
- [ ] Persistence and a serialization format
- [ ] Port the source to TypeScript (the published types are hand-written today)

## Touch and mobile

The gesture model is Figma's: **one finger pans**, a tap selects, and dragging a selected element moves it. Double-tap an element to edit its text, including custom types that opt in. Which gesture a drag performs is decided by the *input*, not the device, so a desktop with a touchscreen still draws a marquee with its mouse, and a **stylus draws rather than pans** — a pen is a drawing instrument.

**Two fingers move the camera**, whatever tool is active: pinch to zoom, drag to pan, with the canvas staying under your fingers. If one finger had already started something when the second landed, such as a drawing, a marquee or a drag, that gesture is cancelled and anything it moved goes back. A pinch that ends one finger at a time keeps panning with the last finger until it lifts. On a phone the zoom bar is hidden, since pinching does its job, and a pinch that starts on the toolbar or panel zooms nothing rather than the page.

**Editing text with a finger zooms the canvas, not the page.** iOS zooms the whole page when a text field takes focus with its text drawn under 16 pixels, and the board then blocks the pinch that would undo it. So when a finger opens an editor, the canvas first zooms in until the text reads 16 pixels on screen. As a backstop, hosts targeting iOS should add `maximum-scale=1` to their viewport tag, which stops the automatic focus zoom (iOS still lets users pinch the page itself):

```html
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
```

**The on-screen keyboard is accounted for.** When it opens over the element being edited, the canvas pans just enough to bring the element back into the part of the screen the keyboard leaves. The context menu fits itself into that part too.

**Controls grow for a finger.** Where the primary pointer is coarse, the selection handles, endpoint and rotate grips, toolbar and zoom bar all take finger-sized hit areas, the bind radius a line endpoint snaps within widens, and the properties panel's inputs rise to 16 pixels so focusing one doesn't make Safari zoom the page. A mouse keeps the smaller chrome.

**Long-press for the menu.** Holding a finger still for half a second opens the context menu, the same one a right-click opens, so delete, copy, cut, paste, duplicate, select all, undo and redo all work without a keyboard. Hover highlights only apply where something can actually hover, so a tapped button doesn't stay lit.

Still missing:

- **No marquee multi-select on touch**, since one finger pans. Tap selects one element; *Select all* in the long-press menu selects everything.

## Known limitations

Things a consumer will hit today, most consequential first. The first group is what the *Embedding hardening* roadmap item covers.

- **Self-positioning types have no render helper.** `boxFrame` positions a box-shaped type, but one using the `line` or `pen` gesture must render its own `<svg>` from endpoints or a point list: bounding box, relative path data, the `data-uuid` hook and the `pointer-events` handling are all yours. Supported, but you write the path maths.
- **The panels are dark by design.** The canvas is fully themeable, so a light `surface` works and text, selection handles and the bind marker all follow their tokens. The side panel, toolbar and context menu keep around twenty hardcoded shades and declare `color-scheme: dark`, so light chrome isn't available yet.
- **The programmatic API is one callback.** `onSelectionChange` reports the selection; there is no way to select, move the camera or zoom-to-fit from outside yet. `onChange` fires on every pointermove of a drag with no end-of-gesture signal.
- **Copy and paste are internal** to one instance — nothing reaches the system clipboard.
- **`elementTypes` only adds.** There is no way to remove or replace a built-in, so a constrained board — sticky notes only, or no freehand pen — can't be built yet.
- **Geometry kinds are a closed set.** A custom type reuses `box`, `segment` or `path`; registering a new kind isn't possible, and naming one that doesn't exist throws at registry-build time.
- **An unfilled shape is pressable across its whole area**, by design: a frame or box is selected by clicking inside it, not by hunting for its outline. The cost is that one drawn *over* other elements covers them until z-order operations exist; for now, draw the frame first.
- The marquee ignores rotation — it tests unrotated bounding boxes, so a rotated element's visual overhang doesn't register hits. Click-selection is exact.
- Line chrome and marquee hit-testing are routing-unaware: a curve's belly or an elbow's stubs fall outside the selection box.
- Elbow routes have no obstacle avoidance.
- Group resize scales a text element's box, not its font size.
- No persistence — reloading clears the canvas.
- Tests cover the pure modules — geometry, the element registry, history and content transitions — plus `Preview` and `Properties` through static rendering. The React wiring itself (hooks, pointer gestures, camera) is hand-verified.
