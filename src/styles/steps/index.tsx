import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import { addDays, fmtDate, fmtDuration, fmtTime, toISO } from '../../engine/time';
import { useAvailability, useOpenDates, useStore } from '../../store/store';
import type { Settings, Step } from '../../store/types';
import './steps.css';

export { Admin } from './Admin';

const STEPS: [Step, string][] = [['service', 'Service'], ['time', 'Time'], ['details', 'Details']];
const FORM_ID = 'st-steps-details';
const shortDate = (iso: string) => fmtDate(iso, { weekday: 'short', month: 'short', day: 'numeric' });

function ContactCard({ contact, lead }: { contact: Settings['contact']; lead: string }) {
  const digits = contact.phone.replace(/[^\d+]/g, '');
  return (
    <p className="st-steps-contact">
      {lead}{' '}
      {contact.method === 'instagram' ? (
        <>Message J on Instagram at <strong>{contact.instagram}</strong>.</>
      ) : contact.method === 'call' ? (
        <>Call J at <a href={`tel:${digits}`}>{contact.phone}</a>.</>
      ) : (
        <>Text J at <a href={`sms:${digits}`}>{contact.phone}</a>.</>
      )}
    </p>
  );
}

function ServiceStep() {
  const services = useStore((s) => s.services).filter((s) => s.active);
  const chosen = useStore((s) => s.flow.serviceId);
  const { pickService } = useStore.getState();
  return (
    <section>
      <h1 className="st-steps-h1">What are you coming in for?</h1>
      {services.length === 0 && <p className="st-steps-note">Nothing is bookable online right now.</p>}
      <ul className="st-steps-services">
        {services.map((s) => (
          <li key={s.id}>
            <button className="st-steps-service" aria-pressed={chosen === s.id} onClick={() => pickService(s.id)}>
              <span className="st-steps-service-top">
                <span className="st-steps-service-name">{s.name}</span>
                <span className="st-steps-service-len">{fmtDuration(s.durationMin)}</span>
              </span>
              <span className="st-steps-service-desc">{s.description}</span>
              {s.examples.length > 0 && <span className="st-steps-service-eg">Such as {s.examples.join(', ')}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function TimeStep({ error }: { error: string | null }) {
  const flow = useStore((s) => s.flow);
  const contact = useStore((s) => s.settings.contact);
  const { pickDate, pickSlot, showMoreTimes } = useStore.getState();
  const today = toISO(new Date());
  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(today, i)), [today]);
  const open = useOpenDates(flow.serviceId, days);
  const { status, slots } = useAvailability(flow.serviceId, flow.date);
  const shown = status === 'anchored' ? slots.filter((s) => s.tier <= flow.tiersShown) : slots;
  const hidden = slots.length - shown.length;
  const picked = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    picked.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, []);

  return (
    <section>
      <h1 className="st-steps-h1">When works for you?</h1>
      {error && <p className="st-steps-error" role="alert">{error}</p>}
      <div className="st-steps-days" role="group" aria-label="Day">
        {days.map((iso, i) => (
          <button key={iso} ref={flow.date === iso ? picked : undefined} className="st-steps-day"
            disabled={!open.has(iso)} aria-pressed={flow.date === iso} aria-label={fmtDate(iso)} onClick={() => pickDate(iso)}>
            <span className="st-steps-day-dow">{i === 0 ? 'Today' : fmtDate(iso, { weekday: 'short' })}</span>
            <span className="st-steps-day-num">{fmtDate(iso, { day: 'numeric' })}</span>
            <span className="st-steps-day-mon">{fmtDate(iso, { month: 'short' })}</span>
          </button>
        ))}
      </div>

      {!flow.date ? (
        <p className="st-steps-note">Pick a day to see its times.</p>
      ) : shown.length === 0 ? (
        <>
          <p className="st-steps-note">No times this day. Try another day.</p>
          <ContactCard contact={contact} lead="Need this day?" />
        </>
      ) : (
        <>
          <h2 className="st-steps-h2">{fmtDate(flow.date)}</h2>
          <div className="st-steps-times" role="group" aria-label="Time">
            {shown.map((s) => (
              <button key={s.start} className="st-steps-time" aria-pressed={flow.slotStart === s.start} onClick={() => pickSlot(s.start)}>
                {fmtTime(s.start)}
              </button>
            ))}
          </div>
          {hidden > 0 && <button className="st-steps-btn st-steps-btn-quiet" onClick={() => showMoreTimes()}>Show more times</button>}
          {status === 'anchored' && hidden === 0 && <ContactCard contact={contact} lead="None of these work?" />}
        </>
      )}
    </section>
  );
}

function DetailsStep({ onError }: { onError(message: string | null): void }) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', note: '' });
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onError(useStore.getState().confirm(form));
  };
  return (
    <section>
      <h1 className="st-steps-h1">Who is coming in?</h1>
      <form id={FORM_ID} className="st-steps-form" onSubmit={submit}>
        <label className="st-steps-field"><span>Name</span>
          <input required autoComplete="name" {...field('name')} /></label>
        <label className="st-steps-field"><span>Phone</span>
          <input required type="tel" inputMode="tel" autoComplete="tel" {...field('phone')} /></label>
        <label className="st-steps-field"><span>Email (optional)</span>
          <input type="email" autoComplete="email" {...field('email')} /></label>
        <label className="st-steps-field"><span>Note for J (optional)</span>
          <textarea rows={3} {...field('note')} /></label>
      </form>
    </section>
  );
}

export function Booking() {
  const flow = useStore((s) => s.flow);
  const service = useStore((s) => s.services.find((x) => x.id === s.flow.serviceId));
  const [error, setError] = useState<string | null>(null);
  const { goStep, resetFlow } = useStore.getState();
  const at = STEPS.findIndex(([id]) => id === flow.step);
  const when = flow.date && flow.slotStart != null ? `${shortDate(flow.date)} at ${fmtTime(flow.slotStart)}` : null;
  const summary = !service ? 'Choose a service to start'
    : when ? `${service.name} on ${when}`
    : flow.date ? `${service.name} on ${shortDate(flow.date)}`
    : `${service.name}, ${fmtDuration(service.durationMin)}`;

  if (flow.step === 'done') {
    return (
      <div className="st-steps">
        <main className="st-steps-col st-steps-done">
          <p className="st-steps-brand">J's Piercings</p>
          <h1 className="st-steps-h1">You're booked.</h1>
          <dl className="st-steps-receipt">
            <div><dt>Service</dt><dd>{service?.name}</dd></div>
            <div><dt>Day</dt><dd>{flow.date && fmtDate(flow.date)}</dd></div>
            <div><dt>Time</dt><dd>{flow.slotStart != null && fmtTime(flow.slotStart)}</dd></div>
          </dl>
          <p className="st-steps-note">This was added to J's Google Calendar.</p>
          <button className="st-steps-btn st-steps-btn-quiet" onClick={() => resetFlow()}>Book another</button>
        </main>
      </div>
    );
  }

  return (
    <div className="st-steps">
      <header className="st-steps-col st-steps-head">
        <div className="st-steps-head-row">
          {at > 0 ? (
            <button className="st-steps-back" onClick={() => goStep(STEPS[at - 1][0])}>Back</button>
          ) : <span className="st-steps-brand">J's Piercings</span>}
          <span className="st-steps-count">Step {at + 1} of 3</span>
        </div>
        <ol className="st-steps-progress">
          {STEPS.map(([id, label], i) => (
            <li key={id} data-state={i < at ? 'past' : i === at ? 'now' : 'next'} aria-current={i === at ? 'step' : undefined}>
              {label}
            </li>
          ))}
        </ol>
      </header>

      <main className="st-steps-col st-steps-main">
        {flow.step === 'service' && <ServiceStep />}
        {flow.step === 'time' && <TimeStep error={error} />}
        {flow.step === 'details' && <DetailsStep onError={setError} />}
      </main>

      <footer className="st-steps-bar">
        <div className="st-steps-col st-steps-bar-in">
          <p className="st-steps-summary">{summary}</p>
          {flow.step === 'service' && (
            <button className="st-steps-btn" disabled={!service} onClick={() => goStep('time')}>Continue</button>
          )}
          {flow.step === 'time' && (
            <button className="st-steps-btn" disabled={flow.slotStart == null}
              onClick={() => { setError(null); goStep('details'); }}>Continue</button>
          )}
          {flow.step === 'details' && (
            <button className="st-steps-btn" type="submit" form={FORM_ID} disabled={flow.slotStart == null}>Book</button>
          )}
        </div>
      </footer>
    </div>
  );
}
