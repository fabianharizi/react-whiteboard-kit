import { useRef } from "react";
import UUID from "../methods/UUID";

// The command registry: every app function (verb) declared once as data, so
// each surface — shortcuts, buttons, future menus / context menu / palette —
// binds to the same declaration instead of re-implementing behavior.
//
// A command: { id, label, shortcut?, enabled?, run }
//   - shortcut: string or array of strings ("mod+c", ["delete","backspace"]);
//     consumed by useShortcuts with exact modifier matching. `mod` is Ctrl or
//     Cmd, whichever the user pressed — see methods/shortcuts.js.
//   - enabled:  optional predicate; falsy result blocks run() everywhere
//     (shortcuts no-op, buttons/menus can gray out).
//
// Commands are verbs (fire-and-forget). Tools are modes and stay in toolset.js;
// a command MAY activate a mode, never the reverse.

export default function useCommands({ registry, content, selectedElements, selectElements, getElement, addElements, deleteElements, camera, zoomTo, undo, redo, canUndo, canRedo, pointerSession }) {
  // Clipboard is copy/paste-internal state — it lives here, not in App.
  const clipboard = useRef(null);

  const hasSelection = () => selectedElements.length > 0;

  // A pointer gesture is an UNCOMMITTED TRANSACTION, so undo/redo stands down
  // while one is in flight. A drag snapshots geometry at pointerdown and writes
  // "snapshot + total delta from the press point" on every move, so it has no
  // idea history moved underneath it: an undo mid-drag visibly lands, then the
  // very next mouse move silently overwrites it — and costs a history entry
  // doing so, because the undo reset the coalescing key. Undo twice and the edit
  // before the drag becomes unreachable. Every other canvas tool blocks here for
  // the same reason.
  const idle = () => !pointerSession || pointerSession.isIdle();

  // Properties are otherwise flat, so a spread is enough — except for a path's
  // `points`, where a shared array reference would let a later edit reach back
  // into the clipboard (or vice versa).
  const cloneProperties = (properties) => ({
    ...properties,
    ...(properties.points ? { points: properties.points.map(p => ({ ...p })) } : {}),
  });

  // Type + properties snapshots of the current selection. `source` keeps the
  // copied element's uuid so bindings can be remapped at spawn (fresh uuids are
  // minted then). A connector's snapshot bakes its resolved geometry and keeps a
  // binding only when its target is also in the selection (snapshotConnector) —
  // a connector copied without its target pastes detached, never silently bound
  // to the original. Non-connectors just get a deep-enough clone.
  const snapshotSelection = () => {
    const selected = new Set(selectedElements);
    return selectedElements
      .map(getElement)
      .filter(Boolean)
      .map(el => {
        // A shallow copy leaves array-valued properties (a path's `points`)
        // aliased between the snapshot and the live element, so clone those.
        const properties = cloneProperties(el.properties);
        const connectorPatch = registry.snapshotConnector(el, selected, getElement);
        return {
          type: el.type,
          source: el.uuid,
          properties: connectorPatch ? { ...properties, ...connectorPatch } : properties,
        };
      });
  };

  // Materialize snapshots as new elements, offset so they don't cover their
  // sources; addElements selects exactly the spawned set. Uuids are minted for
  // the whole batch first so a connector's kept bindings remap onto the spawned
  // copies (remapConnector); a non-connector contributes no binding patch.
  const spawnItems = (items) => {
    const minted = new Map(items.map(item => [item.source, UUID.generate(item.type.slice(0, 4))]));

    addElements(items.map(item => ({
      type: item.type,
      uuid: minted.get(item.source),
      properties: {
        ...item.properties,
        // Each kind offsets itself. This used to add 20 to four hardcoded
        // coordinates, which a path (which has none) turned into NaN.
        ...registry.geometryOf(item).translate(item.properties, 20, 20),
        ...(registry.remapConnector(item, minted) ?? {}),
      }
    })));
  };

  // Declared so every surface can render them before they work; `run` lands
  // later. Disabled on purpose — a menu item that looks live but does nothing
  // is worse than a grey one. Filling one in = replace `enabled` and `run`.
  const pending = (id, label, shortcut) => ({ id, label, shortcut, enabled: () => false, run: () => {} });

  const commands = [
    // History first — this is also the order a future menu renders in.
    // useContent coalesces writes, so one drag or typing burst is one step.
    {
      id: "undo",
      label: "Undo",
      shortcut: "mod+z",
      enabled: () => canUndo && idle(),
      run: undo,
    },
    {
      id: "redo",
      label: "Redo",
      shortcut: ["mod+shift+z", "mod+y"],
      enabled: () => canRedo && idle(),
      run: redo,
    },
    {
      id: "delete",
      label: "Delete",
      shortcut: ["delete", "backspace"],
      enabled: hasSelection,
      run: () => deleteElements(selectedElements),
    },
    {
      id: "copy",
      label: "Copy",
      shortcut: "mod+c",
      enabled: hasSelection,
      run: () => { clipboard.current = snapshotSelection(); },
    },
    {
      id: "cut",
      label: "Cut",
      shortcut: "mod+x",
      enabled: hasSelection,
      run: () => {
        clipboard.current = snapshotSelection();
        deleteElements(selectedElements);
      },
    },
    {
      id: "paste",
      label: "Paste",
      shortcut: "mod+v",
      enabled: () => !!clipboard.current?.length,
      run: () => spawnItems(clipboard.current),
    },
    {
      id: "duplicate",
      label: "Duplicate",
      shortcut: "mod+d",
      enabled: hasSelection,
      run: () => spawnItems(snapshotSelection()),   // clipboard untouched
    },
    {
      id: "zoom-in",
      label: "Zoom in",
      shortcut: "mod+=",
      run: () => zoomTo(camera.zoom * 1.25),
    },
    {
      id: "zoom-out",
      label: "Zoom out",
      shortcut: "mod+-",
      run: () => zoomTo(camera.zoom / 1.25),
    },
    {
      id: "zoom-reset",
      label: "Zoom to 100%",
      shortcut: "mod+0",
      run: () => zoomTo(1),
    },

    // --- Not implemented yet -------------------------------------------------
    // The context menu renders these greyed. Note useShortcuts preventDefaults a
    // matched combo even when disabled, so these keys are already the app's.
    //
    // Live since M5: with one finger panning, a touchscreen has no marquee, and
    // this (from the long-press menu) is its one way to select more than one
    // element. Selection is view state, so it writes no history.
    {
      id: "select-all",
      label: "Select all",
      shortcut: "mod+a",
      enabled: () => content.length > 0,
      run: () => selectElements(content.map(el => el.uuid)),
    },
    // paste-here wants the world point under the cursor; spawnItems would need a
    // position parameter instead of its hardcoded +20 offset.
    pending("paste-here", "Paste here"),
    // Content array order IS z-order (see hitTest.js), but useContent exposes no
    // reorder mutator yet — these need one that goes through `mutate` to be undoable.
    pending("bring-front", "Bring to front", "mod+shift+]"),
    pending("bring-forward", "Bring forward", "mod+]"),
    pending("send-backward", "Send backward", "mod+["),
    pending("send-back", "Send to back", "mod+shift+["),
    pending("group", "Group", "mod+g"),
    pending("ungroup", "Ungroup", "mod+shift+g"),
  ];

  // For buttons/menus: run a command by id, honoring its enabled predicate.
  const runCommand = (id) => {
    const command = commands.find(c => c.id === id);
    if (!command || command.enabled?.() === false) return;
    command.run();
  };

  return {
    "commands": commands,
    "runCommand": runCommand
  };
}
