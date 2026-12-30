// Calibrated expected points model for Captain Data.
// Probabilities are deliberately capped: even elite FPL assets blank often,
// so no player should show near certainty for a haul or an attacking return.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, fallback = 0) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

export function expectedPoints(player, fixtureDifficulty = 3) {
  const form = num(player.form);
  const ppg = num(player.points_per_game);
  const epNext = num(player.ep_next);
  const ict = num(player.ict_index) / 100;
  const minutesShare = clamp(num(player.minutes) / Math.max(1, num(player.starts, 1) * 90), 0, 1);
  const chance = player.chance_of_playing_next_round == null
    ? 1
    : clamp(num(player.chance_of_playing_next_round, 100) / 100, 0, 1);
  const fixtureFactor = clamp(1 + (3 - clamp(fixtureDifficulty, 1, 5)) * 0.09, 0.78, 1.22);
  const base = epNext > 0
    ? epNext * 0.55 + ppg * 0.3 + form * 0.15
    : ppg * 0.55 + form * 0.35 + ict * 0.6;
  const xp = clamp(base * fixtureFactor * (0.35 + 0.65 * chance) * (0.7 + 0.3 * minutesShare), 0.2, 9.5);
  // Logistic mapping with hard caps grounded in FPL base rates.
  const haul = clamp(1 / (1 + Math.exp(-(xp - 6.4) * 0.85)), 0.02, 0.62);
  const attackingReturn = clamp(1 / (1 + Math.exp(-(xp - 5.1) * 0.8)), 0.03, 0.58);
  const blank = clamp(1 - haul - attackingReturn * 0.55, 0.18, 0.92);
  return {
    xp: Math.round(xp * 10) / 10,
    haulPct: Math.round(haul * 100),
    returnPct: Math.round(attackingReturn * 100),
    blankPct: Math.round(blank * 100),
    chancePct: Math.round(chance * 100),
  };
}

export function captainScore(player, fixtureDifficulty = 3) {
  const m = expectedPoints(player, fixtureDifficulty);
  const ownership = num(player.selected_by_percent);
  return Math.round((m.xp * 10 + m.haulPct * 0.35 + ownership * 0.08) * 10) / 10;
}

export function formatPrice(nowCost) {
  return `£${(num(nowCost) / 10).toFixed(1)}m`;
}
