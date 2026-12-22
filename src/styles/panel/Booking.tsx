import { useState, type FormEvent } from 'react';
import { addDays, fmtDate, fmtDuration, fmtTime, fromISO, toISO, type ISODate } from '../../engine/time';
import { useAvailability, useOpenDates, useStore } from '../../store/store';
import type { Service } from '../../store/types';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const monthKey = (iso: ISODate) => iso.slice(0, 7);

/** Left column of the time and details steps: what is being booked, and the way back. */
function Summary({ service, back, onBack }: { service: Service; back: string; onBack(): void }) {
  const flow = useStore((s) => s.flow);
  return (
    <aside className="pn-summary">
      <button type="button" className="pn-link" onClick={onBack}>← {back}</button>
      <p className="pn-kicker">J's Piercings</p>
      <h2 className="pn-h2">{service.name}</h2>
      <dl className="pn-facts">
        <div><dt>Length</dt><dd>{fmtDuration(service.durationMin)}</dd></div>
        {flow.date && <div><dt>Day</dt><dd>{fmtDate(flow.date)}</dd></div>}
        {flow.step === 'details' && flow.slotStart != null && (
          <div><dt>Time</dt><dd>{fmtTime(flow.slotStart)}</dd></div>
        )}
      </dl>
      <p className="pn-muted">{service.description}</p>
    </aside>
  );
}

function Contact() {
  const c = useStore((s) => s.settings.contact);
  const how = c.method === 'instagram' ? `Message J on Instagram at ${c.instagram}`
    : `${c.method === 'call' ? 'Call' : 'Text'} J at ${c.phone}`;
  return <p className="pn-contact">None of these work? {how}.</p>;
}

function Month({ serviceId }: { serviceId: string }) {
  const date = useStore((s) => s.flow.date);
  const maxDaysAhead = useStore((s) => s.settings.rules.maxDaysAhead);
  const today = toISO(new Date());
  const last = addDays(today, maxDaysAhead);
  const [month, setMonth] = useState(() => monthKey(date ?? today)); // 'YYYY-MM'

  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const count = new Date(y, m, 0).getDate();
  const days = Array.from({ length: count }, (_, i) => toISO(new Date(y, m - 1, i + 1)));
  const open = useOpenDates(serviceId, days);
  const shift = (n: number) => setMonth(monthKey(toISO(new Date(y, m - 1 + n, 1))));

  return (
    <section className="pn-month" aria-label="Pick a day">
      <header className="pn-month-head">
        <h3 className="pn-h3">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
        <span className="pn-month-nav">
          <button type="button" className="pn-btn" onClick={() => shift(-1)} disabled={month <= monthKey(today)} aria-label="Previous month">‹</button>
          <button type="button" className="pn-btn" onClick={() => shift(1)} disabled={month >= monthKey(last)} aria-label="Next month">›</button>
        </span>
      </header>
      <div className="pn-grid">
        {WEEKDAYS.map((d) => <span key={d} className="pn-dow">{d}</span>)}
        {days.map((iso, i) => (
          <button key={iso} type="button" className="pn-day" disabled={!open.has(iso)}
            aria-pressed={iso === date} aria-current={iso === today ? 'date' : undefined}
            aria-label={fmtDate(iso)} style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
            onClick={() => useStore.getState().pickDate(iso)}>
            {fromISO(iso).getDate()}
          </button>
        ))}
      </div>
    </section>
  );
}

function Times() {
  const flow = useStore((s) => s.flow);
  const { status, slots } = useAvailability(flow.serviceId, flow.date);
  const { pickSlot, goStep, showMoreTimes } = useStore.getState();
  if (!flow.date) {
    return <section className="pn-times"><h3 className="pn-h3">Times</h3><p className="pn-muted">Pick a day to see times.</p></section>;
  }
  const shown = status === 'anchored' ? slots.filter((s) => s.tier <= flow.tiersShown) : slots;
  const hidden = slots.length - shown.length;
  return (
    <section className="pn-times" aria-label="Pick a time">
      <h3 className="pn-h3">{fmtDate(flow.date, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>
      {slots.length === 0 ? <p className="pn-muted">No times this day.</p> : (
        <ul className="pn-slots">
          {shown.map((s) => (
            <li key={s.start}>
              <button type="button" className="pn-slot" onClick={() => { pickSlot(s.start); goStep('details'); }}>
                {fmtTime(s.start)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <button type="button" className="pn-btn pn-wide" onClick={showMoreTimes}>Show more times</button>}
      {hidden === 0 && (status !== 'open-day' || slots.length === 0) && <Contact />}
    </section>
  );
}

function Details() {
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '' });
  const [error, setError] = useState<string | null>(null);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(useStore.getState().confirm(form));
  };
  return (
    <form className="pn-form" onSubmit={submit}>
      <h3 className="pn-h3">Your details</h3>
      <label className="pn-field">Name<input className="pn-input" required autoComplete="name" {...field('name')} /></label>
      <label className="pn-field">Phone<input className="pn-input" required type="tel" autoComplete="tel" {...field('phone')} /></label>
      <label className="pn-field"><span>Email <span className="pn-muted">(optional)</span></span><input className="pn-input" type="email" autoComplete="email" {...field('email')} /></label>
      <label className="pn-field"><span>Note <span className="pn-muted">(optional)</span></span>
        <textarea className="pn-input" rows={3} {...field('note')} />
      </label>
      {error && <p className="pn-error" role="alert">{error}</p>}
      <button type="submit" className="pn-btn pn-primary">Confirm booking</button>
    </form>
  );
}

export function Booking() {
  const flow = useStore((s) => s.flow);
  const services = useStore((s) => s.services);
  const { pickService, goStep, resetFlow } = useStore.getState();
  const service = services.find((s) => s.id === flow.serviceId);
  const step = service ? flow.step : 'service';

  return (
    <div className="st-panel">
      <div className="pn-page">
        {(step === 'service' || !service) && (
          <div className="pn-card pn-narrow">
            <header className="pn-head">
              <h1 className="pn-h1">J's Piercings</h1>
              <p className="pn-muted">Choose what you are coming in for, then pick a time.</p>
            </header>
            <ul className="pn-services">
              {services.filter((s) => s.active).map((s) => (
                <li key={s.id} className="pn-service">
                  <div className="pn-service-top">
                    <button type="button" className="pn-service-name" onClick={() => pickService(s.id)}>{s.name}</button>
                    <span className="pn-muted">{fmtDuration(s.durationMin)}</span>
                  </div>
                  <p className="pn-muted">{s.description}</p>
                  {s.examples.length > 0 && (
                    <ul className="pn-examples">{s.examples.map((x) => <li key={x}>{x}</li>)}</ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {service && step === 'time' && (
          <div className="pn-card pn-cols pn-cols-3">
            <Summary service={service} back="All services" onBack={() => goStep('service')} />
            <Month key={flow.serviceId} serviceId={service.id} />
            <Times />
          </div>
        )}
        {service && step === 'details' && (
          <div className="pn-card pn-cols pn-cols-2">
            <Summary service={service} back="Change time" onBack={() => goStep('time')} />
            <Details />
          </div>
        )}
        {service && step === 'done' && (
          <div className="pn-card pn-narrow pn-done">
            <p className="pn-kicker">Booked</p>
            <h1 className="pn-h1">You're booked in.</h1>
            <dl className="pn-facts">
              <div><dt>Service</dt><dd>{service.name}</dd></div>
              {flow.date && <div><dt>Day</dt><dd>{fmtDate(flow.date)}</dd></div>}
              {flow.slotStart != null && <div><dt>Time</dt><dd>{fmtTime(flow.slotStart)}</dd></div>}
            </dl>
            <p className="pn-muted">This appointment was added to J's Google Calendar.</p>
            <button type="button" className="pn-btn" onClick={resetFlow}>Book another</button>
          </div>
        )}
      </div>
    </div>
  );
}
