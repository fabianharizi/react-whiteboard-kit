import './App.css'
import { Whiteboard, SYSTEM_FONTS } from './index'
import sticky from './elements/sticky'

// The demo host: a full-viewport page that mounts one <Whiteboard>. This is the
// consumer's role — size the container, pass content, register custom types.
//
// `sticky` is registered here through the public `elements` prop, exactly as a
// third party would, rather than being a built-in — the extension path,
// dogfooded. DEMO_CONTENT seeds one so it shows on load; you can also draw more
// with the sticky tool (N). Both the seed and the sticky registration are safe
// to delete.
// Module scope, not an inline `elementTypes={[sticky]}`: the prop is a dependency
// of the instance registry, so a fresh array each render would rebuild it every
// frame. This is the pattern a consumer should copy — hoist it, or useMemo it.
const ELEMENT_TYPES = [sticky];

// The families index.html actually loads, declared so the text picker offers
// them. THIS IS THE HOST'S JOB and the split is deliberate: the <link> puts the
// faces on the page, this tells the engine they exist. The engine itself loads
// nothing, so a consumer who deletes both still gets a working picker over the
// system families. `fonts` is a dependency like `elements`, so it's hoisted too.
const FONTS = [
  ...SYSTEM_FONTS,
  { family: "DM Sans", fallback: "sans-serif" },
  { family: "Inter", fallback: "sans-serif" },
  { family: "Playfair Display", fallback: "serif" },
  { family: "JetBrains Mono", fallback: "monospace" },
  // The one that actually feels like a whiteboard.
  { family: "Caveat", fallback: "cursive" },
];

const DEMO_CONTENT = [
  {
    type: "sticky",
    uuid: "demo-sticky",
    properties: {
      startX: 160, startY: 140, endX: 380, endY: 300,
      color: "#ffe066",
      text: "I'm a custom element.\n\nRegistered through the\n<Whiteboard elementTypes> prop —\nno engine edits.",
    },
  },
];

export default function App(){
  return (
    <div className="page">
      {/* Not decoration: it pushes the board off the viewport's top-left, which
          is the layout a real embedder has and the one that used to be broken.
          See the note in App.css. */}
      <header className="header">
        <strong>react-whiteboard-kit</strong>
        <span>demo host — the board sits below this bar on purpose</span>
      </header>

      <div className="host">
        <Whiteboard defaultContent={DEMO_CONTENT} elementTypes={ELEMENT_TYPES} fonts={FONTS} />
      </div>
    </div>
  )
}
