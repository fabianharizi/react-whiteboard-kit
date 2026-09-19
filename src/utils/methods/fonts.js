// Which typefaces a text element may be set to.
//
// THE ENGINE LOADS NOTHING. A library that injects a third-party stylesheet
// makes a network request its consumer never agreed to: it fails under a strict
// CSP, fails offline, and in several jurisdictions handing a visitor's IP to a
// font CDN needs consent the host never collected. This module used to sit
// behind an `@import` of Google Fonts in `Whiteboard.module.css` plus a list of
// fourteen families the DEMO's `index.html` happened to load — an arrangement
// that could never ship, since a package has no index.html.
//
// So: the default list is families every OS already has, and the engine emits no
// <link> and no @import, ever. A host that HAS loaded webfonts declares them:
//
//   <Whiteboard fonts={[...SYSTEM_FONTS, "Inter", { family: "Lora", fallback: "serif" }]} />
//
// That only tells the picker the family exists. Getting the face onto the page
// stays the host's job, in its own HTML or CSS, where it belongs.

export const SYSTEM_FONTS = [
  { family: "Sans",  stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  { family: "Serif", stack: 'Georgia, "Times New Roman", Times, serif' },
  { family: "Mono",  stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
]

// Weights the picker offers. Advisory rather than guaranteed: a face missing one
// gets a synthesized weight from the browser, which is a cosmetic result, not an
// error — and with arbitrary host fonts the engine can't know what's real.
export const WEIGHTS = ["400", "500", "600", "700"]

// An entry may be a bare family name, `{ family, fallback }`, or `{ family,
// stack }` carrying a full CSS value. The last form is what a system stack needs
// — there is no single quotable family behind `system-ui, -apple-system, …`.
export function normalizeFont(entry) {
  if (typeof entry === "string") return { family: entry, stack: `"${entry}", sans-serif` }
  if (entry?.stack) return { family: entry.family, stack: entry.stack }
  return { family: entry.family, stack: `"${entry.family}", ${entry.fallback ?? "sans-serif"}` }
}

// Bundle a declared list into the two things the engine actually asks of it: the
// names the picker lists, and family → CSS stack for rendering. A value rather
// than a module global, so two whiteboards can be told about different fonts.
export function createFontSet(list) {
  // An empty list would leave the picker with nothing to choose and `stack()`
  // with no default to fall back on, so treat it as "not configured".
  const fonts = (list?.length ? list : SYSTEM_FONTS).map(normalizeFont)
  const byFamily = new Map(fonts.map(f => [f.family, f.stack]))

  return {
    families: fonts.map(f => f.family),

    // Stored content outlives a host's font list: an element can name a family
    // that is no longer declared (a document moved between apps, or a host that
    // dropped a webfont). Quote it and let the browser decide, rather than
    // silently rewriting what the element says it is.
    stack(family) {
      if (!family) return fonts[0].stack
      return byFamily.get(family) ?? `"${family}", sans-serif`
    },
  }
}

// The set used when a <Whiteboard> was told nothing — and the one element
// components fall back to when rendered outside an instance entirely.
export const SYSTEM_FONT_SET = createFontSet(SYSTEM_FONTS)
