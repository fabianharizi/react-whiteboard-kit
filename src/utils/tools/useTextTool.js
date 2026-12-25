import { useRef } from 'react';
import usePointer from '../hooks/usePointer';
import UUID from '../methods/UUID'

// The text-draw gesture: drag out a box, or click for a default-sized one.
//
// Serves ANY type declaring `create: "text"`. Its output shape is the two stored
// corners, like the box gesture — what distinguishes it is the default size on a
// click (wide and short, since text is a line of words) and that the commit is
// expected to be editable in place.

export default function useTextTool(registry, ref, active, type, toWorld, enablePreview, disablePreview, addElements, setActiveTool, session) {
  // World position of the pointerdown — the text box's anchored corner.
  const start = useRef({ x: 0, y: 0 })

  usePointer(ref, {
    active: active,
    cursor: "crosshair",
    onDown: (p) => {
      start.current = toWorld(p.x, p.y)
    },
    onMove: (p) => {
      if(!p.hasDragged) return;
      const cur = toWorld(p.x, p.y)
      // Preview under the ACTIVE type, so the definition being drawn decides what
      // its ghost looks like (text's is a dashed box) rather than this tool
      // borrowing another type's name to get the look it wanted.
      enablePreview(type, start.current.x, start.current.y, cur.x, cur.y)
    },
    onUp: (p) => {
      const cur = toWorld(p.x, p.y)
      const coords = {
        startX: start.current.x,
        startY: start.current.y,
        endX: p.hasDragged ? cur.x : start.current.x + 200,
        endY: p.hasDragged ? cur.y : start.current.y + 50,
      }

      addElements([{
        type,
        uuid: UUID.generate(type.slice(0, 4)),
        // Create-defaults come from the registry; the drawn box goes on top.
        properties: { ...(registry.definitionOf(type)?.defaults ?? {}), ...coords },
      }])
      disablePreview()
      setActiveTool("select")
    },
    // Abandoned (a second finger took the camera, or the browser cancelled the
    // touch): drop the ghost and commit nothing. The tool stays active, so the
    // user can still draw once the pinch is over.
    onCancel: () => {
      disablePreview()
    }
  }, session)
}
