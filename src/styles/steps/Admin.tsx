import { useEffect, useState, type ReactNode } from 'react';
import { SECTIONS, depthAtLeast, visibleFields, type Field } from '../../admin/schema';
import { fmtDate, fmtDuration, fmtTime, fromTimeInput, toISO, toTimeInput } from '../../engine/time';
import { getPath, useStore } from '../../store/store';
import type { Booking, Depth, Service } from '../../store/types';

const TABS = ['Services', 'Hours', 'Scheduling', 'Bookings', 'Google Calendar'] as const;
type Tab = (typeof TABS)[number];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function Card({ title, blurb, children }: { title?: string; blurb?: string; children: ReactNode }) {
  return (
    <section className="st-steps-card">
      {title && <h2 className="st-steps-card-title">{title}</h2>}
      {blurb && <p className="st-steps-help">{blurb}</p>}
      {children}
    </section>
  );
}

function Toggle({ label, help, checked, onChange }: { label: string; help?: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="st-steps-toggle">
      <span>{label}{help && <small className="st-steps-help">{help}</small>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Keeps what is being typed locally and only writes numbers that are in range. */
function NumberInput(props: { value: number; min?: number; max?: number; step?: number; onCommit(v: number): void }) {
  const [text, setText] = useState(String(props.value));
  useEffect(() => setText(String(props.value)), [props.value]);
  return (
    <input type="number" inputMode="numeric" min={props.min} max={props.max} step={props.step} value={text}
      onBlur={() => setText(String(props.value))}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== '' && Number.isFinite(n) && n >= (props.min ?? 0) && n <= (props.max ?? Infinity)) props.onCommit(n);
      }} />
  );
}

function TimeInput({ value, onChange, label }: { value: number; onChange(v: number): void; label?: string }) {
  return <input type="time" aria-label={label} value={toTimeInput(value)} onChange={(e) => e.target.value && onChange(fromTimeInput(e.target.value))} />;
}

function Services({ depth }: { depth: Depth }) {
  const services = useStore((s) => s.services);
  const { saveService, removeService } = useStore.getState();
  const full = depthAtLeast(depth, 'standard');
  const add = () => saveService({
    id: Math.random().toString(36).slice(2, 10), name: 'New service', description: '', examples: [], durationMin: 30, active: false,
  });
  return (
    <>
      {services.map((s: Service) => (
        <Card key={s.id}>
          <label className="st-steps-field"><span>Name</span>
            <input value={s.name} onChange={(e) => saveService({ ...s, name: e.target.value })} /></label>
          <label className="st-steps-field"><span>Length in minutes ({fmtDuration(s.durationMin)})</span>
            <NumberInput value={s.durationMin} min={5} max={480} step={5} onCommit={(durationMin) => saveService({ ...s, durationMin })} /></label>
          {full && (
            <label className="st-steps-field"><span>Description</span>
              <textarea rows={2} value={s.description} onChange={(e) => saveService({ ...s, description: e.target.value })} /></label>
          )}
          <Toggle label="Bookable online" checked={s.active} onChange={(active) => saveService({ ...s, active })} />
          {full && <button className="st-steps-btn st-steps-btn-quiet" onClick={() => removeService(s.id)}>Remove service</button>}
        </Card>
      ))}
      {full && <button className="st-steps-btn" onClick={add}>Add a service</button>}
    </>
  );
}

function Hours({ depth }: { depth: Depth }) {
  const hours = useStore((s) => s.settings.hours);
  const { setSetting } = useStore.getState();
  const perDay = depthAtLeast(depth, 'standard');
  const shared = hours.find((h) => !h.closed) ?? hours[0];
  const setAll = (key: 'open' | 'close', v: number) => hours.forEach((_, i) => setSetting(`hours.${i}.${key}`, v));
  return (
    <>
      {!perDay && (
        <Card title="Open every day from">
          <div className="st-steps-pair">
            <label className="st-steps-field"><span>Opens</span><TimeInput value={shared.open} onChange={(v) => setAll('open', v)} /></label>
            <label className="st-steps-field"><span>Closes</span><TimeInput value={shared.close} onChange={(v) => setAll('close', v)} /></label>
          </div>
        </Card>
      )}
      <Card title={perDay ? 'Hours by day' : 'Days off'}>
        {hours.map((h, i) => (
          <div key={i} className="st-steps-dayrow">
            <Toggle label={DAYS[i]} help={h.closed ? 'Closed' : `${fmtTime(h.open)} to ${fmtTime(h.close)}`}
              checked={!h.closed} onChange={(on) => setSetting(`hours.${i}.closed`, !on)} />
            {perDay && !h.closed && (
              <div className="st-steps-pair">
                <label className="st-steps-field"><span>Opens</span>
                  <TimeInput value={h.open} onChange={(v) => setSetting(`hours.${i}.open`, v)} /></label>
                <label className="st-steps-field"><span>Closes</span>
                  <TimeInput value={h.close} onChange={(v) => setSetting(`hours.${i}.close`, v)} /></label>
              </div>
            )}
          </div>
        ))}
      </Card>
    </>
  );
}

function SettingField({ field }: { field: Field }) {
  const value = useStore((s) => getPath(s.settings, field.path));
  const { setSetting } = useStore.getState();
  const set = (v: unknown) => setSetting(field.path, v);
  if (field.kind === 'toggle') return <Toggle label={field.label} help={field.help} checked={Boolean(value)} onChange={set} />;
  const options = field.options ?? [];
  return (
    <label className="st-steps-field">
      <span>{field.label}{field.unit && ` (${field.unit})`}</span>
      {field.kind === 'select' && (
        <select value={String(value)} onChange={(e) => set(options[e.target.selectedIndex].value)}>
          {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
        </select>
      )}
      {field.kind === 'time' && <TimeInput value={Number(value)} onChange={set} />}
      {field.kind === 'number' && <NumberInput value={Number(value)} min={field.min} max={field.max} step={field.step} onCommit={set} />}
      {field.kind === 'text' && <input value={String(value ?? '')} onChange={(e) => set(e.target.value)} />}
      {field.help && <small className="st-steps-help">{field.help}</small>}
    </label>
  );
}

function Scheduling({ depth }: { depth: Depth }) {
  const settings = useStore((s) => s.settings);
  return (
    <>
      {SECTIONS.map((section) => {
        const fields = visibleFields(section, depth, settings);
        if (fields.length === 0) return null;
        return (
          <Card key={section.id} title={section.title} blurb={section.blurb}>
            {fields.map((f) => <SettingField key={f.path} field={f} />)}
          </Card>
        );
      })}
    </>
  );
}

function BookingCard({ booking, canMove }: { booking: Booking; canMove: boolean }) {
  const service = useStore((s) => s.services.find((x) => x.id === booking.serviceId));
  const { cancelBooking, moveBooking } = useStore.getState();
  const [date, setDate] = useState(booking.date);
  const [start, setStart] = useState(booking.start);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <Card>
      <p className="st-steps-when">{fmtDate(booking.date, { weekday: 'short', month: 'short', day: 'numeric' })}, {fmtTime(booking.start)} to {fmtTime(booking.end)}</p>
      <p className="st-steps-who">{service?.name ?? 'Removed service'} for {booking.name}{booking.phone && `, ${booking.phone}`}</p>
      {booking.note && <p className="st-steps-help">"{booking.note}"</p>}
      {canMove && (
        <div className="st-steps-move">
          <div className="st-steps-pair">
            <label className="st-steps-field"><span>Move to</span>
              <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
            <label className="st-steps-field"><span>At</span><TimeInput value={start} onChange={setStart} /></label>
          </div>
          <button className="st-steps-btn st-steps-btn-quiet" disabled={date === booking.date && start === booking.start}
            onClick={() => setMessage(moveBooking(booking.id, date, start) ?? 'Moved.')}>Move booking</button>
          {message && <p className="st-steps-help" role="status">{message}</p>}
        </div>
      )}
      <button className="st-steps-btn st-steps-btn-quiet" onClick={() => cancelBooking(booking.id)}>Cancel booking</button>
    </Card>
  );
}

function Bookings({ depth }: { depth: Depth }) {
  const today = toISO(new Date());
  const upcoming = useStore((s) => s.bookings)
    .filter((b) => b.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  if (upcoming.length === 0) return <Card title="No upcoming bookings">New bookings show up here as customers make them.</Card>;
  return <>{upcoming.map((b) => <BookingCard key={b.id} booking={b} canMove={depthAtLeast(depth, 'standard')} />)}</>;
}

function Google({ depth }: { depth: Depth }) {
  const google = useStore((s) => s.settings.google);
  const { setSetting } = useStore.getState();
  return (
    <Card title="Connected" blurb="Demo connection to J's Google Calendar. Nothing leaves this page.">
      {depthAtLeast(depth, 'standard') && (
        <>
          <Toggle label="Personal events block booking times" checked={google.blockPersonal} onChange={(v) => setSetting('google.blockPersonal', v)} />
          <Toggle label="Add new bookings to the calendar" checked={google.writeBookings} onChange={(v) => setSetting('google.writeBookings', v)} />
        </>
      )}
    </Card>
  );
}

export function Admin({ depth }: { depth: Depth }) {
  // ?tab=hours opens a tab directly, so each one can be screenshotted.
  const asked = new URLSearchParams(location.search).get('tab')?.toLowerCase();
  const [tab, setTab] = useState<Tab>(TABS.find((t) => asked && t.toLowerCase().startsWith(asked)) ?? 'Services');
  return (
    <div className="st-steps st-steps-admin">
      <header className="st-steps-admin-head">
        <div className="st-steps-admin-col">
          <p className="st-steps-brand">J's Piercings, studio settings</p>
          <div className="st-steps-tabs" role="tablist" aria-label="Settings">
            {TABS.map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} className="st-steps-tab" onClick={() => setTab(t)}>{t}</button>
            ))}
          </div>
        </div>
      </header>
      <main className="st-steps-admin-col st-steps-stack" role="tabpanel" aria-label={tab}>
        <h1 className="st-steps-h1">{tab}</h1>
        {tab === 'Services' && <Services depth={depth} />}
        {tab === 'Hours' && <Hours depth={depth} />}
        {tab === 'Scheduling' && <Scheduling depth={depth} />}
        {tab === 'Bookings' && <Bookings depth={depth} />}
        {tab === 'Google Calendar' && <Google depth={depth} />}
      </main>
    </div>
  );
}
