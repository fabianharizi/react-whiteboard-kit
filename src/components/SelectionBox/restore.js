// The patch that puts a drag's members back where they were at pointerdown,
// for an ABANDONED drag (a second finger took the camera, or the browser
// cancelled the touch). Every drag here writes "snapshot + total delta" as
// it goes, so the content on screen has already changed and must be written
// back, not merely left alone.
//
// `written` is the last patch the drag sent, and the restore writes exactly
// those properties, no more. History coalesces by which elements x which
// properties, so a restore with the same shape lands in the drag's own step,
// turning it into a no-op instead of opening a second step whose undo would
// put the drag back. (Writing whole snapshots looked simpler and did exactly
// that.) The one gap: coalescing also has a 400ms window, so a finger held
// still that long before the pinch leaves the drag and its restore as two
// steps.
//
// Null `written` means nothing has changed yet, the usual case: a second finger
// tends to land before the first has gone the 4px that makes a press a drag.
// Then there is nothing to put back, so it returns null and nothing is written.
export function restorePatch(written, members) {
  if (!written) return null
  const before = new Map(members.map(m => [m.uuid, m.properties]))
  return written.map(patch => ({
    uuid: patch.uuid,
    properties: Object.fromEntries(
      Object.keys(patch.properties).map(key => [key, before.get(patch.uuid)?.[key]])
    ),
  }))
}
