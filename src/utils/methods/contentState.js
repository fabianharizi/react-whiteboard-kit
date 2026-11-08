// The pure state transitions behind useContent. Each takes the current state
// and returns the next one; the hook owns everything these can't be pure about
// — React state, the live ref mirror, the history stack, onChange.
//
// A STATE is { content, selection }: the element array plus the uuid list of
// what's selected. Selection lives in the same value as content because it IS
// the single source of truth for selection — elements carry no `selected` flag
// (the Elements layer derives it at render), which is what lets a history snapshot be
// nothing more than one of these.
//
// Everything is PLURAL-ONLY, matching the hook's public API: a single element is
// a one-element array. Every transition treats `content` as immutable and
// replaces only the elements it touches, so an untouched element keeps its
// reference and history snapshots share structure.

// Appends elements and selects exactly them — a draw or a paste becomes the
// active selection. Takes [{ type, uuid, properties }]; anything else on the
// incoming objects is dropped rather than stored.
export function addElements(state, list) {
  const added = list.map(e => ({ type: e.type, uuid: e.uuid, properties: e.properties }))
  return {
    content: [...state.content, ...added],
    selection: added.map(e => e.uuid),
  }
}

// Selects exactly the given uuids (unknown ids are dropped). An empty or absent
// list deselects everything.
//
// Content keeps its IDENTITY here, which is the point: selecting isn't an edit,
// so React skips re-rendering the content tree.
export function selectElements(state, uuids) {
  const known = new Set(state.content.map(el => el.uuid))
  return {
    content: state.content,
    selection: (uuids ?? []).filter(id => known.has(id)),
  }
}

// Merges per-element property patches in one pass. Takes [{ uuid, properties }].
export function updateElements(state, patches) {
  const byId = new Map(patches.map(p => [p.uuid, p.properties]))
  return {
    content: state.content.map(el => {
      const patch = byId.get(el.uuid)
      return patch ? { ...el, properties: { ...el.properties, ...patch } } : el
    }),
    selection: state.selection,
  }
}

// The coalescing key for an update: WHICH elements changed × WHICH fields. Both
// hold constant through a drag or a burst of typing, so the gesture collapses to
// one undo step, while touching a different element or a different property
// opens a new one. Sorted at both levels so the key doesn't depend on the order
// a caller happened to build its patches in.
export function updateKey(patches) {
  return "update:" + patches
    .map(p => p.uuid + ">" + Object.keys(p.properties).sort().join(","))
    .sort()
    .join("|")
}

// Deleting a connector's binding target BAKES the connector first: its resolved
// geometry (computed against the PRE-delete content) is written into the raw
// coords and the dead binding is nulled, so it freezes in place instead of
// dangling or snapping back to its stale fallback. `registry.bakeOnDelete`
// leaves every non-connector — and every connector not bound to a doomed target
// — untouched by identity.
export function deleteElements(state, uuids, registry) {
  const doomed = new Set(uuids)
  const prev = state.content
  const lookup = (uuid) => prev.find(el => el.uuid === uuid)

  return {
    content: prev
      .filter(el => !doomed.has(el.uuid))
      .map(el => registry.bakeOnDelete(el, doomed, lookup)),
    selection: state.selection.filter(id => !doomed.has(id)),
  }
}

export const clearContent = () => ({ content: [], selection: [] })

// CONTROLLED mode: take on content the parent owns. The array is adopted by
// reference (the parent's identity is what the hook compares against) and the
// selection is trimmed to whatever survived, since the parent may have dropped
// elements that were selected.
export function adoptContent(state, content) {
  const known = new Set(content.map(el => el.uuid))
  return {
    content,
    selection: state.selection.filter(id => known.has(id)),
  }
}

// The empty document. A SINGLE shared instance, which is the whole point: the
// controlled reconciliation compares the incoming prop by IDENTITY, so handing
// it a fresh `[]` on every render would look like the parent replacing the
// document every render — resetting undo history each time. Anything that
// "simplifies" contentOrEmpty to `value ?? []` reintroduces exactly that.
export const EMPTY_CONTENT = []

// A host loading a document asynchronously passes null (or nothing) before it
// arrives, which is ordinary React — and used to crash on the first render,
// because `content={null}` reads as controlled and then every reader called
// `.map` on it.
//
// Null means "controlled, and I have nothing YET". It deliberately does not mean
// "uncontrolled": that would flip the component into controlled mode once the
// data landed, and switching mid-life isn't supported — the board would also
// briefly accept edits it was about to throw away.
export function contentOrEmpty(value) {
  return value ?? EMPTY_CONTENT
}

// Do two selections name the same elements in the same order? Every transition
// that touches selection builds a fresh array (filter always does), so identity
// can't answer "did the selection actually change" — clicking the already
// selected element would look like a change on every click.
export function sameSelection(a, b) {
  return a.length === b.length && a.every((id, i) => id === b[i])
}

// What did the parent just do with content? Controlled mode has to tell three
// things apart from one prop value, and each wants different handling:
//
//   "accepted"  incoming === emitted — the parent fed our edit back. The
//               timeline is intact, one step further along.
//   "replaced"  the prop moved to something of the parent's own. The undo stack
//               describes a document that no longer exists, so it resets.
//   "declined"  the prop didn't move at all: either nothing happened, or the
//               parent rejected the edit we emitted. Whatever that edit did to
//               the stack has to be rolled back with it.
//
// Compared by IDENTITY, never by contents: a parent that clones content is
// replacing the document as far as the engine can tell.
export function classifyIncoming(incoming, synced, emitted) {
  if (incoming === emitted) return "accepted"
  if (incoming !== synced) return "replaced"
  return "declined"
}
