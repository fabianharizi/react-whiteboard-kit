# Changelog

All notable changes to this project are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/). Until 1.0, a minor version (0.x.0) may contain breaking changes; each one will be listed here with what to change.

## [0.1.1] - 2026-12-25

### Fixed

- The README's live demo link pointed at a page that doesn't exist; it now points at https://react-whiteboard-kit.vercel.app/.
- Repository, homepage and issue links use the repository's current name.

No code changes.

## [0.1.0] - 2026-12-25

First public release.

### Added

- `<Whiteboard>` component: an infinite canvas whose elements are DOM nodes, which can be controlled (`content` + `onChange`) or uncontrolled (`defaultContent`). Also takes `onSelectionChange`, `elementTypes`, `fonts`, `theme`, `className` and `style`.
- Built-in element types: rectangle, oval, line, text and freehand pen.
- Selection of any number of elements, with group move, resize and rotate.
- Connector lines that stay attached to the shapes they join, with straight, curved or elbow routing and arrowheads.
- Undo and redo. A drag or a burst of typing counts as one step.
- A properties panel generated from each type's schema, a context menu, a toolbar, a zoom bar, and keyboard shortcuts that accept Ctrl or Cmd.
- Custom element types through `defineElement`: render, geometry, schema (with inline fields), defaults, bindable, tool, preview, editing and connector. `boxFrame` positions a box-shaped type and `PREVIEW_STYLE` matches the built-in drag preview.
- Touch support: one finger pans, two fingers pinch and pan, a long press opens the context menu, and double-tap edits. Controls are finger-sized on touch screens, and the layout adapts to phones and their on-screen keyboard.
- Keyboard and screen-reader access: the canvas is focusable, and the toolbar and zoom controls are labelled.
- Theming through `--wb-*` CSS variables or the `theme` prop. Fonts are declared by the host through `fonts`, defaulting to `SYSTEM_FONTS`, and the engine makes no network requests.
- Development-mode warnings for malformed content: unknown types, duplicate or missing uuids, and missing properties.
- ESM and CommonJS builds, a separate `style.css`, and TypeScript definitions. Supports React 18 and 19.

### Known limitations

These are listed in the README. In short: no marquee selection on touch, `elementTypes` can add types but not remove built-ins, no z-order or grouping, copy and paste stay inside one board, a small programmatic API, dark panels only, and custom line or pen types must render their own SVG.

[0.1.1]: https://github.com/fabianharizi/react-whiteboard-kit/releases/tag/v0.1.1
[0.1.0]: https://github.com/fabianharizi/react-whiteboard-kit/releases/tag/v0.1.0
