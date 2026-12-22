import { useId } from 'react';
import { Clock } from 'lucide-react';
import { fmtDuration } from '../../engine/time';
import type { Service } from '../../store/types';

/**
 * One service as customers see it, top to bottom: name, description, examples (one per
 * line, each with a 💎) and the length as a small outlined badge. A closed row shows only
 * the name and the length. Shared by the booking page and the admin preview.
 */
export function ServiceRow({ service, open, onPick }: { service: Service; open: boolean; onPick?(): void }) {
  const lenId = useId();
  const name = <span className="oc-service-name">{service.name.trim() || 'Untitled service'}</span>;
  return (
    <div className={`oc-service${open ? ' is-on' : ''}`}>
      {onPick
        ? <button type="button" className="oc-service-btn" aria-pressed={open} aria-describedby={lenId} onClick={onPick}>{name}</button>
        : <div className="oc-service-btn">{name}</div>}
      <div className="oc-service-more">
        <div>
          {service.description && <p className="oc-desc">{service.description}</p>}
          {service.examples.length > 0 && (
            <ul className="oc-examples" aria-label="For example">
              {service.examples.map((x, i) => <li key={`${i}-${x}`}><span aria-hidden="true">💎</span>{x}</li>)}
            </ul>
          )}
        </div>
      </div>
      <span className="oc-badge" id={lenId}>
        <Clock size={12} strokeWidth={2} aria-hidden="true" />
        <span>{fmtDuration(service.durationMin)}</span>
      </span>
    </div>
  );
}
