import assert from 'node:assert';
import { expectedPoints, captainScore, formatPrice } from '../src/model.js';

const elite = { form: '9.0', points_per_game: '8.5', ep_next: '9.0', ict_index: '180', minutes: 1600, starts: 18, chance_of_playing_next_round: 100, selected_by_percent: '75' };
const injured = { ...elite, chance_of_playing_next_round: 25 };
const fringe = { form: '1.0', points_per_game: '1.5', ep_next: '1.2', ict_index: '20', minutes: 300, starts: 10, chance_of_playing_next_round: 75, selected_by_percent: '0.5' };

const e = expectedPoints(elite, 2);
assert.ok(e.haulPct <= 62, `haul cap ${e.haulPct}`);
assert.ok(e.returnPct <= 58, `return cap ${e.returnPct}`);
assert.ok(e.xp > expectedPoints(fringe, 4).xp);
assert.ok(expectedPoints(injured, 2).xp < e.xp);
assert.ok(captainScore(elite, 2) > captainScore(fringe, 4));
assert.strictEqual(formatPrice(69), '£6.9m');
console.log('model tests passed', e);
