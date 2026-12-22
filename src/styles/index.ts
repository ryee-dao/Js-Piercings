import type { ComponentType } from 'react';
import type { Depth, StyleId } from '../store/types';
import * as panel from './panel';
import * as onecard from './onecard';
import * as studio from './studio';

export interface StyleModule {
  Booking: ComponentType;
  Admin: ComponentType<{ depth: Depth }>;
}

/** Three takes on the same layout: one card holding the service, a month calendar and the times. */
export const STYLES: Record<StyleId, StyleModule & { label: string }> = {
  panel: { ...panel, label: '1 · Plain' },
  onecard: { ...onecard, label: '2 · One card' },
  studio: { ...studio, label: '3 · Studio' },
};
