// The package's public surface.
//
// Everything a consumer can import is named here; everything else under src/ is
// internal and free to move without a major version. The list is short on
// purpose — an export is a promise, and the cheapest promise to keep is one that
// was never made. Adding an export later is additive and safe; removing one is
// breaking. So anything borderline stays out until something actually needs it.
//
// The demo imports from this file rather than from deep paths (App.jsx,
// elements/sticky.jsx), so the built-in example is a real consumer: if the
// surface below is missing something a custom element type needs, the build
// breaks here rather than in someone else's project.

// The engine itself. Mounts into any positioned parent; see its own header for
// the prop contract.
export { default as Whiteboard } from "./Whiteboard"

// --- Authoring a custom element type ---------------------------------------
//
// These three are the whole extension surface. `defineElement` is the single
// registration entry, `boxFrame` gives a box-shaped type its position and the
// hit-testing hook, and `PREVIEW_STYLE` is the shared drag-ghost chrome so a custom
// type's preview matches the built-ins.
export { default as defineElement } from "./elements/defineElement"
export { boxFrame } from "./elements/frame"
export { PREVIEW_STYLE } from "./elements/preview"

// --- Fonts -----------------------------------------------------------------
//
// The engine loads no faces. `fonts` on <Whiteboard> declares which families the
// text picker offers; this is the default (system families, no network) so a
// host can extend rather than replace it: fonts={[...SYSTEM_FONTS, "Inter"]}.
export { SYSTEM_FONTS } from "./utils/methods/fonts"

// --- Deliberately NOT exported (yet) ---------------------------------------
//
//   UUID              Element ids are opaque strings to the engine — any value
//                     works, so a consumer seeding content needs nothing from
//                     us. It becomes worth exporting alongside a programmatic
//                     API that mints elements.
//   createRegistry    Only useful headless (computing bounds of stored content
//                     without mounting). Real, but speculative, and it would
//                     expose every registry method as public API at once.
//   box/segment/path  Referenced by NAME in a definition (`geometry: "box"`),
//                     and there is no way to register a new kind, so handing
//                     out the objects promises an extension point that doesn't
//                     exist.
//   BUILTIN_ELEMENTS  `elements` only ADDS to the built-ins; there's no way to
//                     replace or restrict them, so this can't be used for the
//                     one thing a consumer would want it for.
//   createFontSet     The `fonts` prop takes a plain array; a consumer never
//                     needs to build the resolved set themselves.
