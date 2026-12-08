// The match: clock, score, phases, possession, tackling, set pieces and stats.
// One fixed step advances everything; the renderer and the screenshot stager
// both drive the game through this same step, so staged frames are real play.
import { GOAL, MATCH_SECONDS, PITCH, STEP, TEAMS, TUNING } from './config.js';
import { makeBall, passBall, resetBall, shootBall, stepBall } from './ball.js';
import { aiVelocity, formationSpot, makeTeams, pickChasers } from './players.js';
import { mulberry32 } from './rng.js';

export class Match {
  constructor(seed = 7) {
    this.random = mulberry32(seed);
    this.teams = makeTeams(this.random);
    this.ball = makeBall();
    this.events = [];
    this.resetMatch();
  }

  resetMatch() {
    this.score = [0, 0];
    this.clock = 0;
    this.phase = 'title';
    this.pauseTimer = 0;
    this.pauseKind = null;
    this.pendingKickoff = 0;
    this.controlledIndex = 3;
    this.switchCooldown = 0;
    this.message = 'Harbor Lights Cup — Marigold Rovers host Slate Herons';
    this.messageTimer = 4;
    this.excitement = 0.35;
    this.stats = { shots: [0, 0], passes: [0, 0], completed: [0, 0], tackles: [0, 0] };
    this.pendingPasses = [];
    this.thinkTimer = 0;
    this.passCooldown = 0;
    this.immuneUntil = 0;
    this.elapsed = 0;
    this.lineup();
  }

  /** Put every player on their formation spot and the ball on the centre spot. */
  lineup() {
    for (const team of this.teams) {
      for (const player of team) {
        player.x = player.homeX;
        player.y = player.homeY;
        player.vx = 0;
        player.vy = 0;
        player.stamina = 100;
        player.tackleTimer = 0;
        player.stumble = 0;
        player.dive = 0;
        player.celebrate = 0;
        player.facing = TEAMS[player.team].attackRight ? 0 : Math.PI;
      }
    }
    resetBall(this.ball);
  }

  kickoff(team) {
    this.lineup();
    const kicker = this.teams[team][3];
    this.ball.carrier = kicker;
    this.ball.lastTouchTeam = team;
    this.phase = 'play';
    this.controlledIndex = 3;
    this.pendingPasses = [];
    this.immuneUntil = this.elapsed + 0.8;
  }

  minute() {
    return Math.min(90, Math.floor((this.clock / MATCH_SECONDS) * 90) + 1);
  }

  clockText() {
    const minute = this.minute();
    return `${minute}'`;
  }

  goalTargetX(team) {
    return TEAMS[team].attackRight ? PITCH.right : PITCH.left;
  }

  controlledPlayer() {
    return this.teams[0][this.controlledIndex];
  }

  /** Pick the home player the human steers: the carrier, else the nearest to the ball. */
  updateControlled() {
    if (this.ball.carrier && this.ball.carrier.team === 0) {
      this.controlledIndex = this.ball.carrier.index;
      return;
    }
    if (this.switchCooldown > 0) return;
    let best = this.controlledIndex;
    let bestDistance = Infinity;
    for (const player of this.teams[0]) {
      const distance = Math.hypot(player.x - this.ball.x, player.y - this.ball.y);
      if (distance < bestDistance) { bestDistance = distance; best = player.index; }
    }
    const current = this.teams[0][this.controlledIndex];
    const currentDistance = Math.hypot(current.x - this.ball.x, current.y - this.ball.y);
    if (best !== this.controlledIndex && bestDistance < currentDistance - 30) {
      this.controlledIndex = best;
      this.switchCooldown = 0.4;
    }
  }

  bestReceiver(from, aimX, aimY) {
    const aimDx = aimX - from.x;
    const aimDy = aimY - from.y;
    const aimLength = Math.hypot(aimDx, aimDy) || 1;
    let best = null;
    let bestScore = 0.25;
    for (const mate of this.teams[from.team]) {
      if (mate === from) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const distance = Math.hypot(dx, dy) || 1;
      const alignment = (dx * aimDx + dy * aimDy) / (distance * aimLength);
      const forward = TEAMS[from.team].attackRight ? dx : -dx;
      const score = alignment * 1.4 + Math.max(0, forward) / 600 - distance / 900;
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    return best;
  }

  doPass(player, aimX, aimY) {
    if (this.passCooldown > 0) return false;
    this.passCooldown = 0.35;
    const receiver = this.bestReceiver(player, aimX, aimY);
    this.stats.passes[player.team] += 1;
    this.events.push({ type: 'pass', team: player.team });
    this.ball.lastTouchTeam = player.team;
    if (receiver) {
      this.pendingPasses.push({ team: player.team, target: receiver.index, timer: 3.5 });
      const leadX = receiver.vx * 0.32;
      const leadY = receiver.vy * 0.32;
      passBall(this.ball, player, receiver, leadX, leadY);
    } else {
      const distance = Math.hypot(aimX - player.x, aimY - player.y) || 1;
      const reach = Math.min(distance, 260);
      passBall(this.ball, player, { x: player.x + ((aimX - player.x) / distance) * reach, y: player.y + ((aimY - player.y) / distance) * reach }, 0, 0);
    }
    return true;
  }

  doShoot(player, aimX, aimY, charge) {
    const staminaFactor = player.stamina < 20 ? 0.85 : 1;
    this.stats.shots[player.team] += 1;
    this.events.push({ type: 'kick', team: player.team, power: charge * staminaFactor });
    this.ball.lastTouchTeam = player.team;
    this.excitement = Math.min(1, this.excitement + 0.35);
    shootBall(this.ball, player, aimX, aimY, charge * staminaFactor);
    this.pendingPasses = [];
  }

  /** The away team's carrier thinks: dribble upfield, pass when pressed, shoot in range. */
  awayCarrierThink(carrier, dt) {
    this.thinkTimer -= dt;
    const targetX = this.goalTargetX(1);
    const goalY = GOAL.centreY;
    const distanceToGoal = Math.hypot(targetX - carrier.x, goalY - carrier.y);
    const nearestFoe = this.teams[0].reduce((best, p) => {
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      return d < best.d ? { p, d } : best;
    }, { p: null, d: Infinity });
    if (this.thinkTimer <= 0) {
      if (distanceToGoal < 200) {
        const farPost = goalY + (carrier.y > goalY ? -GOAL.mouthHalf * 0.7 : GOAL.mouthHalf * 0.7) + (this.random() - 0.5) * 36;
        this.doShoot(carrier, targetX, farPost, 0.6);
        this.thinkTimer = 1.2;
        return { vx: 0, vy: 0 };
      }
      if (nearestFoe.d < 30) {
        const receiver = this.bestReceiver(carrier, targetX, goalY);
        if (receiver) {
          this.doPass(carrier, targetX, goalY);
          this.thinkTimer = 1.0;
          return { vx: 0, vy: 0 };
        }
      }
      this.thinkTimer = 0.35;
    }
    const weave = Math.sin(this.elapsed * 2.1 + carrier.jitter * 6) * 46;
    const tx = targetX;
    const ty = goalY + weave * 0.4 + (carrier.y < goalY ? -20 : 20) * 0;
    const dx = tx - carrier.x;
    const dy = ty - carrier.y;
    const distance = Math.hypot(dx, dy) || 1;
    const dribble = TUNING.aiSpeed * 0.88;
    return { vx: (dx / distance) * dribble, vy: (dy / distance) * dribble };
  }

  /** A goalkeeper with the ball distributes to the midfielder after a short pause. */
  goalkeeperDistribute(player, dt) {
    player.holdTimer -= dt;
    const nearestFoe = this.teams[1 - player.team].reduce((best, p) => Math.min(best, Math.hypot(p.x - player.x, p.y - player.y)), Infinity);
    if (player.holdTimer <= 0 || nearestFoe < 32) {
      const mate = this.teams[player.team][3];
      this.passCooldown = 0; // A pressed keeper clears at once, never queued behind a cooldown.
      if (this.doPass(player, mate.x, mate.y)) player.holdTimer = 0.6;
    }
    return { vx: 0, vy: 0 };
  }

  handleOut() {
    const ball = this.ball;
    const crossedRight = ball.x > PITCH.right;
    const crossedLeft = ball.x < PITCH.left;
    const inMouth = Math.abs(ball.y - GOAL.centreY) < GOAL.mouthHalf;
    let restartTeam;
    let label;
    let spot;
    if (crossedRight || crossedLeft) {
      const attackingRight = crossedRight;
      const attackingTeam = attackingRight ? 0 : 1;
      if (inMouth) {
        // Over the goal line: corner if the attacker touched it last, else a goal kick.
        if (ball.lastTouchTeam === attackingTeam) {
          restartTeam = attackingTeam;
          label = 'Corner';
          spot = { x: crossedRight ? PITCH.right - 24 : PITCH.left + 24, y: ball.y < GOAL.centreY ? PITCH.top + 24 : PITCH.bottom - 24 };
        } else {
          restartTeam = 1 - attackingTeam;
          label = 'Goal kick';
          const keeper = this.teams[restartTeam][0];
          spot = { x: keeper.x, y: keeper.y };
        }
      } else {
        restartTeam = 1 - attackingTeam;
        label = 'Goal kick';
        const keeper = this.teams[restartTeam][0];
        spot = { x: keeper.x, y: keeper.y };
      }
    } else {
      // Over a touchline: a throw-in for the team that did not touch it last.
      restartTeam = 1 - ball.lastTouchTeam;
      label = 'Throw-in';
      spot = { x: Math.min(Math.max(ball.x, PITCH.left + 20), PITCH.right - 20), y: ball.y < (PITCH.top + PITCH.bottom) / 2 ? PITCH.top + 16 : PITCH.bottom - 16 };
    }
    const taker = this.teams[restartTeam].reduce((best, p) => {
      const d = Math.hypot(p.x - spot.x, p.y - spot.y);
      const bd = Math.hypot(best.x - spot.x, best.y - spot.y);
      return d < bd ? p : best;
    });
    ball.x = taker.x;
    ball.y = taker.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin = 0;
    ball.carrier = taker;
    ball.lastTouchTeam = restartTeam;
    this.immuneUntil = this.elapsed + 0.6;
    this.message = `${label} — ${TEAMS[restartTeam].name}`;
    this.messageTimer = 2.2;
    this.pauseTimer = TUNING.restartPauseSeconds;
    this.pauseKind = 'restart';
    this.pendingPasses = [];
  }

  handleGoal(scorerTeam) {
    this.score[scorerTeam] += 1;
    this.excitement = 1;
    this.phase = 'goal';
    this.pauseTimer = TUNING.goalPauseSeconds;
    this.pauseKind = 'goal';
    this.pendingKickoff = 1 - scorerTeam;
    this.message = `GOAL! ${TEAMS[scorerTeam].name} score — ${this.score[0]} : ${this.score[1]}`;
    this.messageTimer = TUNING.goalPauseSeconds;
    this.events.push({ type: 'goal', team: scorerTeam });
    for (const player of this.teams[scorerTeam]) player.celebrate = TUNING.goalPauseSeconds;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.carrier = null;
  }

  step(dt, input) {
    this.elapsed += dt;
    if (input.mute) this.events.push({ type: 'mute' });
    if (this.phase === 'title') {
      this.lineupIdle(dt);
      if (input.start) {
        this.kickoff(0);
        this.message = 'Kick-off! Pass with click or Space, shoot with right-click or K.';
        this.messageTimer = 3.5;
        this.events.push({ type: 'whistle', long: false });
      }
      return;
    }
    if (this.phase === 'fulltime') {
      if (input.restart || input.start) {
        this.resetMatch();
        this.kickoff(0);
        this.events.push({ type: 'whistle', long: false });
      }
      return;
    }
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.passCooldown > 0) this.passCooldown -= dt;
    this.excitement = Math.max(0.25, this.excitement - 0.1 * dt);
    if (this.switchCooldown > 0) this.switchCooldown -= dt;

    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      if (this.pauseTimer <= 0) {
        if (this.pauseKind === 'goal') this.kickoff(this.pendingKickoff);
        this.pauseKind = null;
      }
      return;
    }

    this.clock += dt;
    if (this.clock >= MATCH_SECONDS) {
      this.clock = MATCH_SECONDS;
      this.phase = 'fulltime';
      this.message = `Full time — ${TEAMS[0].name} ${this.score[0]} : ${this.score[1]} ${TEAMS[1].name}`;
      this.messageTimer = 99;
      this.events.push({ type: 'whistle', long: true });
      return;
    }

    this.updateControlled();
    const controlled = this.controlledPlayer();
    const chasers = [pickChasers(this.teams[0], this.ball), pickChasers(this.teams[1], this.ball)];
    // When a pass is travelling, the passing team's nearest players run onto it.
    const receivers = [new Set(), new Set()];
    if (this.ball.carrier === null) {
      receivers[this.ball.lastTouchTeam] = pickChasers(this.teams[this.ball.lastTouchTeam], this.ball);
      // The intended receivers always run onto their passes, even when not nearest.
      for (const pending of this.pendingPasses) {
        if (pending.timer > 0) receivers[pending.team].add(pending.target);
      }
    }

    // Move every player.
    for (let t = 0; t < 2; t += 1) {
      const hasBall = this.ball.carrier !== null && this.ball.carrier.team === t;
      for (const player of this.teams[t]) {
        if (player.stumble > 0) player.stumble -= dt;
        if (player.dive > 0) player.dive -= dt;
        let velocity;
        if (t === 0 && player === controlled && this.ball.carrier !== null && this.ball.carrier.team === 1) {
          velocity = this.controlledVelocity(player, input, dt);
        } else if (t === 0 && player === controlled && this.ball.carrier === null) {
          velocity = this.controlledVelocity(player, input, dt);
        } else if (t === 0 && player === controlled && this.ball.carrier === player) {
          velocity = this.controlledVelocity(player, input, dt);
        } else if (this.ball.carrier === player && player.role === 'GK') {
          velocity = this.goalkeeperDistribute(player, dt);
        } else if (this.ball.carrier === player && t === 1) {
          velocity = this.awayCarrierThink(player, dt);
        } else if (this.ball.carrier === player) {
          // A home non-controlled carrier (for example after a set piece): play it safe.
          velocity = this.homeCarrierNudge(player, dt);
        } else {
          velocity = aiVelocity(player, this.ball, hasBall, chasers[t].has(player.index), receivers[t].has(player.index), dt);
        }
        const speedFactor = player.stamina < 25 ? 0.82 : 1;
        player.vx = velocity.vx * speedFactor;
        player.vy = velocity.vy * speedFactor;
        player.x += player.vx * dt;
        player.y += player.vy * dt;
        player.x = Math.min(Math.max(player.x, PITCH.left + 4), PITCH.right - 4);
        player.y = Math.min(Math.max(player.y, PITCH.top + 4), PITCH.bottom - 4);
        if (Math.hypot(player.vx, player.vy) > 20) player.facing = Math.atan2(player.vy, player.vx);
        if (player === controlled && input.aimMoved) {
          player.facing = Math.atan2(input.aim.y - player.y, input.aim.x - player.x);
        }
      }
    }
    this.separatePlayers(dt);

    // Stamina: sprinting drains the controlled player; everyone else recovers.
    for (const team of this.teams) {
      for (const player of team) {
        const sprinting = player === controlled && input.sprint && Math.hypot(input.move.x, input.move.y) > 0;
        if (sprinting && player.stamina > 0) player.stamina = Math.max(0, player.stamina - TUNING.staminaDrain * dt);
        else player.stamina = Math.min(100, player.stamina + TUNING.staminaRegen * dt);
      }
    }

    // The controlled player's actions, only when their team owns the ball or it is loose.
    if (this.ball.carrier === null || this.ball.carrier.team === 0) {
      const actor = this.ball.carrier !== null ? this.ball.carrier : controlled;
      const nearBall = this.ball.carrier !== null || Math.hypot(controlled.x - this.ball.x, controlled.y - this.ball.y) < TUNING.controlReach + 14;
      if (input.pass && nearBall) this.doPass(actor, input.aim.x, input.aim.y);
      else if (input.shootRelease && nearBall) this.doShoot(actor, input.aim.x, input.aim.y, Math.max(0.25, input.shootCharge));
    }

    // Glue a carried ball to its carrier's feet; otherwise fly it.
    if (this.ball.carrier) {
      const carrier = this.ball.carrier;
      this.ball.x = carrier.x + Math.cos(carrier.facing) * 17;
      this.ball.y = carrier.y + Math.sin(carrier.facing) * 17;
      this.ball.z = 0;
      this.ball.vx = 0;
      this.ball.vy = 0;
      this.ball.vz = 0;
      this.ball.trail = [];
      // A dribbled ball wholly over the goal line counts, just like a shot.
      const inMouth = Math.abs(this.ball.y - GOAL.centreY) < GOAL.mouthHalf;
      if (this.ball.x > PITCH.right && inMouth) { this.handleGoal(0); return; }
      if (this.ball.x < PITCH.left && inMouth) { this.handleGoal(1); return; }
      this.tryTackle(carrier, dt);
    } else {
      const result = stepBall(this.ball, dt);
      if (result === 'goal-left') this.handleGoal(1);
      else if (result === 'goal-right') this.handleGoal(0);
      else if (result === 'out') this.handleOut();
      else this.tryPickup();
    }
    for (const pending of this.pendingPasses) pending.timer -= dt;
    this.pendingPasses = this.pendingPasses.filter((pending) => pending.timer > 0);
  }

  controlledVelocity(player, input, dt) {
    const sprinting = input.sprint && player.stamina > 0;
    const speed = sprinting ? TUNING.sprintSpeed : TUNING.walkSpeed;
    return { vx: input.move.x * speed, vy: input.move.y * speed };
  }

  homeCarrierNudge(player, dt) {
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      const mate = this.bestReceiver(player, this.goalTargetX(0), GOAL.centreY);
      if (mate) this.doPass(player, this.goalTargetX(0), GOAL.centreY);
      this.thinkTimer = 0.8;
    }
    return { vx: 0, vy: 0 };
  }

  /** Idle sway on the title screen so the line-up feels alive. */
  lineupIdle(dt) {
    for (const team of this.teams) {
      for (const player of team) {
        player.x = player.homeX + Math.sin(this.elapsed * 1.4 + player.jitter * 6) * 3;
        player.y = player.homeY + Math.cos(this.elapsed * 1.1 + player.jitter * 6) * 3;
      }
    }
    this.ball.x = (PITCH.left + PITCH.right) / 2;
    this.ball.y = (PITCH.top + PITCH.bottom) / 2;
  }

  /** Opponents pressing the carrier win the ball after a short hold. A player
   * who has just won the ball, or just kicked off, cannot be tackled at once,
   * so possession is not ping-ponged between two players in a scrum. */
  tryTackle(carrier, dt) {
    if (this.elapsed < this.immuneUntil) return;
    for (const foe of this.teams[1 - carrier.team]) {
      if (foe.role === 'GK' && Math.abs(foe.x - carrier.x) > 60) continue;
      const distance = Math.hypot(foe.x - carrier.x, foe.y - carrier.y);
      if (distance < TUNING.tackleReach) {
        foe.tackleTimer += dt;
        if (foe.tackleTimer >= TUNING.tackleTime) {
          foe.tackleTimer = 0;
          carrier.stumble = 0.5;
          this.ball.carrier = foe;
          this.ball.lastTouchTeam = foe.team;
          this.immuneUntil = this.elapsed + 0.6;
          this.stats.tackles[foe.team] += 1;
          this.events.push({ type: 'tackle', team: foe.team });
          this.pendingPasses = [];
          return;
        }
      } else {
        foe.tackleTimer = Math.max(0, foe.tackleTimer - dt * 2);
      }
    }
  }

  /** A loose, low ball is picked up by the nearest player in reach; keepers save hard shots. */
  tryPickup() {
    const ball = this.ball;
    let best = null;
    let bestDistance = Infinity;
    for (const team of this.teams) {
      for (const player of team) {
        // The kicker cannot re-possess their own fresh kick; everyone else can.
        if (ball.ownerCooldown > 0 && ball.cooldownPlayer === player) continue;
        // Keepers can catch a rising ball at chest height; outfielders only a low one.
        const heightLimit = player.role === 'GK' ? 55 : 26;
        if (ball.z > heightLimit) continue;
        const distance = Math.hypot(player.x - ball.x, player.y - ball.y);
        const reach = player.role === 'GK' ? TUNING.controlReach + 10 + (player.dive > 0 ? 30 : 0) : TUNING.controlReach;
        if (distance < reach && distance < bestDistance) { best = player; bestDistance = distance; }
      }
    }
    if (!best) return;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (best.role === 'GK' && speed > 300 && ball.lastTouchTeam !== best.team) {
      this.events.push({ type: 'save', team: best.team });
      this.excitement = Math.min(1, this.excitement + 0.2);
    }
    ball.carrier = best;
    ball.lastTouchTeam = best.team;
    if (best.role === 'GK') best.holdTimer = 0.45;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    // A pass counts as completed when the next player to control the ball is a
    // teammate of the passer; an interception by an opponent ends the move.
    if (this.pendingPasses.some((pending) => pending.team === best.team)) {
      this.stats.completed[best.team] += 1;
    }
    this.pendingPasses = [];
  }

  separatePlayers(dt) {
    const all = [...this.teams[0], ...this.teams[1]];
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const a = all[i];
        const b = all[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const min = TUNING.playerRadius * 2 - 2;
        if (distance > 0 && distance < min) {
          const push = ((min - distance) / 2) * Math.min(1, dt * 10);
          const nx = dx / distance;
          const ny = dy / distance;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }
}

export { STEP };
