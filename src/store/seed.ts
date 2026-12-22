import { addDays, hm, toISO, weekdayOf, type ISODate } from '../engine/time';
import type { Booking, PersonalEvent, Service, Settings } from './types';

/** His eight services, in the order and wording of his current booking page. */
export const seedServices = (): Service[] => [
  { id: 'downsize', name: 'Downsize', durationMin: 20, active: true,
    description: 'Downsizes are appropriate for any piercing after 6-8 weeks of a fresh piercing 💎', examples: [] },
  { id: 'group4', name: 'Group of 4 👯👯', durationMin: 130, active: true,
    description: 'Select this option for a party of 4 people!! 💎💗', examples: [] },
  { id: 'group3', name: 'Group of 3 👯‍♂️🧍‍♀️', durationMin: 95, active: true,
    description: 'This session is for THREE people to get pierced 💗💎', examples: [] },
  { id: 'group2', name: 'Group of 2 👯‍♂️', durationMin: 70, active: true,
    description: 'This session is for TWO people to get pierced 💎💗', examples: [] },
  { id: 'one', name: '1 piercing (1 person)', durationMin: 35, active: true,
    description: 'Select this option for any piercings requiring ONE piece of jewelry',
    examples: ['single lobe', 'helix', 'conch', 'mid-helix'] },
  { id: 'two', name: '2 piercings (1 person)', durationMin: 40, active: true,
    description: 'Select this option for any piercings requiring TWO pieces of jewelry (examples below)',
    examples: ['Lobe Set', 'Double Helix', '2 cartilage piercings (any location)'] },
  { id: 'three', name: '3 piercings (1 person)', durationMin: 45, active: true,
    description: 'Select this option for any piercings requiring THREE pieces of jewelry (examples below)',
    examples: ['Lobe Set (2) + Helix (1)', 'Double Helix (2) + Conch (1)', 'Lobe Set (2) + Rook (1)'] },
  { id: 'four', name: '4 piercings (1 person)', durationMin: 50, active: true,
    description: 'Select this option for any piercings requiring FOUR pieces of jewelry (examples below)',
    examples: ['Lobe Set (2) + Double Helix (2)', 'Lobe Set (2) + Conch (1) + Rook (1)'] },
];

export const seedSettings = (): Settings => ({
  hours: Array.from({ length: 7 }, () => ({ closed: false, open: hm(10), close: hm(19) })),
  lunch: { mode: 'fixed', lengthMin: 60, fixedStart: hm(13), windowStart: hm(12), windowEnd: hm(14) },
  anchoring: { enabled: true, tiers: 2, openDayStepMin: 0, anchorToPersonal: true, avoidSlivers: true },
  rules: { minNoticeMin: 120, maxDaysAhead: 60 },
  contact: { method: 'text', phone: '(555) 010-0199', instagram: '@js.piercings.example' },
  google: { blockPersonal: true, writeBookings: true },
});

/** The three days the demo opens with, counted from today so they are never in the past. */
export function seedDays(today: ISODate = toISO(new Date())) {
  const single = addDays(today, 1);
  const mixed = addDays(today, 2);
  let packed = addDays(today, 3);
  while (weekdayOf(packed) !== 6) packed = addDays(packed, 1);
  // A day with only a personal event on it, to show that it does not start the packing.
  const personalOnly = addDays(today, weekdayOf(addDays(today, 3)) === 6 ? 4 : 3);
  return { single, mixed, packed, personalOnly };
}

const DURATION: Record<string, number> = Object.fromEntries(seedServices().map((s) => [s.id, s.durationMin]));
const NAMES = ['Maya R.', 'Jordan P.', 'Alexis T.', 'Sam K.', 'Priya N.', 'Dani L.', 'Chris B.', 'Noor A.', 'Riley M.', 'Tess W.'];

export function seedBookings(today?: ISODate): Booking[] {
  const { single, mixed, packed } = seedDays(today);
  const rows: [ISODate, string, number][] = [
    // His own example: one booking at an odd time, everything else chains off it.
    [single, 'two', hm(16, 5)],
    [mixed, 'one', hm(11)],
    // The Saturday he sent, minus the 2:40 so there is a hole to watch being filled.
    [packed, 'two', hm(10)],
    [packed, 'two', hm(10, 40)],
    [packed, 'two', hm(11, 20)],
    [packed, 'downsize', hm(12)],
    [packed, 'one', hm(12, 20)],
    [packed, 'two', hm(14)],
    [packed, 'group2', hm(15, 30)],
    [packed, 'group2', hm(16, 40)],
    [packed, 'group2', hm(17, 50)],
  ];
  return rows.map(([date, serviceId, start], i) => ({
    id: `seed-${i}`, serviceId, date, start, end: start + DURATION[serviceId],
    name: NAMES[i % NAMES.length], phone: '(555) 010-01' + String(10 + i), email: `guest${i}@mail.example`, note: '',
  }));
}

export function seedPersonal(today?: ISODate): PersonalEvent[] {
  const { mixed, personalOnly } = seedDays(today);
  return [
    { id: 'seed-p0', date: mixed, start: hm(15), end: hm(16), title: 'Dentist' },
    { id: 'seed-p1', date: personalOnly, start: hm(11), end: hm(12), title: 'Supplier call' },
  ];
}
