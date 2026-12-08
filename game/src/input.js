// Keyboard and mouse state, reduced to the one input shape the match step consumes.
// Move: WASD or arrow keys. Aim: the mouse. Pass: left click or Space.
// Shoot: hold right click or K, release to fire (the hold charges the shot).
// Sprint: Shift. Start / restart: Enter or R. Mute: M.
export class InputState {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 640, y: 360, down: false, rightDown: false, moved: false };
    this.passQueued = false;
    this.shootCharge = 0;
    this.shootCharging = false;
    this.shootReleased = false;
    this.shootReleaseCharge = 0;
    this.startQueued = false;
    this.restartQueued = false;
    this.muteQueued = false;
    this.passButtonHeld = false;
    this.shootButtonHeld = false;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      this.keys.add(event.key.toLowerCase());
      if (event.key === ' ') { this.passQueued = true; event.preventDefault(); }
      if (event.key === 'Enter') this.startQueued = true;
      if (event.key.toLowerCase() === 'r') this.restartQueued = true;
      if (event.key.toLowerCase() === 'm') this.muteQueued = true;
      if (event.key.toLowerCase() === 'k') this.shootCharging = true;
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
      if (event.key.toLowerCase() === 'k' && this.shootCharging) {
        this.shootCharging = false;
        this.shootReleased = true;
        this.shootReleaseCharge = this.shootCharge;
        this.shootCharge = 0;
      }
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
      this.mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
      this.mouse.moved = true;
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0) {
        this.mouse.down = true;
        this.startQueued = true;
        if (this.overButton(event, 'pass')) { this.passButtonHeld = true; return; }
        if (this.overButton(event, 'shoot')) { this.shootButtonHeld = true; this.shootCharging = true; return; }
        this.passQueued = true;
      }
      if (event.button === 2) { this.mouse.rightDown = true; this.shootCharging = true; }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) {
        this.mouse.down = false;
        if (this.passButtonHeld) { this.passButtonHeld = false; this.passQueued = true; }
        if (this.shootButtonHeld) {
          this.shootButtonHeld = false;
          this.shootCharging = false;
          this.shootReleased = true;
          this.shootReleaseCharge = this.shootCharge;
          this.shootCharge = 0;
        }
      }
      if (event.button === 2 && this.mouse.rightDown) {
        this.mouse.rightDown = false;
        this.shootCharging = false;
        this.shootReleased = true;
        this.shootReleaseCharge = this.shootCharge;
        this.shootCharge = 0;
      }
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('blur', () => this.keys.clear());
  }

  /** HUD button hit test, in canvas coordinates, for the mouse-only pass/shoot pads. */
  overButton(event, which) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    const box = which === 'pass'
      ? { x: 1062, y: 628, w: 92, h: 52 }
      : { x: 1162, y: 628, w: 92, h: 52 };
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  }

  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  /** The frame's input for the match, consuming one-shot queues as it goes. */
  frameInput(dt) {
    if (this.shootCharging) this.shootCharge = Math.min(1, this.shootCharge + dt / 0.7);
    const frame = {
      move: this.moveVector(),
      aim: { x: this.mouse.x, y: this.mouse.y },
      aimMoved: this.mouse.moved,
      pass: this.passQueued,
      shootRelease: this.shootReleased,
      shootCharge: this.shootReleaseCharge,
      shootHeld: this.shootCharging,
      charge: this.shootCharge,
      sprint: this.keys.has('shift'),
      start: this.startQueued,
      restart: this.restartQueued,
      mute: this.muteQueued,
    };
    this.passQueued = false;
    this.shootReleased = false;
    this.shootReleaseCharge = 0;
    this.startQueued = false;
    this.restartQueued = false;
    this.muteQueued = false;
    return frame;
  }
}
