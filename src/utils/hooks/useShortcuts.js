import { useEffect, useRef } from "react";
import { parseShortcut, matches, matchesAny, isTypingTarget, activatesOnSpace } from "../methods/shortcuts";

// This hook wires global keyboard shortcuts.
//
// Tool shortcuts come from the registry's toolset (per <Whiteboard> instance):
//   - shortcut:  sticky press (switch tool, stays)
//   - momentary: hold to temporarily switch, restore previous tool on release
//
// App commands (delete, copy, zoom, ...) come from the command registry
// (useCommands): [{ id, label, shortcut?, enabled?, run }]. `shortcut` may be
// a string or an array of strings; a command whose `enabled()` is false is
// swallowed (the key is claimed by the app) but not run.
//
// Shortcut strings support modifiers: "mod+z", "mod+shift+z", "shift+r".
// Parsing and matching live in methods/shortcuts.js (pure, unit-tested); see
// that file for why `mod` matches EITHER Ctrl or Cmd rather than resolving to
// one by sniffing the platform.

// `ref` is the element the listeners attach to — the <Whiteboard> root, made
// focusable. Scoping keydown/keyup here (rather than window) is what keeps two
// whiteboards on one page from sharing key handling: only the focused instance's
// root receives keys, and its subtree's events bubble up to it.
export default function useShortcuts(registry, ref, activeTool, setActiveTool, commands = []) {
  const previousTool = useRef(null);

  // Tool bindings depend on the instance's toolset — derived each render (cheap)
  // and carried in the latest-ref, so the single listener always sees the
  // current instance's tools without re-attaching.
  const tools = registry.toolset.flat();
  const momentaryTool = tools.find(t => t.momentary);
  const toolBindings = tools
    .filter(t => t.shortcut)
    .map(t => ({ combo: parseShortcut(t.shortcut), id: t.id }));

  // Latest-ref so listeners attach once but always see current props.
  const latest = useRef(null);
  useEffect(() => { latest.current = { activeTool, setActiveTool, commands, momentaryTool, toolBindings }; });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const handleKeyDown = (e) => {
      const { activeTool, setActiveTool, commands, momentaryTool, toolBindings } = latest.current;

      // Don't hijack a control that's consuming keys as input (see
      // isTypingTarget — SELECT counts, which it didn't used to).
      const target = e.target;
      if (isTypingTarget(target)) return;

      // Momentary: hold to temporarily switch (e.g. Space to pan). Plain key
      // only, and never on a focused button, which Space activates itself.
      if (momentaryTool && e.key === momentaryTool.momentary && !activatesOnSpace(target)
          && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey) {
        e.preventDefault();               // suppress default (e.g. Space page-scroll) the whole time it's held
        if (!e.repeat) {                  // but only switch tool on the initial press
          previousTool.current = activeTool;
          setActiveTool(momentaryTool.id);
        }
        return;
      }

      if (e.repeat) return;                               // ignore auto-repeat

      // Commands take priority over tool keys (more specific / modifier combos).
      // A command's shortcut may be a single combo or an array of them.
      const command = commands.find(c => c.shortcut && matchesAny(e, c.shortcut));
      if (command) {
        e.preventDefault();   // the key is the app's even when currently disabled
        if (command.enabled?.() !== false) command.run();
        return;
      }

      const tool = toolBindings.find(b => matches(e, b.combo));
      if (tool) {
        e.preventDefault();
        setActiveTool(tool.id);
      }
    };

    const handleKeyUp = (e) => {
      const { setActiveTool, momentaryTool } = latest.current;

      // Restore only when a momentary hold is actually in progress — previousTool
      // doubles as that flag. A keyup with no matching engage (e.g. Space typed
      // into a panel input, whose keydown the input guard swallowed) must not
      // switch tools.
      if (momentaryTool && e.key === momentaryTool.momentary && previousTool.current !== null) {
        setActiveTool(previousTool.current);
        previousTool.current = null;
      }
    };

    el.addEventListener("keydown", handleKeyDown);
    el.addEventListener("keyup", handleKeyUp);
    return () => {
      el.removeEventListener("keydown", handleKeyDown);
      el.removeEventListener("keyup", handleKeyUp);
    };
  }, [ref]);
}
