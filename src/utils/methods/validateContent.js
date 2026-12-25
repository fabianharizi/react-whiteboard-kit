// Checks content the ENGINE DIDN'T PRODUCE, and says what's wrong in a message
// that names the element.
//
// Why it exists: the structural contract was trusted blindly, and every way of
// breaking it failed somewhere far from the cause.
//   - A duplicate uuid collapses the element lookup Map and collides React keys,
//     so one element silently shadows another.
//   - An element missing `properties` dies inside `boxFrame`, in a stack that
//     mentions neither the element nor the document it came from.
//   - An unregistered type renders nothing at all, with no hint that a custom
//     type was never passed to `elementTypes`.
//
// WHAT IT DOESN'T DO: it doesn't repair anything. Silently dropping or patching a
// malformed element would hide a data bug in a consumer's document, which is
// worse than failing. The job here is to make the failure legible, so a crash
// that follows has a cause attached to it.
//
// Nor does it check per-type properties (does a box have corners, does a path
// have points). That's the geometry kind's business, it varies by type, and a
// custom type is free to store whatever it likes. Only the shape every element
// shares is checked.

const describe = (value) => {
  if (value === undefined) return "undefined"
  if (value === null) return "null"
  if (Array.isArray(value)) return "an array"
  if (typeof value === "object") return "an object"
  return `${typeof value} (${JSON.stringify(value)})`
}

// Elements are addressed by index AND uuid where there is one, because an index
// alone is useless for finding the thing in a saved document.
const at = (index, element) =>
  typeof element?.uuid === "string" && element.uuid
    ? `element ${index} ("${element.uuid}")`
    : `element ${index}`

const registeredTypes = (registry) =>
  registry.DEFINITIONS.map(d => d.type).sort().join(", ")

// → an array of human-readable problems. Empty means the content is structurally
// sound. Pure, so it's testable and the caller decides whether to say anything.
export function validateContent(content, registry, prop = "content") {
  if (!Array.isArray(content)) {
    return [`\`${prop}\` must be an array of elements, got ${describe(content)}.`]
  }

  const problems = []
  const firstSeenAt = new Map()

  content.forEach((element, index) => {
    if (element === null || typeof element !== "object" || Array.isArray(element)) {
      problems.push(`${at(index, element)}: must be an object, got ${describe(element)}.`)
      return
    }

    if (typeof element.type !== "string" || !element.type) {
      problems.push(`${at(index, element)}: \`type\` must be a non-empty string, got ${describe(element.type)}.`)
    } else if (!registry.definitionOf(element.type)) {
      problems.push(
        `${at(index, element)}: type "${element.type}" isn't registered, so it renders nothing. ` +
        `Registered types: ${registeredTypes(registry)}. ` +
        `A custom type reaches the engine through <Whiteboard elementTypes={[...]}>.`
      )
    }

    if (typeof element.uuid !== "string" || !element.uuid) {
      problems.push(`${at(index, element)}: \`uuid\` must be a non-empty string, got ${describe(element.uuid)}.`)
    } else if (firstSeenAt.has(element.uuid)) {
      problems.push(
        `element ${index}: duplicate uuid "${element.uuid}", first seen at element ${firstSeenAt.get(element.uuid)}. ` +
        `Uuids must be unique — the engine's element lookup and React's keys both collapse on a repeat, ` +
        `so one of these two elements will shadow the other.`
      )
    } else {
      firstSeenAt.set(element.uuid, index)
    }

    if (element.properties === null || typeof element.properties !== "object" || Array.isArray(element.properties)) {
      problems.push(`${at(index, element)}: \`properties\` must be an object, got ${describe(element.properties)}.`)
    }
  })

  return problems
}

// Dev-only, the way a library does it: bundlers inline `process.env.NODE_ENV` in
// the CONSUMER's build, so this survives in their dev build and drops out of
// production. Reading `import.meta.env.DEV` instead would be baked to `false`
// when the package itself is built, and the warning would reach nobody.
//
// The expression must be the EXACT text `process.env.NODE_ENV`, because bundlers
// replace it textually; they don't create a `process` object. An earlier
// version tested `typeof process === "undefined"` first, which is true in every
// browser even after that replacement, so the warning ran in consumers'
// PRODUCTION builds. Optional chaining (`process.env?.`) would also dodge the
// replacement.
//
// When there's no `process` at all (loaded straight from a CDN with no
// bundler), the read throws and it stays ON. It can't tell, and being helpful
// is the better default: the scan only runs on mount and on content arriving
// from outside, never per frame.
const DEV = (() => {
  try {
    return process.env.NODE_ENV !== "production"
  } catch {
    return true
  }
})()

export function reportContent(content, registry, prop) {
  if (!DEV) return

  const problems = validateContent(content, registry, prop)
  if (!problems.length) return

  // One call rather than one per problem, so a document with fifty bad elements
  // is one legible block instead of fifty interleaved lines.
  console.error(
    `[react-whiteboard-kit] \`${prop}\` has ${problems.length} problem${problems.length > 1 ? "s" : ""}:\n` +
    problems.map(p => `  • ${p}`).join("\n")
  )
}
