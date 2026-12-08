// Boot and the frame loop. Normal play runs on requestAnimationFrame with a fixed
// step; ?shot=<scene> stages a deterministic scene synchronously and draws one
// frame, which is how the entry's screenshots are taken from the real game.
import { STEP, VIEW } from './config.js';
import { SoundBank } from './audio.js';
import { InputState } from './input.js';
import { Match } from './match.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const sounds = new SoundBank();
const inputState = new InputState(canvas);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  const width = Math.floor(VIEW.width * scale);
  const height = Math.floor(VIEW.height * scale);
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(ratio * (width / VIEW.width), 0, 0, ratio * (height / VIEW.height), 0, 0);
}

function playEvents(match) {
  for (const event of match.events) {
    if (event.type === 'kick') sounds.kick(event.power ?? 0.5);
    else if (event.type === 'pass') sounds.pass();
    else if (event.type === 'goal') sounds.roar(1);
    else if (event.type === 'whistle') sounds.whistle(event.long);
    else if (event.type === 'mute') sounds.toggleMute();
    else if (event.type === 'save') sounds.roar(0.3);
  }
  match.events.length = 0;
}

if (shotName) {
  // Screenshot mode: stage, draw once, and stop. No audio, no animation loop.
  fitCanvas();
  const staged = stageShot(shotName);
  drawGame(ctx, staged.match, { aim: { x: 900, y: 300 } }, staged.charge, 3.2, STEP);
  document.title = `Harbor Lights Cup — ${shotName}`;
} else {
  const match = new Match(7);
  let accumulator = 0;
  let lastTime = performance.now();
  let time = 0;
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  canvas.addEventListener('pointerdown', () => sounds.unlock(), { once: false });
  window.addEventListener('keydown', () => sounds.unlock(), { once: false });

  function frame(now) {
    const elapsed = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      time += STEP;
      const frameInput = inputState.frameInput(STEP);
      if (frameInput.start || frameInput.restart) sounds.unlock();
      match.step(STEP, frameInput);
      playEvents(match);
    }
    drawGame(ctx, match, { aim: inputState.mouse }, inputState.shootCharge, time, STEP);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
