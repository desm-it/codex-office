import { test } from 'node:test';
import assert from 'node:assert/strict';
import { officeSeason } from '../plugins/codex-office/viewer/calendar.mjs';

test('ordinary dates use northern meteorological seasons at local midnight', () => {
  for (const [month, before, after] of [
    [1, 'christmas', 'winter'],
    [3, 'winter', 'spring'],
    [6, 'spring', 'summer'],
    [9, 'summer', 'autumn'],
    [12, 'autumn', 'christmas'],
  ]) {
    const midnight = new Date(2024, month - 1, 1);
    assert.equal(officeSeason(new Date(midnight.getTime() - 1)), before);
    assert.equal(officeSeason(midnight), after);
  }
  assert.equal(officeSeason(new Date(2024, 1, 29)), 'winter');
});

test('Halloween runs October 17–31 and Christmas covers every day of December', () => {
  for (const year of [2025, 2026, 2027]) {
    for (let day = 1; day <= 31; day++) {
      assert.equal(officeSeason(new Date(year, 9, day)), day < 17 ? 'autumn' : 'halloween');
      assert.equal(officeSeason(new Date(year, 11, day)), 'christmas');
    }
    assert.equal(officeSeason(new Date(year, 9, 16, 23, 59, 59, 999)), 'autumn');
    assert.equal(officeSeason(new Date(year, 9, 31, 23, 59, 59, 999)), 'halloween');
    assert.equal(officeSeason(new Date(year, 10, 1)), 'autumn');
  }
});

test('the 16 local Easter dates include two weeks before Western Easter through Monday', () => {
  // Early and late extremes, leap years, seasonal clock changes and the
  // Gregorian one-week correction in 1954 and 1981.
  for (const [year, month, day] of [
    [1818, 3, 22], [1954, 4, 18], [1981, 4, 19], [2000, 4, 23],
    [2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28],
    [2028, 4, 16], [2038, 4, 25],
  ]) {
    for (let delta = -15; delta <= 2; delta++) {
      const expected = delta >= -14 && delta <= 1 ? 'easter' : 'spring';
      for (const date of [
        new Date(year, month - 1, day + delta),
        new Date(year, month - 1, day + delta, 23, 59, 59, 999),
      ]) {
        assert.equal(officeSeason(date), expected, date.toString());
      }
    }
  }
});
