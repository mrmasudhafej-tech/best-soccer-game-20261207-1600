// Team creation and the non-player movement brains: formation holding, pressing,
// supporting runs, and goalkeeper positioning. The human-controlled player is
// steered by input in match.js; everyone else is steered here.
import { FORMATION, GOAL, PITCH, PLAYER_NAMES, TEAMS, TUNING } from './config.js';

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];

export function makePlayer(team, index, random) {
  const spot = FORMATION[index];
  const mirrored = TEAMS[team].attackRight ? spot : { x: 1 - spot.x, y: spot.y };
  const x = PITCH.left + mirrored.x * (PITCH.right - PITCH.left);
  const y = PITCH.top + mirrored.y * (PITCH.bottom - PITCH.top);
  return {
    team,
    index,
    role: ROLES[index],
    number: index + 1,
    name: PLAYER_NAMES[team][index],
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    facing: TEAMS[team].attackRight ? 0 : Math.PI,
    stamina: 100,
    tackleTimer: 0,
    holdTimer: 0,
    stumble: 0,
    dive: 0,
    diveDirection: 0,
    celebrate: 0,
    jitter: random(),
  };
}

export function makeTeams(random) {
  return [0, 1].map((team) => Array.from({ length: 5 }, (_, i) => makePlayer(team, i, random)));
}

/** Where a player stands when their team does not have the ball, shifted toward it. */
export function formationSpot(player, ballX, ballY) {
  const shift = (ballX - (PITCH.left + PITCH.right) / 2) * 0.22;
  const teamShift = TEAMS[player.team].attackRight ? shift : -shift;
  const x = player.homeX + teamShift;
  const y = player.homeY + (ballY - (PITCH.top + PITCH.bottom) / 2) * 0.18;
  return { x, y };
}

/** Steer a point toward a target at a capped speed; returns the velocity to use. */
export function steerToward(player, targetX, targetY, speed, dt) {
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 4) return { vx: 0, vy: 0 };
  const capped = Math.min(speed, distance / Math.max(dt, 0.001));
  return { vx: (dx / distance) * capped, vy: (dy / distance) * capped };
}

/**
 * Decide a velocity for an AI player. `ball` is the ball state, `hasBall` says
 * whether this player's team owns it, and `isChaser` marks the one or two
 * pressers who hunt the carrier instead of holding shape.
 */
export function aiVelocity(player, ball, hasBall, isChaser, isReceiver, dt) {
  if (player.stumble > 0) return { vx: 0, vy: 0 };
  if (player.role === 'GK') return goalkeeperVelocity(player, ball, dt);
  if (isReceiver && !ball.carrier) {
    // A pass is travelling to this team: the nearest players run onto it.
    return steerToward(player, ball.x, ball.y, TUNING.aiSpeed, dt);
  }
  if (hasBall) {
    if (ball.carrier === player) return { vx: player.vx, vy: player.vy };
    // Teammates of the carrier: push into space ahead of the ball.
    const ahead = TEAMS[player.team].attackRight ? 90 : -90;
    const spot = formationSpot(player, ball.x, ball.y);
    return steerToward(player, spot.x + ahead * 0.55, spot.y, TUNING.aiSpeed * 0.85, dt);
  }
  if (isChaser) {
    const distanceToBall = Math.hypot(ball.x - player.x, ball.y - player.y);
    if (distanceToBall > 320) {
      // Too far to press: hold shape instead of chasing across the pitch.
      const spot = formationSpot(player, ball.x, ball.y);
      return steerToward(player, spot.x, spot.y, TUNING.aiSpeed * 0.8, dt);
    }
    const target = { x: ball.x, y: ball.y };
    return steerToward(player, target.x, target.y, TUNING.aiSpeed, dt);
  }
  const spot = formationSpot(player, ball.x, ball.y);
  return steerToward(player, spot.x, spot.y, TUNING.aiSpeed * 0.8, dt);
}

/** Goalkeepers shuffle along their line tracking the ball, and dive at fast shots. */
export function goalkeeperVelocity(player, ball, dt) {
  const goalX = TEAMS[player.team].attackRight ? PITCH.left + 8 : PITCH.right - 8;
  const lineX = goalX + (TEAMS[player.team].attackRight ? 6 : -6);
  // Read the shot: where will the ball cross the goal line? Cover that spot.
  const towardGoal = TEAMS[player.team].attackRight ? ball.vx < -60 : ball.vx > 60;
  let targetY = GOAL.centreY + (ball.y - GOAL.centreY) * 0.55;
  if (towardGoal && Math.abs(ball.vx) > 60) {
    const secondsToLine = Math.abs(lineX - ball.x) / Math.abs(ball.vx);
    const predicted = ball.y + ball.vy * secondsToLine;
    targetY = Math.min(Math.max(predicted, GOAL.centreY - GOAL.mouthHalf + 8), GOAL.centreY + GOAL.mouthHalf - 8);
  }
  const ballComing = ball.vx !== 0 && ((TEAMS[player.team].attackRight && ball.vx < -220) || (!TEAMS[player.team].attackRight && ball.vx > 220));
  if (ballComing && Math.abs(ball.x - lineX) < 380 && player.dive === 0) {
    player.dive = 0.55;
    player.diveDirection = Math.sign(ball.y - player.y) || 1;
  }
  if (player.dive > 0) {
    player.dive -= dt;
    const towardLine = Math.max(-200, Math.min(200, (lineX - player.x) * 6));
    return { vx: towardLine, vy: player.diveDirection * 430 };
  }
  return steerToward(player, lineX, targetY, 290, dt);
}

/** The two nearest outfield players to the ball, who press instead of holding shape. */
export function pickChasers(players, ball) {
  const outfield = players.filter((p) => p.role !== 'GK');
  outfield.sort((a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y));
  return new Set(outfield.slice(0, 2).map((p) => p.index));
}
