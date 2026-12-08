// Parsing and matching for keyboard shortcut strings. No React and no DOM: a
// combo is a string, and an "event" is anything carrying the five fields a
// KeyboardEvent exposes — which is what makes this testable.
//
// Matching is EXACT on every modifier. "r" fires only with nothing held, so it
// can't collide with Ctrl+R, and that combo falls through to the browser
// untouched.
//
// `mod` is the platform's primary modifier: Ctrl on Windows and Linux, Cmd on a
// Mac. **It matches EITHER**, rather than resolving to one of them, and that's a
// deliberate choice over sniffing the platform:
//
//   - The checks are unreliable. `navigator.platform` is deprecated, an iPad
//     reports "MacIntel", and user agents get spoofed.
//   - `navigator` doesn't exist under the static-render tests, so anything
//     reading it at module scope breaks them.
//   - The camera already treats ctrl and meta as equivalent for wheel zoom, so
//     accepting both keeps the engine consistent with itself.
//
// The cost is that Ctrl+Z also works on a Mac, which nobody minds. Commands
// therefore declare `mod+z`, not `ctrl+z` — before this, every command was
// ctrl-only and so undo, copy, cut, paste and zoom were all dead on a Mac's
// native modifier.

export function parseShortcut(str) {
  const parts = str.toLowerCase().split("+")
  const key = parts.pop()

  return {
    key,
    mod: parts.includes("mod"),
    ctrl: parts.includes("ctrl"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
    meta: parts.includes("meta") || parts.includes("cmd"),
  }
}

export function matches(event, combo) {
  if (event.key.toLowerCase() !== combo.key) return false
  if (event.shiftKey !== combo.shift) return false
  if (event.altKey !== combo.alt) return false

  // Exactly one of Ctrl/Cmd — so Ctrl+Cmd+Z is NOT Cmd+Z, which is the same
  // exactness every other modifier here follows. `!==` on two booleans is that
  // test.
  if (combo.mod) return event.ctrlKey !== event.metaKey

  return event.ctrlKey === combo.ctrl && event.metaKey === combo.meta
}

// A command may declare one combo or several (redo is mod+shift+z OR mod+y), so
// callers ask "does the event match any of these".
export const matchesAny = (event, shortcut) =>
  [shortcut].flat().filter(Boolean).some(str => matches(event, parseShortcut(str)))

// Controls that consume keys as INPUT, where a shortcut must stand down.
//
// SELECT belongs here with the obvious two, and its absence was a real bug: a
// native dropdown jumps between options on letter keys, so focusing the font
// picker and pressing "r" switched to the rectangle tool, and Delete destroyed
// the element being edited.
const TYPES_INTO = new Set(["INPUT", "TEXTAREA", "SELECT"])

export const isTypingTarget = (target) =>
  TYPES_INTO.has(target?.tagName) || Boolean(target?.isContentEditable)

// A focused button is activated BY Space, so a momentary tool bound to Space
// must not claim it there — a keyboard user tabbing onto a tool would pan the
// canvas instead of choosing the tool. Narrower than isTypingTarget on purpose:
// Delete and the command combos should still work while a button has focus,
// because the canvas is still the thing being acted on.
export const activatesOnSpace = (target) => target?.tagName === "BUTTON"
