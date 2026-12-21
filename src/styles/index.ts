import type { ComponentType } from 'react';
import type { Depth, StyleId } from '../store/types';
import * as panel from './panel';
import * as steps from './steps';
import * as board from './board';

export interface StyleModule {
  Booking: ComponentType;
  Admin: ComponentType<{ depth: Depth }>;
}

export const STYLES: Record<StyleId, StyleModule & { label: string }> = {
  panel: { ...panel, label: '1 · Panel' },
  steps: { ...steps, label: '2 · Steps' },
  board: { ...board, label: '3 · Board' },
};
