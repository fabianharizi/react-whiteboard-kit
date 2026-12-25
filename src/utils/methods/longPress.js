// Long-press detection for touch: the finger's right-click.
//
// iOS never fires `contextmenu` for a long press, so on an iPhone or iPad the
// context menu (and with it delete, copy, paste, duplicate, undo and redo, for
// anyone without a keyboard) was unreachable. This times the press itself.
//
// Pure apart from the timer, which is injected so the tests can drive it.

// Long enough not to fire on a slow tap, short enough not to feel broken.
// Roughly where iOS and Android put their own.
export const LONG_PRESS_MS = 500

// How far a finger may drift and still be "holding still", in screen px. A
// fingertip is never perfectly still; much more than this and it's a pan.
export const LONG_PRESS_SLOP = 10

export function createLongPress(onFire, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  // The press being timed: { id, x, y, data, timer }, or null.
  let press = null
  // Fingers down, so a second finger can rule out a long press until ALL lift.
  // Otherwise the first finger lifting out of a pinch would leave the second
  // one holding still, and it would fire.
  let fingers = 0

  const cancel = () => {
    if (!press) return
    clearTimer(press.timer)
    press = null
  }

  return {
    // `data` rides along to onFire (the pressed node, say), so the caller
    // doesn't have to keep its own record of what was under the finger.
    down(id, x, y, data) {
      fingers += 1
      if (fingers > 1) { cancel(); return }
      const timer = setTimer(() => {
        const fired = press
        press = null
        if (fired) onFire(fired.x, fired.y, fired.data)
      }, LONG_PRESS_MS)
      press = { id, x, y, data, timer }
    },

    move(id, x, y) {
      if (press && press.id === id && Math.hypot(x - press.x, y - press.y) > LONG_PRESS_SLOP) cancel()
    },

    // Also the path for pointercancel.
    up(id) {
      fingers = Math.max(0, fingers - 1)
      if (press && press.id === id) cancel()
    },

    // Forget everything: for an unmount, so a timer can't fire into a board
    // that's gone.
    reset() {
      cancel()
      fingers = 0
    },

    pending: () => press !== null,
  }
}
