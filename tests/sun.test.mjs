// Sunrise and sunset (NOAA equations) against published times, and the Auto appearance switch points.
// Reference: timeanddate.com / HM Nautical Almanac Office tables, rounded to the minute. Tolerance 2 minutes.
process.env.TZ = 'Europe/Berlin';
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSun } from './load-sun.mjs';
const S = loadSun();
const BER = { lat: 52.52, lon: 13.405 }, LON = { lat: 51.5074, lon: -0.1278 };
const U = (y, m, d, h, mi) => Date.UTC(y, m - 1, d, h, mi);
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 2 * 6e4, what + ': ' + new Date(a).toISOString() + ' vs ' + new Date(b).toISOString());
const day = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

test('Berlin: solstices and equinox within 2 minutes', () => {
  for (const [y, m, d, r, s] of [[2026, 6, 21, [2, 43], [19, 33]], [2026, 12, 21, [7, 15], [14, 54]], [2026, 3, 20, [5, 12], [17, 18]]]) {
    const t = S.times(day(y, m, d), BER.lat, BER.lon);
    near(t.rise, U(y, m, d, ...r), `Berlin ${y}-${m}-${d} sunrise`);
    near(t.set, U(y, m, d, ...s), `Berlin ${y}-${m}-${d} sunset`);
  }
});

test('London: solstices within 2 minutes', () => {
  for (const [y, m, d, r, s] of [[2026, 6, 21, [3, 43], [20, 21]], [2026, 12, 21, [8, 4], [15, 53]]]) {
    const t = S.times(day(y, m, d), LON.lat, LON.lon);
    near(t.rise, U(y, m, d, ...r), `London ${y}-${m}-${d} sunrise`);
    near(t.set, U(y, m, d, ...s), `London ${y}-${m}-${d} sunset`);
  }
});

test('polar night and midnight sun have no events', () => {
  assert.equal(S.times(day(2026, 12, 21), 69.65, 18.96).polar, 'night');
  assert.equal(S.times(day(2026, 6, 21), 69.65, 18.96).polar, 'day');
  assert.equal(S.dark(day(2026, 12, 21), { lat: 69.65, lon: 18.96 }), true);
  assert.equal(S.dark(day(2026, 6, 21), { lat: 69.65, lon: 18.96 }), false);
});

test('Auto: dark before sunrise and from sunset, light between; next switch', () => {
  const t = S.times(day(2026, 12, 21), BER.lat, BER.lon);
  assert.equal(S.dark(t.rise - 6e4, BER), true);
  assert.equal(S.dark(t.rise + 6e4, BER), false);
  assert.equal(S.dark(t.set - 6e4, BER), false);
  assert.equal(S.dark(t.set, BER), true);
  assert.equal(S.next(t.rise - 6e4, BER), t.rise);
  assert.equal(S.next(t.rise + 6e4, BER), t.set);
  const tomorrow = S.times(day(2026, 12, 22), BER.lat, BER.lon);
  near(S.next(t.set + 6e4, BER), tomorrow.rise, 'after sunset: tomorrow\'s sunrise');
});

test('places from the time zone, offset fallback for unknown zones', () => {
  const b = S.zonePlace('Europe/Berlin');
  assert.equal(b.name, 'Berlin'); assert.ok(Math.abs(b.lat - 52.52) < .1);
  const u = S.zonePlace('Etc/GMT-3', -180);
  assert.equal(u.lon, 45); assert.equal(u.name, '');
  for (const [z, p] of Object.entries(S.ZONES)) assert.ok(Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180 && p[2], z);
});
