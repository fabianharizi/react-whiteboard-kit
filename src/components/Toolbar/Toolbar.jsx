import styles from './Toolbar.module.css'
import { useRegistry } from '../../elements/RegistryContext'
import formatShortcut, { ariaShortcuts } from '../../utils/methods/formatShortcut'

// A tool's human name: its declared label, else its capitalised id.
const nameOf = (tool) => tool.label ?? tool.id[0].toUpperCase() + tool.id.slice(1);

// Build a tooltip like "Rectangle (R)" from a tool's name and shortcut.
//
// The shortcut goes through formatShortcut rather than a second copy of the
// same logic (audit item 25). That matters now `mod` exists: a hand-rolled
// formatter would render a custom type's "mod+k" as "Mod+K".
function label(tool){
  const key = formatShortcut(tool.shortcut);
  return key ? `${nameOf(tool)} (${key})` : nameOf(tool);
}

// Left/Right (and Home/End) move focus between tools, the keyboard pattern a
// `toolbar` role promises. Tab still visits each button too; this is the
// faster way along a row that grows with every custom type.
function onKeyDown(e){
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  const edge = e.key === "Home" ? 0 : e.key === "End" ? -1 : null;
  if (step === undefined && edge === null) return;

  const buttons = [...e.currentTarget.querySelectorAll("button")];
  const at = buttons.indexOf(document.activeElement);
  if (at === -1) return;
  e.preventDefault();
  const next = edge === null ? (at + step + buttons.length) % buttons.length
    : (edge + buttons.length) % buttons.length;
  buttons[next].focus();
}

// Accessible names (audit item 26). The tooltip alone isn't one a screen reader
// can rely on, and nothing said which tool was active. Now each button has an
// `aria-label` (the bare name), `aria-pressed` for the active tool, and
// `aria-keyshortcuts` so assistive tech can announce the key.
export default function Toolbar({activeTool, setActiveTool}){
  const { toolset } = useRegistry();
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Tools" onKeyDown={onKeyDown}>
      {toolset.map((group, index) => <div key={"tb-"+index} className={styles.group} role="group">
      {group.map((tool) => <button
        key={"tb-"+tool.id}
        type="button"
        title={label(tool)}
        aria-label={nameOf(tool)}
        aria-pressed={tool.id === activeTool}
        aria-keyshortcuts={ariaShortcuts(tool.shortcut)}
        className={(tool.id === activeTool) ? styles.active : ""}
        onClick={() => setActiveTool(tool.id)}
      ><tool.icon aria-hidden="true" /></button>)}
      </div>)}
    </div>
  )
} 