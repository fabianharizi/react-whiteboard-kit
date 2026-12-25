import styles from "./ZoomBar.module.css"
import formatShortcut, { ariaShortcuts } from "../../utils/methods/formatShortcut"

// Zoom controls + readout, purely presentational: buttons dispatch registry
// commands (useCommands owns the zoom math). Clicking the readout resets.
//
// Labels and shortcut hints come from the commands themselves. The tooltips
// used to hardcode "Ctrl", which told a Mac user the wrong key, and the
// buttons had no accessible name beyond a bare "−" and "+" (audit item 26).

export default function ZoomBar({ zoom, commands = [], runCommand }){
  const percent = Math.round(zoom * 100)

  const button = (id, fallback, content, extra = {}) => {
    const command = commands.find(c => c.id === id)
    const name = command?.label ?? fallback
    const key = command && formatShortcut(command.shortcut)
    return (
      <button
        type="button"
        onClick={() => runCommand(id)}
        title={key ? `${name} (${key})` : name}
        aria-label={extra.ariaLabel ?? name}
        aria-keyshortcuts={ariaShortcuts(command?.shortcut)}
        className={extra.className}
      >{content}</button>
    )
  }

  return (
    <div className={styles.zoombar} role="toolbar" aria-label="Zoom">
      {button("zoom-out", "Zoom out", <span aria-hidden="true">−</span>)}
      {/* The readout IS the reset button, so its name says both: what it does
          and the level it currently shows. */}
      {button("zoom-reset", "Reset zoom", `${percent}%`, {
        className: styles.readout,
        ariaLabel: `Reset zoom, currently ${percent}%`,
      })}
      {button("zoom-in", "Zoom in", <span aria-hidden="true">+</span>)}
    </div>
  )
}
