import { ChevronRight, Clock } from 'lucide-react';
import { fmtDuration } from '../../engine/time';
import type { Service } from '../../store/types';

/** J's examples, one per line with a gem. `limit` shows the first few and marks the cut with "…". */
export function Examples({ examples, limit }: { examples: string[]; limit?: number }) {
  const list = examples.map((x) => x.trim()).filter(Boolean);
  if (list.length === 0) return null;
  const shown = limit ? list.slice(0, limit) : list;
  const cut = shown.length < list.length;
  return (
    <ul className="sd-examples">
      {shown.map((x, i) => (
        <li key={i}><span aria-hidden>💎 </span>{x}{cut && i === shown.length - 1 ? '…' : ''}</li>
      ))}
    </ul>
  );
}

export function Length({ minutes }: { minutes: number }) {
  return <span className="sd-badge"><Clock aria-hidden size={14} strokeWidth={2.25} />{fmtDuration(minutes)}</span>;
}

/**
 * One service as customers see it: name, description, the first two examples, the length.
 * With `onPick` the whole row is one tap target; without it (the admin preview) it is static.
 */
export function ServiceRow({ service, onPick }: { service: Service; onPick?(): void }) {
  return (
    <div className="sd-service">
      <div className="sd-service-top">
        {onPick
          ? <button type="button" className="sd-service-name" onClick={onPick}>{service.name || 'Untitled service'}</button>
          : <span className="sd-service-name">{service.name || 'Untitled service'}</span>}
        <ChevronRight aria-hidden className="sd-chev" size={20} strokeWidth={2.25} />
      </div>
      {service.description && <p className="sd-desc">{service.description}</p>}
      <Examples examples={service.examples} limit={2} />
      <Length minutes={service.durationMin} />
    </div>
  );
}
