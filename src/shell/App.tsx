import { DEPTHS } from '../admin/schema';
import { useStore } from '../store/store';
import { STYLES } from '../styles';
import type { StyleId } from '../store/types';
import { Crash } from './Crash';
import { DayTimeline } from './DayTimeline';

function Seg<T extends string>(props: { label: string; value: T; options: [T, string][]; onChange(v: T): void }) {
  return (
    <div className="sh-seg" role="group" aria-label={props.label}>
      <span className="sh-seg-label">{props.label}</span>
      {props.options.map(([value, label]) => (
        <button key={value} aria-pressed={props.value === value} onClick={() => props.onChange(value)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** The demo frame: the switches along the top and the simulated Google Calendar on the right. */
export function App() {
  const demo = useStore((s) => s.demo);
  const lunch = useStore((s) => s.settings.lunch.mode);
  const { setDemo, setSetting, resetDemo, resetFlow } = useStore.getState();
  const { Booking, Admin } = STYLES[demo.style];

  return (
    <div className="sh">
      <header className="sh-bar">
        <strong className="sh-title">Booking demo</strong>
        <Seg label="Look" value={demo.style} onChange={(style) => setDemo({ style })}
          options={(Object.keys(STYLES) as StyleId[]).map((id) => [id, STYLES[id].label])} />
        <Seg label="Screen" value={demo.view} onChange={(view) => setDemo({ view })}
          options={[['client', 'Customer'], ['admin', 'Admin']]} />
        {demo.view === 'admin' && (
          <Seg label="Settings depth" value={demo.depth} onChange={(depth) => setDemo({ depth })}
            options={DEPTHS.map((d) => [d, d[0].toUpperCase() + d.slice(1)])} />
        )}
        <Seg label="Lunch" value={lunch} onChange={(mode) => setSetting('lunch.mode', mode)}
          options={[['fixed', 'Fixed'], ['floating', 'Floating'], ['off', 'Off']]} />
        <span className="sh-spacer" />
        <button className="sh-btn" aria-pressed={demo.showCalendar} onClick={() => setDemo({ showCalendar: !demo.showCalendar })}>
          Calendar
        </button>
        <button className="sh-btn" onClick={() => { resetDemo(); resetFlow(); }}>Reset</button>
      </header>
      <div className="sh-body">
        <main className="sh-stage">
          <Crash key={`${demo.style}-${demo.view}`} onReset={() => { resetDemo(); resetFlow(); }}>
            {demo.view === 'client' ? <Booking /> : <Admin depth={demo.depth} />}
          </Crash>
        </main>
        {demo.showCalendar && <DayTimeline />}
      </div>
    </div>
  );
}
