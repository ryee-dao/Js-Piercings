import type { Depth, Settings } from '../store/types';

export const DEPTHS: Depth[] = ['simple', 'standard', 'advanced'];
export const depthAtLeast = (current: Depth, needed: Depth) => DEPTHS.indexOf(current) >= DEPTHS.indexOf(needed);

export interface Field {
  /** Dotted path into Settings. */
  path: string;
  label: string;
  help?: string;
  kind: 'toggle' | 'select' | 'time' | 'number' | 'text';
  options?: { value: string | number; label: string }[];
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  /** The least detailed console that still shows this field. */
  depth: Depth;
  showIf?: (s: Settings) => boolean;
}

export interface Section {
  id: string;
  title: string;
  blurb: string;
  fields: Field[];
}

/** Every plain setting, tagged with how detailed a console has to be to show it. */
export const SECTIONS: Section[] = [
  {
    id: 'lunch',
    title: 'Lunch',
    blurb: 'How the booking page keeps a break free.',
    fields: [
      { path: 'lunch.mode', label: 'Lunch break', kind: 'select', depth: 'simple',
        help: 'Fixed blocks the same hour every day. Floating keeps any one hour free inside a window, so the morning can run long.',
        options: [{ value: 'fixed', label: 'Fixed time' }, { value: 'floating', label: 'Floating' }, { value: 'off', label: 'No lunch' }] },
      { path: 'lunch.fixedStart', label: 'Lunch starts at', kind: 'time', depth: 'simple', showIf: (s) => s.lunch.mode === 'fixed' },
      { path: 'lunch.windowStart', label: 'Earliest lunch can start', kind: 'time', depth: 'standard', showIf: (s) => s.lunch.mode === 'floating' },
      { path: 'lunch.windowEnd', label: 'Latest lunch can end', kind: 'time', depth: 'standard', showIf: (s) => s.lunch.mode === 'floating' },
      { path: 'lunch.lengthMin', label: 'Lunch length', kind: 'number', unit: 'min', min: 15, max: 120, step: 5, depth: 'standard', showIf: (s) => s.lunch.mode !== 'off' },
    ],
  },
  {
    id: 'packing',
    title: 'Packing appointments',
    blurb: 'Which times customers are offered once a day has a booking on it.',
    fields: [
      { path: 'anchoring.enabled', label: 'Keep appointments back-to-back', kind: 'toggle', depth: 'standard',
        help: 'Off shows every free time, like an ordinary booking page.' },
      { path: 'anchoring.tiers', label: 'Rounds of times before "contact me"', kind: 'select', depth: 'standard',
        showIf: (s) => s.anchoring.enabled,
        options: [{ value: 1, label: '1: back-to-back only' }, { value: 2, label: '2: then one appointment away' }, { value: 3, label: '3: then two away' }] },
      { path: 'anchoring.openDayStepMin', label: 'Times on an empty day', kind: 'select', depth: 'advanced',
        help: 'Back-to-back offers only the times that would fill the day with no gaps for that service.',
        options: [{ value: 0, label: 'Back-to-back, no gaps' }, ...[15, 20, 30, 60].map((n) => ({ value: n, label: `Every ${n} min` }))] },
      { path: 'anchoring.anchorToPersonal', label: 'Also pack next to personal events', kind: 'toggle', depth: 'advanced',
        showIf: (s) => s.anchoring.enabled, help: 'Only on days that already have a booking. A dentist visit alone leaves the day open.' },
      { path: 'anchoring.avoidSlivers', label: 'Hide times that strand an unusable gap', kind: 'toggle', depth: 'advanced',
        showIf: (s) => s.anchoring.enabled && s.anchoring.tiers > 1 },
    ],
  },
  {
    id: 'rules',
    title: 'Booking rules',
    blurb: 'How close and how far ahead people can book.',
    fields: [
      { path: 'rules.minNoticeMin', label: 'Minimum notice', kind: 'select', depth: 'standard',
        options: [0, 60, 120, 240, 1440].map((n) => ({ value: n, label: n === 0 ? 'None' : n < 1440 ? `${n / 60} hr` : '1 day' })) },
      { path: 'rules.maxDaysAhead', label: 'Bookable up to', kind: 'number', unit: 'days ahead', min: 7, max: 365, step: 1, depth: 'standard' },
    ],
  },
  {
    id: 'contact',
    title: 'When no time works',
    blurb: 'What the customer sees after the offered times run out.',
    fields: [
      { path: 'contact.method', label: 'Ask them to', kind: 'select', depth: 'standard',
        options: [{ value: 'text', label: 'Text me' }, { value: 'call', label: 'Call me' }, { value: 'instagram', label: 'Message me on Instagram' }] },
      { path: 'contact.phone', label: 'Phone', kind: 'text', depth: 'simple', showIf: (s) => s.contact.method !== 'instagram' },
      { path: 'contact.instagram', label: 'Instagram', kind: 'text', depth: 'standard', showIf: (s) => s.contact.method === 'instagram' },
    ],
  },
];

export const visibleFields = (section: Section, depth: Depth, settings: Settings) =>
  section.fields.filter((f) => depthAtLeast(depth, f.depth) && (!f.showIf || f.showIf(settings)));
