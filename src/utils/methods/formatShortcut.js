// Renders a command's `shortcut` as a display hint: "mod+shift+z" →
// "Ctrl+Shift+Z", or "Cmd+Shift+Z" on a Mac.
//
// Commands may declare several bindings for one verb (redo is mod+shift+z OR
// mod+y); a menu has room for one, so this shows the FIRST — the canonical
// binding, which is why the arrays in useCommands.js are ordered that way.
//
// Used by both the context menu and the toolbar tooltips, so there's one spelling
// of a shortcut in the UI.

// DISPLAY ONLY. The matcher accepts Ctrl *and* Cmd for `mod`, so a wrong label
// here is cosmetic and the shortcut still works — which is exactly why sniffing
// the platform is acceptable in this file and deliberately not in the matcher.
// Node defines a `navigator` whose userAgent is "Node.js/…", so the static-render
// tests land on "Ctrl" deterministically.
const APPLE = typeof navigator !== "undefined"
  && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "")

const LABELS = {
  mod: APPLE ? "Cmd" : "Ctrl",
  " ": "Space",
}

export default function formatShortcut(shortcut) {
  const first = [shortcut].flat().filter(Boolean)[0]
  if (!first) return null

  return first
    .split("+")
    .map(part => LABELS[part] ?? part[0].toUpperCase() + part.slice(1))
    .join("+")
}
