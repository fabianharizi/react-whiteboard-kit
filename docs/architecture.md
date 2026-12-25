# Architecture

For contributors: how the engine is put together, and the rules that keep it that way. If you only want to use the package, you need the [README](../README.md) and the [API reference](./api.md), not this.

## Ground rules

- **React, Vite, CSS Modules. No state library, no router, no canvas library.** No runtime dependencies beyond React and `lucide-react` (icons).
- **Components are thin; behaviour lives in hooks** (`src/utils/hooks`, `src/utils/tools`). Anything that can be a pure function is one, in `src/utils/methods` or `src/utils/geometry`, with unit tests.
- **No engine behaviour switches on element type.** Geometry, rendering, connectors, tools, the panel schema, the toolbar and bindability all dispatch through element definitions. If a built-in can't be expressed as a definition, the definition API is what's wrong.
- **Branch on input type, never on device.** `pointerType` at runtime; `pointer: coarse` / `hover: hover` in CSS. A laptop with a touchscreen, a stylus and a tablet with a trackpad must each get the right behaviour, and a user-agent or width check gets all three wrong.
- **Comments explain why**, not what.

## The rendering model

The board is a clipping viewport `div` containing a "world" `div` with `transform: translate(pan) scale(zoom)`. Elements are real DOM nodes in the world div, positioned in world coordinates, so the browser does the coordinate mapping and hit-testing. A pointer event's target, read through its nearest `data-uuid`, is the element under the pointer.

Three coordinate spaces, named in `methods/camera.js`, which is the only place that converts between them:

- **client**: what pointer events report (relative to the viewport, affected by scroll);
- **board**: relative to the board element, the space the camera's pan lives in;
- **world**: where elements are stored.

The board's position is read from `getBoundingClientRect()` on every conversion, so the board can sit anywhere on a page.

## Source layout

```
src/
  index.js            the public entry: everything a consumer may import
  Whiteboard.jsx      the component: state wiring, registry, providers, layout
  elements/           element-type definitions and the registry
  components/         thin presentational components
  utils/hooks/        stateful behaviour (camera, content, pointer, commands…)
  utils/tools/        one hook per drawing or navigation tool
  utils/geometry/     the three geometry kinds and their maths
  utils/methods/      pure logic: history, content transitions, hit-testing,
                      camera maths, gestures, shortcuts, validation
  utils/menus/        context menu definitions
  App.jsx, main.jsx   the demo host (not part of the package)
```

Everything not exported from `src/index.js` is internal and may change in any release.

## Element types and the registry

Every type, built-in or not, is a `defineElement({...})` module, and the built-ins register through the same call a consumer uses.

- `createRegistry(definitions)` bundles every type-aware operation onto one object: lookups, the geometry dispatch (`geometryOf`, `boundsOf`, `cornersOf`), connector operations (`resolveElement`, `bakeOnDelete`, `snapshotConnector`, `remapConnector`), `editPropertyOf` and the toolset. It throws when it's built if a definition names a geometry kind that doesn't exist.
- **The registry is a value, not a global.** Each `<Whiteboard>` builds its own from the built-ins plus `elementTypes`, provides it through `RegistryContext`, and passes it as an argument to hooks and pure helpers that can't read context. Two boards on a page can carry different type sets.
- A box-shaped type positions itself by spreading `boxFrame`, which turns two stored corners into CSS variables and `data-uuid`. Lines and ink position themselves, because their box depends on the rendered route (arrowheads, curves, stroke width).
- **What still checks `type`:** only the endpoint handles for a lone selected line in `SelectionBox.jsx`.

## Geometry kinds

`box`, `segment` and `path` (`src/utils/geometry/`). Each kind owns bounds, centre, translate, rotate and map-into-box for its property shape, so group transforms, the selection box and the panel's position and size fields work for any type without knowing what it is. A new kind is a new file plus an entry in `KINDS` in `createRegistry.js`. That table is closed to consumers for now.

## The content layer

`components/Elements` renders one memoised `ElementHost` per element, keyed by uuid, which calls the definition's `render` inside a component of its own (so a `render` can use hooks).

The comparator, `sameElement.js`, is the interesting part. It deliberately **doesn't** compare `getElement` for ordinary types: `getElement` changes identity whenever any content changes, so comparing it would re-render everything on every edit. A **connector** does compare it, because its geometry comes from the elements it joins. The layer itself is memoised too, so panning and zooming don't walk the list.

## Content, selection and history

- `useContent` holds the elements and selection behind one writer, with a live ref mirror so several writes in one tick each see the previous one's result. It's thin: the undo stack is `methods/history.js` and the state transitions are `methods/contentState.js`, both pure and tested.
- **All content operations take arrays.** A single element is a one-element array; there are no singular variants.
- **Selection is a list of uuids and the only source of truth.** Elements carry no `selected` flag, which is why a history snapshot is just content.
- **Undo is whole-snapshot with coalescing** by *which elements × which properties*, so a drag or a burst of typing is one step.
- **Controlled mode is truly controlled.** The `content` prop is the state, with nothing copied locally. `apply` runs the mirror optimistically so batched writes chain, and a reconciliation effect pulls it back to the prop after each render. `classifyIncoming` labels each incoming prop `accepted`, `replaced` or `declined`. Only `replaced` resets history, and `declined` rolls history back as well as content.

## Pointer input

- **`usePointer`** is the event bridge: Pointer Events with capture, a drag threshold, and gesture ownership, so a component only hears about gestures that began on it. The pointer type travels on the snapshot it hands to tools, because `click` events don't reliably carry it.
- **The pointer session** (`createPointerSession` in `usePointer.js`, one per board) owns what every pointer on one canvas must agree about. It pairs double-clicks, which land on different nodes because selecting mounts the selection box over the element. It counts gestures in flight: undo and redo are disabled while any are live, because a drag is an uncommitted transaction. And it lets a gesture register how to abandon itself, which the two-finger gesture and the long press use to take over.
- **Tools** are hooks, all mounted unconditionally and gated by an `active` flag (Rules of Hooks). A definition's `tool.create` names which drawing gesture it uses. Every tool implements `onCancel`. Selection-box drags cancel by writing back exactly the keys they wrote (`restorePatch`), so the restore lands in the drag's own undo step.
- **Touch:** one finger pans (`pansOnDrag`), and two fingers drive the camera (`useTouchGestures` with `methods/pinch.js`). A long press opens the context menu (`methods/longPress.js`). The rules are pure modules; the hooks wire them to events.

## Commands and keyboard

Every verb is declared once in `useCommands` as `{ id, label, shortcut, enabled, run }`. Shortcuts, the zoom bar and the context menu all bind to those declarations. `mod` in a shortcut matches Ctrl **or** Cmd rather than guessing the platform. Key handling is attached to the board's root element, not `window`, so only the focused board responds.

## Styling

CSS Modules only, with no global selectors, shipped as one separate `style.css`. Everything themeable reads a `--wb-*` variable with its default as the fallback. The root carries a `--wb-stylesheet` marker, which lets the component tell a missing stylesheet import apart from a broken engine and say so in the console.

## Testing

Vitest in the `node` environment, files named `*.test.js`. Pure modules are tested directly. Components are rendered with `react-dom/server`'s `renderToStaticMarkup` and asserted on as markup, which needs no jsdom. `Whiteboard.test.js` mounts the whole component from the public entry. Effects don't run under static rendering, so pointer gestures, the camera and undo are checked by hand in `npm run dev`, and touch on a real device.

Where a rule matters, check that its test can fail: break the rule on purpose, confirm a test goes red, then restore it.
