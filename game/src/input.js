// Sunset Ring Run — keyboard input. Arcade layout, printed on the title
// screen: Up/W climbs, Down/S dives, Left/Right or A/D roll, Shift
// throttles up, Ctrl or F throttles down, Space is the action, P pauses,
// R restarts, M mutes. Edges (action, pause, restart) are consumed once.
const PREVENT = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
]);

export class Input {
  constructor() {
    this.keys = new Set();
    this.actionQueued = false;
    this.pauseQueued = false;
    this.restartQueued = false;
    this.muteQueued = false;
    this.digitQueued = null;
    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  onKeyDown(event) {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'Space') this.actionQueued = true;
    if (event.code === 'KeyP' || event.code === 'Escape') this.pauseQueued = true;
    if (event.code === 'KeyR') this.restartQueued = true;
    if (event.code === 'KeyM') this.muteQueued = true;
    // Mission picks on the title screen latch, so a tap is never lost
    // between frames on a slow machine.
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') this.digitQueued = event.code;
  }

  onKeyUp(event) {
    this.keys.delete(event.code);
  }

  // Normalised flight controls for this frame, -1 to 1.
  // Roll: positive roll banks left (left wing down), so Left gives +1.
  read() {
    const pitch = (this.keys.has('ArrowUp') || this.keys.has('KeyW') ? 1 : 0) +
      (this.keys.has('ArrowDown') || this.keys.has('KeyS') ? -1 : 0);
    const roll = (this.keys.has('ArrowLeft') || this.keys.has('KeyA') ? 1 : 0) +
      (this.keys.has('ArrowRight') || this.keys.has('KeyD') ? -1 : 0);
    // Throttle: Shift up, Ctrl or F down. R is restart, not throttle.
    const throttleDelta = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1 : 0) +
      (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyF') ? -1 : 0);
    return { pitch, roll, throttleDelta, action: this.takeAction() };
  }

  takeAction() {
    const a = this.actionQueued;
    this.actionQueued = false;
    return a;
  }

  takePause() {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  takeRestart() {
    const r = this.restartQueued;
    this.restartQueued = false;
    return r;
  }

  takeMute() {
    const m = this.muteQueued;
    this.muteQueued = false;
    return m;
  }

  // The last digit key (1/2/3) pressed since the last call, or null.
  takeDigit() {
    const d = this.digitQueued;
    this.digitQueued = null;
    return d;
  }

  destroy() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
