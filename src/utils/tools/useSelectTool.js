import { useRef } from 'react';
import usePointer, { pansOnDrag } from '../hooks/usePointer';

// This hook is used to implement the "Select" tool.
//
// A TAP selects one element, and on empty canvas deselects. What a DRAG does
// depends on the input (see pansOnDrag): a mouse or stylus draws a marquee and
// selects everything it overlaps; a FINGER pans the canvas, which is the Figma
// model — one finger moves the board.
//
// Dragging a SELECTED element still moves it, with no arbitration needed here:
// that press lands on the SelectionBox overlay, which has its own pointer
// handling. Only empty canvas and unselected elements reach this hook, so
// "one finger pans, but drags the thing you've selected" falls out of the
// existing routing rather than being special-cased.
//
// Marquee bounds come from the passed `registry` (a connector's endpoints
// resolve, then the element's geometry kind gives the box).

export default function useSelectTool(registry, ref, active, content, selectElements, toWorld, panBy, enablePreview, disablePreview, session) {
  // World position of the pointerdown — the marquee's anchored corner.
  const start = useRef({ x: 0, y: 0 })

  // Last screen position of a pan. Panning applies INCREMENTAL deltas rather
  // than a total offset, because the camera moves under the pointer as it goes —
  // the same reason useMoveTool does.
  const last = useRef({ x: 0, y: 0 })

  // Decided once at pointerdown and held for the whole gesture, so a drag can't
  // change its mind halfway through.
  const panning = useRef(false)

  usePointer(ref, {
    active: active,
    cursor: "default",
    onDown: (p) => {
      panning.current = pansOnDrag(p.pointerType)
      start.current = toWorld(p.x, p.y)
      last.current = { x: p.x, y: p.y }
    },
    onMove: (p) => {
      if(!p.hasDragged) return;

      if (panning.current) {
        panBy(p.x - last.current.x, p.y - last.current.y)
        last.current = { x: p.x, y: p.y }
        return
      }

      const cur = toWorld(p.x, p.y)
      enablePreview("select", start.current.x, start.current.y, cur.x, cur.y)
    },
    onUp: (p) => {
      disablePreview()

      // A pan selects nothing — it moved the camera, not a marquee. The tap that
      // deselects is handled in onClick, which usePointer skips after a drag, so
      // panning never clears the selection either.
      if (panning.current) {
        panning.current = false
        return
      }

      // A plain click is handled in onClick; only a drag marquees.
      if (!p.hasDragged) return;

      // Marquee rect in world coords — the space elements are stored in.
      const cur = toWorld(p.x, p.y)
      const marquee = {
        left: Math.min(start.current.x, cur.x),
        top: Math.min(start.current.y, cur.y),
        right: Math.max(start.current.x, cur.x),
        bottom: Math.max(start.current.y, cur.y),
      }

      // Select every element whose bounding box overlaps the marquee (partial
      // or full); an empty result deselects all. The SelectionBox renders the
      // group box from the selection itself. A connector's bound endpoints
      // resolve to their targets' anchors — the marquee must test where it renders.
      const lookup = (uuid) => content.find(el => el.uuid === uuid)
      selectElements(content
        .filter(el => {
          const properties = registry.effectiveProperties(el, lookup);
          // NOTE: `bounds` ignores rotation, so a rotated element is still
          // marquee-tested by its unrotated box — a known issue, preserved here
          // deliberately. Switching to `cornersOf` is the one-line fix.
          const { left, top, right, bottom } = registry.geometryOf(el).bounds(properties);

          // AABB overlap: the two boxes intersect on both axes.
          return left < marquee.right
            && right > marquee.left
            && top < marquee.bottom
            && bottom > marquee.top;
        })
        .map(el => el.uuid))
    },
    onClick: (p) => {
      const el = p.target?.closest('[data-uuid]');
      selectElements(el ? [el.getAttribute('data-uuid')] : []);
      disablePreview()
    },
    // Abandoned mid-marquee or mid-pan: the marquee selects nothing, and a pan
    // simply stops where it is (the camera isn't content, so there's nothing
    // to put back).
    onCancel: () => {
      panning.current = false
      disablePreview()
    }
  }, session)
}
