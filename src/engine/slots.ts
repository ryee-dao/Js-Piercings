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

/**
 * The times to offer for one service on one day.
 *
 * Nothing booked yet: the times that would pack the day solid with this service (or a
 * plain grid, by setting). Once there is an appointment, times are chained off it instead.
 * A personal calendar event never counts as that first appointment. Tier 1 is back-to-back with an existing appointment (straight
 * before or straight after). Tier 2 is where tier 1 would chain to next, so it leaves a
 * hole exactly one of this service wide. A chain that runs into lunch or a personal event
 * hops to the far side of it and carries on.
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

  // Only a booking starts the packing. A personal event alone leaves the day open: it blocks
  // its own time and nothing more. Once there is a booking, personal events can pull
  // appointments next to them too, by setting.
  const anchored = anchoring.enabled && bookings.length > 0;
  const anchors = anchored ? mergeIntervals(anchoring.anchorToPersonal ? [...bookings, ...personal] : bookings) : [];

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
    /** A leftover gap next to the slot that no service could ever fill. */
    const strandsGap = (c: Interval) => {
      const before = Math.max(-Infinity, ...hard.filter((b) => b.end <= c.start).map((b) => b.end));
      const after = Math.min(Infinity, ...hard.filter((b) => b.start >= c.end).map((b) => b.start));
      const tooSmall = (gap: number) => gap > 0 && gap < input.minServiceMin;
      return tooSmall(c.start - before) || tooSmall(after - c.end);
    };
    for (const anchor of anchors) {
      for (const dir of [1, -1] as const) {
        const taken: Interval[] = [];
        let edge = dir === 1 ? anchor.end : anchor.start;
        for (let tier = 1; tier <= anchoring.tiers; tier++) {
          const start = scan(edge, dir, taken);
          if (start === null) break;
          const c = { start, end: start + D };
          if (tier > 1 && anchoring.avoidSlivers && strandsGap(c)) break;
          offer({ ...c, tier, side: dir === 1 ? 'after' : 'before' });
          taken.push(c);
          edge = dir === 1 ? c.end : c.start;
        }
      }
    }
  }

  const earliest = input.earliestStart ?? -Infinity;
  const slots = [...found.values()].filter((s) => s.start >= earliest).sort((a, b) => a.start - b.start);
  return { status: anchored ? 'anchored' : 'open-day', slots };
}
