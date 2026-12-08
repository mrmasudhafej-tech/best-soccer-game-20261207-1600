// The ball: free flight with height (z), spin that bends it, bounce, friction,
// dribbling at a carrier's feet, and the passes and charged shots the match fires.
import { GOAL, PITCH, TUNING } from './config.js';

export function makeBall() {
  return {
    x: (PITCH.left + PITCH.right) / 2,
    y: (PITCH.top + PITCH.bottom) / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    carrier: null,
    ownerCooldown: 0,
    lastTouchTeam: 0,
    trail: [],
  };
}

export function resetBall(ball) {
  ball.x = (PITCH.left + PITCH.right) / 2;
  ball.y = (PITCH.top + PITCH.bottom) / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spin = 0;
  ball.carrier = null;
  ball.ownerCooldown = 0;
  ball.trail = [];
}

/** Launch the ball toward a point: a ground pass stays low, a shot can rise. */
export function kickBall(ball, fromX, fromY, targetX, targetY, speed, rise, spin) {  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const distance = Math.hypot(dx, dy) || 1;
  ball.carrier = null;
  ball.vx = (dx / distance) * speed;
  ball.vy = (dy / distance) * speed;
  ball.vz = rise;
  ball.spin = spin;
  ball.ownerCooldown = 0.35;
  ball.x = fromX + (dx / distance) * 16;
  ball.y = fromY + (dy / distance) * 16;
}

export function passBall(ball, from, target, leadX, leadY) {
  kickBall(ball, from.x, from.y, target.x + leadX, target.y + leadY, TUNING.passSpeed, 0, 0);
  ball.cooldownPlayer = from;
}

export function shootBall(ball, from, targetX, targetY, charge) {
  const speed = TUNING.shotBaseSpeed + TUNING.shotChargeSpeed * charge;
  const rise = TUNING.shotRise * (0.4 + charge) + TUNING.shotChargeRise * charge;
  const lateral = (targetY - from.y) * 0.12;
  kickBall(ball, from.x, from.y, targetX, targetY, speed, rise, lateral * 0.02);
  ball.cooldownPlayer = from;
}

/**
 * Step the free ball. Returns 'goal-left' / 'goal-right' when it crosses a goal
 * line inside the mouth and under the bar, or 'out' when it leaves the pitch
 * anywhere else. A carried ball is glued to its carrier by match.js instead.
 */
export function stepBall(ball, dt) {
  if (ball.carrier) return null;
  if (ball.ownerCooldown > 0) ball.ownerCooldown -= dt;
  // Spin bends the flight sideways, proportional to forward speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (ball.spin !== 0 && speed > 40) {
    const curve = ball.spin * speed * dt;
    const nx = -ball.vy / speed;
    const ny = ball.vx / speed;
    ball.vx += nx * curve;
    ball.vy += ny * curve;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Height: gravity pulls the ball down; it bounces once or twice, then rolls.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 560 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 70) ball.vz = -ball.vz * 0.42;
      else ball.vz = 0;
    }
  }
  // Ground friction, stronger once the ball is rolling than while it flies.
  const friction = ball.z > 2 ? 0.35 : 0.9;
  const damp = Math.max(0, 1 - friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (speed < 12 && ball.z === 0) { ball.vx = 0; ball.vy = 0; }

  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 7) ball.trail.pop();

  const inMouth = Math.abs(ball.y - GOAL.centreY) < GOAL.mouthHalf;
  if (ball.x < PITCH.left) {
    if (inMouth && ball.z < GOAL.crossbarHeight) return 'goal-left';
    return 'out';
  }
  if (ball.x > PITCH.right) {
    if (inMouth && ball.z < GOAL.crossbarHeight) return 'goal-right';
    return 'out';
  }
  if (ball.y < PITCH.top || ball.y > PITCH.bottom) return 'out';
  return null;
}
