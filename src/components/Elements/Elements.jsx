import { memo, useMemo } from "react"
import { useRegistry } from "../../elements/RegistryContext"
import sameElement from "./sameElement"

// The content layer: one component per element on the canvas.
//
// This used to be `encodeContent`, a plain function that called every
// definition's `render` in a loop inside Board's own render pass. That had two
// problems, and they have the same fix.
//
// 1. A definition's `render` COULDN'T USE HOOKS. Called from a loop, its
//    `useState` was attributed to Board, so every element's hooks landed in one
//    list and drawing or deleting an element shifted the order — React's
//    "rendered fewer/more hooks than expected" crash. Nothing documented this,
//    and a consumer writing an ordinary React component as an element type would
//    hit it the moment the element count changed.
// 2. NOTHING WAS MEMOISED. Fresh JSX for the whole document on every render, so
//    dragging one shape re-rendered the other two thousand.
//
// Giving each element its own component instance fixes both: hooks belong to that
// instance and are keyed by uuid, and the instance can skip re-rendering.

// `render` is passed in rather than read off the definition so this one host
// serves both layers: the content layer passes `definition.render`, and the drag
// ghost passes `definition.preview` when that facet is a function. Either way the
// definition's render runs INSIDE a component, which is the whole point.
function Element({ render, element, selected, editing, getElement }) {
  return render(element, { selected, editing, getElement })
}

export const ElementHost = memo(Element, sameElement)

// `editing` is the in-place edit session (`{ uuid, onChange, onEnd }`) or null.
// Board rebuilds that object every render, so it's handed to the ONE element it
// names and null to everyone else — otherwise its identity would re-render the
// whole document on every keystroke.
function Elements({ content, selectedElements, editing }) {
  const registry = useRegistry()

  // Rebuilt only when content does, which is what lets its identity stand in for
  // "content changed" in the comparator above. Built once for the whole document
  // rather than per element, so resolving a connector stays O(1) and not O(n).
  const getElement = useMemo(() => {
    const byId = new Map(content.map(el => [el.uuid, el]))
    return (uuid) => byId.get(uuid)
  }, [content])

  const selected = useMemo(() => new Set(selectedElements), [selectedElements])

  return content.map((stored) => {
    const definition = registry.elementOf(stored)
    // An unknown type renders nothing: a document can outlive the type set that
    // produced it, and that shouldn't take the canvas down.
    if (!definition) return null

    // Connectors arrive with their bindings already resolved, so a definition's
    // render never has to reach for the rest of the document. Returns the stored
    // element BY IDENTITY for everything else, which is what keeps the memo
    // below hitting for ordinary types.
    const element = registry.resolveElement(stored, getElement)

    return (
      <ElementHost
        key={stored.uuid}
        render={definition.render}
        definition={definition}
        element={element}
        selected={selected.has(element.uuid)}
        editing={editing?.uuid === element.uuid ? editing : null}
        getElement={getElement}
      />
    )
  })
}

// Memoised as a whole as well as per element: the board re-renders on every pan
// and zoom, and none of this layer's props change when only the camera moves. So
// panning a two-thousand element document doesn't even walk the list.
export default memo(Elements)
