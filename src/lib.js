import { expectedPoints } from './model.js';

export const POS = { 1: 'حارس', 2: 'مدافع', 3: 'وسط', 4: 'مهاجم' };
export const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

export function gameweeks(events = []) {
  const current = events.find(e => e.is_current) || [...events].reverse().find(e => e.finished) || events[0] || null;
  const next = events.find(e => e.is_next) || events.find(e => current && e.id === current.id + 1) || null;
  const previous = events.find(e => e.is_previous) || null;
  return { current, next, previous };
}

export function countdownParts(deadline, now = Date.now()) {
  const diff = Math.max(0, new Date(deadline).getTime() - now);
  return {
    totalMs: diff,
    days: Math.floor(diff / 86400000),
    hours: Math.floor(diff / 3600000) % 24,
    minutes: Math.floor(diff / 60000) % 60,
    seconds: Math.floor(diff / 1000) % 60,
  };
}

const riyadhDay = new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', weekday: 'long', day: 'numeric', month: 'long' });
const riyadhTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hour12: false });
const riyadhStamp = new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false });
export const formatRiyadhDay = iso => iso ? riyadhDay.format(new Date(iso)) : 'لم يحدد بعد';
export const formatRiyadhTime = iso => iso ? riyadhTime.format(new Date(iso)) : '--:--';
export const formatRiyadhStamp = iso => iso ? `${riyadhStamp.format(new Date(iso))} بتوقيت الرياض` : 'غير متاح';
export const riyadhDayKey = iso => iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date(iso)) : 'tbc';

export function fixtureState(f, now = Date.now()) {
  if (!f) return 'upcoming';
  if (f.finished || f.finished_provisional) return 'finished';
  const kickoff = f.kickoff_time ? new Date(f.kickoff_time).getTime() : Infinity;
  if (f.started && kickoff <= now && now - kickoff < 3.5 * 3600000 && num(f.minutes) < 120) return 'live';
  if (f.started && num(f.minutes) >= 90) return 'finished';
  return 'upcoming';
}

export function computeStandings(teams = [], fixtures = []) {
  const table = new Map(teams.map(t => [t.id, {
    id: t.id, name: t.name, short: t.short_name, code: t.code,
    played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0,
  }]));
  for (const f of fixtures) {
    if (fixtureState(f) !== 'finished' || f.team_h_score == null || f.team_a_score == null) continue;
    const h = table.get(f.team_h), a = table.get(f.team_a);
    if (!h || !a) continue;
    h.played++; a.played++;
    h.gf += f.team_h_score; h.ga += f.team_a_score;
    a.gf += f.team_a_score; a.ga += f.team_h_score;
    if (f.team_h_score > f.team_a_score) { h.won++; a.lost++; h.points += 3; }
    else if (f.team_h_score < f.team_a_score) { a.won++; h.lost++; a.points += 3; }
    else { h.drawn++; a.drawn++; h.points++; a.points++; }
  }
  return [...table.values()]
    .map(r => ({ ...r, gd: r.gf - r.ga }))
    .sort((x, y) => y.points - x.points || y.gd - x.gd || y.gf - x.gf || x.name.localeCompare(y.name))
    .map((r, i) => ({ ...r, position: i + 1 }));
}

export function nextFixtureForTeam(teamId, fixtures = [], gwId) {
  const list = fixtures
    .filter(f => f.event != null && (gwId ? f.event === gwId : fixtureState(f) !== 'finished'))
    .filter(f => f.team_h === teamId || f.team_a === teamId)
    .sort((a, b) => new Date(a.kickoff_time || 0) - new Date(b.kickoff_time || 0));
  const f = list[0];
  if (!f) return null;
  const home = f.team_h === teamId;
  return {
    fixture: f, home,
    opponentId: home ? f.team_a : f.team_h,
    difficulty: home ? f.team_h_difficulty : f.team_a_difficulty,
  };
}

export function enrichPlayers(elements = [], teams = [], fixtures = [], nextGwId) {
  const teamById = new Map(teams.map(t => [t.id, t]));
  return elements.filter(p => !p.removed && p.can_select !== false).map(p => {
    const nf = nextFixtureForTeam(p.team, fixtures, nextGwId);
    const opponent = nf ? teamById.get(nf.opponentId) : null;
    const model = expectedPoints(p, nf?.difficulty ?? 3);
    const netTransfers = num(p.transfers_in_event) - num(p.transfers_out_event);
    const reasons = [];
    if (num(p.form) >= 6) reasons.push(`فورمة ${num(p.form).toFixed(1)}`);
    if (nf && nf.difficulty <= 2) reasons.push('مباراة سهلة نسبياً');
    if (nf && nf.difficulty >= 4) reasons.push('مباراة صعبة');
    if (num(p.selected_by_percent) >= 30) reasons.push(`ملكية ${num(p.selected_by_percent).toFixed(1)}%`);
    if (p.chance_of_playing_next_round != null && p.chance_of_playing_next_round < 100) reasons.push(`احتمال لعب ${p.chance_of_playing_next_round}%`);
    if (!reasons.length) reasons.push(`متوسط نقاط ${num(p.points_per_game).toFixed(1)}`);
    return {
      ...p, teamInfo: teamById.get(p.team), opponent, opponentShort: opponent?.short_name || '—',
      home: nf?.home, difficulty: nf?.difficulty ?? null, kickoff: nf?.fixture?.kickoff_time,
      xp: model.xp, haulPct: model.haulPct, returnPct: model.returnPct, blankPct: model.blankPct,
      netTransfers, reason: reasons.slice(0, 2).join('، '),
    };
  });
}

export function consensusSquad(players = [], budget = 1000) {
  const quotas = { 1: 2, 2: 5, 3: 5, 4: 3 };
  const byPos = pos => players.filter(p => p.element_type === pos && p.status === 'a')
    .sort((a, b) => num(b.selected_by_percent) - num(a.selected_by_percent));
  const minCost = {};
  for (const pos of [1, 2, 3, 4]) minCost[pos] = Math.min(...byPos(pos).map(p => p.now_cost));
  const picked = [], clubCount = {};
  let spent = 0;
  const slotsLeft = () => [1, 2, 3, 4].reduce((s, pos) => s + quotas[pos] - picked.filter(p => p.element_type === pos).length, 0);
  // Greedy by ownership, always reserving enough for the cheapest legal completion.
  const candidates = [...players].filter(p => p.status === 'a')
    .sort((a, b) => num(b.selected_by_percent) - num(a.selected_by_percent));
  for (const p of candidates) {
    if (picked.length >= 15) break;
    const pos = p.element_type;
    if (picked.filter(x => x.element_type === pos).length >= quotas[pos]) continue;
    if ((clubCount[p.team] || 0) >= 3) continue;
    const reserve = [1, 2, 3, 4].reduce((s, q) => {
      const need = quotas[q] - picked.filter(x => x.element_type === q).length - (q === pos ? 1 : 0);
      if (need <= 0) return s;
      const cheapest = byPos(q)
        .filter(x => x.id !== p.id && !picked.some(y => y.id === x.id))
        .sort((a, b) => a.now_cost - b.now_cost)
        .slice(0, need);
      return s + cheapest.reduce((sum, x) => sum + x.now_cost, 0);
    }, 0);
    if (spent + p.now_cost + reserve > budget) continue;
    picked.push(p); spent += p.now_cost; clubCount[p.team] = (clubCount[p.team] || 0) + 1;
  }
  // Fill any gaps cheapest-first (should not happen with real data).
  for (const pos of [1, 2, 3, 4]) {
    for (const p of byPos(pos).sort((a, b) => a.now_cost - b.now_cost)) {
      if (picked.filter(x => x.element_type === pos).length >= quotas[pos]) break;
      if (picked.some(x => x.id === p.id) || (clubCount[p.team] || 0) >= 3) continue;
      if (spent + p.now_cost > budget) continue;
      picked.push(p); spent += p.now_cost; clubCount[p.team] = (clubCount[p.team] || 0) + 1;
    }
  }
  const xi = [];
  const xiQuota = { 1: 1, 2: 4, 3: 4, 4: 2 };
  for (const pos of [1, 2, 3, 4]) {
    xi.push(...picked.filter(p => p.element_type === pos)
      .sort((a, b) => b.xp - a.xp).slice(0, xiQuota[pos]));
  }
  const captain = [...xi].sort((a, b) => b.xp - a.xp)[0] || null;
  return {
    squad: picked, xi, bench: picked.filter(p => !xi.some(x => x.id === p.id)),
    cost: spent / 10, bank: (budget - spent) / 10, captain, complete: picked.length === 15 && slotsLeft() === 0,
  };
}

export function priceRadar(players = []) {
  const risers = players.filter(p => num(p.cost_change_event) > 0)
    .sort((a, b) => b.cost_change_event - a.cost_change_event || b.netTransfers - a.netTransfers);
  const fallers = players.filter(p => num(p.cost_change_event) < 0)
    .sort((a, b) => a.cost_change_event - b.cost_change_event || a.netTransfers - b.netTransfers);
  const proximity = p => Math.abs(num(p.price_change_percent));
  const nearRise = players.filter(p => num(p.cost_change_event) === 0 && num(p.price_change_percent) > 0)
    .sort((a, b) => proximity(b) - proximity(a) || b.netTransfers - a.netTransfers).slice(0, 10);
  const nearFall = players.filter(p => num(p.cost_change_event) === 0 && num(p.price_change_percent) < 0)
    .sort((a, b) => proximity(b) - proximity(a) || a.netTransfers - b.netTransfers).slice(0, 10);
  return { risers, fallers, nearRise, nearFall };
}

export function availabilityAlerts(players = []) {
  return players
    .filter(p => ['i', 'd', 's'].includes(p.status) || (p.chance_of_playing_next_round != null && p.chance_of_playing_next_round < 100 && p.status !== 'u'))
    .sort((a, b) => num(b.selected_by_percent) - num(a.selected_by_percent));
}

export const statusLabel = p => ({ i: 'مصاب', d: 'مشكوك', s: 'موقوف', n: 'غير متاح', u: 'غادر' }[p.status] || 'متاح');
export const fmtInt = n => Math.round(num(n)).toLocaleString('en-US');
export const signed = n => `${n > 0 ? '+' : ''}${fmtInt(n)}`;
