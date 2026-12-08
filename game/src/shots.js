// Screenshot scenes for ?shot=. Each scene plays the real match forward from a
// fresh state with a scripted autopilot driving the same input shape a human
// produces, so every screenshot is a genuine render of the game's own code.
// The seed is fixed, so the same scene always stages the same frame.
import { GOAL, MATCH_SECONDS, PITCH, STEP, TEAMS } from './config.js';
import { Match } from './match.js';

const MAX_STEPS = 60 * 55;

function blankInput() {
  return {
    move: { x: 0, y: 0 },
    aim: { x: 640, y: 360 },
    aimMoved: true,
    pass: false,
    shootRelease: false,
    shootCharge: 0,
    shootHeld: false,
    charge: 0,
    sprint: false,
    start: false,
    restart: false,
    mute: false,
  };
}

/**
 * Drive the home team for one step: chase the ball, dribble upfield, pass
 * when pressed, shoot when close. Returns the input for that step.
 */
function autopilotInput(match) {
  const input = blankInput();
  const controlled = match.controlledPlayer();
  const ball = match.ball;
  const goalX = PITCH.right;
  const goalY = GOAL.centreY;
  input.aim = { x: goalX, y: goalY };
  if (ball.carrier === controlled) {
    const distanceToGoal = Math.hypot(goalX - controlled.x, goalY - controlled.y);
    const nearestFoe = match.teams[1].reduce((best, p) => Math.min(best, Math.hypot(p.x - controlled.x, p.y - controlled.y)), Infinity);
    if (distanceToGoal < 195) {
      input.shootRelease = true;
      input.shootCharge = 1;
      input.aim = { x: goalX, y: goalY + (controlled.y > goalY ? -68 : 68) };
      return input;
    }
    if (nearestFoe < 48) {
      const mate = match.bestReceiver(controlled, goalX, goalY);
      if (mate) {
        input.pass = true;
        input.aim = { x: mate.x, y: mate.y };
        return input;
      }
    }
    const dx = goalX - controlled.x;
    const dy = goalY - controlled.y;
    const distance = Math.hypot(dx, dy) || 1;
    input.move = { x: dx / distance, y: dy / distance };
    input.sprint = true;
    return input;
  }
  // No possession: run at the ball.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const distance = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / distance, y: dy / distance };
  input.sprint = distance > 120;
  input.aim = { x: ball.x, y: ball.y };
  return input;
}

function stepMatch(match, input) {
  match.step(STEP, input);
  match.events.length = 0;
}

/** Play from kick-off until the home team is attacking with the ball in the final third. */
function stageAttack(match) {
  stepMatch(match, { ...blankInput(), start: true });
  for (let i = 0; i < MAX_STEPS; i += 1) {
    stepMatch(match, autopilotInput(match));
    const ball = match.ball;
    const attacking = ball.carrier && ball.carrier.team === 0 && ball.x > PITCH.left + (PITCH.right - PITCH.left) * 0.62;
    if (attacking && match.phase === 'play') {
      // Let the pass travel a few frames so the ball reads mid-flight.
      for (let j = 0; j < 10; j += 1) stepMatch(match, autopilotInput(match));
      return;
    }
    // A goal by either side is stepped through: the celebration ends, play
    // resumes from the kick-off, and the search for an attacking frame goes on.
    if (match.phase === 'goal') {
      for (let j = 0; j < Math.round(2.6 / STEP) && match.phase === 'goal'; j += 1) stepMatch(match, blankInput());
    }
  }
  // The cap ran out mid-celebration: step on until play resumes.
  for (let j = 0; j < Math.round(3 / STEP) && match.phase === 'goal'; j += 1) stepMatch(match, blankInput());
}

/** Step until the match reaches full time, stepping through any late goal's
 * celebration on the way, or until the cap runs out. */
function runToFullTime(match, maxSeconds) {
  const cap = Math.round(maxSeconds / STEP);
  for (let i = 0; i < cap; i += 1) {
    if (match.phase === 'fulltime') return true;
    if (match.phase === 'goal') stepMatch(match, blankInput());
    else stepMatch(match, autopilotInput(match));
  }
  return match.phase === 'fulltime';
}
function stageGoal(match) {
  stepMatch(match, { ...blankInput(), start: true });
  for (let i = 0; i < MAX_STEPS; i += 1) {
    const homeBefore = match.score[0];
    stepMatch(match, autopilotInput(match));
    if (match.phase === 'goal' && match.score[0] > homeBefore) {
      for (let j = 0; j < Math.round(1.1 / STEP); j += 1) stepMatch(match, blankInput());
      return true;
    }
    if (match.phase === 'goal') {
      // An away goal: step through the celebration and keep hunting.
      for (let j = 0; j < Math.round(2.6 / STEP) && match.phase === 'goal'; j += 1) stepMatch(match, blankInput());
    }
    if (match.phase === 'fulltime') return false;
  }
  return false;
}

/**
 * Stage a named scene on a fresh match and return the match plus the screen
 * and charge to draw. Unknown names stage the title scene.
 */
export function stageShot(name) {
  if (name === 'kickoff') {
    const match = new Match(7);
    match.lineup();
    return { match, charge: 0 };
  }
  if (name === 'attack') {
    const match = new Match(11);
    stageAttack(match);
    return { match, charge: 0.45 };
  }
  if (name === 'goal') {
    for (const seed of [11, 7, 3, 19, 23, 29, 31, 37, 41, 43, 47, 53]) {
      const match = new Match(seed);
      if (stageGoal(match)) return { match, charge: 0 };
    }
    const match = new Match(11);
    stageAttack(match);
    return { match, charge: 0 };
  }
  if (name === 'fulltime') {
    for (const seed of [11, 7, 3, 19, 23, 29, 31, 37, 41, 43, 47, 53]) {
      const match = new Match(seed);
      if (stageGoal(match)) {
        match.clock = MATCH_SECONDS - 2;
        match.phase = 'play';
        match.pauseTimer = 0;
        match.pauseKind = null;
        if (runToFullTime(match, 8)) return { match, charge: 0 };
      }
    }
    // No staged goal landed: play a real stretch of the match, then run the
    // clock out, so the panel still shows a played match with real stats.
    const match = new Match(11);
    stepMatch(match, { ...blankInput(), start: true });
    for (let i = 0; i < Math.round(25 / STEP); i += 1) stepMatch(match, autopilotInput(match));
    match.clock = MATCH_SECONDS - 1;
    match.phase = 'play';
    match.pauseTimer = 0;
    match.pauseKind = null;
    runToFullTime(match, 8);
    return { match, charge: 0 };
  }
  const match = new Match(7);
  match.lineup();
  return { match, charge: 0 };
}

export { TEAMS };
