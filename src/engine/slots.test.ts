import { describe, expect, it } from 'vitest';
import { computeDaySlots } from './slots';
import { hm } from './time';
import type { DayInput, Interval } from './types';

const base: DayInput = {
  hours: { closed: false, open: hm(10), close: hm(19) },
  durationMin: 40,
  bookings: [],
  personal: [],
  lunch: { mode: 'off', lengthMin: 60, fixedStart: hm(13), windowStart: hm(12), windowEnd: hm(14) },
  anchoring: { enabled: true, tiers: 2, openDayStepMin: 30, anchorToPersonal: true, avoidSlivers: true },
  minServiceMin: 20,
};
const day = (over: Partial<DayInput>) => computeDaySlots({ ...base, ...over });
const at = (h: number, m: number, len: number): Interval => ({ start: hm(h, m), end: hm(h, m) + len });
const tier = (r: ReturnType<typeof day>, t: number) => r.slots.filter((s) => s.tier === t).map((s) => s.start);

describe('open day', () => {
  it('offers a plain grid when nothing is booked', () => {
    const r = day({});
    expect(r.status).toBe('open-day');
    expect(r.slots[0].start).toBe(hm(10));
    expect(r.slots[1].start).toBe(hm(10, 30));
    expect(r.slots.at(-1)!.start).toBe(hm(18)); // 18:30 + 40 would run past close
  });

  it('keeps a fixed lunch clear and restarts the grid after it', () => {
    const r = day({ lunch: { ...base.lunch, mode: 'fixed' } });
    const starts = r.slots.map((s) => s.start);
    expect(starts).toContain(hm(12)); // ends 12:40
    expect(starts).not.toContain(hm(12, 30)); // would run into 1pm
    expect(starts).not.toContain(hm(13, 30));
    expect(starts).toContain(hm(14));
  });

  it('a long group booking may not swallow a floating lunch', () => {
    const r = day({ durationMin: 130, lunch: { ...base.lunch, mode: 'floating' } });
    const starts = r.slots.map((s) => s.start);
    expect(starts).toContain(hm(10)); // ends 12:10, lunch 12:10-2 still fits
    expect(starts).not.toContain(hm(11, 30)); // 11:30-1:40 leaves only 20 minutes
    expect(starts).toContain(hm(13)); // lunch 12-1
  });
});

describe('anchoring', () => {
  it("matches J's example: 12:05 booked, then 11:25 and 12:45, then 10:45 and 1:25", () => {
    const r = day({ bookings: [at(12, 5, 40)] });
    expect(r.status).toBe('anchored');
    expect(tier(r, 1)).toEqual([hm(11, 25), hm(12, 45)]);
    expect(tier(r, 2)).toEqual([hm(10, 45), hm(13, 25)]);
    expect(r.slots).toHaveLength(4);
  });

  it('uses the length of the service being booked, not of the anchor', () => {
    const r = day({ bookings: [at(12, 5, 40)], durationMin: 70 });
    expect(tier(r, 1)).toEqual([hm(10, 55), hm(12, 45)]);
    expect(tier(r, 2)).toEqual([hm(13, 55)]); // 9:45 is before opening
  });

  it('treats back-to-back bookings as one block', () => {
    const r = day({ bookings: [at(10, 0, 40), at(10, 40, 40)], anchoring: { ...base.anchoring, tiers: 1 } });
    expect(r.slots.map((s) => s.start)).toEqual([hm(11, 20)]);
  });

  it('hops a fixed lunch instead of stopping at it', () => {
    const r = day({ bookings: [at(12, 20, 35)], lunch: { ...base.lunch, mode: 'fixed' } });
    expect(tier(r, 1)).toEqual([hm(11, 40), hm(14)]); // 12:55 + 40 would hit lunch
  });

  it('floating lunch: the next booking waits exactly one lunch after the morning run', () => {
    const r = day({ bookings: [at(12, 20, 35)], lunch: { ...base.lunch, mode: 'floating' } });
    expect(tier(r, 1)).toEqual([hm(11, 40), hm(13, 55)]); // lunch 12:55-1:55
  });

  it('floating lunch does not block times once lunch is already impossible', () => {
    const r = day({
      personal: [at(12, 30, 60)], // leaves 30 minutes either side of the window
      bookings: [at(11, 0, 40)],
      lunch: { ...base.lunch, mode: 'floating' },
      anchoring: { ...base.anchoring, tiers: 1 },
    });
    expect(r.slots.map((s) => s.start)).toContain(hm(11, 40));
  });

  it('never offers a time over a personal calendar event', () => {
    const r = day({ bookings: [at(10, 0, 40)], personal: [at(11, 0, 60)] });
    const busy = { start: hm(11), end: hm(12) };
    expect(r.slots.every((s) => s.end <= busy.start || s.start >= busy.end)).toBe(true);
    expect(tier(r, 1)).toContain(hm(12)); // straight after the event
  });

  it('personal events only anchor when the setting is on', () => {
    const off = day({ personal: [at(15, 0, 60)], anchoring: { ...base.anchoring, anchorToPersonal: false } });
    expect(off.status).toBe('open-day');
    expect(off.slots.some((s) => s.start === hm(15))).toBe(false);
    expect(day({ personal: [at(15, 0, 60)] }).status).toBe('anchored');
  });

  it('fills an exact gap with a single time', () => {
    const r = day({ bookings: [at(10, 0, 40), at(11, 20, 40)] });
    expect(tier(r, 1)).toContain(hm(10, 40));
    expect(r.slots.filter((s) => s.start === hm(10, 40))).toHaveLength(1);
  });

  it('drops a second-ring time that would strand an unusable gap', () => {
    // 90 minute hole: 40 + 40 leaves 10 minutes nobody can book.
    const input = { bookings: [at(10, 0, 40), at(12, 10, 40)] };
    const inHole = (r: ReturnType<typeof day>) => r.slots.filter((s) => s.start >= hm(10, 40) && s.end <= hm(12, 10));
    expect(inHole(day(input)).every((s) => s.tier === 1)).toBe(true);
    const loose = day({ ...input, anchoring: { ...base.anchoring, avoidSlivers: false } });
    expect(inHole(loose).some((s) => s.tier === 2)).toBe(true);
  });

  it('offers nothing on a full day', () => {
    const r = day({ bookings: [{ start: hm(10), end: hm(19) }] });
    expect(r.slots).toEqual([]);
  });

  it('drops times inside the notice period', () => {
    const r = day({ bookings: [at(12, 5, 40)], earliestStart: hm(12) });
    expect(r.slots.map((s) => s.start)).toEqual([hm(12, 45), hm(13, 25)]);
  });

  it('with anchoring off, behaves like a plain grid around bookings', () => {
    const r = day({ bookings: [at(12, 5, 40)], anchoring: { ...base.anchoring, enabled: false } });
    expect(r.status).toBe('open-day');
    expect(r.slots.every((s) => s.tier === 0)).toBe(true);
    expect(r.slots.some((s) => s.start === hm(12))).toBe(false);
  });

  it('closed days offer nothing', () => {
    expect(day({ hours: { closed: true, open: 0, close: 0 } })).toEqual({ status: 'closed', slots: [] });
  });
});
