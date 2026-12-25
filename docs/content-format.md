# Content format

What a board's content looks like, what to store, and what will stay stable.

## The shape

Content is an array of elements. `content`, `defaultContent` and `onChange` all use this same array:

```json
[
  {
    "type": "rectangle",
    "uuid": "6f1c2a9e-1d6b-4f0e-9a43-2b7d1c0e5f11",
    "properties": { "startX": -120, "startY": -60, "endX": 80, "endY": 40, "fill": "#334455" }
  },
  {
    "type": "line",
    "uuid": "a0d3c8b2-55e4-4c3a-8f0e-7c6b9a1d2e33",
    "properties": {
      "startX": 80, "startY": -10, "endX": 300, "endY": -10,
      "startBinding": { "uuid": "6f1c2a9e-1d6b-4f0e-9a43-2b7d1c0e5f11", "side": "right" },
      "endBinding": null
    }
  }
]
```

| Field | Meaning |
|---|---|
| `type` | The name of a registered element type: a built-in or one passed in `elementTypes`. |
| `uuid` | Any string unique within the document. The engine never parses it, so you can use database ids, nanoids or UUIDs. |
| `properties` | That type's own data. Its shape depends on the type (below). |

Array order is stacking order: later elements draw on top.

That's the whole format, and it's plain JSON. **Nothing else is stored.** Selection, the camera position, the active tool and undo history are view state: they belong to one session and never appear in content. An element doesn't carry a `selected` flag; the board works that out when it renders.

## Storing it

The board takes a bare array. When you **save** one, wrap it in an envelope with a version number:

```json
{ "version": 1, "elements": [ ... ] }
```

The board never reads or writes the envelope; it's for you. It costs nothing today and gives you somewhere to put a migration when the format changes:

```js
// Save
const saved = JSON.stringify({ version: 1, elements: content });

// Load
const doc = JSON.parse(saved);
const elements = doc.version === 1 ? doc.elements : migrate(doc);
```

## Coordinates

Every coordinate is in **world units**: the canvas's own space, independent of zoom and pan. One unit is one CSS pixel at 100% zoom. The origin is where the crosshair is drawn, and the board starts centred on it. Y grows downwards, as it does in CSS.

## Properties by geometry

How an element is positioned depends on its type's geometry:

**`box`** (rectangle, oval, text, and the sticky note in the demo): two opposite corners, plus an optional rotation.

```json
{ "startX": 0, "startY": 0, "endX": 200, "endY": 100, "rotation": 15 }
```

Either corner may be the top-left; the box is whatever the two corners span. `rotation` is in degrees, clockwise, about the box's centre.

**`segment`** (line): two endpoints, in the same four keys. Here the order matters, because it's the line's direction: `start` is where the line begins. A segment has no `rotation`.

**`path`** (pen): a list of points.

```json
{ "points": [{ "x": 0, "y": 0 }, { "x": 4, "y": 2 }, { "x": 9, "y": 7 }] }
```

Rotation is applied to the points themselves, so a path has no `rotation` either.

## Bindings

A line's ends can be attached to other elements:

```json
"startBinding": { "uuid": "<target uuid>", "side": "right" }
```

`side` is `"top"`, `"right"`, `"bottom"` or `"left"`. The end attaches to the midpoint of that side, following the target as it moves, resizes and rotates. `null` or a missing key means the end is free.

The stored `startX` / `startY` / `endX` / `endY` are still kept on a bound end, but the binding wins while its target exists. They're the fallback:

- When the target is deleted, the board first writes the end's current position into those coordinates, then drops the binding, so the line stays where it was.
- A binding whose target isn't in the document at all (for example, content you trimmed yourself) is ignored, and the end sits at its stored coordinates.
- Copying a line along with its target rewires the copy to the copied target. Copying it without the target drops that binding.

## Style properties

Every property other than geometry is optional. An absent property falls back to its type's default, and an element saved before a property existed keeps working. The full list of built-in properties, their defaults and their allowed values is in the [API reference](./api.md#built-in-element-types).

Two cases are worth knowing:

- `fill` and `strokeColor` may be `null`, meaning none.
- A text element with no `color` follows the theme's `text` colour. Storing a colour fixes it regardless of theme.

Custom types store whatever their definition uses. Keep the values JSON-serialisable.

## Validation

In development builds the board checks content it didn't produce itself (on mount, and whenever you pass in a different document) and logs a readable report if:

- an element has no `type`, or a type that isn't registered (the report lists the registered ones);
- an element has no `uuid`, or two elements share one (both positions are named);
- `properties` is missing or isn't an object.

It reports and repairs nothing: silently dropping a bad element would hide a bug in your data. The check doesn't look inside `properties`, and it's removed from production builds.

## Stability

**0.x: the format is not yet frozen**, but it's designed to stay compatible:

- `{ type, uuid, properties }` and the geometry keys above aren't expected to change.
- New properties are additive: older content without them gets the defaults.
- If a release ever changes a stored property's meaning, its changelog will say so and describe the migration. The version in your envelope is how you'll know which documents need it.

The format is frozen at 1.0.
