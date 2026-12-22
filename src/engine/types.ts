/** Minutes from midnight, local wall-clock time. `end` is exclusive. */
export interface Interval {
  start: number;
  end: number;
}

export interface DayHours {
  closed: boolean;
  open: number;
  close: number;
}

export type LunchMode = 'off' | 'fixed' | 'floating';

export interface LunchSettings {
  mode: LunchMode;
  /** Length of the break, both modes. */
  lengthMin: number;
  /** Fixed mode: the break always starts here. */
  fixedStart: number;
  /** Floating mode: one break of `lengthMin` must stay free somewhere in this window. */
  windowStart: number;
  windowEnd: number;
}

export interface AnchoringSettings {
  /** Off = plain grid of times, like an ordinary booking page. */
  enabled: boolean;
  /** How many rings of times a customer can reveal before "contact me". */
  tiers: number;
  /**
   * Spacing of the times offered on a day with nothing booked yet. 0 = back-to-back: each
   * time starts where the one before ends, so the day can fill with no gaps.
   */
  openDayStepMin: number;
  /**
   * On a day that already has a booking, personal events also pull appointments next to
   * them. A personal event alone never starts the packing.
   */
  anchorToPersonal: boolean;
  /** Hide second-ring times that would strand a gap too short for any service. */
  avoidSlivers: boolean;
}

export interface Slot {
  start: number;
  end: number;
  /** 0 = open day (nothing to anchor to), 1 = back-to-back, 2 = one appointment away, ... */
  tier: number;
  side: 'open' | 'before' | 'after';
}

export interface DaySlots {
  status: 'closed' | 'open-day' | 'anchored';
  slots: Slot[];
}

export interface DayInput {
  hours: DayHours;
  durationMin: number;
  bookings: Interval[];
  personal: Interval[];
  lunch: LunchSettings;
  anchoring: AnchoringSettings;
  /** Shortest bookable service, used by the sliver rule. */
  minServiceMin: number;
  /** Times starting before this are dropped (today's notice period, or the past). */
  earliestStart?: number;
}
