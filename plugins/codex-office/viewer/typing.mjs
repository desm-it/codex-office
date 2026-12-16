// The same avatar seed travels with a desk on the desktop and private floor.
export function typingHabits(seed) {
  return {
    burst: 6 + seed % 9,
    key: 31 + (seed >>> 4) % 16,
    think: 490 + (seed >>> 9) % 510,
    erase: 2 + (seed >>> 18) % 2,
    punctuation: [' ', ',;', '(){}', '.:'][seed >>> 24 & 3],
  };
}

const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('en', { granularity: 'grapheme' });
export function typingText(source, added) {
  // Break at grapheme boundaries even if a preview limit falls inside an emoji.
  const chars = segmenter ? Array.from(segmenter.segment(source), item => item.segment) : Array.from(source);
  let start = 0, split = chars.length, length = source.length;
  while (length > 3500) length -= chars[start++].length;
  if (added) {
    let remaining = added;
    while (split > start && remaining >= chars[split - 1].length) remaining -= chars[--split].length;
  } else {
    while (split > start && !chars[split - 1].trim()) split--;
    while (split > start && !chars[split - 1].includes('\n')) split--;
  }
  split = Math.max(start, split, chars.length - 180);
  return { fixed: chars.slice(start, split).join(''), tail: chars.slice(split) };
}

// Each beat points into the original line. A correction retreats over real
// characters and retypes them, without manufacturing command output.
export function typingPlan(chars, seed, variation = 0, terminal = false) {
  const habits = typingHabits(seed);
  let state = (seed ^ variation) >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const beats = [{ at: 0, count: 0 }];
  let at = 0, count = 0;
  const press = (direction, delay) => {
    at += delay;
    count += direction;
    beats.push({ at, count });
  };
  const cardSpeed = 1.6;
  const end = chars.findLastIndex(char => char.trim()) + 1;
  // Scale the number of stops with the tail length, up to three per preview.
  const maxStops = Math.min(3, Math.floor(end / (habits.burst * 3)));
  const stops = Math.floor(random() * (maxStops + 1));
  const correct = stops > 0 && end >= 12 && random() < .25;
  const correctionStop = correct ? Math.floor(random() * stops) : -1;
  for (let section = 0; section <= stops; section++) {
    const stop = section === stops ? end : Math.floor(end * (section + 1) / (stops + 1));
    const interval = habits.key * (terminal ? .8 : 1) * (.76 + random() * .42);
    while (count < stop) {
      const hesitation = habits.punctuation.includes(chars[count]) ? 65 : 0;
      press(1, (interval * (.7 + random() * .6) + hesitation) / cardSpeed);
    }
    if (section === stops) break;
    at += habits.think * (.2 + random() * .15);
    if (section === correctionStop) {
      const erase = Math.min(habits.erase, count - 1);
      for (let i = 0; i < erase; i++) press(-1, 50 + random() * 25);
    }
  }
  return beats;
}

// Fade the hands to neutral between bursts. Time is in pace-adjusted milliseconds.
export function typingFrame(beats, time) {
  let index = 0;
  while (index + 1 < beats.length && beats[index + 1].at <= time) index++;
  const current = beats[index], next = beats[index + 1];
  const distance = Math.min(time - current.at, next ? next.at - time : Infinity);
  return { count: current.count, gain: Math.max(0, Math.min(1, (160 - distance) / 110)), done: !next };
}
