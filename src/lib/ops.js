// @ts-check
// Item-level changes between two hospital states.
// The browser sends diff(before, after) to the server; the server and other browsers applyOps() it.
// Every collection in the state is an array of records keyed by `id` (or `code` for tariff, packages, tests).

/**
 * @typedef {{up?: Record<string, unknown>[], del?: string[], order?: string[]}} CollOps
 * @typedef {{c?: Record<string, CollOps>, o?: Record<string, unknown>}} Ops
 */

/** @param {any} item */
export const keyOf = item => String(item && 'id' in item ? item.id : item?.code);

/**
 * What changed from `prev` to `next`, or null when nothing did.
 * @param {Record<string, any>} prev
 * @param {Record<string, any>} next
 * @returns {Ops | null}
 */
export function diff(prev, next) {
  /** @type {Required<Ops>} */
  const ops = {c: {}, o: {}};
  for (const k of Object.keys(next)) {
    const a = prev[k];
    const b = next[k];
    if (Array.isArray(a) && Array.isArray(b)) {
      const before = new Map(a.map(x => [keyOf(x), JSON.stringify(x)]));
      const keep = new Set(b.map(keyOf));
      const up = b.filter(x => before.get(keyOf(x)) !== JSON.stringify(x));
      const del = a.map(keyOf).filter(id => !keep.has(id));
      // Order the receiver would get without an explicit order: survivors in place, new items appended.
      const expected = [...a.map(keyOf).filter(id => keep.has(id)), ...b.map(keyOf).filter(id => !before.has(id))];
      const actual = b.map(keyOf);
      /** @type {CollOps} */
      const c = {};
      if (up.length) c.up = up;
      if (del.length) c.del = del;
      if (expected.join('\u0000') !== actual.join('\u0000')) c.order = actual;
      if (c.up || c.del || c.order) ops.c[k] = c;
    } else if (JSON.stringify(a) !== JSON.stringify(b)) {
      ops.o[k] = b;
    }
  }
  return Object.keys(ops.c).length || Object.keys(ops.o).length ? ops : null;
}

/**
 * A new state with `ops` applied. Untouched collections keep their identity.
 * @template {Record<string, any>} T
 * @param {T} state
 * @param {Ops} ops
 * @returns {T}
 */
export function applyOps(state, ops) {
  /** @type {Record<string, any>} */
  const s = {...state};
  for (const [k, c] of Object.entries(ops.c || {})) {
    let arr = Array.isArray(s[k]) ? [...s[k]] : [];
    if (c.del?.length) {
      const gone = new Set(c.del);
      arr = arr.filter(x => !gone.has(keyOf(x)));
    }
    if (c.up?.length) {
      const at = new Map(arr.map((x, i) => [keyOf(x), i]));
      for (const item of c.up) {
        const i = at.get(keyOf(item));
        if (i === undefined) {
          at.set(keyOf(item), arr.length);
          arr.push(item);
        } else arr[i] = item;
      }
    }
    if (c.order) {
      const pos = new Map(c.order.map((id, i) => [id, i]));
      const last = c.order.length;
      arr.sort((x, y) => (pos.get(keyOf(x)) ?? last) - (pos.get(keyOf(y)) ?? last));
    }
    s[k] = arr;
  }
  for (const [k, v] of Object.entries(ops.o || {})) s[k] = v;
  return /** @type {T} */ (s);
}
