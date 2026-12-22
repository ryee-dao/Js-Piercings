import { Clock } from 'lucide-react';
import { fmtDuration } from '../../engine/time';
import type { Service } from '../../store/types';

/** The small outlined pill with a clock and the length, as on his current page. */
export function LengthBadge({ minutes }: { minutes: number }) {
  return (
    <span className="pn-badge">
      <Clock size={13} strokeWidth={2} aria-hidden="true" />
      {fmtDuration(minutes)}
    </span>
  );
}

/** Each example on its own line, led by a gem. `limit` cuts the list and ends the last line with "…". */
export function Examples({ examples, limit }: { examples: string[]; limit?: number }) {
  if (examples.length === 0) return null;
  const cut = limit != null && examples.length > limit;
  const shown = cut ? examples.slice(0, limit) : examples;
  return (
    <span className="pn-gems">
      {shown.map((x, i) => (
        <span key={i} className="pn-gem">
          <span aria-hidden="true">💎 </span>
          {x}
          {cut && i === shown.length - 1 && '…'}
        </span>
      ))}
    </span>
  );
}

/**
 * One service as customers see it in the list: name, description, the first two examples and
 * the length. With `onPick` the whole row is the button; without it (the admin preview) it is
 * the same row, inert.
 */
export function ServiceRow({ service, onPick }: { service: Service; onPick?(): void }) {
  const body = (
    <>
      <span className="pn-row-name">{service.name.trim() || 'Untitled service'}</span>
      {service.description.trim() && <span className="pn-row-desc">{service.description}</span>}
      <Examples examples={service.examples} limit={2} />
      <LengthBadge minutes={service.durationMin} />
    </>
  );
  return onPick
    ? <button type="button" className="pn-srow" onClick={onPick}>{body}</button>
    : <div className="pn-srow">{body}</div>;
}
