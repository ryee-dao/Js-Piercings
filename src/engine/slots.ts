import type { DayInput, DaySlots, Interval, Slot } from './types';

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/** Sorted, with overlapping or touching intervals joined. */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const cur of sorted) {
    const last = out[out.length - 1];
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
    else out.push({ ...cur });
  }
  return out;
}

/** The free stretches of `range` once `blockers` are taken out. */
export function freeWithin(range: Interval, blockers: Interval[]): Interval[] {
  const out: Interval[] = [];
  let cursor = range.start;
  for (const b of mergeIntervals(blockers)) {
    if (b.end <= range.start || b.start >= range.end) continue;
    if (b.start > cursor) out.push({ start: cursor, end: b.start });
    cursor = Math.max(cursor, b.end);
  }
  if (cursor < range.end) out.push({ start: cursor, end: range.end });
  return out;
}

/** The fixed lunch block for a day, or null when lunch is off, floating or outside hours. */
export function fixedLunch(input: Pick<DayInput, 'hours' | 'lunch'>): Interval | null {
  const { hours, lunch } = input;
  if (lunch.mode !== 'fixed' || hours.closed) return null;
  const start = Math.max(lunch.fixedStart, hours.open);
  const end = Math.min(lunch.fixedStart + lunch.lengthMin, hours.close);
  return end > start ? { start, end } : null;
}

/** Floating lunch: the window it must fit in, or null when it does not apply. */
export function lunchWindow(input: Pick<DayInput, 'hours' | 'lunch'>): Interval | null {
  const { hours, lunch } = input;
  if (lunch.mode !== 'floating' || hours.closed) return null;
  const start = Math.max(lunch.windowStart, hours.open);
  const end = Math.min(lunch.windowEnd, hours.close);
  return end - start >= lunch.lengthMin ? { start, end } : null;
}

/** Two rounds of two: a customer is never shown more than four times on an anchored day. */
export const MAX_ROUNDS = 2;

/**
 * Short services (a 20 minute Downsize) step further out in round 2. Stepping by their own
 * length would leave a 20 minute hole that only another short service could fill, so they
 * leave a 40 minute hole instead, which a regular appointment fits.
 */
export const SHORT_SERVICE_MAX_MIN = 20;
export const SHORT_SERVICE_GAP_MIN = 40;

/**
 * The times to offer for one service on one day.
 *
 * No booking yet: the day is open. Every time that would pack it solid with this service is
 * offered (or a plain grid, by setting). Personal calendar events never change that: they
 * only block their own time.
 *
 * Once there is a booking, the day's first appointment is the anchor and at most four times
 * are offered, in two rounds:
 *   round 1: the time straight before the anchor and the time straight after it;
 *   round 2: one more step out on each side, leaving a hole one service-length wide
 *            (40 minutes wide for a service of 20 minutes or less).
 * A side that would run past opening or closing offers nothing, so a round can hold one
 * time or none. A time that would land on another booking, lunch or a personal event moves
 * to the far side of it. After round 2 the customer is told to get in touch.
 */
export function computeDaySlots(input: DayInput): DaySlots {
  const { hours, durationMin: D, bookings, personal, lunch, anchoring } = input;
  if (hours.closed || hours.close - hours.open < D) return { status: 'closed', slots: [] };

  const lunchBlock = fixedLunch(input);
  const window = lunchWindow(input);
  const hard: Interval[] = [...bookings, ...personal, ...(lunchBlock ? [lunchBlock] : [])];

  const lunchFits = (blockers: Interval[]) =>
    !window || freeWithin(window, blockers).some((f) => f.end - f.start >= lunch.lengthMin);

  /** First blocker the candidate collides with, if any. */
  const collision = (c: Interval, extra: Interval[]) =>
    hard.find((b) => overlaps(b, c)) ?? extra.find((b) => overlaps(b, c));

  /** A floating lunch that is still possible today must stay possible after this booking. */
  const breaksLunch = (c: Interval, extra: Interval[]) => {
    if (!window) return false;
    const blockers = [...hard, ...extra];
    return lunchFits(blockers) && !lunchFits([...blockers, c]);
  };

  /** Nearest start at or after `from` (dir 1), or nearest end at or before `from` (dir -1). */
  const scan = (from: number, dir: 1 | -1, extra: Interval[]): number | null => {
    let edge = from;
    for (;;) {
      const c = dir === 1 ? { start: edge, end: edge + D } : { start: edge - D, end: edge };
      if (c.start < hours.open || c.end > hours.close) return null;
      const hit = collision(c, extra);
      if (hit) edge = dir === 1 ? hit.end : hit.start;
      else if (breaksLunch(c, extra)) edge += dir;
      else return c.start;
    }
  };

  const found = new Map<number, Slot>();
  const offer = (slot: Slot) => {
    const prev = found.get(slot.start);
    if (!prev || slot.tier < prev.tier) found.set(slot.start, slot);
  };

  // Only a booking anchors a day. Personal events never do.
  const anchored = anchoring.enabled && bookings.length > 0;

  if (!anchored) {
    const step = anchoring.openDayStepMin;
    if (step <= 0) {
      // Back-to-back: the day as it would look packed solid with this service, each time
      // starting where the last one ends, hopping lunch and anything else in the way.
      const taken: Interval[] = [];
      for (let edge = hours.open; ; ) {
        const start = scan(edge, 1, taken);
        if (start === null) break;
        const c = { start, end: start + D };
        offer({ ...c, tier: 0, side: 'open' });
        taken.push(c);
        edge = c.end;
      }
    } else {
      const origins = lunchBlock ? [hours.open, lunchBlock.end] : [hours.open];
      for (const origin of origins) {
        for (let s = origin; s + D <= hours.close; s += Math.max(5, step)) {
          const c = { start: s, end: s + D };
          if (!collision(c, []) && !breaksLunch(c, [])) offer({ ...c, tier: 0, side: 'open' });
        }
      }
    }
  } else {
    const anchor = mergeIntervals(bookings)[0];
    const rounds = Math.min(MAX_ROUNDS, Math.max(1, anchoring.tiers));
    const gap = D <= SHORT_SERVICE_MAX_MIN ? SHORT_SERVICE_GAP_MIN : D;
    for (const dir of [1, -1] as const) {
      const taken: Interval[] = [];
      let edge = dir === 1 ? anchor.end : anchor.start;
      for (let tier = 1; tier <= rounds; tier++) {
        const start = scan(edge, dir, taken);
        if (start === null) break;
        const c = { start, end: start + D };
        offer({ ...c, tier, side: dir === 1 ? 'after' : 'before' });
        taken.push(c);
        // Where the next round starts: far enough out to leave a hole `gap` wide.
        edge = dir === 1 ? c.start + gap : c.end - gap;
      }
    }
  }

  const earliest = input.earliestStart ?? -Infinity;
  const slots = [...found.values()].filter((s) => s.start >= earliest).sort((a, b) => a.start - b.start);
  return { status: anchored ? 'anchored' : 'open-day', slots };
}
