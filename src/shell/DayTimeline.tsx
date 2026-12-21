import { useState } from 'react';
import { fixedLunch, lunchWindow } from '../engine/slots';
import { addDays, fmtDate, fmtTime, fromTimeInput, weekdayOf } from '../engine/time';
import { useAvailability, useStore } from '../store/store';

const PX = 1.15; // pixels per minute

/** A stand-in for his Google Calendar: one day, what is on it, and what a customer would be offered. */
export function DayTimeline() {
  const date = useStore((s) => s.demo.panelDate);
  const serviceId = useStore((s) => s.demo.panelServiceId);
  const services = useStore((s) => s.services);
  const settings = useStore((s) => s.settings);
  const bookings = useStore((s) => s.bookings).filter((b) => b.date === date);
  const personal = useStore((s) => s.personal).filter((p) => p.date === date);
  const tiersShown = useStore((s) => s.flow.tiersShown);
  const { setDemo, quickBook, cancelBooking, addPersonal, removePersonal } = useStore.getState();
  const offered = useAvailability(serviceId, date);
  const [draft, setDraft] = useState({ title: 'Personal', start: '15:00', length: 60 });

  const hours = settings.hours[weekdayOf(date)];
  const from = (hours.closed ? 600 : hours.open) - 30;
  const to = (hours.closed ? 1140 : hours.close) + 30;
  const box = (start: number, end: number) => ({ top: (start - from) * PX, height: Math.max(14, (end - start) * PX - 2) });
  const lunch = fixedLunch({ hours, lunch: settings.lunch });
  const window = lunchWindow({ hours, lunch: settings.lunch });
  const marks: number[] = [];
  for (let m = Math.ceil(from / 60) * 60; m <= to; m += 60) marks.push(m);
  const nameOf = (id: string) => services.find((s) => s.id === id)?.name ?? id;

  return (
    <aside className="tl">
      <div className="tl-head">
        <div className="tl-kicker">His Google Calendar (simulated)</div>
        <div className="tl-nav">
          <button onClick={() => setDemo({ panelDate: addDays(date, -1) })} aria-label="Previous day">‹</button>
          <strong>{fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
          <button onClick={() => setDemo({ panelDate: addDays(date, 1) })} aria-label="Next day">›</button>
        </div>
        <label className="tl-field">
          Offered times for
          <select value={serviceId} onChange={(e) => setDemo({ panelServiceId: e.target.value })}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.durationMin} min</option>)}
          </select>
        </label>
        <div className="tl-legend">
          <span className="k k-book">Booking</span><span className="k k-own">Personal</span>
          <span className="k k-t1">1st round</span><span className="k k-t2">More times</span><span className="k k-t0">Open day</span>
        </div>
      </div>

      <div className="tl-day" style={{ height: (to - from) * PX }}>
        {marks.map((m) => <div key={m} className="tl-mark" style={{ top: (m - from) * PX }}><span>{fmtTime(m).replace(':00', '')}</span></div>)}
        {hours.closed && <div className="tl-closed">Closed</div>}
        {lunch && <div className="tl-block tl-lunch" style={box(lunch.start, lunch.end)}>Lunch</div>}
        {window && <div className="tl-window" style={box(window.start, window.end)}><span>Lunch floats here ({settings.lunch.lengthMin} min kept free)</span></div>}
        {personal.map((p) => (
          <div key={p.id} className="tl-block tl-own" style={box(p.start, p.end)}>
            {p.title} · {fmtTime(p.start)}
            <button onClick={() => removePersonal(p.id)} aria-label={`Remove ${p.title}`}>×</button>
          </div>
        ))}
        {bookings.map((b) => (
          <div key={b.id} className="tl-block tl-book" style={box(b.start, b.end)}>
            {fmtTime(b.start)} · {nameOf(b.serviceId)} · {b.name}
            <button onClick={() => cancelBooking(b.id)} aria-label={`Cancel ${b.name}`}>×</button>
          </div>
        ))}
        {offered.slots.map((s) => (
          <button key={s.start} className={`tl-slot tl-t${Math.min(s.tier, 2)}${s.tier > tiersShown ? ' tl-later' : ''}`} style={box(s.start, s.end)}
            title="Click to book this time as a test customer" onClick={() => quickBook(serviceId, date, s.start)}>
            {fmtTime(s.start)}
          </button>
        ))}
      </div>

      <form className="tl-add" onSubmit={(e) => {
        e.preventDefault();
        const start = fromTimeInput(draft.start);
        addPersonal({ date, title: draft.title || 'Personal', start, end: start + draft.length });
      }}>
        <div className="tl-kicker">Add a personal event</div>
        <input aria-label="Title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
        <input aria-label="Start" type="time" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} />
        <select aria-label="Length" value={draft.length} onChange={(e) => setDraft({ ...draft, length: Number(e.target.value) })}>
          {[30, 60, 90, 120, 180].map((n) => <option key={n} value={n}>{n} min</option>)}
        </select>
        <button className="sh-btn">Add</button>
      </form>
      <p className="tl-hint">Click an outlined time to book it as a test customer and watch the next times move.</p>
    </aside>
  );
}
