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
  /** Rounds of times a customer can see before "contact me": 1 or 2, two times a round. */
  tiers: number;
  /**
   * Spacing of the times offered on a day with nothing booked yet. 0 = back-to-back: each
   * time starts where the one before ends, so the day can fill with no gaps.
   */
  openDayStepMin: number;
}

export interface Slot {
  start: number;
  end: number;
  /** 0 = open day (no booking yet), 1 = first round (straight before or after), 2 = second round. */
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
  /** Times starting before this are dropped (today's notice period, or the past). */
  earliestStart?: number;
}
