import { useEffect, useState, type ReactNode } from 'react';
import { SECTIONS, depthAtLeast, visibleFields, type Field } from '../../admin/schema';
import { fmtDate, fmtTime, fromTimeInput, toISO, toTimeInput } from '../../engine/time';
import { getPath, useStore } from '../../store/store';
import type { Booking, Depth, Service } from '../../store/types';
import { ServiceRow } from './ServiceRow';

const TABS = ['Services', 'Hours', 'Scheduling', 'Bookings', 'Google Calendar'] as const;
type Tab = (typeof TABS)[number];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const set = (path: string, value: unknown) => useStore.getState().setSetting(path, value);

/** A setting: label (and help) on the left, control on the right. */
function Row({ label, help, children, className }: { label: ReactNode; help?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className ? `sd-row ${className}` : 'sd-row'}>
      <div className="sd-row-label">{label}{help && <small className="sd-help">{help}</small>}</div>
      <div className="sd-row-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label: string }) {
  return <input type="checkbox" role="switch" className="sd-switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

function TimeInput({ value, onChange, label, disabled }: { value: number; onChange(v: number): void; label: string; disabled?: boolean }) {
  return <input type="time" className="sd-input" aria-label={label} disabled={disabled} value={toTimeInput(value)}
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
  return <input type="number" className="sd-input sd-num" aria-label={p.label} min={p.min} max={p.max} step={p.step}
    value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />;
}

/** One service: a compact line with the on/off switch, opening into the full editor and a live preview. */
function ServiceEditor({ service, depth, open, onToggle }: { service: Service; depth: Depth; open: boolean; onToggle(): void }) {
  const { saveService, removeService } = useStore.getState();
  // The raw text is kept here: rebuilding it from the saved array would swallow a newline just typed.
  const [examples, setExamples] = useState(() => service.examples.join('\n'));
  const patch = (p: Partial<Service>) => saveService({ ...service, ...p });
  const editorId = `sd-svc-${service.id}`;
  return (
    <div className="sd-item sd-svc" data-open={open || undefined}>
      <div className="sd-item-main">
        <div className="sd-grow sd-svc-title">
          <strong>{service.name || 'Untitled service'}</strong>
          <span className="sd-muted">{service.durationMin} min{service.active ? '' : ', hidden from customers'}</span>
        </div>
        <Toggle label={`${service.name} bookable`} checked={service.active} onChange={(active) => patch({ active })} />
        <button type="button" className="sd-btn" aria-expanded={open} aria-controls={editorId} onClick={onToggle}>
          {open ? 'Done' : 'Edit'}
        </button>
      </div>
      {open && (
        <div className="sd-svc-body" id={editorId}>
          <div className="sd-svc-fields">
            <label className="sd-field">Name
              <input className="sd-input" value={service.name} onChange={(e) => patch({ name: e.target.value })} />
            </label>
            <div className="sd-field">
              <span>Length</span>
              <span className="sd-unit">
                <NumberInput label={`Length of ${service.name} in minutes`} value={service.durationMin} min={5} max={480} step={5}
                  onChange={(durationMin) => patch({ durationMin })} />
                minutes
              </span>
            </div>
            <label className="sd-field">Description
              <textarea className="sd-input" rows={2} value={service.description} onChange={(e) => patch({ description: e.target.value })} />
            </label>
            <label className="sd-field">
              <span>Examples <small className="sd-help">One per line. Each line gets a 💎 on the booking page.</small></span>
              <textarea className="sd-input" rows={4} value={examples}
                onChange={(e) => {
                  setExamples(e.target.value);
                  patch({ examples: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) });
                }} />
            </label>
            {depthAtLeast(depth, 'standard') && (
              <button type="button" className="sd-btn sd-danger" onClick={() => removeService(service.id)}>Remove this service</button>
            )}
          </div>
          <div className="sd-preview">
            <p className="sd-preview-label">How customers see it</p>
            <div className="sd-preview-card"><ServiceRow service={service} /></div>
          </div>
        </div>
      )}
    </div>
  );
}

function Services({ depth }: { depth: Depth }) {
  const services = useStore((s) => s.services);
  const [open, setOpen] = useState<string | null>(null);
  const add = () => {
    const id = Math.random().toString(36).slice(2, 10);
    useStore.getState().saveService({ id, name: 'New service', description: '', examples: [], durationMin: 30, active: true });
    setOpen(id);
  };
  return (
    <>
      <p className="sd-muted sd-intro">Shown to customers in this order. Switch one off to hide it from the booking page.</p>
      {services.length === 0 && <p className="sd-muted">No services yet.</p>}
      {services.map((s) => (
        <ServiceEditor key={s.id} service={s} depth={depth} open={open === s.id} onToggle={() => setOpen(open === s.id ? null : s.id)} />
      ))}
      {depthAtLeast(depth, 'standard') && <button type="button" className="sd-btn sd-add" onClick={add}>Add a service</button>}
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
          <span className="sd-hours-pair">
            <TimeInput label="Opens" value={base.open} onChange={(v) => setAll('open', v)} />
            <span className="sd-muted">to</span>
            <TimeInput label="Closes" value={base.close} onChange={(v) => setAll('close', v)} />
          </span>
        </Row>
      )}
      {hours.map((h, i) => (
        <Row key={i} label={DAYS[i]} className="sd-day-row">
          {perDay && !h.closed && (
            <span className="sd-hours-pair">
              <TimeInput label={`${DAYS[i]} opens`} value={h.open} onChange={(v) => set(`hours.${i}.open`, v)} />
              <span className="sd-muted">to</span>
              <TimeInput label={`${DAYS[i]} closes`} value={h.close} onChange={(v) => set(`hours.${i}.close`, v)} />
            </span>
          )}
          <span className="sd-muted sd-state">{h.closed ? 'Closed' : 'Open'}</span>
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
    case 'text': return <input className="sd-input" aria-label={field.label} value={String(value ?? '')} onChange={(e) => write(e.target.value)} />;
    case 'number': return (
      <span className="sd-unit">
        <NumberInput label={field.label} value={Number(value)} min={field.min} max={field.max} step={field.step} onChange={write} />
        {field.unit}
      </span>
    );
    case 'select': {
      const options = field.options ?? [];
      return (
        <select className="sd-input" aria-label={field.label} value={options.findIndex((o) => o.value === value)}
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
          <section key={section.id} className="sd-section">
            <h3 className="sd-h3">{section.title}</h3>
            <p className="sd-muted">{section.blurb}</p>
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
    <div className="sd-item">
      <div className="sd-item-main">
        <div className="sd-grow">
          <strong>{fmtDate(booking.date, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTime(booking.start)} to {fmtTime(booking.end)}</strong>
          <div className="sd-meta">
            <span>{service?.name ?? 'Removed service'}</span>
            <span>{booking.name || 'No name'}</span>
            {booking.phone && <span>{booking.phone}</span>}
          </div>
          {booking.note && <div className="sd-muted">“{booking.note}”</div>}
        </div>
        <button type="button" className="sd-btn" onClick={() => cancelBooking(booking.id)}>Cancel</button>
      </div>
      {canMove && (
        <div className="sd-item-main sd-move">
          <span className="sd-muted">Move to</span>
          <input type="date" className="sd-input" aria-label="New date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="time" className="sd-input" aria-label="New time" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="button" className="sd-btn" disabled={!date || !time} onClick={() => setError(moveBooking(booking.id, date, fromTimeInput(time)))}>Move</button>
          {error && <span className="sd-error" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}

function Bookings({ depth }: { depth: Depth }) {
  const bookings = useStore((s) => s.bookings);
  const today = toISO(new Date());
  const upcoming = bookings.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  if (upcoming.length === 0) return <p className="sd-muted">No upcoming bookings.</p>;
  return <>{upcoming.map((b) => <BookingRow key={`${b.id}-${b.date}-${b.start}`} booking={b} canMove={depthAtLeast(depth, 'standard')} />)}</>;
}

function Google({ depth }: { depth: Depth }) {
  const google = useStore((s) => s.settings.google);
  return (
    <>
      <div className="sd-status">
        <span className="sd-dot" aria-hidden />
        <div>
          <strong>Connected (demo)</strong>
          <div className="sd-muted">J's Google Calendar is linked. Bookings and personal events stay in step.</div>
        </div>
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
    <div className="st-studio">
      <div className="sd-admin">
        <nav className="sd-nav" aria-label="Admin sections">
          <p className="sd-brand">J's Piercings</p>
          {TABS.map((t) => (
            <button key={t} type="button" className="sd-nav-item" aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <section className="sd-content" aria-label={tab}>
          <h2 className="sd-h1">{tab}</h2>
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
