import { describe, it, expect } from "vitest"
import { SYSTEM_FONTS, createFontSet, normalizeFont } from "./fonts"

// The font list is the one piece of engine config a host supplies as raw data,
// so the shapes it accepts and what it does with a family it has never heard of
// are the parts worth pinning.

describe("normalizeFont", () => {
  it("takes a bare family name", () => {
    expect(normalizeFont("Inter")).toEqual({ family: "Inter", stack: '"Inter", sans-serif' })
  })

  it("builds a stack from a declared fallback", () => {
    expect(normalizeFont({ family: "Lora", fallback: "serif" }))
      .toEqual({ family: "Lora", stack: '"Lora", serif' })
  })

  it("defaults the fallback when none is given", () => {
    expect(normalizeFont({ family: "Lora" }).stack).toBe('"Lora", sans-serif')
  })

  // A system stack has no single quotable family behind it, which is the whole
  // reason this form exists.
  it("passes an explicit stack through untouched", () => {
    const entry = { family: "Sans", stack: "system-ui, sans-serif" }
    expect(normalizeFont(entry).stack).toBe("system-ui, sans-serif")
  })
})

describe("createFontSet", () => {
  it("lists the declared families in order", () => {
    expect(createFontSet(["A", "B"]).families).toEqual(["A", "B"])
  })

  it("resolves a declared family to its stack", () => {
    const set = createFontSet([{ family: "Lora", fallback: "serif" }])
    expect(set.stack("Lora")).toBe('"Lora", serif')
  })

  // Content outlives a host's font list: a document can name a family this app
  // no longer declares. It must still render as itself, not get rewritten.
  it("quotes an undeclared family rather than dropping it", () => {
    expect(createFontSet(["Inter"]).stack("Caveat")).toBe('"Caveat", sans-serif')
  })

  it("falls back to the first declared family when none is named", () => {
    const set = createFontSet(["Inter", "Lora"])
    expect(set.stack(undefined)).toBe('"Inter", sans-serif')
    expect(set.stack("")).toBe('"Inter", sans-serif')
  })

  // "Not configured" rather than "configured with nothing" — an empty list would
  // leave the picker empty and stack() with no default to return.
  it("treats an absent or empty list as the system set", () => {
    for (const list of [undefined, null, []]) {
      expect(createFontSet(list).families).toEqual(SYSTEM_FONTS.map(f => f.family))
    }
  })

  it("keeps two sets independent", () => {
    const a = createFontSet(["A"])
    const b = createFontSet(["B"])
    expect(a.stack("A")).toBe('"A", sans-serif')
    expect(b.stack("A")).toBe('"A", sans-serif')   // undeclared in b, still renders
    expect(b.families).toEqual(["B"])
  })
})

describe("the default set", () => {
  // The text definition stores "Sans" as its create-time default, so the first
  // system family has to keep that name or new text renders through the
  // undeclared-family path.
  it("starts with the family the text type defaults to", () => {
    expect(SYSTEM_FONTS[0].family).toBe("Sans")
  })

  it("needs no network — every entry is a system stack", () => {
    for (const font of SYSTEM_FONTS) {
      expect(font.stack).toBeTruthy()
      expect(font.stack).not.toContain("http")
    }
  })
})
