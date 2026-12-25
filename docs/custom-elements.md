# Building a custom element type

Anything you can render as a React component can live on the whiteboard. This guide builds a **sticky note** from nothing: a coloured square you can draw, move, resize, rotate, connect lines to, and double-click to type into. It's the same sticky note that's in the demo, so you can compare against working code in `src/elements/`.

You'll write two things: a **component** that draws one note, and a **definition** that tells the board how notes behave. The board does the rest: selection, dragging, resizing, rotation, undo, copy and paste, the properties panel and the toolbar button.

## 1. The component

A note is a `div` with its text in it. The board positions it, so the component's only job is to look like a note:

```jsx
// StickyNote.jsx
import styles from "./StickyNote.module.css";

export default function StickyNote({ properties, frame }) {
  const p = { color: "#ffe066", text: "", ...properties };
  return (
    <div className={styles.sticky} {...frame} style={{ ...frame.style, "--color": p.color }}>
      {p.text}
    </div>
  );
}
```

`frame` comes from the board (step 3). Spread it onto your root node: it carries the position and the `data-uuid` attribute the board uses to tell which element was clicked. If you add a `style` of your own, merge it with `frame.style` as above, or the position is lost.

## 2. The stylesheet

`frame` sets five CSS variables. Your stylesheet decides what to do with them, and for a box that's always the same five lines:

```css
/* StickyNote.module.css */
.sticky {
  /* Position: from the frame. */
  position: absolute;
  left: var(--x);
  top: var(--y);
  width: var(--width);
  height: var(--height);
  rotate: var(--rotation, 0deg);

  /* Everything else is the note's own look. */
  box-sizing: border-box;
  padding: 12px;
  background-color: var(--color);
  color: #33312a;
  border-radius: 2px;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.28);
  font-size: 14px;
  white-space: pre-wrap;
  overflow: hidden;
}
```

The variables are in **world units**: the board zooms the whole canvas, so you never deal with the zoom level yourself.

## 3. The definition

```jsx
// sticky.jsx
import { defineElement, boxFrame } from "react-whiteboard-kit";
import { StickyNote as StickyIcon } from "lucide-react";
import StickyNote from "./StickyNote";

export const sticky = defineElement({
  type: "sticky",

  render: (el, ctx) => (
    <StickyNote
      properties={el.properties}
      frame={boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })}
    />
  ),

  geometry: "box",
  defaults: { color: "#ffe066", text: "New note" },
  tool: { icon: StickyIcon, label: "Sticky note", shortcut: "n", create: "box" },
});
```

Line by line:

- **`type`** is stored on every note. Choose it once; saved documents depend on it.
- **`render`** is called with the element and a context. `boxFrame` turns the element's two stored corners into the `frame` the component spreads. Note where the uuid comes from: **the element**, not `ctx`. Leave it out and your notes render but can't be clicked.
- **`geometry: "box"`** says a note is stored as two corners. That one line is what gives you moving, resizing, rotating and group selection.
- **`defaults`** are the properties a freshly drawn note gets.
- **`tool`** adds a toolbar button. `create: "box"` means the user drags out a rectangle (or clicks for a 100×100 note), and the board writes the corners into your `defaults`. The icon can be any component; the board uses `lucide-react` for its own.

## 4. Register it

```jsx
import { Whiteboard } from "react-whiteboard-kit";
import "react-whiteboard-kit/style.css";
import { sticky } from "./sticky";

// Outside the component: the board rebuilds its type registry whenever this
// array changes identity, so a fresh array every render is wasted work.
const ELEMENT_TYPES = [sticky];

export default function App() {
  return (
    <div style={{ position: "relative", height: "100dvh" }}>
      <Whiteboard elementTypes={ELEMENT_TYPES} />
    </div>
  );
}
```

Press `N`, drag, and you have a note. Select it and drag, resize or rotate it; `Ctrl/Cmd+D` duplicates it, `Ctrl/Cmd+Z` undoes. None of that is code you wrote.

## 5. Let lines attach

```js
bindable: true,
```

Now a line drawn from or to a note snaps to the middle of its nearest side and stays attached as the note moves, resizes and rotates.

## 6. Panel fields

Select a note and the properties panel is empty, because the definition hasn't said what to show. Add a `schema`:

```js
schema: [
  "position", "size", "rotation",                         // built-in fields, by name
  { key: "color", label: "Color", type: "color" },         // fields of your own
  { key: "text", label: "Note", type: "textarea", default: "" },
],
```

Built-in fields are named; the full list is in the [API reference](./api.md#built-in-panel-fields). An inline field names the `key` it edits and the control to use. Panel edits are undoable like everything else.

## 7. Edit in place

Typing into the panel works, but a note should be typed into directly. Declare which property a double-click edits:

```js
editing: { property: "text" },
```

and pass the session to the component:

```jsx
render: (el, ctx) => (
  <StickyNote
    properties={el.properties}
    editing={ctx.editing}
    frame={boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })}
  />
),
```

`ctx.editing` is `null` except on the one element being edited, where it's `{ onChange, onEnd }`. The board decides when editing starts and stops, and where the text is saved. Your component decides what the editor looks like:

```jsx
import { useEffect, useRef } from "react";

export default function StickyNote({ properties, editing, frame }) {
  const p = { color: "#ffe066", text: "", ...properties };
  const editor = useRef(null);

  // Key on a BOOLEAN. `editing` is a new object every render, so depending on
  // it would re-select the text after every keystroke.
  const isEditing = !!editing;
  useEffect(() => {
    if (!isEditing) return;
    editor.current?.focus();
    editor.current?.select();
  }, [isEditing]);

  return (
    <div className={styles.sticky} {...frame} style={{ ...frame.style, "--color": p.color }}>
      {editing ? (
        <textarea
          ref={editor}
          className={styles.editor}
          value={p.text}
          onChange={(e) => editing.onChange(e.target.value)}
          onBlur={() => editing.onEnd()}
          onKeyDown={(e) => { if (e.key === "Escape") editing.onEnd(); }}
          // Keep presses inside the textarea away from the board, or a drag to
          // select text would move the canvas and a click would deselect the note.
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        p.text
      )}
    </div>
  );
}
```

Make the editor look like the static text, so nothing jumps when editing starts:

```css
.editor {
  display: block;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: inherit;
  resize: none;
  overflow: hidden;
  /* Text inside the board is unselectable by default; an editor needs it back. */
  -webkit-user-select: text;
  user-select: text;
}
```

Typing is safe from the board's shortcuts: they're ignored while a text field has focus. On a phone, a double-tap opens the editor, and the board zooms and pans so the text stays readable and above the keyboard.

## 8. The drag ghost

While the user drags out a new note, the board draws a preview. With no `preview` in the definition, the preview **is** a note, rendered from `defaults`, which is usually exactly right. To draw something else, see [`preview`](./api.md#preview).

## 9. TypeScript

```ts
type StickyProps = {
  startX: number; startY: number; endX: number; endY: number;
  rotation?: number;
  color: string;
  text: string;
};

export const sticky = defineElement<StickyProps>({ /* as above */ });
```

`el.properties` is now typed in `render`, and `editing: { property: "txt" }` is a compile error. For a list of differently-typed definitions, use `AnyElementDefinition[]`.

---

## Things to know

**Hooks.** Each element's `render` runs inside its own memoised component, so hooks technically work there. Prefer what the guide does: return a component and use hooks inside it. Lint rules can't tell that a function named `render` is a component, and will flag hooks in it.

**Re-rendering.** An element re-renders when its own properties, its selection or its edit session change, not when other elements change. If your `render` reads other elements through `ctx.getElement`, declare a [`connector`](./api.md#connector) so the board knows to re-render it when they change.

**Saved properties.** Whatever you put in `properties` is saved with the document, so keep it JSON-serialisable: no functions, class instances or DOM nodes. A property that's absent should fall back to something sensible in your component, because documents saved before you added it won't have it.

**Pointer events.** The board's selection box covers a selected element, so interactive content inside your component (buttons, inputs) is only reachable while it's being edited, or if you stop propagation on it as the textarea above does.

**Beyond boxes.** `create: "line"` and `create: "pen"` work for custom types too, with `geometry: "segment"` and `"path"`. But `boxFrame` is for boxes only, so those types have to position their own `<svg>`: compute the bounding box of the points, draw the path relative to it, put `data-uuid` on the root, and give the root `pointer-events: none` with a wider invisible stroke that has `pointer-events: stroke`, so the empty space around a diagonal line doesn't catch clicks. The built-in line and pen in `src/components/` show how. A helper for this is planned.
