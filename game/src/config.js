// Every fixed number the game tunes from: pitch size, teams, speeds and match length.
// Nothing here is copied from another game; the two clubs are invented for this entry.
export const VIEW = { width: 1280, height: 720 };

export const PITCH = {
  left: 76,
  top: 96,
  right: 1204,
  bottom: 664,
  stripeCount: 12,
};

export const GOAL = {
  mouthHalf: 78,
  depth: 26,
  crossbarHeight: 48,
  centreY: (PITCH.top + PITCH.bottom) / 2,
};

export const MATCH_SECONDS = 150; // 150 real seconds stand for a 90-minute match.
export const STEP = 1 / 60;

export const TEAMS = [
  {
    name: 'Marigold Rovers',
    short: 'MAR',
    shirt: '#f2a71b',
    trim: '#7a2d12',
    shorts: '#ffffff',
    socks: '#f2a71b',
    attackRight: true,
  },
  {
    name: 'Slate Herons',
    short: 'SLA',
    shirt: '#2e7f8f',
    trim: '#e8f4f6',
    shorts: '#17384a',
    socks: '#2e7f8f',
    attackRight: false,
  },
];

// Formation spots, as fractions of the pitch, for the side attacking right.
// The other side mirrors them. Order: goalkeeper, defender, defender, midfielder, forward.
export const FORMATION = [
  { x: 0.07, y: 0.5 },
  { x: 0.26, y: 0.28 },
  { x: 0.26, y: 0.72 },
  { x: 0.47, y: 0.5 },
  { x: 0.62, y: 0.5 },
];

export const PLAYER_NAMES = [
  ['Ash', 'Bram', 'Cleo', 'Dara', 'Ember'],
  ['Finn', 'Greta', 'Hugo', 'Ines', 'Joss'],
];

export const TUNING = {
  playerRadius: 13,
  ballRadius: 9,
  walkSpeed: 218,
  sprintSpeed: 302,
  aiSpeed: 238,
  staminaDrain: 24,
  staminaRegen: 13,
  passSpeed: 620,
  shotBaseSpeed: 500,
  shotChargeSpeed: 430,
  shotRise: 150,
  shotChargeRise: 190,
  tackleReach: 22,
  tackleTime: 0.14,
  controlReach: 21,
  goalPauseSeconds: 2.4,
  restartPauseSeconds: 0.9,
};
