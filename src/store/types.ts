import type { AnchoringSettings, DayHours, LunchSettings } from '../engine/types';
import type { ISODate } from '../engine/time';

export interface Service {
  id: string;
  name: string;
  description: string;
  examples: string[];
  durationMin: number;
  active: boolean;
}

export interface Booking {
  id: string;
  serviceId: string;
  date: ISODate;
  start: number;
  end: number;
  name: string;
  phone: string;
  email: string;
  note: string;
}

/** Something on his own Google Calendar that is not a booking. Simulated in this demo. */
export interface PersonalEvent {
  id: string;
  date: ISODate;
  start: number;
  end: number;
  title: string;
}

export interface Settings {
  /** Index 0 = Sunday. */
  hours: DayHours[];
  lunch: LunchSettings;
  anchoring: AnchoringSettings;
  rules: { minNoticeMin: number; maxDaysAhead: number };
  contact: { method: 'text' | 'call' | 'instagram'; phone: string; instagram: string };
  google: { blockPersonal: boolean; writeBookings: boolean };
}

export type StyleId = 'panel' | 'onecard' | 'studio';
export type Depth = 'simple' | 'standard' | 'advanced';
export type Step = 'service' | 'time' | 'details' | 'done';

export interface Flow {
  serviceId: string | null;
  date: ISODate | null;
  slotStart: number | null;
  /** How many rings of times the customer has revealed so far. */
  tiersShown: number;
  step: Step;
}

export interface Demo {
  style: StyleId;
  view: 'client' | 'admin';
  depth: Depth;
  showCalendar: boolean;
  panelDate: ISODate;
  panelServiceId: string;
}
