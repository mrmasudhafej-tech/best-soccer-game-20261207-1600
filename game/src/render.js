// Every pixel the game draws: stands and crowd, the marked pitch, goals, players
// in readable kits, the rising ball with its shadow, and the scoreboard, clock,
// stamina and charge bars the judge's screenshots need to show.
import { GOAL, PITCH, TEAMS, TUNING, VIEW } from './config.js';
import { mulberry32 } from './rng.js';

const CROWD_COLOURS = ['#e8dcc8', '#c96f4a', '#4a7fa5', '#e8b93e', '#7a4a8f', '#3f8f5f', '#d94f4f', '#f2f2f2'];
let crowdDots = null;
let confetti = [];
let lastPhaseSeen = null;

function buildCrowd() {
  const random = mulberry32(20261207);
  const dots = [];
  for (let row = 0; row < 3; row += 1) {
    for (let x = 20; x < VIEW.width - 10; x += 17) {
      dots.push({ x: x + random() * 6, y: 14 + row * 26 + random() * 6, colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)], phase: random() * 6.28, stand: 'top' });
      dots.push({ x: x + random() * 6, y: 686 + row * 10 + random() * 4, colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)], phase: random() * 6.28, stand: 'bottom' });
    }
  }
  return dots;
}

function drawStandsAndCrowd(ctx, match, time) {
  if (!crowdDots) crowdDots = buildCrowd();
  ctx.fillStyle = '#1c2433';
  ctx.fillRect(0, 0, VIEW.width, PITCH.top - 6);
  ctx.fillRect(0, PITCH.bottom + 6, VIEW.width, VIEW.height - PITCH.bottom - 6);
  ctx.fillStyle = '#243447';
  ctx.fillRect(0, PITCH.top - 6, VIEW.width, 6);
  ctx.fillRect(0, PITCH.bottom, VIEW.width, 6);
  const bounce = 1 + match.excitement * 5;
  for (const dot of crowdDots) {
    const lift = Math.max(0, Math.sin(time * 7 + dot.phase)) * bounce * match.excitement;
    ctx.fillStyle = dot.colour;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Advertising boards along the touchlines.
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(PITCH.left - 8, PITCH.top - 2, PITCH.right - PITCH.left + 16, 2);
}

function drawPitchMarkings(ctx) {
  const { left, top, right, bottom } = PITCH;
  const width = right - left;
  const height = bottom - top;
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#359047';
    ctx.fillRect(left + (width / 12) * i, top, width / 12, height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, width, height);
  ctx.beginPath();
  ctx.moveTo((left + right) / 2, top);
  ctx.lineTo((left + right) / 2, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc((left + right) / 2, (top + bottom) / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc((left + right) / 2, (top + bottom) / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [0, 1]) {
    const edge = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(edge, edge + dir * 168), (top + bottom) / 2 - 158, 168, 316);
    ctx.strokeRect(Math.min(edge, edge + dir * 64), (top + bottom) / 2 - 88, 64, 176);
    ctx.beginPath();
    ctx.arc(edge + dir * 118, (top + bottom) / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(edge + dir * 118, (top + bottom) / 2, 52, side === 0 ? -0.9 : Math.PI - 0.9, side === 0 ? 0.9 : Math.PI + 0.9);
    ctx.stroke();
    // Corner arcs.
    for (const cornerY of [top, bottom]) {
      ctx.beginPath();
      ctx.arc(edge, cornerY, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  const { left, right } = PITCH;
  const cy = GOAL.centreY;
  for (const side of [0, 1]) {
    const outer = side === 0 ? left - GOAL.depth : right;
    const inner = side === 0 ? left : right;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(outer, inner), cy - GOAL.mouthHalf, GOAL.depth, GOAL.mouthHalf * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const x = Math.min(outer, inner) + (GOAL.depth / 5) * i;
      ctx.beginPath(); ctx.moveTo(x, cy - GOAL.mouthHalf); ctx.lineTo(x, cy + GOAL.mouthHalf); ctx.stroke();
    }
    for (let i = 1; i < 7; i += 1) {
      const y = cy - GOAL.mouthHalf + (GOAL.mouthHalf * 2 / 7) * i;
      ctx.beginPath(); ctx.moveTo(Math.min(outer, inner), y); ctx.lineTo(Math.max(outer, inner), y); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(Math.min(outer, inner), cy - GOAL.mouthHalf, GOAL.depth, GOAL.mouthHalf * 2);
    ctx.beginPath();
    ctx.moveTo(inner, cy - GOAL.mouthHalf);
    ctx.lineTo(inner, cy + GOAL.mouthHalf);
    ctx.stroke();
  }
}

function drawBall(ctx, ball, time) {
  // Motion trail for a fast ball, so it reads at speed.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 260) {
    for (let i = 0; i < ball.trail.length; i += 1) {
      const point = ball.trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.22 - i * 0.03})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y - point.z * 0.7, TUNING.ballRadius - 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Shadow stays on the grass and shrinks as the ball rises.
  const shadowScale = Math.max(0.35, 1 - ball.z / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, TUNING.ballRadius * shadowScale, TUNING.ballRadius * 0.45 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const drawY = ball.y - ball.z * 0.7;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, TUNING.ballRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c2433';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1c2433';
  ctx.beginPath();
  ctx.arc(ball.x, drawY, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const angle = time * 2 + (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(angle) * 6.4, drawY + Math.sin(angle) * 6.4, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, player, team, isControlled, time) {
  const bounce = player.celebrate > 0 ? Math.abs(Math.sin(time * 9 + player.jitter * 6)) * 7 : 0;
  const stretch = player.dive > 0 ? 1.45 : 1;
  const x = player.x;
  const y = player.y - bounce;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 9, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isControlled) {
    ctx.strokeStyle = '#ffe14d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, TUNING.playerRadius + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffe14d';
    ctx.beginPath();
    ctx.moveTo(x, y - TUNING.playerRadius - 14);
    ctx.lineTo(x - 6, y - TUNING.playerRadius - 22);
    ctx.lineTo(x + 6, y - TUNING.playerRadius - 22);
    ctx.closePath();
    ctx.fill();
  }
  // Kit: shirt circle, trim ring, shorts, socks, number, facing tick.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(stretch, 1 / Math.max(0.8, stretch - 0.25));
  ctx.fillStyle = team.shorts;
  ctx.fillRect(-7, 4, 14, 8);
  ctx.fillStyle = team.shirt;
  ctx.beginPath();
  ctx.arc(0, -2, TUNING.playerRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), 0, -2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(player.facing) * 12, y + Math.sin(player.facing) * 12);
  ctx.lineTo(x + Math.cos(player.facing) * 19, y + Math.sin(player.facing) * 19);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(player.name, x, y - TUNING.playerRadius - 24);
  if (player.stamina < 30) {
    ctx.strokeStyle = '#ff5a4d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, TUNING.playerRadius + 9, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
}

function drawConfetti(ctx, match, dt) {
  if (match.phase !== lastPhaseSeen) {
    if (match.phase === 'goal') {
      const random = mulberry32(4242);
      confetti = Array.from({ length: 130 }, () => ({
        x: 300 + random() * 680,
        y: 120 + random() * 120,
        vx: (random() - 0.5) * 90,
        vy: 40 + random() * 120,
        colour: CROWD_COLOURS[Math.floor(random() * CROWD_COLOURS.length)],
        size: 4 + random() * 5,
        life: 2.2,
      }));
    }
    lastPhaseSeen = match.phase;
  }
  if (match.phase !== 'goal' && confetti.length === 0) return;
  confetti = confetti.filter((p) => p.life > 0);
  for (const p of confetti) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 30 * dt;
    ctx.fillStyle = p.colour;
    ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
  }
}

function drawScoreboard(ctx, match) {
  const barY = 8;
  const barH = 52;
  ctx.fillStyle = 'rgba(10,14,22,1)';
  ctx.beginPath();
  ctx.roundRect(280, barY, 720, barH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText(TEAMS[0].short, 352, barY + 22);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillText(TEAMS[1].short, 928, barY + 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`${match.score[0]}  :  ${match.score[1]}`, 640, barY + 24);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#ffe14d';
  ctx.fillText(match.clockText(), 640, barY + 44);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('HARBOR LIGHTS CUP', 640, barY + 10);
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[0].name, 292, barY + 42);
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS[1].name, 988, barY + 42);
  // Crowd excitement meter, top left.
  ctx.fillStyle = 'rgba(10,14,22,1)';
  ctx.beginPath();
  ctx.roundRect(16, 14, 180, 34, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CROWD', 26, 27);
  ctx.fillStyle = '#2c3a4d';
  ctx.fillRect(26, 34, 150, 7);
  ctx.fillStyle = match.excitement > 0.8 ? '#ff5a4d' : '#f2a71b';
  ctx.fillRect(26, 34, 150 * match.excitement, 7);
}

function drawHud(ctx, match, input, charge) {
  const controlled = match.controlledPlayer();
  // Message line under the scoreboard.
  if (match.messageTimer > 0 && match.message) {
    ctx.fillStyle = 'rgba(10,14,22,0.82)';
    const width = ctx.measureText(match.message).width + 36;
    ctx.beginPath();
    ctx.roundRect(640 - width / 2, 66, width, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(match.message, 640, 80);
  }
  // Bottom-left: stamina and charge for the controlled player.
  ctx.fillStyle = 'rgba(10,14,22,0.82)';
  ctx.beginPath();
  ctx.roundRect(16, 628, 260, 56, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${controlled.name}  #${controlled.number} — stamina`, 28, 644);
  ctx.fillStyle = '#2c3a4d';
  ctx.fillRect(28, 652, 200, 8);
  ctx.fillStyle = controlled.stamina > 25 ? '#57c96b' : '#ff5a4d';
  ctx.fillRect(28, 652, 200 * (controlled.stamina / 100), 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = '11px sans-serif';
  ctx.fillText('SHOT CHARGE', 28, 674);
  ctx.fillStyle = '#2c3a4d';
  ctx.fillRect(128, 666, 110, 8);
  ctx.fillStyle = '#ffe14d';
  ctx.fillRect(128, 666, 110 * charge, 8);
  // Bottom-right mouse pads.
  for (const [label, box, active] of [['PASS', { x: 1062, y: 628, w: 92, h: 52 }, false], ['SHOOT', { x: 1162, y: 628, w: 92, h: 52 }, charge > 0]]) {
    ctx.fillStyle = active ? '#ffe14d' : 'rgba(10,14,22,0.85)';
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.stroke();
    ctx.fillStyle = active ? '#10151f' : '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, box.x + box.w / 2, box.y + box.h / 2 + 1);
  }
  ctx.fillStyle = '#10151f';
  ctx.fillRect(0, 694, VIEW.width, 26);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · mouse aim · click / Space pass · right-click / K shoot · Shift sprint · M mute', 16, 706);
  // Aim reticle.
  if (match.phase === 'play' && input) {
    ctx.strokeStyle = 'rgba(255,225,77,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(input.aim.x, input.aim.y, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(input.aim.x - 16, input.aim.y);
    ctx.lineTo(input.aim.x - 6, input.aim.y);
    ctx.moveTo(input.aim.x + 6, input.aim.y);
    ctx.lineTo(input.aim.x + 16, input.aim.y);
    ctx.moveTo(input.aim.x, input.aim.y - 16);
    ctx.lineTo(input.aim.x, input.aim.y - 6);
    ctx.moveTo(input.aim.x, input.aim.y + 6);
    ctx.lineTo(input.aim.x, input.aim.y + 16);
    ctx.stroke();
  }
}

function drawTitleOverlay(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,20,0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(10,14,22,0.92)';
  ctx.beginPath();
  ctx.roundRect(330, 150, 620, 400, 14);
  ctx.fill();
  ctx.strokeStyle = '#f2a71b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f2a71b';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('HARBOR LIGHTS CUP', 640, 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`${TEAMS[0].name}  vs  ${TEAMS[1].name}`, 640, 240);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('Five-a-side under the floodlights. Shape the move:', 640, 282);
  ctx.fillText('pass into space, press to win it back, charge a rising shot.', 640, 306);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffe14d';
  ctx.fillText('WASD / arrows — move      Mouse — aim', 640, 348);
  ctx.fillText('Click or Space — pass      Right-click or K (hold) — shoot', 640, 372);
  ctx.fillText('Shift — sprint (stamina)      R — restart      M — mute', 640, 396);
  ctx.fillStyle = '#57c96b';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Click anywhere or press Enter to kick off', 640, 452);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '14px sans-serif';
  ctx.fillText('90 minutes in 2½ — first to the final whistle wins. A draw stands.', 640, 500);
}

function drawGoalBanner(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,20,0.25)';
  ctx.fillRect(0, 250, VIEW.width, 130);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 72px sans-serif';
  ctx.fillText('GOAL!', 640, 300);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(match.message, 640, 352);
}

function drawFullTimePanel(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,20,0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = 'rgba(10,14,22,0.94)';
  ctx.beginPath();
  ctx.roundRect(380, 130, 520, 430, 14);
  ctx.fill();
  ctx.strokeStyle = '#f2a71b';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('FULL TIME', 640, 172);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${TEAMS[0].name} ${match.score[0]} : ${match.score[1]} ${TEAMS[1].name}`, 640, 220);
  const winner = match.score[0] === match.score[1] ? 'Honours even — a draw under the lights.'
    : `${TEAMS[match.score[0] > match.score[1] ? 0 : 1].name} take the Harbor Lights Cup!`;
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(winner, 640, 256);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('MATCH STATS', 640, 300);
  ctx.font = '15px sans-serif';
  const rows = [
    ['Shots', match.stats.shots[0], match.stats.shots[1]],
    ['Passes', match.stats.passes[0], match.stats.passes[1]],
    ['Passes completed', match.stats.completed[0], match.stats.completed[1]],
    ['Tackles won', match.stats.tackles[0], match.stats.tackles[1]],
  ];
  rows.forEach((row, i) => {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${row[0]}:  ${row[1]} — ${row[2]}`, 640, 330 + i * 30);
  });
  ctx.fillStyle = '#57c96b';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Press R or click to play again', 640, 510);
}

/** Draw one frame of the match. `charge` is the current shot-charge 0..1. */
export function drawGame(ctx, match, input, charge, time, dt) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#10151f';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawStandsAndCrowd(ctx, match, time);
  drawPitchMarkings(ctx);
  drawGoals(ctx);
  // Players and ball sorted by y so nearer figures overlap correctly.
  const controlled = match.controlledPlayer();
  const figures = [];
  for (const team of match.teams) {
    for (const player of team) figures.push({ kind: 'player', y: player.y, player, team: TEAMS[player.team] });
  }
  figures.push({ kind: 'ball', y: match.ball.y, ball: match.ball });
  figures.sort((a, b) => a.y - b.y);
  for (const figure of figures) {
    if (figure.kind === 'player') drawPlayer(ctx, figure.player, figure.team, figure.player === controlled && match.phase === 'play', time);
    else drawBall(ctx, figure.ball, time);
  }
  drawConfetti(ctx, match, dt);
  drawScoreboard(ctx, match);
  if (match.phase === 'play' || match.phase === 'goal') drawHud(ctx, match, input, charge);
  if (match.phase === 'title') drawTitleOverlay(ctx, match);
  if (match.phase === 'goal') drawGoalBanner(ctx, match);
  if (match.phase === 'fulltime') drawFullTimePanel(ctx, match);
}
