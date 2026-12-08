import { describe, it, expect, vi, afterEach } from "vitest"
import { validateContent, reportContent } from "./validateContent"
import { registry } from "../../elements"

// The messages ARE the feature here, so they're asserted on content rather than
// just the count of problems: each one has to name the element well enough to
// find it in a saved document, and say what to do about it.

const check = (content) => validateContent(content, registry, "content")

const el = (over = {}) => ({
  type: "rectangle",
  uuid: "r1",
  properties: { startX: 0, startY: 0, endX: 10, endY: 10 },
  ...over,
})

describe("sound content", () => {
  it("finds nothing wrong with a valid document", () => {
    expect(check([el(), el({ uuid: "r2" }), el({ type: "oval", uuid: "o1" })])).toEqual([])
  })

  it("accepts an empty document", () => {
    expect(check([])).toEqual([])
  })

  // Properties are the type's own business; only the shared shape is checked.
  it("doesn't police per-type properties", () => {
    expect(check([el({ properties: { anything: "goes", nested: { deep: true } } })])).toEqual([])
  })
})

describe("the content value itself", () => {
  it("rejects anything that isn't an array, naming the prop", () => {
    for (const bad of [null, undefined, {}, "nope", 7]) {
      const [problem] = check(bad)
      expect(problem).toContain("`content` must be an array of elements")
    }
  })

  it("says what it got instead", () => {
    expect(check(null)[0]).toContain("got null")
    expect(check(undefined)[0]).toContain("got undefined")
    expect(check({})[0]).toContain("got an object")
  })

  it("uses the prop name it was given", () => {
    expect(validateContent(null, registry, "defaultContent")[0]).toContain("`defaultContent`")
  })
})

describe("element shape", () => {
  it("rejects a non-object element", () => {
    expect(check([null])[0]).toContain("element 0: must be an object, got null")
    expect(check(["rect"])[0]).toContain('got string ("rect")')
    expect(check([[]])[0]).toContain("got an array")
  })

  it("reports a missing or non-string type", () => {
    expect(check([el({ type: undefined })])[0]).toContain("`type` must be a non-empty string")
    expect(check([el({ type: 3 })])[0]).toContain("got number (3)")
    expect(check([el({ type: "" })])[0]).toContain("`type` must be a non-empty string")
  })

  it("reports a missing or non-string uuid", () => {
    expect(check([el({ uuid: undefined })])[0]).toContain("`uuid` must be a non-empty string")
    expect(check([el({ uuid: 12 })])[0]).toContain("got number (12)")
  })

  it("reports properties that aren't an object", () => {
    expect(check([el({ properties: undefined })])[0]).toContain("`properties` must be an object")
    expect(check([el({ properties: null })])[0]).toContain("got null")
    expect(check([el({ properties: [] })])[0]).toContain("got an array")
  })
})

// The three failures the audit called out, each of which used to surface far
// from its cause.
describe("an unregistered type", () => {
  const [problem] = check([el({ type: "flowchart-node" })])

  it("says it renders nothing, rather than leaving it a mystery", () => {
    expect(problem).toContain('type "flowchart-node" isn\'t registered')
    expect(problem).toContain("renders nothing")
  })

  it("lists what IS registered", () => {
    expect(problem).toContain("line, oval, path, rectangle, text")
  })

  it("points at the prop that would fix it", () => {
    expect(problem).toContain("elementTypes")
  })
})

describe("a duplicate uuid", () => {
  const problems = check([el({ uuid: "same" }), el({ uuid: "other" }), el({ uuid: "same" })])

  it("reports the repeat, not the first use", () => {
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain("element 2: duplicate uuid \"same\"")
  })

  it("names where it was first seen, so both are findable", () => {
    expect(problems[0]).toContain("first seen at element 0")
  })

  // This is the consequence that makes it worth catching: it isn't cosmetic.
  it("explains that one element will shadow the other", () => {
    expect(problems[0]).toContain("shadow")
  })
})

describe("addressing an element", () => {
  it("quotes the uuid when there is one", () => {
    expect(check([el({ properties: null })])[0]).toContain('element 0 ("r1")')
  })

  it("falls back to the index when the uuid is the broken part", () => {
    expect(check([el({ uuid: undefined, properties: null })]).join("\n")).toContain("element 0:")
  })
})

describe("several problems at once", () => {
  it("reports every one rather than stopping at the first", () => {
    const problems = check([el({ type: 1, uuid: "", properties: null })])
    expect(problems).toHaveLength(3)
  })

  it("keeps checking later elements after a broken one", () => {
    const problems = check([null, el({ type: "nope" })])
    expect(problems).toHaveLength(2)
    expect(problems[1]).toContain("isn't registered")
  })
})

describe("reportContent", () => {
  afterEach(() => vi.restoreAllMocks())

  it("says nothing when the content is sound", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    reportContent([el()], registry, "content")
    expect(spy).not.toHaveBeenCalled()
  })

  // One block, not one line per problem: fifty bad elements should be readable.
  it("reports every problem in a single call", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    reportContent([el({ type: "nope" }), el({ uuid: "r2", properties: null })], registry, "content")

    expect(spy).toHaveBeenCalledTimes(1)
    const [message] = spy.mock.calls[0]
    expect(message).toContain("[react-whiteboard-kit]")
    expect(message).toContain("2 problems")
    expect(message).toContain("isn't registered")
    expect(message).toContain("`properties` must be an object")
  })

  it("counts a single problem in the singular", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {})
    reportContent([el({ properties: null })], registry, "content")
    expect(spy.mock.calls[0][0]).toContain("1 problem:")
  })
})
