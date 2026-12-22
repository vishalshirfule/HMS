// SQLite storage for the hospital records, the change log, users and sessions.
// Records live one row per item (collection, key); the server also keeps the whole state in memory
// so reads are instant. Every change is one transaction and one numbered row in `changes`.
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {seed} from '../src/data/seed.js';
import {applyOps, keyOf} from '../src/lib/ops.js';
import {checkChange} from './perms.js';

export const ADMIN = 'Owner / Admin';
export const ROLES = [ADMIN, 'Front desk', 'Doctor', 'Nurse', 'Billing & TPA desk', 'Pharmacist', 'Lab technician'];
/** Setup data only the owner/admin may change (rates, doctors, wards, packages, tests, hospital profile). */
export const MASTER = new Set(['hosp', 'doctors', 'wards', 'tariff', 'packages', 'tests']);
const COLLS = ['doctors', 'wards', 'tariff', 'packages', 'tests', 'drugs', 'patients', 'adms', 'claims', 'visits', 'labs', 'bills', 'consents', 'appts'];
const OBJS = ['hosp', 'seq', 'shared', 'day'];

export class HttpError extends Error {
  /** @param {number} status @param {string} message */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const pad = n => String(n).padStart(2, '0');
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function openDb(file) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS records (
      coll TEXT NOT NULL, key TEXT NOT NULL, ord INTEGER NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY (coll, key)
    );
    CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS changes (
      v INTEGER PRIMARY KEY, ts INTEGER NOT NULL, user_id INTEGER, username TEXT, name TEXT, role TEXT,
      message TEXT NOT NULL, ops TEXT, full INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL,
      pass TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER
    );
    -- doc: for a Doctor login, which doctor in the hospital's list this person is (their own OPD queue).
    CREATE TABLE IF NOT EXISTS created (
      coll TEXT NOT NULL, key TEXT NOT NULL, username TEXT, PRIMARY KEY (coll, key)
    );
    CREATE TABLE IF NOT EXISTS otps (
      phone TEXT PRIMARY KEY, code TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS patient_sessions (
      token TEXT PRIMARY KEY, phone TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created INTEGER NOT NULL, expires INTEGER NOT NULL
    );
  `);
  // Older databases: add the doctor link to user accounts.
  if (!db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'doc')) {
    db.exec('ALTER TABLE users ADD COLUMN doc TEXT');
    // The demo's shared "doctor" login is Dr. Meera Kulkarni (D1).
    db.prepare("UPDATE users SET doc = 'D1' WHERE username = 'doctor' AND name = 'Dr. Meera Kulkarni'").run();
  }
  return db;
}

/** Runs fn inside one transaction. */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const isRecord = x => x && typeof x === 'object' && !Array.isArray(x);
const isKey = k => typeof k === 'string' && k.length > 0 && k.length <= 64;

/** Checks a change's shape and that the user's role may make it. */
function validate(ops, isAdmin) {
  if (!isRecord(ops)) throw new HttpError(400, 'Malformed change');
  for (const [k, c] of Object.entries(ops.c || {})) {
    if (!COLLS.includes(k) || !isRecord(c)) throw new HttpError(400, `Unknown collection ${k}`);
    if (MASTER.has(k) && !isAdmin) throw new HttpError(403, 'Only the owner/admin can change setup data');
    if (c.up && !(Array.isArray(c.up) && c.up.every(x => isRecord(x) && isKey(keyOf(x))))) throw new HttpError(400, `Bad records in ${k}`);
    if (c.del && !(Array.isArray(c.del) && c.del.every(isKey))) throw new HttpError(400, `Bad deletes in ${k}`);
    if (c.order && !(Array.isArray(c.order) && c.order.every(isKey))) throw new HttpError(400, `Bad order in ${k}`);
  }
  for (const k of Object.keys(ops.o || {})) {
    if (!OBJS.includes(k)) throw new HttpError(400, `Unknown field ${k}`);
    if (MASTER.has(k) && !isAdmin) throw new HttpError(403, 'Only the owner/admin can change setup data');
  }
}

export class Hospital {
  constructor(db) {
    this.db = db;
    this.version = 0;
    this.state = null;
    const v = db.prepare('SELECT v FROM kv WHERE k = ?').get('version');
    if (v) this.load(Number(v.v));
    else this.reset(null, 'Hospital created with sample data');
  }

  load(version) {
    const state = {};
    for (const k of COLLS) state[k] = [];
    for (const r of this.db.prepare('SELECT coll, data FROM records ORDER BY coll, ord').iterate()) {
      (state[r.coll] ||= []).push(JSON.parse(r.data));
    }
    for (const r of this.db.prepare('SELECT k, v FROM kv').iterate()) if (OBJS.includes(r.k)) state[r.k] = JSON.parse(r.v);
    this.state = state;
    this.version = version;
  }

  /** Replaces all records with fresh sample data dated today. */
  reset(user, message) {
    const state = {...seed(), day: today()};
    const db = this.db;
    tx(db, () => {
      db.exec('DELETE FROM records');
      db.exec('DELETE FROM created');
      const ins = db.prepare('INSERT INTO records (coll, key, ord, data) VALUES (?, ?, ?, ?)');
      for (const k of COLLS) (state[k] || []).forEach((item, i) => ins.run(k, keyOf(item), i, JSON.stringify(item)));
      const kv = db.prepare('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)');
      for (const k of OBJS) kv.run(k, JSON.stringify(state[k]));
      this.version += 1;
      kv.run('version', String(this.version));
      this.logChange(user, message, null, true);
    });
    this.state = state;
    return this.version;
  }

  logChange(user, message, ops, full = false) {
    this.db
      .prepare('INSERT INTO changes (v, ts, user_id, username, name, role, message, ops, full) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(this.version, Date.now(), user?.id ?? null, user?.username ?? null, user?.name ?? 'System', user?.role ?? null, message, ops ? JSON.stringify(ops) : null, full ? 1 : 0);
  }

  /**
   * Applies one change made against `base`. Returns the new version.
   * `isServerBuilt`: the change was built by the server itself (the patient portal), which checks it on its own
   * route; staff role rules do not apply to it.
   */
  apply(base, ops, user, message, {isServerBuilt = false} = {}) {
    if (base !== this.version) throw new HttpError(409, 'Data changed since you loaded it');
    validate(ops, user.role === ADMIN);
    const db = this.db;
    const who = db.prepare('SELECT username FROM created WHERE coll = ? AND key = ?');
    if (!isServerBuilt) {
      try {
        checkChange(this.state, ops, user, (coll, key) => who.get(coll, key)?.username ?? null);
      } catch (e) {
        throw new HttpError(403, e.message);
      }
    }
    tx(db, () => {
      const upsert = db.prepare(
        'INSERT INTO records (coll, key, ord, data) VALUES (?, ?, ?, ?) ON CONFLICT (coll, key) DO UPDATE SET data = excluded.data',
      );
      const del = db.prepare('DELETE FROM records WHERE coll = ? AND key = ?');
      const maxOrd = db.prepare('SELECT COALESCE(MAX(ord), -1) AS m FROM records WHERE coll = ?');
      const setOrd = db.prepare('UPDATE records SET ord = ? WHERE coll = ? AND key = ?');
      for (const [k, c] of Object.entries(ops.c || {})) {
        for (const id of c.del || []) del.run(k, id);
        let next = Number(maxOrd.get(k).m) + 1;
        const had = new Set((this.state[k] || []).map(keyOf));
        const mark = db.prepare('INSERT OR IGNORE INTO created (coll, key, username) VALUES (?, ?, ?)');
        for (const item of c.up || []) {
          upsert.run(k, keyOf(item), next++, JSON.stringify(item));
          if (!had.has(keyOf(item))) mark.run(k, keyOf(item), user.username);
        }
        if (c.order) c.order.forEach((id, i) => setOrd.run(i, k, id));
      }
      const kv = db.prepare('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)');
      for (const [k, v] of Object.entries(ops.o || {})) kv.run(k, JSON.stringify(v));
      this.version += 1;
      kv.run('version', String(this.version));
      this.logChange(user, String(message || 'Change').slice(0, 300), ops);
    });
    this.state = applyOps(this.state, ops);
    return this.version;
  }

  /** Changes after version `since`, or null when the client should reload everything. */
  changesSince(since) {
    if (since >= this.version) return [];
    if (this.version - since > 200) return null;
    const rows = this.db.prepare('SELECT v, ops, full FROM changes WHERE v > ? ORDER BY v').all(since);
    if (rows.length !== this.version - since || rows.some(r => r.full)) return null;
    return rows.map(r => ({v: r.v, ops: JSON.parse(r.ops)}));
  }

  audit(limit = 200) {
    return this.db
      .prepare('SELECT v, ts, username, name, role, message FROM changes ORDER BY v DESC LIMIT ?')
      .all(Math.min(Math.max(1, limit), 1000));
  }
}
