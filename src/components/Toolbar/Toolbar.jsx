import styles from './Toolbar.module.css'
import { useRegistry } from '../../elements/RegistryContext'
import formatShortcut from '../../utils/methods/formatShortcut'

// Build a tooltip like "Rectangle (R)" from a tool's id and shortcut.
//
// The shortcut goes through formatShortcut rather than a second copy of the
// same logic (audit item 25). That matters now `mod` exists: a hand-rolled
// formatter would render a custom type's "mod+k" as "Mod+K".
function label(tool){
  const name = tool.label ?? tool.id[0].toUpperCase() + tool.id.slice(1);
  const key = formatShortcut(tool.shortcut);
  return key ? `${name} (${key})` : name;
}

export default function Toolbar({activeTool, setActiveTool}){
  const { toolset } = useRegistry();
  return (
    <div className={styles.toolbar}>
      {toolset.map((group, index) => <div key={"tb-"+index} className={styles.group}>
      {group.map((tool) => <button key={"tb-"+tool.id} title={label(tool)} className={(tool.id === activeTool) ? styles.active : ""} onClick={() => setActiveTool(tool.id)}><tool.icon /></button>)}
      </div>)}
    </div>
  )
} 