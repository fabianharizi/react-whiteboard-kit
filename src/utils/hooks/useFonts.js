import { createContext, useContext } from "react"
import { SYSTEM_FONT_SET } from "../methods/fonts"

// The instance's font set — `{ families, stack(family) }`, built by <Whiteboard>
// from its `fonts` prop. Both readers are components (the Properties picker and
// the Text element), so context reaches them; nothing here needs a hook
// parameter the way the registry does.
//
// Unlike useRegistry this does NOT throw when there's no provider. A missing
// registry is a bug — there is no sensible "default type set". A missing font
// list just means "whatever the OS has", which is a correct answer, and it keeps
// element components renderable in isolation (which is exactly what the
// static-markup tests do).
//
// No JSX in this file, so it stays `.js` and react-refresh's
// only-export-components rule doesn't apply to the provider + hook pair.

const FontsContext = createContext(SYSTEM_FONT_SET)

export const FontsProvider = FontsContext.Provider

export function useFonts() {
  return useContext(FontsContext)
}

export default FontsContext
