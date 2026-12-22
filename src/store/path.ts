/** Returns a copy of `obj` with the value at a dotted path replaced. Arrays stay arrays. */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const [head, ...rest] = path.split('.');
  const child = (obj as Record<string, unknown>)[head];
  const next = rest.length ? setPath(child, rest.join('.'), value) : value;
  if (Array.isArray(obj)) {
    const copy = [...obj];
    copy[Number(head)] = next;
    return copy as T;
  }
  return { ...obj, [head]: next };
}

export const getPath = (obj: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], obj);
