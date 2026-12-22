import { useEffect, useMemo, useState, type FormEvent } from 'react';
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/jetbrains-mono';
import './board.css';
import { SECTIONS, depthAtLeast, visibleFields, type Field } from '../../admin/schema';
import { addDays, fmtDate, fmtDuration, fmtTime, fromISO, fromTimeInput, toISO, toTimeInput, type ISODate } from '../../engine/time';
import { getPath, useAvailability, useOpenDates, useStore } from '../../store/store';
import type { Depth, Service, Settings } from '../../store/types';

const SHORT: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };
const weekOf = (today: ISODate, date: ISODate) =>
  Math.max(0, Math.floor(Math.round((fromISO(date).getTime() - fromISO(today).getTime()) / 86400000) / 7));

/* ───────────────────────── Customer page ───────────────────────── */

function ContactCard({ contact }: { contact: Settings['contact'] }) {
  const how =
    contact.method === 'instagram' ? `Message J on Instagram at ${contact.instagram}`
    : `${contact.method === 'call' ? 'Call' : 'Text'} J at ${contact.phone}`;
  return <p className="bd-contact">None of these work? {how} and he will fit you in.</p>;
}

export function Booking() {
  const flow = useStore((s) => s.flow);
  const services = useStore((s) => s.services).filter((s) => s.active);
  const settings = useStore((s) => s.settings);
  const { pickService, pickDate, pickSlot, showMoreTimes, confirm, resetFlow } = useStore.getState();

  const today = toISO(new Date());
  const [week, setWeek] = useState(0);
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '' });
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, week * 7 + i)), [today, week]);
  const open = useOpenDates(flow.serviceId, days);
  const avail = useAvailability(flow.serviceId, flow.date);
  const service = services.find((s) => s.id === flow.serviceId);
  const lastWeek = Math.floor(settings.rules.maxDaysAhead / 7);

  // Keep the strip on the week of the chosen day (it can also be set from the URL or the calendar panel).
  useEffect(() => { if (flow.date) setWeek(weekOf(today, flow.date)); }, [flow.date, today]);
  // Fewest taps: choosing a service with no day yet lands on the first bookable day in view.
  useEffect(() => {
    if (!flow.serviceId || flow.date) return;
    const first = days.find((d) => open.has(d));
    if (first) pickDate(first);
  }, [flow.serviceId, flow.date, days, open, pickDate]);

  const shown = avail.status === 'anchored' ? avail.slots.filter((s) => s.tier <= flow.tiersShown) : avail.slots;
  const hidden = shown.length < avail.slots.length;
  // After booking the time is no longer on offer, so the confirmation rebuilds it from the service length.
  const picked = flow.step === 'done' && flow.slotStart !== null && service
    ? { start: flow.slotStart, end: flow.slotStart + service.durationMin }
    : shown.find((s) => s.start === flow.slotStart) ?? null;
  const summary = picked && service && flow.date
    ? `${service.name} · ${fmtDate(flow.date, SHORT)} · ${fmtTime(picked.start)} to ${fmtTime(picked.end)}` : '';

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(confirm({ name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim(), note: form.note.trim() }));
  };
  const again = () => { resetFlow(); setForm({ name: '', phone: '', email: '', note: '' }); setError(null); };

  return (
    <div className="st-board">
      <div className="bd-page">
        <header className="bd-head">
          <p className="bd-kicker">J's Piercings</p>
          <h1 className="bd-title">Book an appointment</h1>
        </header>

        <div className="bd-cols">
          <section className="bd-col" aria-labelledby="bd-h-service">
            <h2 className="bd-label" id="bd-h-service">Service</h2>
            <ul className="bd-services">
              {services.map((s) => {
                const on = s.id === flow.serviceId;
                return (
                  <li key={s.id} className={on ? 'bd-service is-on' : 'bd-service'}>
                    <button type="button" className="bd-service-btn" aria-pressed={on} onClick={() => pickService(s.id)}>
                      <span>{s.name}</span>
                      <span className="bd-mono">{fmtDuration(s.durationMin)}</span>
                    </button>
                    {on && (
                      <div className="bd-service-more">
                        <p>{s.description}</p>
                        {s.examples.length > 0 && <p className="bd-mute">e.g. {s.examples.join(', ')}</p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {flow.step === 'done' && service && flow.date && picked ? (
            <section className="bd-col bd-done" aria-live="polite">
              <h2 className="bd-label">Booked</h2>
              <p className="bd-done-title">You're booked.</p>
              <dl className="bd-facts">
                <dt>Service</dt><dd>{service.name}</dd>
                <dt>Date</dt><dd>{fmtDate(flow.date)}</dd>
                <dt>Time</dt><dd className="bd-mono">{fmtTime(picked.start)} to {fmtTime(picked.end)}</dd>
              </dl>
              <p className="bd-mute">Added to J's Google Calendar.</p>
              <button type="button" className="bd-btn" onClick={again}>Book another</button>
            </section>
          ) : (
            <section className="bd-col" aria-labelledby="bd-h-when">
              <div className="bd-row">
                <h2 className="bd-label" id="bd-h-when">
                  Day <span className="bd-mute">· {fmtDate(days[0], { month: 'short', day: 'numeric' })} to {fmtDate(days[6], { month: 'short', day: 'numeric' })}</span>
                </h2>
                <div className="bd-nav">
                  <button type="button" className="bd-btn bd-btn-sm" disabled={week === 0} onClick={() => setWeek(week - 1)} aria-label="Previous week">‹ Prev</button>
                  <button type="button" className="bd-btn bd-btn-sm" disabled={week >= lastWeek} onClick={() => setWeek(week + 1)} aria-label="Next week">Next ›</button>
                </div>
              </div>
              <div className="bd-week">
                {days.map((d) => (
                  <button key={d} type="button" className="bd-day" disabled={!open.has(d)} aria-pressed={d === flow.date}
                    aria-label={fmtDate(d)} onClick={() => pickDate(d)}>
                    <span className="bd-day-name">{d === today ? 'Today' : fmtDate(d, { weekday: 'short' })}</span>
                    <span className="bd-day-num">{fromISO(d).getDate()}</span>
                  </button>
                ))}
              </div>

              <h2 className="bd-label bd-gap">Time{flow.date && <span className="bd-mute"> · {fmtDate(flow.date)}</span>}</h2>
              {!service ? (
                <p className="bd-empty">Pick a service to see its times.</p>
              ) : !flow.date ? (
                <p className="bd-empty">Pick a day.</p>
              ) : shown.length === 0 ? (
                <><p className="bd-empty">No times this day.</p><ContactCard contact={settings.contact} /></>
              ) : (
                <>
                  <div className="bd-times">
                    {shown.map((s) => (
                      <button key={s.start} type="button" className="bd-time" aria-pressed={s.start === flow.slotStart} onClick={() => pickSlot(s.start)}>
                        {fmtTime(s.start)}
                      </button>
                    ))}
                  </div>
                  {hidden && <button type="button" className="bd-btn bd-more" onClick={showMoreTimes}>Show more times</button>}
                  {!hidden && avail.status === 'anchored' && <ContactCard contact={settings.contact} />}
                </>
              )}
              {error && !picked && <p className="bd-error" role="alert">{error}</p>}

              {picked && (
                <form className="bd-form" onSubmit={submit}>
                  <h2 className="bd-label bd-gap">Your details</h2>
                  <div className="bd-fields">
                    <label className="bd-field"><span>Name</span><input className="bd-input" required autoComplete="name" value={form.name} onChange={set('name')} /></label>
                    <label className="bd-field"><span>Phone</span><input className="bd-input" required type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></label>
                    <label className="bd-field"><span>Email</span><input className="bd-input" type="email" autoComplete="email" value={form.email} onChange={set('email')} /></label>
                    <label className="bd-field"><span>Note (optional)</span><input className="bd-input" value={form.note} onChange={set('note')} /></label>
                  </div>
                  {error && <p className="bd-error" role="alert">{error}</p>}
                  <div className="bd-book">
                    <p className="bd-summary">{summary}</p>
                    <button type="submit" className="bd-btn bd-btn-primary">Book</button>
                  </div>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Admin console ───────────────────────── */

function NumInput(props: { id?: string; label?: string; value: number; min?: number; max?: number; step?: number; onCommit(n: number): void }) {
  const { value, min = 0, max = 9999, step = 1 } = props;
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  return (
    <input className="bd-input bd-num" type="number" id={props.id} aria-label={props.label} value={draft} min={min} max={max} step={step}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && n >= min && n <= max) props.onCommit(n);
      }}
      onBlur={() => setDraft(String(value))} />
  );
}

function TimeInput(props: { id?: string; label?: string; value: number; disabled?: boolean; onCommit(min: number): void }) {
  return (
    <input className="bd-input bd-mono" type="time" id={props.id} aria-label={props.label} disabled={props.disabled}
      value={toTimeInput(props.value)} onChange={(e) => e.target.value && props.onCommit(fromTimeInput(e.target.value))} />
  );
}

function FieldRow({ field }: { field: Field }) {
  const value = useStore((s) => getPath(s.settings, field.path));
  const write = (v: unknown) => useStore.getState().setSetting(field.path, v);
  const id = `bd-f-${field.path}`;
  return (
    <div className="bd-set">
      <label htmlFor={id}>{field.label}</label>
      <div className="bd-set-ctl">
        {field.kind === 'toggle' && <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => write(e.target.checked)} />}
        {field.kind === 'select' && (
          <select id={id} className="bd-input" value={String(value)}
            onChange={(e) => { const o = field.options?.find((x) => String(x.value) === e.target.value); if (o) write(o.value); }}>
            {field.options?.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
          </select>
        )}
        {field.kind === 'time' && <TimeInput id={id} value={Number(value)} onCommit={write} />}
        {field.kind === 'number' && <NumInput id={id} value={Number(value)} min={field.min} max={field.max} step={field.step} onCommit={write} />}
        {field.kind === 'text' && <input id={id} className="bd-input" value={String(value ?? '')} onChange={(e) => write(e.target.value)} />}
        {field.unit && <span className="bd-mute">{field.unit}</span>}
      </div>
      {field.help && <p className="bd-help">{field.help}</p>}
    </div>
  );
}

function BookingsPanel({ depth }: { depth: Depth }) {
  const bookings = useStore((s) => s.bookings);
  const services = useStore((s) => s.services);
  const { cancelBooking, moveBooking } = useStore.getState();
  const [move, setMove] = useState<{ id: string; date: ISODate; time: string; error: string | null } | null>(null);
  const today = toISO(new Date());
  const upcoming = useMemo(
    () => bookings.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start),
    [bookings, today],
  );
  const canMove = depthAtLeast(depth, 'standard');
  const saveMove = (e: FormEvent) => {
    e.preventDefault();
    if (!move || !move.date || !move.time) return;
    const err = moveBooking(move.id, move.date, fromTimeInput(move.time));
    setMove(err ? { ...move, error: err } : null);
  };
  return (
    <section className="bd-panel bd-span-7" aria-labelledby="bd-p-bookings">
      <header className="bd-panel-head">
        <h2 id="bd-p-bookings">Upcoming bookings</h2>
        <span className="bd-mono bd-mute">{upcoming.length} total · {upcoming.filter((b) => b.date === today).length} today</span>
      </header>
      {upcoming.length === 0 && <p className="bd-empty">Nothing booked yet.</p>}
      <ul className="bd-bookings">
        {upcoming.map((b, i) => (
          <li key={b.id}>
            {(i === 0 || upcoming[i - 1].date !== b.date) && (
              <p className="bd-date">{b.date === today ? 'Today · ' : ''}{fmtDate(b.date, SHORT)}</p>
            )}
            <div className="bd-booking">
              <span className="bd-mono bd-booking-time">{fmtTime(b.start)}<span className="bd-mute"> to {fmtTime(b.end)}</span></span>
              <span className="bd-booking-who">{b.name}{b.phone && <span className="bd-mute"> · {b.phone}</span>}</span>
              <span className="bd-mute bd-booking-svc">{services.find((s) => s.id === b.serviceId)?.name ?? 'Removed service'}</span>
              <span className="bd-actions">
                {canMove && (
                  <button type="button" className="bd-btn bd-btn-sm" aria-expanded={move?.id === b.id}
                    onClick={() => setMove(move?.id === b.id ? null : { id: b.id, date: b.date, time: toTimeInput(b.start), error: null })}>Move</button>
                )}
                <button type="button" className="bd-btn bd-btn-sm bd-btn-danger" onClick={() => cancelBooking(b.id)}>Cancel</button>
              </span>
            </div>
            {move?.id === b.id && (
              <form className="bd-move" onSubmit={saveMove}>
                <input className="bd-input bd-mono" type="date" aria-label="New date" min={today} value={move.date} onChange={(e) => setMove({ ...move, date: e.target.value, error: null })} />
                <input className="bd-input bd-mono" type="time" aria-label="New start time" value={move.time} onChange={(e) => setMove({ ...move, time: e.target.value, error: null })} />
                <button type="submit" className="bd-btn bd-btn-sm bd-btn-primary">Save move</button>
                {move.error && <p className="bd-error" role="alert">{move.error}</p>}
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ServicesPanel({ depth }: { depth: Depth }) {
  const services = useStore((s) => s.services);
  const { saveService, removeService } = useStore.getState();
  const full = depthAtLeast(depth, 'standard');
  const add = () => {
    const blank: Service = { id: Math.random().toString(36).slice(2, 10), name: 'New service', description: '', examples: [], durationMin: 30, active: true };
    saveService(blank);
  };
  return (
    <section className="bd-panel bd-span-5" aria-labelledby="bd-p-services">
      <header className="bd-panel-head">
        <h2 id="bd-p-services">Services</h2>
        {full && <button type="button" className="bd-btn bd-btn-sm" onClick={add}>Add service</button>}
      </header>
      <ul className="bd-svc-list">
        {services.map((s) => (
          <li key={s.id} className="bd-svc">
            <input type="checkbox" aria-label={`${s.name} is bookable`} checked={s.active} onChange={(e) => saveService({ ...s, active: e.target.checked })} />
            <input className="bd-input bd-svc-name" aria-label="Service name" value={s.name} onChange={(e) => saveService({ ...s, name: e.target.value })} />
            <span className="bd-set-ctl">
              <NumInput label={`${s.name} length in minutes`} value={s.durationMin} min={5} max={480} step={5} onCommit={(n) => saveService({ ...s, durationMin: n })} />
              <span className="bd-mute">min</span>
            </span>
            {full && (
              <>
                <input className="bd-input bd-svc-desc" aria-label={`${s.name} description`} placeholder="Description" value={s.description}
                  onChange={(e) => saveService({ ...s, description: e.target.value })} />
                <button type="button" className="bd-btn bd-btn-sm bd-btn-danger" onClick={() => removeService(s.id)}>Remove</button>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function HoursPanel({ depth }: { depth: Depth }) {
  const hours = useStore((s) => s.settings.hours);
  const { setSetting } = useStore.getState();
  const perDay = depthAtLeast(depth, 'standard');
  const base = hours.find((h) => !h.closed) ?? hours[0];
  const setAll = (key: 'open' | 'close') => (min: number) => hours.forEach((_, i) => setSetting(`hours.${i}.${key}`, min));
  return (
    <section className="bd-panel bd-span-4" aria-labelledby="bd-p-hours">
      <header className="bd-panel-head"><h2 id="bd-p-hours">Hours</h2></header>
      {!perDay && (
        <div className="bd-hours-row">
          <span>Every open day</span>
          <span className="bd-set-ctl">
            <TimeInput label="Opens at" value={base.open} onCommit={setAll('open')} />
            <span className="bd-mute">to</span>
            <TimeInput label="Closes at" value={base.close} onCommit={setAll('close')} />
          </span>
        </div>
      )}
      {hours.map((h, i) => (
        <div key={i} className="bd-hours-row">
          <label className="bd-check">
            <input type="checkbox" checked={!h.closed} onChange={(e) => setSetting(`hours.${i}.closed`, !e.target.checked)} />
            <abbr title={DAY_NAMES[i]}>{DAY_NAMES[i].slice(0, 3)}</abbr>
          </label>
          {h.closed ? <span className="bd-mute">Closed</span> : perDay ? (
            <span className="bd-set-ctl">
              <TimeInput label={`${DAY_NAMES[i]} opens at`} value={h.open} onCommit={(m) => setSetting(`hours.${i}.open`, m)} />
              <span className="bd-mute">to</span>
              <TimeInput label={`${DAY_NAMES[i]} closes at`} value={h.close} onCommit={(m) => setSetting(`hours.${i}.close`, m)} />
            </span>
          ) : <span className="bd-mono bd-mute">{fmtTime(h.open)} to {fmtTime(h.close)}</span>}
        </div>
      ))}
    </section>
  );
}

export function Admin({ depth }: { depth: Depth }) {
  const settings = useStore((s) => s.settings);
  const { setSetting } = useStore.getState();
  return (
    <div className="st-board">
      <div className="bd-page bd-page-wide">
        <header className="bd-head bd-row">
          <div>
            <p className="bd-kicker">J's Piercings · console</p>
            <h1 className="bd-title">Studio board</h1>
          </div>
          <p className="bd-mono bd-mute">{fmtDate(toISO(new Date()))}</p>
        </header>
        <div className="bd-grid">
          <BookingsPanel depth={depth} />
          <ServicesPanel depth={depth} />
          <HoursPanel depth={depth} />
          {SECTIONS.map((section) => {
            const fields = visibleFields(section, depth, settings);
            if (fields.length === 0) return null;
            return (
              <section key={section.id} className="bd-panel bd-span-4" aria-labelledby={`bd-p-${section.id}`}>
                <header className="bd-panel-head"><h2 id={`bd-p-${section.id}`}>{section.title}</h2></header>
                <p className="bd-help">{section.blurb}</p>
                {fields.map((f) => <FieldRow key={f.path} field={f} />)}
              </section>
            );
          })}
          <section className="bd-panel bd-span-4" aria-labelledby="bd-p-google">
            <header className="bd-panel-head">
              <h2 id="bd-p-google">Google Calendar</h2>
              <span className="bd-ok">Connected (demo)</span>
            </header>
            <p className="bd-help">Bookings and J's own calendar stay in step.</p>
            {depthAtLeast(depth, 'standard') && (
              <>
                <label className="bd-check bd-set">
                  <input type="checkbox" checked={settings.google.blockPersonal} onChange={(e) => setSetting('google.blockPersonal', e.target.checked)} />
                  Personal events block booking times
                </label>
                <label className="bd-check bd-set">
                  <input type="checkbox" checked={settings.google.writeBookings} onChange={(e) => setSetting('google.writeBookings', e.target.checked)} />
                  Add new bookings to the calendar
                </label>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
