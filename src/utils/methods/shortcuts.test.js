import { describe, it, expect } from "vitest"
import { parseShortcut, matches, matchesAny, isTypingTarget, activatesOnSpace } from "./shortcuts"

// The engine's commands were all declared ctrl-only, so on a Mac undo, copy,
// cut, paste and zoom did nothing on the key people actually press. `mod` fixes
// that by matching either Ctrl or Cmd, and the exactness rules below are what
// keep it from over-matching.

// A KeyboardEvent, as far as this module cares.
const press = (key, mods = {}) => ({
  key,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
})

describe("parseShortcut", () => {
  it("reads a bare key with no modifiers", () => {
    expect(parseShortcut("r")).toEqual({
      key: "r", mod: false, ctrl: false, shift: false, alt: false, meta: false,
    })
  })

  it("reads each modifier", () => {
    expect(parseShortcut("mod+shift+alt+z")).toMatchObject({
      key: "z", mod: true, shift: true, alt: true,
    })
  })

  it("is case-insensitive", () => {
    expect(parseShortcut("MOD+Shift+Z")).toMatchObject({ key: "z", mod: true, shift: true })
  })

  it("accepts cmd as an alias for meta", () => {
    expect(parseShortcut("cmd+k").meta).toBe(true)
    expect(parseShortcut("meta+k").meta).toBe(true)
  })

  it("keeps multi-character and symbol keys intact", () => {
    expect(parseShortcut("delete").key).toBe("delete")
    expect(parseShortcut("mod+=").key).toBe("=")
    expect(parseShortcut("mod+-").key).toBe("-")
    expect(parseShortcut("mod+shift+]").key).toBe("]")
  })
})

describe("matches — exactness", () => {
  it("fires a bare key only when nothing is held", () => {
    expect(matchesAny(press("r"), "r")).toBe(true)
    expect(matchesAny(press("r", { ctrlKey: true }), "r")).toBe(false)
    expect(matchesAny(press("r", { shiftKey: true }), "r")).toBe(false)
  })

  it("compares the key case-insensitively", () => {
    expect(matchesAny(press("R"), "r")).toBe(true)
  })

  it("requires shift and alt to match exactly", () => {
    expect(matchesAny(press("z", { ctrlKey: true, shiftKey: true }), "ctrl+z")).toBe(false)
    expect(matchesAny(press("z", { ctrlKey: true, altKey: true }), "ctrl+z")).toBe(false)
  })

  it("does not fire on a different key", () => {
    expect(matchesAny(press("y", { ctrlKey: true }), "mod+z")).toBe(false)
  })
})

// The regression this item is about.
describe("mod — Ctrl or Cmd", () => {
  it("fires on Cmd, which is what a Mac user presses", () => {
    expect(matchesAny(press("z", { metaKey: true }), "mod+z")).toBe(true)
  })

  it("fires on Ctrl, which is what everyone else presses", () => {
    expect(matchesAny(press("z", { ctrlKey: true }), "mod+z")).toBe(true)
  })

  // Documents the old behaviour: a ctrl-only declaration ignores Cmd entirely,
  // which is why every command was dead on a Mac.
  it("a ctrl-only combo still ignores Cmd", () => {
    expect(matchesAny(press("z", { metaKey: true }), "ctrl+z")).toBe(false)
  })

  it("needs EXACTLY one of them, so Ctrl+Cmd+Z is not Cmd+Z", () => {
    expect(matchesAny(press("z", { ctrlKey: true, metaKey: true }), "mod+z")).toBe(false)
  })

  it("needs at least one of them", () => {
    expect(matchesAny(press("z"), "mod+z")).toBe(false)
  })

  it("combines with shift", () => {
    expect(matchesAny(press("z", { metaKey: true, shiftKey: true }), "mod+shift+z")).toBe(true)
    expect(matchesAny(press("z", { metaKey: true }), "mod+shift+z")).toBe(false)
  })
})

describe("matchesAny", () => {
  // Redo declares two bindings; a menu shows the first but both must fire.
  it("accepts any of several combos", () => {
    const redo = ["mod+shift+z", "mod+y"]
    expect(matchesAny(press("z", { metaKey: true, shiftKey: true }), redo)).toBe(true)
    expect(matchesAny(press("y", { ctrlKey: true }), redo)).toBe(true)
    expect(matchesAny(press("y", { ctrlKey: true, shiftKey: true }), redo)).toBe(false)
  })

  it("takes a single combo as a string", () => {
    expect(matchesAny(press("c", { metaKey: true }), "mod+c")).toBe(true)
  })

  it("matches nothing when no shortcut is declared", () => {
    expect(matchesAny(press("c", { metaKey: true }), undefined)).toBe(false)
    expect(matchesAny(press("c", { metaKey: true }), [])).toBe(false)
  })
})

describe("matches — parsed combos directly", () => {
  it("takes a pre-parsed combo, for a hot keydown path", () => {
    const combo = parseShortcut("mod+d")
    expect(matches(press("d", { ctrlKey: true }), combo)).toBe(true)
    expect(matches(press("d"), combo)).toBe(false)
  })
})

// Audit item 8. A shortcut must stand down when a focused control is consuming
// keys as input — and SELECT not being on that list was destructive: the
// Properties panel's font dropdown would take Delete as "delete the element".
describe("isTypingTarget", () => {
  const target = (tagName, extra = {}) => ({ tagName, ...extra })

  it("stands down for a text field", () => {
    expect(isTypingTarget(target("INPUT"))).toBe(true)
    expect(isTypingTarget(target("TEXTAREA"))).toBe(true)
  })

  // The one that was missing. A native dropdown jumps options on letter keys,
  // so "r" switched tools and Delete removed the element being edited.
  it("stands down for a SELECT", () => {
    expect(isTypingTarget(target("SELECT"))).toBe(true)
  })

  it("stands down for a contenteditable host", () => {
    expect(isTypingTarget(target("DIV", { isContentEditable: true }))).toBe(true)
  })

  it("does NOT stand down for the canvas or ordinary elements", () => {
    expect(isTypingTarget(target("DIV"))).toBe(false)
    expect(isTypingTarget(target("SVG"))).toBe(false)
  })

  // A button isn't a typing target: Delete and the command combos should still
  // act on the canvas while one has focus.
  it("does NOT stand down for a button", () => {
    expect(isTypingTarget(target("BUTTON"))).toBe(false)
  })

  it("tolerates a missing target", () => {
    expect(isTypingTarget(undefined)).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })
})

describe("activatesOnSpace", () => {
  // Space presses a focused button. A momentary tool bound to Space must not
  // claim it, or tabbing onto a tool and pressing Space pans instead of
  // selecting the tool.
  it("is true for a button and nothing else", () => {
    expect(activatesOnSpace({ tagName: "BUTTON" })).toBe(true)
    expect(activatesOnSpace({ tagName: "DIV" })).toBe(false)
    expect(activatesOnSpace({ tagName: "INPUT" })).toBe(false)
    expect(activatesOnSpace(undefined)).toBe(false)
  })
})
