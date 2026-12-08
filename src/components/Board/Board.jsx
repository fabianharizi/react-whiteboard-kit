import styles from './Board.module.css'
import Elements from '../Elements/Elements'
import { useRegistry } from '../../elements/RegistryContext'
import SelectionBox from '../SelectionBox/SelectionBox'
import Preview from '../Preview/Preview'

// The board is the camera viewport: it clips, carries the camera CSS variables,
// and receives all pointer/wheel input. The world div inside it is translated
// and scaled by the camera; its children are positioned in world coordinates.

export default function Board({boardRef, content, camera, toWorld, preview, selectedElements, getElement, updateElements, hitTest, selectionInteractive, editingElement, onEditStart, onEditEnd, pointerSession}){
  const registry = useRegistry()

  // The SelectionBox works on effective geometry: a connector's endpoints resolve
  // against the live content, so bounds/handles sit where it renders.
  const lookup = (uuid) => content.find(el => el.uuid === uuid)

  // The in-place edit session, assembled here because Board already owns the
  // write path. Edits go through updateElements like every other mutation.
  //
  // WHICH property the edit writes comes from the element's `editing` facet, so
  // this file doesn't need to know that a text element stores `content` while a
  // sticky note stores `text`. No facet means the type isn't editable and no
  // session is built, which is also the guard for a stale uuid.
  const editTarget = editingElement ? getElement(editingElement) : null
  const editProperty = registry.editPropertyOf(editTarget)

  const editing = editProperty ? {
    uuid: editingElement,
    onChange: (value) => updateElements([{ uuid: editingElement, properties: { [editProperty]: value } }]),
    onEnd: onEditEnd,
  } : null

  return (
    <div
      className={styles.board}
      ref={boardRef}
      style={{
        '--cam-x': camera.x + 'px',
        '--cam-y': camera.y + 'px',
        '--cam-zoom': camera.zoom,
      }}
    >
      <div className={styles.world}>
        <Elements content={content} selectedElements={selectedElements} editing={editing} />
        {preview && <Preview {...preview} />}
        {selectedElements.length > 0 && <SelectionBox
          elements={selectedElements.map(getElement).filter(Boolean).map(el => registry.resolveElement(el, lookup))}
          zoom={camera.zoom}
          toWorld={toWorld}
          updateElements={updateElements}
          hitTest={hitTest}
          interactive={selectionInteractive}
          onActivate={onEditStart}
          session={pointerSession}
        />}
      </div>
    </div>
  )
}
