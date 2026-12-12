export type PathKey = string | number;

export const pathKey = (path: PathKey[]) => path.join('.');

export function getAt(root: unknown, path: PathKey[]): any {
  let cur: any = root;
  for (const k of path) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[k as any];
  }
  return cur;
}

/** Immutable set; `undefined` deletes an object key. Arrays are copied, indices past the end extend the array. */
export function setAt<T>(root: T, path: PathKey[], value: unknown): T {
  if (path.length === 0) return value as T;
  const [head, ...rest] = path;
  const base: any = Array.isArray(root) ? [...(root as any[])] : { ...((root as any) ?? {}) };
  const next = rest.length ? setAt(base[head as any], rest, value) : value;
  if (next === undefined && !Array.isArray(base)) delete base[head as any];
  else base[head as any] = next;
  return base;
}
