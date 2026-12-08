import { useEffect, useRef } from "react"
import styles from "./StickyNote.module.css"

// An EXAMPLE custom element — the kind a developer using the engine would write.
// It imports nothing from the engine's internals: it receives `properties`, the
// engine-computed `frame` and an optional edit session, spreads the frame
// (position + data-uuid, so selection and hit-testing just work), and draws
// itself. That's the whole contract — a third-party element is a plain component
// plus a definition, with no edits to the engine.
//
// `editing` is the in-place session for THIS note, or null: `{ onChange(value),
// onEnd() }`. The definition's `editing: { property: "text" }` is what tells the
// engine to open one on a double-click and which property the writes land on;
// drawing the editor is this component's job, which is why a custom type can
// make anything editable without the engine knowing what it is.

export default function StickyNote({ properties, editing, frame }) {
  const p = { color: "#ffe066", text: "", ...properties }

  const editor = useRef(null)

  // Take focus and select the existing text when the session OPENS, so typing
  // replaces it — the double-click-to-edit convention.
  //
  // The dep is a BOOLEAN, deliberately not `editing`: the engine rebuilds that
  // session object on every render, so keying off it would re-select the text
  // after every keystroke and leave a note that never holds more than one
  // character. The built-in text element learned this the same way.
  const isEditing = !!editing
  useEffect(() => {
    if (!isEditing) return
    editor.current?.focus()
    editor.current?.select()
  }, [isEditing])

  return (
    <div
      className={styles.sticky}
      {...frame}
      style={{ ...frame.style, "--color": p.color }}
    >
      {editing
        ? <textarea
            ref={editor}
            className={styles.editor}
            value={p.text}
            onChange={(e) => editing.onChange(e.target.value)}
            onBlur={() => editing.onEnd()}
            // Escape ends the session; Enter stays a newline, since a note is
            // prose rather than a single-line field.
            onKeyDown={(e) => { if (e.key === "Escape") editing.onEnd() }}
            // Keep caret placement and text selection away from the board:
            // otherwise a drag inside the textarea pans the canvas, and a tap
            // deselects the note, which closes the very session being used.
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          />
        : p.text}
    </div>
  )
}
