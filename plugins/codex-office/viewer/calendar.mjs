// Gregorian computus. Count April 1 as March 32 so comparisons use calendar
// days and never depend on the length of a local day around a clock change.
function easterInMarch(year) {
  const cycle = year % 19;
  const century = Math.floor(year / 100);
  const remainder = year % 100;
  const solar = century - Math.floor(century / 4);
  const lunar = Math.floor((century - Math.floor((century + 8) / 25) + 1) / 3);
  const moon = (19 * cycle + solar - lunar + 15) % 30;
  const sunday = (32 + 2 * (century % 4) + 2 * Math.floor(remainder / 4) - moon - remainder % 4) % 7;
  const correction = Math.floor((cycle + 11 * moon + 22 * sunday) / 451);
  return 22 + moon + sunday - 7 * correction;
}

export function officeSeason(date = new Date()) {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  if (month === 12) return 'christmas';
  if (month === 10 && day >= 17) return 'halloween';
  if (month === 3 || month === 4) {
    const offset = day + (month === 4 ? 31 : 0) - easterInMarch(date.getFullYear());
    if (offset >= -14 && offset <= 1) return 'easter';
  }
  if (month < 3) return 'winter';
  if (month < 6) return 'spring';
  if (month < 9) return 'summer';
  return 'autumn';
}
