// Type definitions for react-whiteboard-kit 0.1.
//
// Hand-written: the engine is plain JavaScript, and these describe its PUBLIC
// surface only, the five exports of src/index.js. Where a shape is internal
// (geometry kinds, the registry) it's typed as opaque rather than promised.

import type { CSSProperties, ComponentType, ReactNode } from "react";

// ---------------------------------------------------------------------------
// Content
// ---------------------------------------------------------------------------

/** Where a connector endpoint is attached: an element and one of its sides. */
export interface Binding {
  uuid: string;
  side: "top" | "right" | "bottom" | "left";
}

/**
 * One element on the canvas. `properties` belongs to the element's type, so its
 * shape varies; the engine reads only what the type's geometry and gesture
 * define (see `ElementDefinition.tool.create`).
 */
export interface WhiteboardElement<P extends Record<string, unknown> = Record<string, unknown>> {
  /** A registered type: a built-in ("rectangle", "oval", "line", "text", "path") or one of `elementTypes`. */
  type: string;
  /** Unique within the document. Opaque to the engine. */
  uuid: string;
  properties: P;
}

/** The document: an array of elements, in z-order (later draws on top). */
export type WhiteboardContent = WhiteboardElement[];

// ---------------------------------------------------------------------------
// Fonts and theme
// ---------------------------------------------------------------------------

/**
 * A typeface the text picker offers. A bare string is a family name with a
 * sans-serif fallback. Declaring a font only tells the picker it exists;
 * loading it onto the page is the host's job.
 */
export type FontEntry =
  | string
  | { family: string; stack: string }
  | { family: string; fallback?: string };

/** Sans, Serif and Mono as system stacks. Needs no network. */
export const SYSTEM_FONTS: ReadonlyArray<{ family: string; stack: string }>;

/**
 * Design tokens. Each key sets the `--wb-<key>` CSS variable on the root; a key
 * already spelled `--wb-…` passes through unchanged.
 */
export interface WhiteboardTheme {
  accent?: string;
  "accent-soft"?: string;
  surface?: string;
  grid?: string;
  "panel-bg"?: string;
  "panel-fg"?: string;
  font?: string;
  text?: string;
  handle?: string;
  bind?: string;
  [token: `--wb-${string}`]: string | undefined;
}

// ---------------------------------------------------------------------------
// <Whiteboard>
// ---------------------------------------------------------------------------

export interface WhiteboardProps {
  /** Initial content for an UNCONTROLLED board. Read once, on mount. */
  defaultContent?: WhiteboardContent | null;
  /**
   * Makes the board CONTROLLED: this prop is the state, and an edit only lands
   * if you pass the new content back. `null` means "controlled, nothing yet".
   */
  content?: WhiteboardContent | null;
  /** Fires on every content edit made on the board (not on content you pass in). */
  onChange?: (content: WhiteboardContent) => void;
  /** Fires when the selection changes, with the selected uuids. */
  onSelectionChange?: (uuids: string[]) => void;
  /**
   * Custom element types, ADDED to the built-ins. Pass a stable array (a module
   * constant or useMemo): a new array each render rebuilds the registry.
   */
  elementTypes?: ReadonlyArray<AnyElementDefinition>;
  /** Typefaces the text picker offers. Stable array, same rule as `elementTypes`. */
  fonts?: ReadonlyArray<FontEntry>;
  theme?: WhiteboardTheme;
  className?: string;
  style?: CSSProperties;
}

/** The whiteboard. Fills its positioned parent; give that parent a height. */
export function Whiteboard(props: WhiteboardProps): ReactNode;

// ---------------------------------------------------------------------------
// Element definitions
// ---------------------------------------------------------------------------

/** An open edit session, handed to the one element being edited. */
export interface EditSession {
  uuid: string;
  /** Write the edited value to the property named by the `editing` facet. */
  onChange(value: unknown): void;
  /** Close the session. */
  onEnd(): void;
}

/** What `render` receives besides the element. */
export interface RenderContext {
  selected: boolean;
  /** The edit session if this element is being edited, else null. */
  editing: EditSession | null;
  /**
   * Look up another element. A type that reads this must declare `connector`,
   * or it won't re-render when what it reads changes.
   */
  getElement(uuid: string): WhiteboardElement | undefined;
}

/** Environment passed to a panel field's function-valued options. */
export interface FieldEnv {
  fonts: { families: string[]; stack(family?: string): string };
}

export interface FieldOption {
  value: unknown;
  title?: string;
  icon?: ComponentType<Record<string, unknown>>;
  label?: string;
}

/** A properties-panel control a custom type contributes inline. */
export interface FieldDefinition {
  key: string;
  label?: string;
  type: "number" | "range" | "color" | "select" | "icons" | "iconSelect" | "textarea" | "pair" | "combo";
  default?: unknown;
  min?: number;
  max?: number;
  step?: number;
  /** For "color": allows switching the colour off. */
  nullable?: boolean;
  options?: ReadonlyArray<FieldOption | string> | ((env: FieldEnv) => ReadonlyArray<FieldOption | string>);
  optionStyle?: (value: unknown, properties: Record<string, unknown>, env: FieldEnv) => CSSProperties;
  [extra: string]: unknown;
}

/**
 * The drawing gesture a type's tool uses, which fixes the properties it writes:
 * - "box":  startX, startY, endX, endY (two corners). Wants geometry "box".
 * - "text": the same corners; a click makes a wide default box, editable in place.
 * - "line": the corners plus startBinding / endBinding (Binding or null).
 *           Wants geometry "segment" and a `connector`.
 * - "pen":  points, an array of { x, y }. Wants geometry "path".
 */
export type CreateGesture = "box" | "text" | "line" | "pen";

export interface ToolDefinition {
  icon: ComponentType<Record<string, unknown>>;
  /** Toolbar name. Defaults to the capitalised type id. */
  label?: string;
  /** E.g. "r", "shift+k", "mod+k" ("mod" is Ctrl or Cmd). */
  shortcut?: string;
  create: CreateGesture;
}

/**
 * For an element defined by its attachments, like a line. Opaque helpers are
 * passed in by the engine; see the built-in line for a full example.
 */
export interface ConnectorFacet<P = Record<string, unknown>> {
  /** The bindings present, as { key, uuid }. */
  refs(properties: P): Array<{ key: string; uuid: string }>;
  /** Resolve bound endpoints for rendering: returns properties to overlay. */
  resolve(properties: P, getElement: RenderContext["getElement"], geometryOf: unknown): Partial<P>;
  /** Freeze resolved endpoints into stored properties before a target is deleted. */
  bake(properties: P, getElement: RenderContext["getElement"], geometryOf: unknown): Partial<P>;
  /** Rewrite each bound uuid through `next` (null detaches). */
  rebind(properties: P, next: (uuid: string) => string | null): Partial<P>;
}

export interface ElementDefinition<P extends Record<string, unknown> = Record<string, unknown>> {
  /** Unique type id, stored on every element of this type. */
  type: string;
  /**
   * Draws one element. Called inside a component of its own, so it may return
   * a component that uses hooks (recommended over hooks directly in render).
   */
  render(element: WhiteboardElement<P>, ctx: RenderContext): ReactNode;
  /** How the engine measures and transforms it. Defaults to "box". */
  geometry?: "box" | "segment" | "path";
  /** Properties-panel fields: built-in field names or inline definitions. */
  schema?: ReadonlyArray<string | FieldDefinition>;
  /** Properties a newly created element starts with. */
  defaults?: Partial<P>;
  /** May a line endpoint attach to it. Defaults to false. */
  bindable?: boolean;
  /** A toolbar button and drawing gesture. Omit for types created only in code. */
  tool?: ToolDefinition;
  /**
   * The drag ghost: property overrides drawn by `render` (spread PREVIEW_STYLE
   * for the engine's look), or a render-like function. Omit to ghost the
   * element itself.
   */
  preview?: Partial<P> | ((element: WhiteboardElement<P>, ctx: RenderContext) => ReactNode);
  /** Editable in place: names the property a double-click edits. */
  editing?: { property: keyof P & string };
  connector?: ConnectorFacet<P>;
}

/**
 * A definition of ANY property shape, which is what a list of types holds.
 * `ElementDefinition<CardProps>` isn't assignable to the default
 * `ElementDefinition` because `render` takes its props as a parameter (and
 * parameters can't widen), so a typed definition needs this to go in a list.
 * The same reason React's own types use `ComponentType<any>`.
 */
export type AnyElementDefinition = ElementDefinition<any>;

/** Declare an element type. Throws on a malformed definition. */
export function defineElement<P extends Record<string, unknown> = Record<string, unknown>>(
  definition: ElementDefinition<P>
): ElementDefinition<P> & { bindable: boolean; schema: ReadonlyArray<string | FieldDefinition>; defaults: Partial<P> };

// ---------------------------------------------------------------------------
// Render helpers
// ---------------------------------------------------------------------------

/** What `boxFrame` returns: spread it onto a box-shaped type's root node. */
export interface BoxFrame {
  style: CSSProperties & Record<"--x" | "--y" | "--width" | "--height" | "--rotation", string>;
  "data-uuid"?: string;
  "data-selected": boolean;
}

/**
 * Positioning for a box-shaped type, from its two stored corners:
 *
 *   boxFrame(el.properties, { uuid: el.uuid, selected: ctx.selected })
 *
 * The uuid comes from the element, not the render context. Without it the
 * element renders but can't be clicked (nothing for hit-testing to find).
 */
export function boxFrame(
  properties: { startX?: number; startY?: number; endX?: number; endY?: number; rotation?: number },
  ctx?: { uuid?: string; selected?: boolean }
): BoxFrame;

/** The engine's drag-ghost stroke, to spread into an object-form `preview`. */
export const PREVIEW_STYLE: Readonly<{ strokeColor: string; strokeWidth: number; strokeStyle: "dashed" }>;
