import { useEffect, useState, type ReactNode } from 'react';
import { SECTIONS, depthAtLeast, visibleFields, type Field } from '../../admin/schema';
import { fmtDate, fmtTime, fromTimeInput, toISO, toTimeInput } from '../../engine/time';
import { getPath, useStore } from '../../store/store';
import type { Booking, Depth, Service } from '../../store/types';

const TABS = ['Services', 'Hours', 'Scheduling', 'Bookings', 'Google Calendar'] as const;
type Tab = (typeof TABS)[number];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const set = (path: string, value: unknown) => useStore.getState().setSetting(path, value);

/** A setting: label (and help) on the left, control on the right. */
function Row({ label, help, children }: { label: ReactNode; help?: string; children: ReactNode }) {
  return (
    <div className="oc-row">
      <div className="oc-row-label">{label}{help && <small className="oc-help">{help}</small>}</div>
      <div className="oc-row-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label: string }) {
  return <input type="checkbox" role="switch" className="oc-switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

function TimeInput({ value, onChange, label, disabled }: { value: number; onChange(v: number): void; label: string; disabled?: boolean }) {
  return <input type="time" className="oc-input" aria-label={label} disabled={disabled} value={toTimeInput(value)}
    onChange={(e) => e.target.value && onChange(fromTimeInput(e.target.value))} />;
}

/** Typing is kept as a draft and written, clamped, when the field is left. */
function NumberInput(p: { value: number; onChange(v: number): void; label: string; min?: number; max?: number; step?: number }) {
  const [draft, setDraft] = useState(String(p.value));
  useEffect(() => setDraft(String(p.value)), [p.value]);
  const commit = () => {
    const n = Number(draft);
    const next = draft.trim() === '' || !Number.isFinite(n) ? p.value : Math.min(p.max ?? Infinity, Math.max(p.min ?? -Infinity, n));
    setDraft(String(next));
    if (next !== p.value) p.onChange(next);
  };
  return <input type="number" className="oc-input oc-num" aria-label={p.label} min={p.min} max={p.max} step={p.step}
    value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />;
}

function Services({ depth }: { depth: Depth }) {
  const services = useStore((s) => s.services);
  const { saveService, removeService } = useStore.getState();
  const full = depthAtLeast(depth, 'standard');
  const add = () => saveService({ id: Math.random().toString(36).slice(2, 10), name: 'New service', description: '', examples: [], durationMin: 30, active: true });
  const patch = (s: Service, p: Partial<Service>) => saveService({ ...s, ...p });
  return (
    <>
      {services.length === 0 && <p className="oc-muted">No services yet.</p>}
      {services.map((s) => (
        <div key={s.id} className="oc-item">
          <div className="oc-item-main">
            <input className="oc-input oc-grow" aria-label="Service name" value={s.name} onChange={(e) => patch(s, { name: e.target.value })} />
            <span className="oc-unit">
              <NumberInput label={`Length of ${s.name} in minutes`} value={s.durationMin} min={5} max={480} step={5} onChange={(durationMin) => patch(s, { durationMin })} />
              min
            </span>
            <Toggle label={`${s.name} bookable`} checked={s.active} onChange={(active) => patch(s, { active })} />
          </div>
          {full && (
            <div className="oc-item-main">
              <textarea className="oc-input oc-grow" rows={2} aria-label={`Description of ${s.name}`} placeholder="Description"
                value={s.description} onChange={(e) => patch(s, { description: e.target.value })} />
              <button type="button" className="oc-btn" onClick={() => removeService(s.id)}>Remove</button>
            </div>
          )}
        </div>
      ))}
      {full && <button type="button" className="oc-btn oc-add" onClick={add}>Add a service</button>}
    </>
  );
}

function Hours({ depth }: { depth: Depth }) {
  const hours = useStore((s) => s.settings.hours);
  const perDay = depthAtLeast(depth, 'standard');
  const base = hours.find((h) => !h.closed) ?? hours[0];
  const setAll = (key: 'open' | 'close', v: number) => hours.forEach((_, i) => set(`hours.${i}.${key}`, v));
  return (
    <>
      {!perDay && (
        <Row label="Open every day" help="One pair of times for the whole week.">
          <TimeInput label="Opens" value={base.open} onChange={(v) => setAll('open', v)} />
          <span className="oc-muted">to</span>
          <TimeInput label="Closes" value={base.close} onChange={(v) => setAll('close', v)} />
        </Row>
      )}
      {hours.map((h, i) => (
        <Row key={i} label={DAYS[i]}>
          {perDay && !h.closed && (
            <>
              <TimeInput label={`${DAYS[i]} opens`} value={h.open} onChange={(v) => set(`hours.${i}.open`, v)} />
              <span className="oc-muted">to</span>
              <TimeInput label={`${DAYS[i]} closes`} value={h.close} onChange={(v) => set(`hours.${i}.close`, v)} />
            </>
          )}
          <span className="oc-muted oc-state">{h.closed ? 'Closed' : 'Open'}</span>
          <Toggle label={`${DAYS[i]} open`} checked={!h.closed} onChange={(v) => set(`hours.${i}.closed`, !v)} />
        </Row>
      ))}
    </>
  );
}

function FieldControl({ field }: { field: Field }) {
  const value = useStore((s) => getPath(s.settings, field.path));
  const write = (v: unknown) => set(field.path, v);
  switch (field.kind) {
    case 'toggle': return <Toggle label={field.label} checked={Boolean(value)} onChange={write} />;
    case 'time': return <TimeInput label={field.label} value={Number(value)} onChange={write} />;
    case 'text': return <input className="oc-input" aria-label={field.label} value={String(value ?? '')} onChange={(e) => write(e.target.value)} />;
    case 'number': return (
      <span className="oc-unit">
        <NumberInput label={field.label} value={Number(value)} min={field.min} max={field.max} step={field.step} onChange={write} />
        {field.unit}
      </span>
    );
    case 'select': {
      const options = field.options ?? [];
      return (
        <select className="oc-input" aria-label={field.label} value={options.findIndex((o) => o.value === value)}
          onChange={(e) => write(options[Number(e.target.value)].value)}>
          {options.map((o, i) => <option key={i} value={i}>{o.label}</option>)}
        </select>
      );
    }
  }
}

function Scheduling({ depth }: { depth: Depth }) {
  const settings = useStore((s) => s.settings);
  return (
    <>
      {SECTIONS.map((section) => {
        const fields = visibleFields(section, depth, settings);
        if (fields.length === 0) return null;
        return (
          <section key={section.id} className="oc-section">
            <h3 className="oc-h3">{section.title}</h3>
            <p className="oc-muted">{section.blurb}</p>
            {fields.map((f) => <Row key={f.path} label={f.label} help={f.help}><FieldControl field={f} /></Row>)}
          </section>
        );
      })}
    </>
  );
}

function BookingRow({ booking, canMove }: { booking: Booking; canMove: boolean }) {
  const service = useStore((s) => s.services.find((x) => x.id === booking.serviceId));
  const [date, setDate] = useState(booking.date);
  const [time, setTime] = useState(toTimeInput(booking.start));
  const [error, setError] = useState<string | null>(null);
  const { cancelBooking, moveBooking } = useStore.getState();
  return (
    <div className="oc-item">
      <div className="oc-item-main">
        <div className="oc-grow">
          <strong>{fmtDate(booking.date, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTime(booking.start)} to {fmtTime(booking.end)}</strong>
          <div className="oc-muted">{service?.name ?? 'Removed service'} · {booking.name || 'No name'}{booking.phone && ` · ${booking.phone}`}</div>
          {booking.note && <div className="oc-muted">“{booking.note}”</div>}
        </div>
        <button type="button" className="oc-btn" onClick={() => cancelBooking(booking.id)}>Cancel</button>
      </div>
      {canMove && (
        <div className="oc-item-main oc-move">
          <span className="oc-muted">Move to</span>
          <input type="date" className="oc-input" aria-label="New date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="time" className="oc-input" aria-label="New time" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="button" className="oc-btn" disabled={!date || !time} onClick={() => setError(moveBooking(booking.id, date, fromTimeInput(time)))}>Move</button>
          {error && <span className="oc-error" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}

function Bookings({ depth }: { depth: Depth }) {
  const bookings = useStore((s) => s.bookings);
  const today = toISO(new Date());
  const upcoming = bookings.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  if (upcoming.length === 0) return <p className="oc-muted">No upcoming bookings.</p>;
  return <>{upcoming.map((b) => <BookingRow key={`${b.id}-${b.date}-${b.start}`} booking={b} canMove={depthAtLeast(depth, 'standard')} />)}</>;
}

function Google({ depth }: { depth: Depth }) {
  const google = useStore((s) => s.settings.google);
  return (
    <>
      <div className="oc-item">
        <strong>Connected (demo)</strong>
        <div className="oc-muted">J's Google Calendar is linked. Bookings and personal events stay in step.</div>
      </div>
      {depthAtLeast(depth, 'standard') && (
        <>
          <Row label="Block personal events" help="Anything on the calendar that is not a booking takes that time off the booking page.">
            <Toggle label="Block personal events" checked={google.blockPersonal} onChange={(v) => set('google.blockPersonal', v)} />
          </Row>
          <Row label="Write bookings to the calendar" help="Each new booking is added as a calendar event.">
            <Toggle label="Write bookings to the calendar" checked={google.writeBookings} onChange={(v) => set('google.writeBookings', v)} />
          </Row>
        </>
      )}
    </>
  );
}

export function Admin({ depth }: { depth: Depth }) {
  const [tab, setTab] = useState<Tab>('Services');
  return (
    <div className="st-onecard">
      <div className="oc-admin">
        <nav className="oc-nav" aria-label="Admin sections">
          <p className="oc-kicker">J's Piercings</p>
          {TABS.map((t) => (
            <button key={t} type="button" className="oc-nav-item" aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <section className="oc-content" aria-label={tab}>
          <h2 className="oc-h1">{tab}</h2>
          {tab === 'Services' && <Services depth={depth} />}
          {tab === 'Hours' && <Hours depth={depth} />}
          {tab === 'Scheduling' && <Scheduling depth={depth} />}
          {tab === 'Bookings' && <Bookings depth={depth} />}
          {tab === 'Google Calendar' && <Google depth={depth} />}
        </section>
      </div>
    </div>
  );
}
