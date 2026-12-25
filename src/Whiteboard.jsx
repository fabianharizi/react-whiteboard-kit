import { useEffect, useMemo, useRef, useState } from 'react';
import { createPointerSession, pansOnDrag } from './utils/hooks/usePointer';
import { readableZoom } from './utils/methods/camera';
import { FontsProvider } from './utils/hooks/useFonts';
import { createFontSet, SYSTEM_FONTS } from './utils/methods/fonts';
import styles from './Whiteboard.module.css';
import { createRegistry, BUILTIN_ELEMENTS } from './elements';
import { RegistryProvider } from './elements/RegistryContext';
import Board from './components/Board/Board';
import Toolbar from './components/Toolbar/Toolbar';
import Properties from './components/Properties/Properties';
import ZoomBar from './components/ZoomBar/ZoomBar';
import ContextMenu from './components/ContextMenu/ContextMenu';
import useContent from './utils/hooks/useContent';
import useCamera from './utils/hooks/useCamera';
import useTouchGestures from './utils/hooks/useTouchGestures';
import useKeepInView from './utils/hooks/useKeepInView';
import usePreview from './utils/hooks/usePreview';
import useSelectTool from './utils/tools/useSelectTool';
import useMoveTool from './utils/tools/useMoveTool';
import useBoxTool from './utils/tools/useBoxTool';
import useLineTool from './utils/tools/useLineTool';
import useTextTool from './utils/tools/useTextTool';
import usePenTool from './utils/tools/usePenTool';
import useShortcuts from './utils/hooks/useShortcuts';
import useCommands from './utils/hooks/useCommands';
import useContextMenu from './utils/hooks/useContextMenu';
import { bindTargetAt } from './utils/methods/hitTest';

const SELECTION_TOOLS = ['select', 'move'];

// The default for `elementTypes`, hoisted to module scope on purpose. As an
// inline `elementTypes = []` default it would be a NEW array on every render, so
// the registry useMemo below would miss every time and rebuild — for the common
// case of a whiteboard with no custom types at all.
const NO_ELEMENT_TYPES = [];

// Default `fonts`, hoisted for the same reason as NO_ELEMENT_TYPES: it's a useMemo
// dependency, and an inline default would miss the memo on every render.
const DEFAULT_FONTS = SYSTEM_FONTS;

// The embeddable whiteboard — the engine's public entry point.
//
//   defaultContent   initial elements for UNCONTROLLED use: the canvas owns its
//                    content state; `onChange` reports every change back out.
//   content          CONTROLLED use: pass this (with onChange) and the parent owns
//                    content — the prop is what renders, so the canvas only moves
//                    when the parent feeds an edit back. Declining one, filtering
//                    it, or ignoring it entirely (a read-only board) all work by
//                    doing nothing. When present it wins over defaultContent.
//                    `null` is controlled with an empty document, so a host can
//                    pass it while loading; `undefined` is uncontrolled.
//   onChange(content) called whenever content changes (not on mount). In
//                    controlled use this is the ONLY way the canvas changes:
//                    store what it hands you, or don't, and that's the answer.
//   onSelectionChange(uuids) called when the selection changes (not on mount).
//                    Compared by VALUE, so re-clicking the same element is
//                    silent. Selection is view state the engine owns; this
//                    reports it, it doesn't drive it.
//   elementTypes     custom element DEFINITIONS (from defineElement), added to
//                    the built-ins for THIS instance's registry only — two
//                    whiteboards can carry different type sets. Named for what it
//                    holds: `content` is the elements on the canvas, this is the
//                    kinds of thing that may go on it. 0.1 only ADDS to the
//                    built-ins; there is no way to remove or replace them.
//                    Pass a STABLE array: a module constant, or useMemo. It's a
//                    dependency like any other, and an inline `[myType]` literal
//                    is a new array every render, which rebuilds the registry
//                    (and changes the context value under every panel) on every
//                    frame of a drag.
//   fonts            which typefaces the text picker offers, e.g.
//                    [...SYSTEM_FONTS, "Inter"]. The engine LOADS NOTHING —
//                    declaring a family only tells the picker it exists; putting
//                    the face on the page stays the host's job. Defaults to
//                    system families, which need no network. Pass a STABLE array,
//                    same rule as `elements`.
//   theme            optional token overrides, e.g. { accent: "#e11", surface:
//                    "#0b0b12" }. Each key maps to the `--wb-<key>` CSS variable
//                    on the root (a full `--wb-…` key is passed through as-is);
//                    tokens cascade to every panel and canvas element. Equivalent
//                    to setting the same variables via `style`.
//   className/style  applied to the root, which fills its positioned parent.
//
// The instance registry is the spine: provided to child components via context
// and passed to the hooks and pure helpers (which can't read context) as an
// argument, so nothing reaches for a module-level global.
// Map a `theme` object to CSS custom properties: `accent` → `--wb-accent`, and a
// key already in `--wb-…` form is kept verbatim.
function themeVars(theme) {
  if (!theme) return null;
  const out = {};
  for (const [key, value] of Object.entries(theme)) {
    out[key.startsWith("--") ? key : `--wb-${key}`] = value;
  }
  return out;
}

export default function Whiteboard({ defaultContent = [], content, onChange, onSelectionChange, elementTypes = NO_ELEMENT_TYPES, fonts = DEFAULT_FONTS, theme, className, style }) {
  const boardRef = useRef(null);
  // The focusable instance root. Keyboard shortcuts attach here (not window), so
  // two whiteboards on a page don't share key handling — only the focused one
  // responds. A canvas pointerdown focuses it (below).
  const rootRef = useRef(null);

  // Built-ins + the consumer's custom types. Rebuilt only when `elementTypes`
  // changes IDENTITY — see the prop note above on keeping it stable.
  const registry = useMemo(() => createRegistry([...BUILTIN_ELEMENTS, ...elementTypes]), [elementTypes]);

  // The families this instance offers, resolved to CSS stacks once. Read from
  // context by the Properties picker and the Text element.
  const fontSet = useMemo(() => createFontSet(fonts), [fonts]);

  const [activeTool, setActiveTool] = useState("select");

  // This instance's pointer session — the state every usePointer on this canvas
  // shares: the double-click pairing record, the gestures in flight, and who
  // owns the camera while two fingers are down. useState's lazy initialiser
  // rather than a ref, so it's created once AND readable during render without
  // reaching into `ref.current`.
  const [pointerSession] = useState(createPointerSession);
  // Controlled when `content` is passed, else uncontrolled from defaultContent.
  // `onChange` fires from useContent on internal edits only (never on the
  // controlled reconciliation), so external changes don't echo back.
  const {content: liveContent, selectedElements, getElement, addElements, selectElements, updateElements, deleteElements, undo, redo, canUndo, canRedo} = useContent(registry, content ?? defaultContent, content, onChange, onSelectionChange);
  const {camera, panBy, pinchBy, zoomTo, zoomToAt, toWorld} = useCamera(boardRef);
  useTouchGestures(boardRef, { panBy, pinchBy }, pointerSession);
  const {preview, enablePreview, disablePreview} = usePreview();

  // uuid of the element being edited in place, or null. Only text elements are
  // editable — SelectionBox reports the double-click, this decides what it means.
  const [editingElement, setEditingElement] = useState(null);
  const startEditing = (uuid, pointerType) => {
    // Editability is a property of the TYPE, declared by its `editing` facet.
    // This used to read `type === "text"`, which is why the sticky-note example
    // ignored a double-click even though holding text is its whole purpose.
    if (!registry.editPropertyOf(getElement(uuid))) return;

    // A finger opening an editor on small-looking text: zoom the CANVAS until it
    // reads 16px on screen, or iOS zooms the page when the editor focuses and
    // the board then blocks the pinch that would undo it (see readableZoom).
    // Done here, in the same handler that opens the session, so the new camera
    // and the editor commit in ONE render, before the editor's focus effect.
    //
    // The size is read off the element's own rendered node, which is what the
    // editor inherits, so any type with an editor gets this without declaring
    // its font anywhere. Touch only: a mouse user didn't ask to be zoomed.
    if (pansOnDrag(pointerType)) {
      const node = boardRef.current?.querySelector(`[data-uuid="${CSS.escape(uuid)}"]`);
      if (node) {
        const zoom = readableZoom(parseFloat(getComputedStyle(node).fontSize), camera.zoom);
        if (zoom > camera.zoom) {
          const r = node.getBoundingClientRect();
          zoomToAt(r.left + r.width / 2, r.top + r.height / 2, zoom);
        }
      }
    }

    setEditingElement(uuid);
  };

  // A session is only live while its element is still the selection. Clicking
  // away, switching tools and deleting all deselect, so deriving this closes the
  // session for every one of them — no sync effect, and no stale-uuid reopen.
  const editing = editingElement && selectedElements.includes(editingElement)
    ? editingElement
    : null;

  // ...and the on-screen keyboard mustn't hide it.
  useKeepInView(boardRef, editing, panBy);

  // One definition of "what would a line endpoint bind to at this world point",
  // shared by both binding gestures (drawing a line, dragging an endpoint), so
  // they agree — including the zoom-scaled pick radius and this instance's set
  // of bindable types. `coarse` widens that radius for a fingertip; the caller
  // passes it because only it knows which pointer is dragging.
  const hitTest = (wx, wy, coarse) => bindTargetAt(registry, liveContent, { x: wx, y: wy }, camera.zoom, coarse);

  // The command registry: every app verb declared once, consumed by shortcuts,
  // ZoomBar and the context menu.
  const {commands, runCommand} = useCommands({ registry, content: liveContent, selectedElements, selectElements, getElement, addElements, deleteElements, camera, zoomTo, undo, redo, canUndo, canRedo, pointerSession });

  // Right-click, or a long press with a finger: decides which menu it means
  // (and selects under the pointer when needed). The session lets a long press
  // cancel the tap or pan its finger had already started.
  const {contextMenu, closeContextMenu} = useContextMenu(boardRef, {
    selectionActive: SELECTION_TOOLS.includes(activeTool),
    selectedElements, selectElements, getElement, toWorld,
  }, pointerSession);

  useEffect(() => {
    if (selectedElements.length && !SELECTION_TOOLS.includes(activeTool)) selectElements([]);
  }, [activeTool, selectedElements]);

  // Install Tool Hooks. Element-creating tools are gated by their definition's
  // `create` gesture (from the registry) and told WHICH type is being drawn, so
  // adding a type of any gesture needs no wiring here. select/move aren't element
  // types, so they stay gated by name.
  // Every hook is mounted unconditionally and gated by the `active` boolean
  // (Rules of Hooks).
  const create = registry.definitionOf(activeTool)?.tool?.create;

  useSelectTool(registry, boardRef, activeTool === 'select', liveContent, selectElements, toWorld, panBy, enablePreview, disablePreview, pointerSession)
  useMoveTool(boardRef, activeTool === 'move', panBy, pointerSession)
  useBoxTool(registry, boardRef, create === 'box', activeTool, toWorld, enablePreview, disablePreview, addElements, setActiveTool, pointerSession)
  useLineTool(registry, boardRef, create === 'line', activeTool, hitTest, toWorld, enablePreview, disablePreview, addElements, setActiveTool, pointerSession)
  useTextTool(registry, boardRef, create === 'text', activeTool, toWorld, enablePreview, disablePreview, addElements, setActiveTool, pointerSession)
  usePenTool(registry, boardRef, create === 'pen', activeTool, toWorld, enablePreview, disablePreview, addElements, setActiveTool, pointerSession)

  useShortcuts(registry, rootRef, activeTool, setActiveTool, commands);

  // The stylesheet is a separate file (see the CSS delivery note in CLAUDE.md):
  // the built JS does NOT import it, deliberately, so the host controls when it
  // loads and can override it afterwards. The cost is that forgetting the import
  // produces a canvas with no positioning at all — every element stacked at the
  // top-left — which looks like a broken engine rather than a missing line. Say
  // so, with the line to add.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof getComputedStyle !== "function") return;
    if (getComputedStyle(root).getPropertyValue("--wb-stylesheet")) return;

    console.error(
      "[react-whiteboard-kit] Stylesheet not loaded — the canvas will render unpositioned.\n" +
      '  Add:  import "react-whiteboard-kit/style.css"'
    );
  }, []);

  // No browser page-zoom from a pinch that starts on the whiteboard's chrome
  // (toolbar, panel). The board already refuses it with `touch-action: none`,
  // and the root's `touch-action: pan-x pan-y` covers the rest everywhere that
  // honours it. WebKit (Safari, and so every browser on iOS) has historically
  // let a pinch through anyway, but it raises its own non-standard `gesture*`
  // events first, and cancelling those is what reliably stops it. Elsewhere
  // they never fire, so this is inert. Scoped to the root: the host page keeps
  // its own zoom.
  useEffect(() => {
    const root = rootRef.current;
    const block = (e) => e.preventDefault();
    root.addEventListener("gesturestart", block);
    root.addEventListener("gesturechange", block);
    return () => {
      root.removeEventListener("gesturestart", block);
      root.removeEventListener("gesturechange", block);
    };
  }, []);

  // Focus the instance so its shortcuts fire here — but not when the user is
  // engaging a control that needs its own focus (panel inputs, the in-canvas text
  // editor), which would otherwise steal the caret. Buttons don't keep focus, so
  // clicking a tool still activates the canvas.
  //
  // CAPTURE phase, deliberately: the board's pointer handler calls
  // stopPropagation() while a tool is active (usePointer), which would kill a
  // bubble-phase handler before the event reached this root. Capture runs on the
  // way down, before that, so a canvas press still focuses the instance.
  const focusSelf = (e) => {
    if (!e.target.closest('input, textarea, select, [contenteditable="true"]')) {
      rootRef.current?.focus({ preventScroll: true });
    }
  };

  return (
    <RegistryProvider value={registry}>
      <FontsProvider value={fontSet}>
      {/* Reachable with Tab (audit item 26): it was tabIndex -1, so a keyboard
          user could never focus the canvas and none of its shortcuts were
          reachable without a mouse. `application` tells a screen reader to
          pass keys through rather than use them for its own browsing, which is
          what a canvas with its own shortcuts needs. */}
      <div
        ref={rootRef}
        tabIndex={0}
        role="application"
        aria-label="Whiteboard"
        onPointerDownCapture={focusSelf}
        className={className ? `${styles.whiteboard} ${className}` : styles.whiteboard}
        style={{ ...themeVars(theme), ...style }}
      >
        <Board
          boardRef={boardRef}
          content={liveContent}
          camera={camera}
          toWorld={toWorld}
          preview={preview}
          selectedElements={selectedElements}
          getElement={getElement}
          updateElements={updateElements}
          // The selection box covers the element it wraps, so it has to stand
          // down while editing or the caret could never reach the textarea.
          hitTest={hitTest}
          selectionInteractive={activeTool === 'select' && !editing}
          editingElement={editing}
          onEditStart={startEditing}
          onEditEnd={() => setEditingElement(null)}
          pointerSession={pointerSession}
        />
        <div className={styles.interface}>
          <div className={styles.properties}>
            <Properties
              selectedElements={selectedElements}
              getElement={getElement}
              updateElements={updateElements}
            />
          </div>
          {/* One dock for both bottom bars, so they share a layout and can't
              overlap. See the note in Whiteboard.module.css. */}
          <div className={styles.dock}>
            <div className={styles.toolbar}>
              <Toolbar
                activeTool={activeTool}
                setActiveTool={setActiveTool}
              />
            </div>
            <div className={styles.zoombar}>
              <ZoomBar zoom={camera.zoom} commands={commands} runCommand={runCommand} />
            </div>
          </div>
          {/* Last, so it paints above the other panels. The first surface handed
              `commands` itself rather than just `runCommand` — a menu needs each
              command's label, shortcut and enabled() to render it. */}
          <ContextMenu
            menu={contextMenu}
            commands={commands}
            runCommand={runCommand}
            onClose={closeContextMenu}
          />
        </div>
      </div>
      </FontsProvider>
    </RegistryProvider>
  )
}
