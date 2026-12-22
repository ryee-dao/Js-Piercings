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
    <aside className="sd-summary">
      <button type="button" className="sd-link" onClick={onBack}>← {back}</button>
      <p className="sd-kicker">J's Piercings</p>
      <h2 className="sd-h2">{service.name}</h2>
      <dl className="sd-facts">
        <div><dt>Length</dt><dd>{fmtDuration(service.durationMin)}</dd></div>
        {flow.date && <div><dt>Day</dt><dd>{fmtDate(flow.date)}</dd></div>}
        {flow.step === 'details' && flow.slotStart != null && (
          <div><dt>Time</dt><dd>{fmtTime(flow.slotStart)}</dd></div>
        )}
      </dl>
      <p className="sd-muted">{service.description}</p>
    </aside>
  );
}

function Contact() {
  const c = useStore((s) => s.settings.contact);
  const how = c.method === 'instagram' ? `Message J on Instagram at ${c.instagram}`
    : `${c.method === 'call' ? 'Call' : 'Text'} J at ${c.phone}`;
  return <p className="sd-contact">None of these work? {how}.</p>;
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
    <section className="sd-month" aria-label="Pick a day">
      <header className="sd-month-head">
        <h3 className="sd-h3">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h3>
        <span className="sd-month-nav">
          <button type="button" className="sd-btn" onClick={() => shift(-1)} disabled={month <= monthKey(today)} aria-label="Previous month">‹</button>
          <button type="button" className="sd-btn" onClick={() => shift(1)} disabled={month >= monthKey(last)} aria-label="Next month">›</button>
        </span>
      </header>
      <div className="sd-grid">
        {WEEKDAYS.map((d) => <span key={d} className="sd-dow">{d}</span>)}
        {days.map((iso, i) => (
          <button key={iso} type="button" className="sd-day" disabled={!open.has(iso)}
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
    return <section className="sd-times"><h3 className="sd-h3">Times</h3><p className="sd-muted">Pick a day to see times.</p></section>;
  }
  const shown = status === 'anchored' ? slots.filter((s) => s.tier <= flow.tiersShown) : slots;
  const hidden = slots.length - shown.length;
  return (
    <section className="sd-times" aria-label="Pick a time">
      <h3 className="sd-h3">{fmtDate(flow.date, { weekday: 'short', month: 'short', day: 'numeric' })}</h3>
      {slots.length === 0 ? <p className="sd-muted">No times this day.</p> : (
        <ul className="sd-slots">
          {shown.map((s) => (
            <li key={s.start}>
              <button type="button" className="sd-slot" onClick={() => { pickSlot(s.start); goStep('details'); }}>
                {fmtTime(s.start)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <button type="button" className="sd-btn sd-wide" onClick={showMoreTimes}>Show more times</button>}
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
    <form className="sd-form" onSubmit={submit}>
      <h3 className="sd-h3">Your details</h3>
      <label className="sd-field">Name<input className="sd-input" required autoComplete="name" {...field('name')} /></label>
      <label className="sd-field">Phone<input className="sd-input" required type="tel" autoComplete="tel" {...field('phone')} /></label>
      <label className="sd-field"><span>Email <span className="sd-muted">(optional)</span></span><input className="sd-input" type="email" autoComplete="email" {...field('email')} /></label>
      <label className="sd-field"><span>Note <span className="sd-muted">(optional)</span></span>
        <textarea className="sd-input" rows={3} {...field('note')} />
      </label>
      {error && <p className="sd-error" role="alert">{error}</p>}
      <button type="submit" className="sd-btn sd-primary">Confirm booking</button>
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
    <div className="st-studio">
      <div className="sd-page">
        {(step === 'service' || !service) && (
          <div className="sd-card sd-narrow">
            <header className="sd-head">
              <h1 className="sd-h1">J's Piercings</h1>
              <p className="sd-muted">Choose what you are coming in for, then pick a time.</p>
            </header>
            <ul className="sd-services">
              {services.filter((s) => s.active).map((s) => (
                <li key={s.id} className="sd-service">
                  <div className="sd-service-top">
                    <button type="button" className="sd-service-name" onClick={() => pickService(s.id)}>{s.name}</button>
                    <span className="sd-muted">{fmtDuration(s.durationMin)}</span>
                  </div>
                  <p className="sd-muted">{s.description}</p>
                  {s.examples.length > 0 && (
                    <ul className="sd-examples">{s.examples.map((x) => <li key={x}>{x}</li>)}</ul>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
        {service && step === 'time' && (
          <div className="sd-card sd-cols sd-cols-3">
            <Summary service={service} back="All services" onBack={() => goStep('service')} />
            <Month key={flow.serviceId} serviceId={service.id} />
            <Times />
          </div>
        )}
        {service && step === 'details' && (
          <div className="sd-card sd-cols sd-cols-2">
            <Summary service={service} back="Change time" onBack={() => goStep('time')} />
            <Details />
          </div>
        )}
        {service && step === 'done' && (
          <div className="sd-card sd-narrow sd-done">
            <p className="sd-kicker">Booked</p>
            <h1 className="sd-h1">You're booked in.</h1>
            <dl className="sd-facts">
              <div><dt>Service</dt><dd>{service.name}</dd></div>
              {flow.date && <div><dt>Day</dt><dd>{fmtDate(flow.date)}</dd></div>}
              {flow.slotStart != null && <div><dt>Time</dt><dd>{fmtTime(flow.slotStart)}</dd></div>}
            </dl>
            <p className="sd-muted">This appointment was added to J's Google Calendar.</p>
            <button type="button" className="sd-btn" onClick={resetFlow}>Book another</button>
          </div>
        )}
      </div>
    </div>
  );
}
