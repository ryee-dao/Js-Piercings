import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, fmtDate, fmtTime, fromISO, toISO, type ISODate } from '../../engine/time';
import { useAvailability, useOpenDates, useStore } from '../../store/store';
import type { Service } from '../../store/types';
import { ServiceRow } from './ServiceRow';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const monthKey = (iso: ISODate) => iso.slice(0, 7);
/** 885, 925 -> "2:45 to 3:25 PM"; keeps both halves of the day when it crosses noon. */
function fmtSpan(start: number, end: number) {
  const a = fmtTime(start);
  const b = fmtTime(end);
  return a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)} to ${b}` : `${a} to ${b}`;
}
const shortDate = (iso: ISODate) => fmtDate(iso, { weekday: 'short', month: 'short', day: 'numeric' });

function ServiceList({ selected }: { selected: Service | undefined }) {
  const services = useStore((s) => s.services).filter((s) => s.active);
  const [listOpen, setListOpen] = useState(false);
  const collapsed = Boolean(selected) && !listOpen;

  return (
    <section className="oc-col oc-col-service" aria-labelledby="oc-service-h">
      <div className="oc-col-head">
        <h2 id="oc-service-h" className="oc-h2">Service</h2>
        {collapsed && (
          <button type="button" className="oc-link oc-change" aria-controls="oc-service-list" aria-expanded={false}
            onClick={() => setListOpen(true)}>
            Change
          </button>
        )}
      </div>
      {services.length === 0 && <p className="oc-prompt">No services are open for booking right now.</p>}
      <ul id="oc-service-list" className={`oc-services${collapsed ? ' is-collapsed' : ''}`}>
        {services.map((s) => (
          <li key={s.id} className={s.id === selected?.id ? 'is-on' : undefined}>
            <ServiceRow service={s} open={s.id === selected?.id}
              onPick={() => { useStore.getState().pickService(s.id); setListOpen(false); }} />
          </li>
        ))}
      </ul>
    </section>
  );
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
    <>
      <div className="oc-col-head">
        <h2 id="oc-day-h" className="oc-h2" aria-live="polite">
          {first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </h2>
        <span className="oc-month-nav">
          <button type="button" className="oc-icon-btn" onClick={() => shift(-1)} disabled={month <= monthKey(today)} aria-label="Previous month">
            <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button type="button" className="oc-icon-btn" onClick={() => shift(1)} disabled={month >= monthKey(last)} aria-label="Next month">
            <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </div>
      <div className="oc-grid">
        {WEEKDAYS.map((d) => <span key={d} className="oc-dow" aria-hidden="true">{d}</span>)}
        {days.map((iso, i) => (
          <button key={iso} type="button" className="oc-day" disabled={!open.has(iso)}
            aria-pressed={iso === date} aria-current={iso === today ? 'date' : undefined}
            aria-label={`${fmtDate(iso)}${open.has(iso) ? '' : ', no times'}`}
            style={i === 0 ? { gridColumnStart: first.getDay() + 1 } : undefined}
            onClick={() => useStore.getState().pickDate(iso)}>
            {fromISO(iso).getDate()}
          </button>
        ))}
      </div>
    </>
  );
}

function Contact() {
  const c = useStore((s) => s.settings.contact);
  const how = c.method === 'instagram' ? <>message J on Instagram at <strong>{c.instagram}</strong></>
    : <>{c.method === 'call' ? 'call' : 'text'} J at <strong className="oc-num">{c.phone}</strong></>;
  return <p className="oc-contact">None of these work? You can {how}.</p>;
}

function Times({ notice, headRef }: { notice: string | null; headRef: RefObject<HTMLHeadingElement | null> }) {
  const flow = useStore((s) => s.flow);
  const { status, slots } = useAvailability(flow.serviceId, flow.date);
  const { pickSlot, goStep, showMoreTimes } = useStore.getState();

  if (!flow.date) {
    return (
      <>
        <div className="oc-col-head"><h2 className="oc-h2" ref={headRef} tabIndex={-1}>Time</h2></div>
        <p className="oc-prompt">Pick a day to see open times.</p>
      </>
    );
  }
  const shown = status === 'anchored' ? slots.filter((s) => s.tier <= flow.tiersShown) : slots;
  const hidden = slots.length - shown.length;
  return (
    <>
      <div className="oc-col-head">
        <h2 className="oc-h2" ref={headRef} tabIndex={-1}>{fmtDate(flow.date)}</h2>
      </div>
      {notice && <p className="oc-error" role="alert">{notice}</p>}
      {slots.length === 0 ? <p className="oc-prompt">No times this day.</p> : (
        <ul className="oc-slots" aria-label={`Times on ${fmtDate(flow.date)}`}>
          {shown.map((s) => (
            <li key={s.start}>
              <button type="button" className="oc-slot" aria-label={`${fmtTime(s.start)} to ${fmtTime(s.end)}`}
                onClick={() => { pickSlot(s.start); goStep('details'); }}>
                <span className="oc-slot-start">{fmtTime(s.start)}</span>
                <span className="oc-slot-end">to {fmtTime(s.end)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <button type="button" className="oc-btn oc-wide" onClick={showMoreTimes}>Show more times</button>}
      {hidden === 0 && (status !== 'open-day' || slots.length === 0) && <Contact />}
    </>
  );
}

function Details({ service, onBack, onTaken, headRef }: {
  service: Service; onBack(): void; onTaken(msg: string): void; headRef: RefObject<HTMLHeadingElement | null>;
}) {
  const flow = useStore((s) => s.flow);
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '' });
  const [error, setError] = useState<string | null>(null);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const start = flow.slotStart ?? 0;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const msg = useStore.getState().confirm(form);
    if (msg && useStore.getState().flow.slotStart == null) onTaken(msg);
    else setError(msg);
  };
  return (
    <form className="oc-form" onSubmit={submit} aria-labelledby="oc-form-h">
      <div className="oc-col-head">
        <button type="button" className="oc-link oc-back" onClick={onBack}>
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />Back to times
        </button>
      </div>
      <h2 id="oc-form-h" className="oc-h2" ref={headRef} tabIndex={-1}>Your details</h2>
      <p className="oc-summary">
        {service.name} on {flow.date && shortDate(flow.date)}, <span className="oc-num oc-nowrap">{fmtSpan(start, start + service.durationMin)}</span>
      </p>
      <label className="oc-field">Name<input className="oc-input" required autoComplete="name" {...field('name')} /></label>
      <label className="oc-field">Phone<input className="oc-input" required type="tel" autoComplete="tel" {...field('phone')} /></label>
      <label className="oc-field"><span>Email <span className="oc-opt">optional</span></span><input className="oc-input" type="email" autoComplete="email" {...field('email')} /></label>
      <label className="oc-field"><span>Note for J <span className="oc-opt">optional</span></span>
        <textarea className="oc-input" rows={2} {...field('note')} />
      </label>
      {error && <p className="oc-error" role="alert">{error}</p>}
      <button type="submit" className="oc-btn oc-primary">Book {fmtTime(start)}</button>
    </form>
  );
}

/** Right column: the times for the day, or the details form once a time is picked. */
function TimeColumn({ service }: { service: Service | undefined }) {
  const flow = useStore((s) => s.flow);
  const [notice, setNotice] = useState<string | null>(null);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  const moved = useRef<'in' | 'out' | null>(null);
  const showForm = Boolean(service) && flow.slotStart != null && flow.date != null;

  useEffect(() => {
    // Only move focus when the column changed because of an action in it.
    if (moved.current) headRef.current?.focus();
  }, [showForm]);
  useEffect(() => { if (flow.slotStart != null) setNotice(null); }, [flow.slotStart]);
  useEffect(() => { setNotice(null); }, [flow.date, flow.serviceId]);

  const back = () => {
    moved.current = 'out';
    useStore.getState().pickSlot(null);
    useStore.getState().goStep('time');
  };

  return (
    <section className={`oc-col oc-col-time${service ? '' : ' is-idle'}`} aria-label={showForm ? 'Your details' : 'Pick a time'}
      onClickCapture={() => { if (!showForm) moved.current = 'in'; }}>
      {!service ? (
        <>
          <div className="oc-col-head"><h2 className="oc-h2">Time</h2></div>
          <p className="oc-prompt">Open times for the day show here.</p>
        </>
      ) : (
        <div key={showForm ? 'form' : 'times'} className={`oc-swap ${showForm ? 'oc-swap-in' : moved.current === 'out' ? 'oc-swap-out' : ''}`}>
          {showForm
            ? <Details service={service!} headRef={headRef} onBack={back} onTaken={(m) => { moved.current = 'out'; setNotice(m); }} />
            : <Times notice={notice} headRef={headRef} />}
        </div>
      )}
    </section>
  );
}

function Done({ service }: { service: Service }) {
  const flow = useStore((s) => s.flow);
  const headRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headRef.current?.focus(), []);
  const start = flow.slotStart;
  return (
    <div className="oc-done">
      <span className="oc-done-mark" aria-hidden="true"><Check size={18} strokeWidth={2} /></span>
      <h2 className="oc-h1" ref={headRef} tabIndex={-1}>You're booked</h2>
      <dl className="oc-facts">
        <div><dt>Service</dt><dd>{service.name}</dd></div>
        {flow.date && <div><dt>Day</dt><dd>{fmtDate(flow.date)}</dd></div>}
        {start != null && <div><dt>Time</dt><dd className="oc-num">{fmtSpan(start, start + service.durationMin)}</dd></div>}
      </dl>
      <p className="oc-muted">This appointment was added to J's Google Calendar.</p>
      <button type="button" className="oc-btn" onClick={() => useStore.getState().resetFlow()}>Book another</button>
    </div>
  );
}

export function Booking() {
  const flow = useStore((s) => s.flow);
  const services = useStore((s) => s.services);
  const service = services.find((s) => s.id === flow.serviceId && s.active);
  const done = Boolean(service) && flow.step === 'done';

  return (
    <div className="st-onecard">
      <div className="oc-page">
        <article className="oc-card" aria-labelledby="oc-title">
          <header className="oc-head">
            <h1 id="oc-title" className="oc-title">J's Piercings</h1>
            <p className="oc-muted">Book an appointment</p>
          </header>
          {done && service ? <Done service={service} /> : (
            <div className={`oc-body${service ? '' : ' is-empty'}`}>
              <ServiceList selected={service} />
              <section className={`oc-col oc-col-day${service ? '' : ' is-idle'}`} aria-labelledby="oc-day-h">
                {service ? <Month key={service.id} serviceId={service.id} /> : (
                  <>
                    <div className="oc-col-head"><h2 id="oc-day-h" className="oc-h2">Day</h2></div>
                    <p className="oc-prompt">Choose a service to see the days J is free.</p>
                  </>
                )}
              </section>
              <TimeColumn service={service} />
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
