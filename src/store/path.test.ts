import { expect, it } from 'vitest';
import { getPath, setPath } from './path';
import { seedSettings } from './seed';

it('keeps the week of opening hours an array when one day is edited', () => {
  const before = seedSettings();
  const after = setPath(before, 'hours.3.open', 660);
  expect(Array.isArray(after.hours)).toBe(true);
  expect(after.hours).toHaveLength(7);
  expect(after.hours[3].open).toBe(660);
  expect(after.hours[2]).toBe(before.hours[2]);
  expect(before.hours[3].open).toBe(600); // the original is untouched
});

it('sets and reads a plain nested value', () => {
  const after = setPath(seedSettings(), 'lunch.mode', 'floating');
  expect(getPath(after, 'lunch.mode')).toBe('floating');
});

it('the store keeps hours an array after the admin edits a day (the Hours screen crash)', async () => {
  const { useStore } = await import('./store');
  useStore.getState().setSetting('hours.3.closed', true);
  useStore.getState().setSetting('hours.0.open', 660);
  const { hours } = useStore.getState().settings;
  expect(Array.isArray(hours)).toBe(true);
  expect(hours.find((h) => !h.closed)?.open).toBe(660);
  expect(hours[3].closed).toBe(true);
});
