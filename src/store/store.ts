import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { computeDaySlots } from '../engine/slots';
import { addDays, toISO, weekdayOf, type ISODate } from '../engine/time';
import type { DaySlots, Interval } from '../engine/types';
import { seedBookings, seedDays, seedPersonal, seedServices, seedSettings } from './seed';
import type { Booking, Demo, Depth, Flow, PersonalEvent, Service, Settings, Step, StyleId } from './types';

interface Data {
  services: Service[];
  settings: Settings;
  bookings: Booking[];
  personal: PersonalEvent[];
  demo: Demo;
  flow: Flow;
}

interface Actions {
  pickService(id: string): void;
  pickDate(date: ISODate): void;
  pickSlot(start: number | null): void;
  showMoreTimes(): void;
  goStep(step: Step): void;
  /** Books the selected time. Returns an error message when the time is no longer on offer. */
  confirm(customer: Pick<Booking, 'name' | 'phone' | 'email' | 'note'>): string | null;
  resetFlow(): void;

  setSetting(path: string, value: unknown): void;
  saveService(service: Service): void;
  removeService(id: string): void;
  cancelBooking(id: string): void;
  /** Admin move: only has to avoid other bookings, personal events and closing time. */
  moveBooking(id: string, date: ISODate, start: number): string | null;
  quickBook(serviceId: string, date: ISODate, start: number): void;
  addPersonal(event: Omit<PersonalEvent, 'id'>): void;
  removePersonal(id: string): void;

  setDemo(patch: Partial<Demo>): void;
  resetDemo(): void;
}

export type State = Data & Actions;

const uid = () => Math.random().toString(36).slice(2, 10);
const emptyFlow = (): Flow => ({ serviceId: null, date: null, slotStart: null, tiersShown: 1, step: 'service' });

const fresh = (): Data => ({
  services: seedServices(),
  settings: seedSettings(),
  bookings: seedBookings(),
  personal: seedPersonal(),
  demo: { style: 'panel', view: 'client', depth: 'standard', showCalendar: true, panelDate: seedDays().single, panelServiceId: 'two' },
  flow: emptyFlow(),
});

/** What a customer would be offered for this service on this date, right now. */
export function availability(s: Data, serviceId: string | null, date: ISODate | null, ignoreBookingId?: string): DaySlots {
  const service = s.services.find((x) => x.id === serviceId);
  if (!service || !date) return { status: 'closed', slots: [] };
  const now = new Date();
  const today = toISO(now);
  if (date < today || date > addDays(today, s.settings.rules.maxDaysAhead)) return { status: 'closed', slots: [] };
  const span = (x: Interval) => ({ start: x.start, end: x.end });
  const active = s.services.filter((x) => x.active);
  return computeDaySlots({
    hours: s.settings.hours[weekdayOf(date)],
    durationMin: service.durationMin,
    bookings: s.bookings.filter((b) => b.date === date && b.id !== ignoreBookingId).map(span),
    personal: s.settings.google.blockPersonal ? s.personal.filter((p) => p.date === date).map(span) : [],
    lunch: s.settings.lunch,
    anchoring: s.settings.anchoring,
    minServiceMin: Math.min(...(active.length ? active : s.services).map((x) => x.durationMin)),
    earliestStart: date === today ? now.getHours() * 60 + now.getMinutes() + s.settings.rules.minNoticeMin : undefined,
  });
}

function setPath<T extends object>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.');
  const key = head as keyof T;
  return { ...obj, [key]: rest.length ? setPath(obj[key] as object, rest.join('.'), value) : value };
}

export const getPath = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], obj);

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...fresh(),

      pickService: (id) =>
        set((s) => ({
          flow: { ...s.flow, serviceId: id, slotStart: null, tiersShown: 1, step: 'time' },
          demo: { ...s.demo, panelServiceId: id },
        })),
      pickDate: (date) =>
        set((s) => ({ flow: { ...s.flow, date, slotStart: null, tiersShown: 1 }, demo: { ...s.demo, panelDate: date } })),
      pickSlot: (start) => set((s) => ({ flow: { ...s.flow, slotStart: start } })),
      showMoreTimes: () => set((s) => ({ flow: { ...s.flow, tiersShown: s.flow.tiersShown + 1 } })),
      goStep: (step) => set((s) => ({ flow: { ...s.flow, step } })),
      confirm: (customer) => {
        const s = get();
        const { serviceId, date, slotStart } = s.flow;
        const slot = availability(s, serviceId, date).slots.find((x) => x.start === slotStart);
        if (!slot || !serviceId || !date) {
          set({ flow: { ...s.flow, slotStart: null, step: 'time' } });
          return 'That time was just taken. Please pick another.';
        }
        const booking: Booking = { id: uid(), serviceId, date, start: slot.start, end: slot.end, ...customer };
        set({ bookings: [...s.bookings, booking], flow: { ...s.flow, step: 'done' } });
        return null;
      },
      resetFlow: () => set({ flow: emptyFlow() }),

      setSetting: (path, value) => set((s) => ({ settings: setPath(s.settings, path, value) })),
      saveService: (service) =>
        set((s) => ({
          services: s.services.some((x) => x.id === service.id)
            ? s.services.map((x) => (x.id === service.id ? service : x))
            : [...s.services, service],
        })),
      removeService: (id) => set((s) => ({ services: s.services.filter((x) => x.id !== id) })),
      cancelBooking: (id) => set((s) => ({ bookings: s.bookings.filter((b) => b.id !== id) })),
      moveBooking: (id, date, start) => {
        const s = get();
        const booking = s.bookings.find((b) => b.id === id);
        if (!booking) return 'Booking not found.';
        const end = start + (booking.end - booking.start);
        const hours = s.settings.hours[weekdayOf(date)];
        if (hours.closed || start < hours.open || end > hours.close) return 'That is outside opening hours.';
        const clash = [...s.bookings.filter((b) => b.id !== id), ...s.personal].some(
          (x) => x.date === date && x.start < end && start < x.end,
        );
        if (clash) return 'That overlaps something already on the calendar.';
        set({ bookings: s.bookings.map((b) => (b.id === id ? { ...b, date, start, end } : b)) });
        return null;
      },
      quickBook: (serviceId, date, start) => {
        const s = get();
        const service = s.services.find((x) => x.id === serviceId);
        if (!service) return;
        const booking: Booking = {
          id: uid(), serviceId, date, start, end: start + service.durationMin,
          name: 'Demo customer', phone: '', email: '', note: '',
        };
        set({ bookings: [...s.bookings, booking] });
      },
      addPersonal: (event) => set((s) => ({ personal: [...s.personal, { ...event, id: uid() }] })),
      removePersonal: (id) => set((s) => ({ personal: s.personal.filter((p) => p.id !== id) })),

      setDemo: (patch) => set((s) => ({ demo: { ...s.demo, ...patch } })),
      resetDemo: () => set((s) => ({ ...fresh(), demo: { ...fresh().demo, style: s.demo.style, view: s.demo.view, depth: s.demo.depth } })),
    }),
    {
      name: 'js-piercings-demo-v1',
      partialize: ({ services, settings, bookings, personal, demo }) => ({ services, settings, bookings, personal, demo }),
    },
  ),
);

/** Lets a link open the demo in a given state: ?style=steps&view=admin&depth=simple&lunch=floating */
export function applyUrlState() {
  const q = new URLSearchParams(location.search);
  const s = useStore.getState();
  const pick = <T extends string>(key: string, allowed: readonly T[]) =>
    allowed.includes(q.get(key) as T) ? (q.get(key) as T) : undefined;
  if (q.has('reset')) s.resetDemo();
  const style = pick<StyleId>('style', ['panel', 'steps', 'board']);
  const view = pick('view', ['client', 'admin'] as const);
  const depth = pick<Depth>('depth', ['simple', 'standard', 'advanced']);
  const lunch = pick('lunch', ['off', 'fixed', 'floating'] as const);
  s.setDemo({ ...(style && { style }), ...(view && { view }), ...(depth && { depth }), ...(q.has('calendar') && { showCalendar: q.get('calendar') !== '0' }) });
  if (lunch) s.setSetting('lunch.mode', lunch);
  const service = q.get('service');
  if (service && s.services.some((x) => x.id === service)) s.pickService(service);
  const date = q.get('date');
  if (date) s.pickDate(/^\+\d+$/.test(date) ? addDays(toISO(new Date()), Number(date)) : date);
  const time = q.get('time');
  if (time) s.pickSlot(Number(time));
  const step = pick<Step>('step', ['service', 'time', 'details', 'done']);
  if (step) s.goStep(step);
  if (q.has('more')) s.showMoreTimes();
}

export function useAvailability(serviceId: string | null, date: ISODate | null): DaySlots {
  const services = useStore((s) => s.services);
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const personal = useStore((s) => s.personal);
  return useMemo(
    () => availability({ services, settings, bookings, personal } as Data, serviceId, date),
    [services, settings, bookings, personal, serviceId, date],
  );
}

/** Dates in the list that still have at least one time for this service. */
export function useOpenDates(serviceId: string | null, dates: ISODate[]): Set<ISODate> {
  const services = useStore((s) => s.services);
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings);
  const personal = useStore((s) => s.personal);
  const key = dates.join(',');
  return useMemo(
    () => new Set(dates.filter((d) => availability({ services, settings, bookings, personal } as Data, serviceId, d).slots.length > 0)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [services, settings, bookings, personal, serviceId, key],
  );
}
