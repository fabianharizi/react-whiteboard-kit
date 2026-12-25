import { useRef } from 'react';
import usePointer, { pansOnDrag } from '../hooks/usePointer';
import UUID from '../methods/UUID'

// The line-draw gesture: drag from one point to another, binding either end to
// a bindable element under the cursor so the finished connector tracks it.
//
// It serves ANY type whose definition declares `create: "line"`, not just the
// built-in — the active type comes in as `type` and its create-time defaults
// come from the registry, the same way useBoxTool works. The gesture's OUTPUT
// shape is part of what `create: "line"` means: startX/startY/endX/endY plus
// startBinding/endBinding, which is the contract defineElement documents.
//
// `hitTest(worldX, worldY, coarse)` is the same closure the SelectionBox
// endpoint drag uses (Whiteboard owns it), so drawing a line and re-dragging its
// endpoint agree on what binds where — including the zoom-scaled pick radius and
// the wider one a fingertip gets.

export default function useLineTool(registry, ref, active, type, hitTest, toWorld, enablePreview, disablePreview, addElements, setActiveTool, session) {
  // World position of the pointerdown — the line's start endpoint, snapped to
  // the bind anchor when the press lands on a bindable element.
  const start = useRef({ x: 0, y: 0 })
  const startBinding = useRef(null)

  usePointer(ref, {
    active: active,
    cursor: "crosshair",
    onDown: (p) => {
      const w = toWorld(p.x, p.y)
      const hit = hitTest(w.x, w.y, pansOnDrag(p.pointerType))
      startBinding.current = hit ? { uuid: hit.uuid, side: hit.side } : null
      start.current = hit ? hit.anchor : w
    },
    onMove: (p) => {
      if(!p.hasDragged) return;
      const cur = toWorld(p.x, p.y)

      // Snap the ghost to the anchor it would bind to and ring that anchor, so
      // the pending attachment is visible while drawing — not a surprise on
      // release. The start anchor stays ringed for a draw that began bound.
      const hit = hitTest(cur.x, cur.y, pansOnDrag(p.pointerType))
      const end = hit ? hit.anchor : cur
      const anchors = [
        ...(startBinding.current ? [start.current] : []),
        ...(hit ? [hit.anchor] : []),
      ]

      enablePreview(type, start.current.x, start.current.y, end.x, end.y, { anchors })
    },
    onUp: (p) => {
      const cur = toWorld(p.x, p.y)
      // Click-no-drag commits a default stub; only a real drag can bind the end.
      const endHit = p.hasDragged ? hitTest(cur.x, cur.y, pansOnDrag(p.pointerType)) : null
      const end = endHit ? endHit.anchor
        : p.hasDragged ? cur
        : { x: start.current.x + 100, y: start.current.y }

      addElements([{
        type,
        uuid: UUID.generate(type.slice(0, 4)),
        // Registry create-defaults (routing, stroke, heads), then this draw's
        // endpoints and bindings on top.
        properties: {
          ...(registry.definitionOf(type)?.defaults ?? {}),
          startX: start.current.x,
          startY: start.current.y,
          endX: end.x,
          endY: end.y,
          startBinding: startBinding.current,
          endBinding: endHit ? { uuid: endHit.uuid, side: endHit.side } : null,
        }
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
