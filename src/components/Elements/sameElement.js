// When may an element skip re-rendering?
//
// In its own file, not in Elements.jsx, for the reason resize.js gives: a .jsx
// file that exports both a component and a plain function trips
// react-refresh/only-export-components. Being a plain module also makes the
// decision table directly unit-testable, which matters here because the
// interesting rule is a deliberate omission that looks like a bug.
//
// Props are compared by hand because the default shallow check can't express it.
//
// `getElement` is deliberately NOT compared for most types. It's memoised on
// content identity, so comparing it would mean every element re-renders whenever
// ANY element changes — which is exactly the behaviour this exists to remove.
// What makes that safe is that an element's render is a pure function of its OWN
// element…
//
// …unless it is a CONNECTOR. A connector's rendered geometry comes from the
// elements it attaches to (a line follows the shapes it joins), so it has to
// re-render when content moves. `connector` is the declared signal for "my render
// reads other elements", and `getElement`'s identity is precisely "has content
// changed", so for those types it IS the dependency to compare.
//
// The corollary, which defineElement documents: a type that reads
// `ctx.getElement` without declaring `connector` has an undeclared dependency and
// will not re-render when the elements it reads change. No comparison strategy
// can rescue that — only declaring it can.
export default function sameElement(prev, next) {
  if (prev.render !== next.render) return false
  if (prev.definition !== next.definition) return false
  if (prev.element !== next.element) return false
  if (prev.selected !== next.selected) return false
  if (prev.editing !== next.editing) return false

  if (next.definition.connector) return prev.getElement === next.getElement

  return true
}
