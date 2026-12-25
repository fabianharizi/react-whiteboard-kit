import { describe, it, expect } from "vitest"
import formatShortcut, { ariaShortcuts } from "./formatShortcut"

// The one spelling of a shortcut in the UI: the context menu's hint column and
// the toolbar tooltips both come through here.
//
// `mod` renders as "Ctrl" under Node, because the platform check falls back to
// navigator.userAgent, which is "Node.js/…". That's deliberate — a wrong label
// is cosmetic, since the matcher accepts Ctrl and Cmd either way.

describe("formatShortcut", () => {
  it("capitalises a bare key", () => {
    expect(formatShortcut("r")).toBe("R")
    expect(formatShortcut("delete")).toBe("Delete")
  })

  it("renders mod as the platform's primary modifier", () => {
    expect(formatShortcut("mod+z")).toBe("Ctrl+Z")
  })

  it("keeps modifier order as declared", () => {
    expect(formatShortcut("mod+shift+z")).toBe("Ctrl+Shift+Z")
  })

  it("names the space key rather than printing a blank", () => {
    expect(formatShortcut(" ")).toBe("Space")
  })

  it("leaves symbol keys alone", () => {
    expect(formatShortcut("mod+=")).toBe("Ctrl+=")
    expect(formatShortcut("mod+-")).toBe("Ctrl+-")
    expect(formatShortcut("mod+shift+]")).toBe("Ctrl+Shift+]")
  })

  // A menu row has space for one hint, so the first binding is the canonical
  // one — which is why the arrays in useCommands are ordered deliberately.
  it("shows the FIRST of several bindings", () => {
    expect(formatShortcut(["mod+shift+z", "mod+y"])).toBe("Ctrl+Shift+Z")
  })

  it("returns null when there's nothing to show", () => {
    expect(formatShortcut(undefined)).toBe(null)
    expect(formatShortcut(null)).toBe(null)
    expect(formatShortcut([])).toBe(null)
  })

  // A command declared with no modifier still renders, since `delete` has none.
  it("handles an array whose first entry is a bare key", () => {
    expect(formatShortcut(["delete", "backspace"])).toBe("Delete")
  })
})

describe("ariaShortcuts", () => {
  it("names keys the way aria-keyshortcuts expects", () => {
    expect(ariaShortcuts("r")).toBe("R")
    expect(ariaShortcuts("shift+alt+p")).toBe("Shift+Alt+P")
  })

  it("lists mod as both Control and Meta, since either works", () => {
    expect(ariaShortcuts("mod+0")).toBe("Control+0 Meta+0")
  })

  it("lists every binding, not just the first", () => {
    expect(ariaShortcuts(["delete", "backspace"])).toBe("Delete Backspace")
  })

  it("gives nothing for a tool without a shortcut", () => {
    expect(ariaShortcuts(undefined)).toBe(undefined)
    expect(ariaShortcuts([])).toBe(undefined)
  })
})
