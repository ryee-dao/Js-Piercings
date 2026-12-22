import { useEffect, useState, type ReactNode } from 'react';
import { SECTIONS, depthAtLeast, visibleFields, type Field } from '../../admin/schema';
import { ChevronRight } from 'lucide-react';
import { fmtDate, fmtDuration, fmtTime, fromTimeInput, toISO, toTimeInput } from '../../engine/time';
import { getPath, useStore } from '../../store/store';
import type { Booking, Depth, Service } from '../../store/types';
import { ServiceRow } from './ServiceRow';

const TABS = ['Services', 'Hours', 'Scheduling', 'Bookings', 'Google Calendar'] as const;
type Tab = (typeof TABS)[number];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const set = (path: string, value: unknown) => useStore.getState().setSetting(path, value);

/** A setting: label (and help) on the left, control on the right. */
function Row({ label, help, children }: { label: ReactNode; help?: string; children: ReactNode }) {
  return (
    <div className="pn-row">
      <div className="pn-row-label">{label}{help && <small className="pn-help">{help}</small>}</div>
      <div className="pn-row-control">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label: string }) {
  return <input type="checkbox" role="switch" className="pn-switch" aria-label={label} checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

function TimeInput({ value, onChange, label, disabled }: { value: number; onChange(v: number): void; label: string; disabled?: boolean }) {
  return <input type="time" className="pn-input" aria-label={label} disabled={disabled} value={toTimeInput(value)}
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
  return <input type="number" className="pn-input pn-num" aria-label={p.label} min={p.min} max={p.max} step={p.step}
    value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />;
}

const parseExamples = (text: string) => text.split('\n').map((x) => x.trim()).filter(Boolean);

/** One service opened for editing, with the customer row it produces beside (or under) it. */
function ServiceEditor({ service, canRemove, onRemove }: { service: Service; canRemove: boolean; onRemove(): void }) {
  const patch = (p: Partial<Service>) => useStore.getState().saveService({ ...service, ...p });
  // The raw text is kept here: rebuilding it from the saved array would swallow a fresh line break.
  const [examplesText, setExamplesText] = useState(() => service.examples.join('\n'));
  useEffect(() => {
    // Only resync when the store changed underneath us (a reset, another tab), never while typing.
    if (parseExamples(examplesText).join('\n') !== service.examples.join('\n')) setExamplesText(service.examples.join('\n'));
  }, [service.examples]);
  const id = `svc-${service.id}`;
  return (
    <div className="pn-editor">
      <div className="pn-editor-fields">
        <div className="pn-field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} className="pn-input" value={service.name} onChange={(e) => patch({ name: e.target.value })} />
        </div>
        <div className="pn-field">
          <span aria-hidden="true">Length</span>
          <span className="pn-unit pn-start">
            <NumberInput label={`Length of ${service.name} in minutes`} value={service.durationMin} min={5} max={480} step={5}
              onChange={(durationMin) => patch({ durationMin })} />
            minutes
          </span>
        </div>
        <div className="pn-field">
          <label htmlFor={`${id}-desc`}>Description</label>
          <textarea id={`${id}-desc`} className="pn-input" rows={3} value={service.description}
            onChange={(e) => patch({ description: e.target.value })} />
        </div>
        <div className="pn-field">
          <label htmlFor={`${id}-ex`}>Examples</label>
          <small id={`${id}-ex-help`} className="pn-help">One per line. Each line gets a 💎 on the booking page; the list shows the first two.</small>
          <textarea id={`${id}-ex`} className="pn-input" rows={4} value={examplesText} placeholder={'Lobe Set\nDouble Helix'}
            aria-describedby={`${id}-ex-help`}
            onChange={(e) => { setExamplesText(e.target.value); patch({ examples: parseExamples(e.target.value) }); }} />
        </div>
      </div>
      <div className="pn-preview">
        <p className="pn-kicker">What customers see</p>
        <div className="pn-preview-frame"><ServiceRow service={service} /></div>
        {!service.active && <p className="pn-help">Hidden from the booking page while it is off.</p>}
      </div>
      {canRemove && (
        <button type="button" className="pn-btn pn-remove" onClick={onRemove}>Remove this service</button>
      )}
    </div>
  );
}

function Services({ depth }: { depth: Depth }) {
  const services = useStore((s) => s.services);
  const { saveService, removeService } = useStore.getState();
  const full = depthAtLeast(depth, 'standard');
  const [openId, setOpenId] = useState<string | null>(null);
  const add = () => {
    const id = Math.random().toString(36).slice(2, 10);
    saveService({ id, name: 'New service', description: '', examples: [], durationMin: 30, active: true });
    setOpenId(id);
  };
  return (
    <>
      <p className="pn-muted pn-lede">Open a service to edit it. Changes save as you type.</p>
      {services.length === 0 && <p className="pn-muted">No services yet.</p>}
      <ul className="pn-svc-list">
        {services.map((s) => {
          const open = s.id === openId;
          return (
            <li key={s.id} className="pn-svc" data-open={open || undefined}>
              <div id={`svc-${s.id}-line`} className="pn-svc-line">
                <button type="button" className="pn-svc-toggle" aria-expanded={open} aria-controls={`svc-${s.id}-panel`}
                  onClick={() => setOpenId(open ? null : s.id)}>
                  <ChevronRight className="pn-chev" size={16} aria-hidden="true" />
                  <span className="pn-svc-name">{s.name.trim() || 'Untitled service'}</span>
                  <span className="pn-muted pn-svc-len">{fmtDuration(s.durationMin)}</span>
                </button>
                <Toggle label={`${s.name} bookable`} checked={s.active} onChange={(active) => saveService({ ...s, active })} />
              </div>
              {open && (
                <div id={`svc-${s.id}-panel`} className="pn-editor-wrap">
                  <ServiceEditor key={s.id} service={s} canRemove={full}
                    onRemove={() => { removeService(s.id); setOpenId(null); }} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {full && <button type="button" className="pn-btn pn-add" onClick={add}>Add a service</button>}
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
          <span className="pn-muted">to</span>
          <TimeInput label="Closes" value={base.close} onChange={(v) => setAll('close', v)} />
        </Row>
      )}
      {hours.map((h, i) => (
        <Row key={i} label={DAYS[i]}>
          {perDay && !h.closed && (
            <>
              <TimeInput label={`${DAYS[i]} opens`} value={h.open} onChange={(v) => set(`hours.${i}.open`, v)} />
              <span className="pn-muted">to</span>
              <TimeInput label={`${DAYS[i]} closes`} value={h.close} onChange={(v) => set(`hours.${i}.close`, v)} />
            </>
          )}
          <span className="pn-muted pn-state">{h.closed ? 'Closed' : 'Open'}</span>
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
    case 'text': return <input className="pn-input" aria-label={field.label} value={String(value ?? '')} onChange={(e) => write(e.target.value)} />;
    case 'number': return (
      <span className="pn-unit">
        <NumberInput label={field.label} value={Number(value)} min={field.min} max={field.max} step={field.step} onChange={write} />
        {field.unit}
      </span>
    );
    case 'select': {
      const options = field.options ?? [];
      return (
        <select className="pn-input" aria-label={field.label} value={options.findIndex((o) => o.value === value)}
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
          <section key={section.id} className="pn-section">
            <h3 className="pn-h3">{section.title}</h3>
            <p className="pn-muted">{section.blurb}</p>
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
    <div className="pn-item">
      <div className="pn-item-main">
        <div className="pn-grow">
          <strong>{fmtDate(booking.date, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTime(booking.start)} to {fmtTime(booking.end)}</strong>
          <div className="pn-muted">{service?.name ?? 'Removed service'} · {booking.name || 'No name'}{booking.phone && ` · ${booking.phone}`}</div>
          {booking.note && <div className="pn-muted">“{booking.note}”</div>}
        </div>
        <button type="button" className="pn-btn" onClick={() => cancelBooking(booking.id)}>Cancel</button>
      </div>
      {canMove && (
        <div className="pn-item-main pn-move">
          <span className="pn-muted">Move to</span>
          <input type="date" className="pn-input" aria-label="New date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input type="time" className="pn-input" aria-label="New time" value={time} onChange={(e) => setTime(e.target.value)} />
          <button type="button" className="pn-btn" disabled={!date || !time} onClick={() => setError(moveBooking(booking.id, date, fromTimeInput(time)))}>Move</button>
          {error && <span className="pn-error" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}

function Bookings({ depth }: { depth: Depth }) {
  const bookings = useStore((s) => s.bookings);
  const today = toISO(new Date());
  const upcoming = bookings.filter((b) => b.date >= today).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  if (upcoming.length === 0) return <p className="pn-muted">No upcoming bookings.</p>;
  return <>{upcoming.map((b) => <BookingRow key={`${b.id}-${b.date}-${b.start}`} booking={b} canMove={depthAtLeast(depth, 'standard')} />)}</>;
}

function Google({ depth }: { depth: Depth }) {
  const google = useStore((s) => s.settings.google);
  return (
    <>
      <div className="pn-item">
        <strong>Connected (demo)</strong>
        <div className="pn-muted">J's Google Calendar is linked. Bookings and personal events stay in step.</div>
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
    <div className="st-panel">
      <div className="pn-admin">
        <nav className="pn-nav" aria-label="Admin sections">
          <p className="pn-kicker">J's Piercings</p>
          {TABS.map((t) => (
            <button key={t} type="button" className="pn-nav-item" aria-current={t === tab ? 'page' : undefined} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <section className={`pn-content${tab === 'Services' ? ' pn-content-wide' : ''}`} aria-label={tab}>
          <h2 className="pn-h1">{tab}</h2>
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
