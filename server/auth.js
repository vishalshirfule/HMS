// Users, password hashing (scrypt) and cookie sessions.
import crypto from 'node:crypto';
import {ADMIN, HttpError, ROLES, tx} from './db.js';

const SESSION_MS = Number(process.env.SESSION_HOURS || 12) * 3600_000;
export const COOKIE = 'hms_sid';

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, {N: 16384, r: 8, p: 1});
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(pw, stored) {
  const [kind, saltHex, hashHex] = String(stored).split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const got = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), expected.length, {N: 16384, r: 8, p: 1});
  return crypto.timingSafeEqual(expected, got);
}

/** A readable random password, e.g. "kite-4821-Brook". */
export function randomPassword() {
  const words = ['kite', 'river', 'maple', 'cloud', 'tiger', 'lotus', 'amber', 'brook', 'cedar', 'delta', 'ember', 'fern', 'grove', 'harbor', 'indigo', 'jade'];
  const w = () => words[crypto.randomInt(words.length)];
  const cap = s => s[0].toUpperCase() + s.slice(1);
  return `${w()}-${crypto.randomInt(1000, 10000)}-${cap(w())}-${crypto.randomInt(10, 100)}`;
}

const sha = t => crypto.createHash('sha256').update(t).digest('hex');
export const publicUser = u => ({id: u.id, username: u.username, name: u.name, role: u.role, doc: u.doc ?? null, active: !!u.active, lastLogin: u.last_login ?? null, created: u.created});
const cleanDoc = d => (typeof d === 'string' && /^[A-Za-z0-9_-]{1,20}$/.test(d) ? d : null);

export function checkNewPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new HttpError(400, 'Password must be 8 to 200 characters');
}

function checkUserFields({username, name, role}) {
  if (username !== undefined && !/^[a-z0-9._-]{3,32}$/.test(username)) throw new HttpError(400, 'Username: 3 to 32 lowercase letters, digits, dot, dash or underscore');
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.length > 80)) throw new HttpError(400, 'Name is required (up to 80 characters)');
  if (role !== undefined && !ROLES.includes(role)) throw new HttpError(400, 'Unknown role');
}

export class Auth {
  constructor(db) {
    this.db = db;
    this.failures = new Map(); // ip|username -> {n, until}
  }

  /** On a new database, creates the admin and one demo login per role and returns their passwords. */
  seedUsers() {
    const n = this.db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
    if (Number(n) > 0) return null;
    const adminPw = process.env.ADMIN_PASSWORD || randomPassword();
    const staffPw = process.env.STAFF_PASSWORD || randomPassword();
    const people = [
      ['admin', 'Hospital Owner', ADMIN, adminPw],
      ['frontdesk', 'Priya Deshmukh', 'Front desk', staffPw],
      ['doctor', 'Dr. Meera Kulkarni', 'Doctor', staffPw],
      ['nurse', 'Sister Anita Pawar', 'Nurse', staffPw],
      ['billing', 'Rohit Jadhav', 'Billing & TPA desk', staffPw],
      ['pharmacy', 'Sameer Shaikh', 'Pharmacist', staffPw],
      ['lab', 'Kavita More', 'Lab technician', staffPw],
    ];
    const ins = this.db.prepare('INSERT INTO users (username, name, role, pass, active, created, doc) VALUES (?, ?, ?, ?, 1, ?, ?)');
    // The demo doctor login is Dr. Meera Kulkarni, doctor D1 in the sample hospital.
    tx(this.db, () => people.forEach(([u, nm, r, pw]) => ins.run(u, nm, r, hashPassword(pw), Date.now(), u === 'doctor' ? 'D1' : null)));
    return {adminPw, staffPw, adminFromEnv: !!process.env.ADMIN_PASSWORD, staffFromEnv: !!process.env.STAFF_PASSWORD, people: people.map(p => [p[0], p[2]])};
  }

  login(username, password, ip) {
    const k = `${ip}|${username}`;
    const f = this.failures.get(k);
    if (f && f.n >= 5 && f.until > Date.now()) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');
    const u = this.db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').toLowerCase().trim());
    const ok = u && u.active && typeof password === 'string' && verifyPassword(password, u.pass);
    if (!ok) {
      const cur = f && f.until > Date.now() ? f : {n: 0, until: 0};
      this.failures.set(k, {n: cur.n + 1, until: Date.now() + 15 * 60_000});
      throw new HttpError(401, 'Wrong username or password');
    }
    this.failures.delete(k);
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    this.db.prepare('INSERT INTO sessions (token, user_id, created, expires) VALUES (?, ?, ?, ?)').run(sha(token), u.id, now, now + SESSION_MS);
    this.db.prepare('UPDATE users SET last_login = ? WHERE id = ?').run(now, u.id);
    this.db.prepare('DELETE FROM sessions WHERE expires < ?').run(now);
    return {token, user: publicUser(u)};
  }

  /** The signed-in user for a session token, or null. Extends sessions in use. */
  userFor(token) {
    if (!token) return null;
    const s = this.db.prepare('SELECT * FROM sessions WHERE token = ?').get(sha(token));
    if (!s || s.expires < Date.now()) return null;
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(s.user_id);
    if (!u || !u.active) return null;
    if (s.expires - Date.now() < SESSION_MS / 2) this.db.prepare('UPDATE sessions SET expires = ? WHERE token = ?').run(Date.now() + SESSION_MS, s.token);
    return publicUser(u);
  }

  logout(token) {
    if (token) this.db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token));
  }

  list() {
    return this.db.prepare('SELECT * FROM users ORDER BY id').all().map(publicUser);
  }

  create({username, name, role, password, doc}) {
    checkUserFields({username, name, role});
    if (!username || !name || !role) throw new HttpError(400, 'Username, name and role are required');
    checkNewPassword(password);
    if (this.db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new HttpError(409, 'That username is taken');
    const r = this.db
      .prepare('INSERT INTO users (username, name, role, pass, active, created, doc) VALUES (?, ?, ?, ?, 1, ?, ?)')
      .run(username, name.trim(), role, hashPassword(password), Date.now(), role === 'Doctor' ? cleanDoc(doc) : null);
    return publicUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(r.lastInsertRowid));
  }

  /** Admin edit of another user: name, role, active, password. */
  edit(actor, id, {name, role, active, password, doc}) {
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!u) throw new HttpError(404, 'No such user');
    checkUserFields({name, role});
    if (password !== undefined && password !== '') checkNewPassword(password);
    const losesAdmin = u.role === ADMIN && ((role !== undefined && role !== ADMIN) || active === false);
    if (losesAdmin) {
      if (u.id === actor.id) throw new HttpError(400, 'You cannot remove your own admin access');
      const admins = this.db.prepare('SELECT COUNT(*) AS n FROM users WHERE role = ? AND active = 1').get(ADMIN).n;
      if (Number(admins) <= 1) throw new HttpError(400, 'At least one active admin is needed');
    }
    tx(this.db, () => {
      if (name !== undefined) this.db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), id);
      if (role !== undefined) this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
      if (active !== undefined) this.db.prepare('UPDATE users SET active = ? WHERE id = ?').run(active ? 1 : 0, id);
      if (doc !== undefined || role !== undefined) {
        const r = role ?? u.role;
        this.db.prepare('UPDATE users SET doc = ? WHERE id = ?').run(r === 'Doctor' ? cleanDoc(doc === undefined ? u.doc : doc) : null, id);
      }
      if (password) this.db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(password), id);
      // A changed role, deactivation or new password signs the user out everywhere.
      if ((role !== undefined && role !== u.role) || active === false || password) this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    });
    return publicUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(id));
  }

  changeOwnPassword(user, current, next, keepToken) {
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    if (!u || typeof current !== 'string' || !verifyPassword(current, u.pass)) throw new HttpError(400, 'Current password is wrong');
    checkNewPassword(next);
    tx(this.db, () => {
      this.db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(next), u.id);
      // Other devices are signed out; this one stays signed in.
      this.db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(u.id, sha(keepToken || ''));
    });
  }

  setPassword(username, password) {
    checkNewPassword(password);
    const u = this.db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!u) throw new HttpError(404, `No user named ${username}`);
    tx(this.db, () => {
      this.db.prepare('UPDATE users SET pass = ?, active = 1 WHERE id = ?').run(hashPassword(password), u.id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    });
  }
}
