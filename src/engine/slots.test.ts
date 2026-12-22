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
  anchoring: { enabled: true, tiers: 2, openDayStepMin: 0 },
};
const day = (over: Partial<DayInput>) => computeDaySlots({ ...base, ...over });
const at = (h: number, m: number, len: number): Interval => ({ start: hm(h, m), end: hm(h, m) + len });
const tier = (r: ReturnType<typeof day>, t: number) => r.slots.filter((s) => s.tier === t).map((s) => s.start);

describe('open day', () => {
  it('offers the times that pack the day solid, each starting where the last ends', () => {
    const r = day({ durationMin: 20 });
    expect(r.status).toBe('open-day');
    expect(r.slots.slice(0, 3).map((s) => s.start)).toEqual([hm(10), hm(10, 20), hm(10, 40)]);
    expect(r.slots.every((s, i) => i === 0 || s.start === r.slots[i - 1].end)).toBe(true);
    expect(r.slots.at(-1)!.end).toBe(hm(19));
    expect(r.slots).toHaveLength(27);
  });

  it('keeps a fixed lunch clear and restarts straight after it', () => {
    const r = day({ durationMin: 20, lunch: { ...base.lunch, mode: 'fixed' } });
    const starts = r.slots.map((s) => s.start);
    expect(starts).toContain(hm(12, 40)); // ends exactly at 1pm
    expect(starts.some((s) => s >= hm(12, 41) && s < hm(14))).toBe(false);
    expect(starts).toContain(hm(14));
    expect(r.slots).toHaveLength(24); // 9 before lunch, 15 after
  });

  it('floating lunch: the packed day takes its hour where the morning run ends', () => {
    const r = day({ lunch: { ...base.lunch, mode: 'floating' } });
    const starts = r.slots.map((s) => s.start);
    expect(starts.slice(0, 5)).toEqual([hm(10), hm(10, 40), hm(11, 20), hm(12), hm(13, 40)]);
  });

  it('a long group booking may not swallow a floating lunch', () => {
    const r = day({ durationMin: 130, lunch: { ...base.lunch, mode: 'floating' } });
    // 10:00-12:10, lunch 12:10-1:10, then 1:10-3:20 and 3:20-5:30.
    expect(r.slots.map((s) => s.start)).toEqual([hm(10), hm(13, 10), hm(15, 20)]);
  });

  it('can still offer a plain grid when the setting asks for one', () => {
    const r = day({ durationMin: 20, anchoring: { ...base.anchoring, openDayStepMin: 30 } });
    expect(r.slots.slice(0, 3).map((s) => s.start)).toEqual([hm(10), hm(10, 30), hm(11)]);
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

  it('a personal event alone does not anchor: the day stays open and just skips it', () => {
    const r = day({ personal: [at(15, 0, 60)] });
    expect(r.status).toBe('open-day');
    expect(r.slots.every((s) => s.tier === 0)).toBe(true);
    expect(r.slots.slice(0, 3).map((s) => s.start)).toEqual([hm(10), hm(10, 40), hm(11, 20)]);
    expect(r.slots.every((s) => s.end <= hm(15) || s.start >= hm(16))).toBe(true);
    expect(r.slots.some((s) => s.start === hm(16))).toBe(true); // carries on straight after it
  });

  it('personal events never anchor, even on a day that has a booking', () => {
    const r = day({ personal: [at(15, 0, 60)], bookings: [at(11, 5, 40)] });
    expect(r.status).toBe('anchored');
    expect(tier(r, 1)).toEqual([hm(10, 25), hm(11, 45)]);
    expect(tier(r, 2)).toEqual([hm(12, 25)]); // 9:45 is before opening
    expect(r.slots).toHaveLength(3); // nothing offered next to the 3pm event
  });

  it("Ryan's screenshot: 10:45 booked, lunch at 1, dentist at 3, a 45 minute service", () => {
    const r = day({
      durationMin: 45,
      bookings: [at(10, 45, 45)],
      personal: [at(15, 0, 60)],
      lunch: { ...base.lunch, mode: 'fixed' },
    });
    expect(tier(r, 1)).toEqual([hm(10), hm(11, 30)]);
    expect(tier(r, 2)).toEqual([hm(12, 15)]);
    expect(r.slots).toHaveLength(3);
  });

  it('a side that would run past closing offers nothing, so the first round has one time', () => {
    const r = day({ bookings: [at(18, 20, 40)] });
    expect(tier(r, 1)).toEqual([hm(17, 40)]);
    expect(tier(r, 2)).toEqual([hm(17)]);
  });

  it('never offers more than four times, however many bookings the day has', () => {
    const r = day({ bookings: [at(12, 0, 40), at(15, 0, 40), at(17, 0, 40)], anchoring: { ...base.anchoring, tiers: 9 } });
    expect(tier(r, 1)).toEqual([hm(11, 20), hm(12, 40)]);
    expect(tier(r, 2)).toEqual([hm(10, 40), hm(13, 20)]);
    expect(r.slots).toHaveLength(4);
  });

  it('fills a hole left between two bookings before anything further out', () => {
    // 12:05 was booked first, then someone took the second-round 1:25, leaving 12:45 open.
    const r = day({ bookings: [at(12, 5, 40), at(13, 25, 40)] });
    expect(tier(r, 1)).toEqual([hm(11, 25), hm(12, 45)]);
    expect(tier(r, 2)).toEqual([hm(10, 45), hm(14, 5)]);
  });

  it('fills an exact gap with a single time', () => {
    const r = day({ bookings: [at(10, 0, 40), at(11, 20, 40)] });
    expect(tier(r, 1)).toEqual([hm(10, 40)]);
    expect(tier(r, 2)).toEqual([hm(12)]);
  });

  it("Ryan's short-service example: 4:00-4:30 booked, a 20 minute service leaves a 40 minute hole in round 2", () => {
    const r = day({ durationMin: 20, bookings: [at(16, 0, 30)] });
    expect(tier(r, 1)).toEqual([hm(15, 40), hm(16, 30)]);
    expect(tier(r, 2)).toEqual([hm(15), hm(17, 10)]);
    expect(r.slots).toHaveLength(4);
  });

  it('only short services step out further: a 35 minute service still leaves a hole its own length', () => {
    const r = day({ durationMin: 35, bookings: [at(16, 0, 30)] });
    expect(tier(r, 1)).toEqual([hm(15, 25), hm(16, 30)]);
    expect(tier(r, 2)).toEqual([hm(14, 50), hm(17, 5)]);
  });

  it('a short service after lunch: round 2 leaves its 40 minutes from where round 1 landed', () => {
    const r = day({ durationMin: 20, bookings: [at(12, 20, 35)], lunch: { ...base.lunch, mode: 'fixed' } });
    expect(tier(r, 1)).toEqual([hm(12), hm(14)]); // 12:55 + 20 would run into lunch
    expect(tier(r, 2)).toEqual([hm(11, 20), hm(14, 40)]);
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
