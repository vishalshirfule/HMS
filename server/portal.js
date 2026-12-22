// Patient portal API (/api/portal/*): mobile + OTP sign-in, a patient's own records, appointment booking,
// self-registration and (simulated) bill payment. Patient sessions are separate from staff sessions,
// and every call is limited to the patients registered on the verified mobile number.
import crypto from 'node:crypto';
import {HttpError, today} from './db.js';
import {availabilityFor, BOOKING_DAYS, hoursOf, phone10, slotsFor} from '../src/lib/slots.js';

const COOKIE = 'hms_pt';
const SESSION_MS = 2 * 3600_000;
const OTP_MS = 5 * 60_000;
/** demo: the OTP is returned to the browser and shown on screen (no SMS). log: printed in the server log only. */
const OTP_MODE = process.env.OTP_MODE === 'log' ? 'log' : 'demo';
const MAX_PROFILES = 6;

const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const round = n => Math.round(n);
const billGross = b => b.items.reduce((s, x) => s + x.q * x.r * (1 + x.g / 100), 0) - (b.disc || 0);
const billPaid = b => b.pays.reduce((s, p) => s + p.a, 0);
const billDue = b => Math.max(0, round(billGross(b) - (b.cover || 0) - billPaid(b)));
const addDays = (ymd, n) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const x = new Date(y, m - 1, d + n);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const fmtPhone = p => `+91 ${p.slice(0, 5)} ${p.slice(5)}`;

export function createPortal({db, hospital, broadcast, send, readJson, clientIp, cookieHeader}) {
  const ipHits = new Map(); // ip -> {n, until}

  const profilesFor = phone => hospital.state.patients.filter(p => phone10(p.phone) === phone).map(p => ({id: p.id, name: p.name, age: p.age, sex: p.sex}));
  const doctors = () => hospital.state.doctors.map(d => ({id: d.id, name: d.name, dept: d.dept, fee: d.fee, room: d.room, hours: hoursOf(d, hospital.state.doctors)}));
  /** Doctors with their next free slot and today's free count, for the public booking page. */
  const doctorsWithAvailability = () =>
    doctors().map(d => {
      const a = availabilityFor(d.hours, hospital.state.appts || [], d.id);
      return {...d, next: a.next, freeToday: a.days[0].free, isOpdToday: a.days[0].isOpd};
    });
  const readHits = new Map(); // ip -> {n, until}: public availability reads
  const branding = () => {
    const h = hospital.state.hosp || {};
    return {name: h.name, tag: h.tag, addr: h.addr, phone: h.phone, hfr: h.hfr};
  };
  const meFor = phone => ({phone: fmtPhone(phone), profiles: profilesFor(phone), doctors: doctors(), hosp: branding()});

  function sessionPhone(req) {
    const token = cookieHeader(req, COOKIE);
    if (!token) return null;
    const s = db.prepare('SELECT * FROM patient_sessions WHERE token = ?').get(sha(token));
    if (!s || s.expires < Date.now()) return null;
    if (s.expires - Date.now() < SESSION_MS / 2) db.prepare('UPDATE patient_sessions SET expires = ? WHERE token = ?').run(Date.now() + SESSION_MS, s.token);
    return s.phone;
  }

  /** The patient `pid`, which must be registered on the signed-in mobile. */
  function ownPatient(phone, pid) {
    const p = hospital.state.patients.find(x => x.id === pid);
    if (!p || phone10(p.phone) !== phone) throw new HttpError(404, 'No such patient on this mobile number');
    return p;
  }

  /** Saves a change made by the portal as one logged, numbered change, and tells staff screens. */
  function save(p, message, ops) {
    const actor = {id: null, username: 'portal', name: p ? `${p.name} (patient portal)` : 'Patient portal', role: 'Patient'};
    // Each portal route checks the patient and the change itself, so staff role rules are skipped here.
    const v = hospital.apply(hospital.version, ops, actor, message, {isServerBuilt: true});
    broadcast({v, by: actor.name, role: 'Patient', message});
  }

  function nextSeq(key, fallback) {
    const seq = hospital.state.seq;
    const n = Number.isFinite(seq[key]) ? seq[key] : fallback;
    return {n, seq: {...seq, [key]: n + 1}};
  }

  function limitIp(req, max) {
    const ip = clientIp(req);
    const now = Date.now();
    const h = ipHits.get(ip);
    const cur = h && h.until > now ? h : {n: 0, until: now + 3600_000};
    if (cur.n >= max) throw new HttpError(429, 'Too many requests from this network. Try again later.');
    ipHits.set(ip, {n: cur.n + 1, until: cur.until});
  }

  function limitReads(req) {
    const ip = clientIp(req);
    const now = Date.now();
    const h = readHits.get(ip);
    const cur = h && h.until > now ? h : {n: 0, until: now + 600_000};
    if (cur.n >= 600) throw new HttpError(429, 'Too many requests from this network. Try again in a few minutes.');
    readHits.set(ip, {n: cur.n + 1, until: cur.until});
  }

  return async function portalApi(req, res, url) {
    const route = `${req.method} ${url.pathname.replace(/^\/api\/portal/, '')}`;

    // Public: anyone can see doctors and free times before signing in. Only times are shown, never who booked.
    if (route === 'GET /doctors') {
      limitReads(req);
      return send(res, 200, {doctors: doctorsWithAvailability(), hosp: branding(), bookingDays: BOOKING_DAYS});
    }
    // Demo mode only: a sample patient with visits, reports and bills, offered on the sign-in screen.
    if (route === 'GET /demo') {
      if (OTP_MODE !== 'demo') return send(res, 200, {phone: ''});
      const S = hospital.state;
      const admitted = new Set(S.adms.filter(a => a.status === 'Admitted').map(a => a.pid));
      const score = p => S.visits.filter(v => v.pid === p.id && v.dx).length + S.labs.filter(o => o.pid === p.id && o.status === 'Verified').length;
      const best = S.patients.filter(p => p.phone && !admitted.has(p.id)).sort((x, y) => score(y) - score(x))[0];
      return send(res, 200, {phone: best ? phone10(best.phone) : ''});
    }
    if (route === 'GET /availability') {
      limitReads(req);
      const doc = hospital.state.doctors.find(d => d.id === url.searchParams.get('doc'));
      if (!doc) throw new HttpError(400, 'Choose a doctor');
      return send(res, 200, availabilityFor(hoursOf(doc, hospital.state.doctors), hospital.state.appts || [], doc.id));
    }
    if (route === 'GET /slots') {
      limitReads(req);
      const doc = hospital.state.doctors.find(d => d.id === url.searchParams.get('doc'));
      const date = String(url.searchParams.get('date') || '');
      if (!doc || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Choose a doctor and a date');
      return send(res, 200, {slots: slotsFor(hoursOf(doc, hospital.state.doctors), date, hospital.state.appts || [], doc.id)});
    }

    if (route === 'POST /otp') {
      limitIp(req, 30);
      const {phone: raw} = await readJson(req);
      const phone = phone10(raw);
      if (!/^[1-9]\d{9}$/.test(phone)) throw new HttpError(400, 'Enter a valid 10-digit Indian mobile number');
      const prev = db.prepare('SELECT * FROM otps WHERE phone = ?').get(phone);
      if (prev && Date.now() - prev.sent < 30_000) throw new HttpError(429, 'Please wait 30 seconds before asking for another OTP');
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      db.prepare('INSERT OR REPLACE INTO otps (phone, code, expires, attempts, sent) VALUES (?, ?, ?, 0, ?)').run(phone, sha(phone + code), Date.now() + OTP_MS, Date.now());
      if (OTP_MODE === 'log') console.log(`[portal] OTP for ${fmtPhone(phone)}: ${code}`);
      return send(res, 200, {ok: true, expiresIn: OTP_MS / 1000, ...(OTP_MODE === 'demo' ? {demoOtp: code} : {})});
    }

    if (route === 'POST /verify') {
      limitIp(req, 60);
      const {phone: raw, otp} = await readJson(req);
      const phone = phone10(raw);
      const row = phone && db.prepare('SELECT * FROM otps WHERE phone = ?').get(phone);
      if (!row || row.expires < Date.now()) throw new HttpError(400, 'The OTP has expired. Ask for a new one.');
      if (row.attempts >= 5) throw new HttpError(429, 'Too many wrong attempts. Ask for a new OTP.');
      if (sha(phone + String(otp || '').trim()) !== row.code) {
        db.prepare('UPDATE otps SET attempts = attempts + 1 WHERE phone = ?').run(phone);
        throw new HttpError(400, 'That OTP is not correct');
      }
      db.prepare('DELETE FROM otps WHERE phone = ?').run(phone);
      const token = crypto.randomBytes(32).toString('base64url');
      db.prepare('INSERT INTO patient_sessions (token, phone, created, expires) VALUES (?, ?, ?, ?)').run(sha(token), phone, Date.now(), Date.now() + SESSION_MS);
      db.prepare('DELETE FROM patient_sessions WHERE expires < ?').run(Date.now());
      const secure = req.headers['x-forwarded-proto'] === 'https' || process.env.COOKIE_SECURE === 'true';
      return send(res, 200, meFor(phone), {'Set-Cookie': `${COOKIE}=${token}; Path=/api/portal; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`});
    }

    if (route === 'POST /logout') {
      const token = cookieHeader(req, COOKIE);
      if (token) db.prepare('DELETE FROM patient_sessions WHERE token = ?').run(sha(token));
      return send(res, 200, {ok: true}, {'Set-Cookie': `${COOKIE}=; Path=/api/portal; HttpOnly; SameSite=Lax; Max-Age=0`});
    }

    const phone = sessionPhone(req);
    if (!phone) throw new HttpError(401, 'Please sign in with your mobile number');

    if (route === 'GET /me') return send(res, 200, meFor(phone));

    if (route === 'POST /register') {
      const {name, age, sex, area, abha} = await readJson(req);
      const nm = String(name || '').trim().replace(/\s+/g, ' ');
      const ag = Number(age);
      if (nm.length < 2 || nm.length > 80) throw new HttpError(400, 'Enter the full name');
      if (!Number.isInteger(ag) || ag < 0 || ag > 120) throw new HttpError(400, 'Enter an age between 0 and 120');
      if (sex !== 'M' && sex !== 'F') throw new HttpError(400, 'Choose the sex');
      if (profilesFor(phone).length >= MAX_PROFILES) throw new HttpError(400, `Up to ${MAX_PROFILES} patients can be registered on one mobile number`);
      const ab = String(abha || '').trim();
      if (ab && !/^(\d{2}-?\d{4}-?\d{4}-?\d{4}|[a-z0-9._]{4,32}@[a-z]+)$/i.test(ab)) throw new HttpError(400, 'ABHA should be the 14-digit number or an address like name@abdm');
      const {n, seq} = nextSeq('uh', 240001);
      const patient = {
        id: `UH${n}`, name: nm, sex, age: ag, phone: fmtPhone(phone), area: String(area || '').trim().slice(0, 60), payer: 'Cash', reg: today(),
        ...(ab ? (ab.includes('@') ? {abhaAddr: ab} : {abha: ab}) : {}),
      };
      save(patient, `Registered ${patient.name} (${patient.id}) through the patient portal`, {c: {patients: {up: [patient]}}, o: {seq}});
      return send(res, 201, {patient, profiles: profilesFor(phone)});
    }

    const pm = url.pathname.match(/^\/api\/portal\/patient\/([A-Za-z0-9-]+)$/);
    if (pm && req.method === 'GET') {
      const p = ownPatient(phone, pm[1]);
      const S = hospital.state;
      const byNewest = (a, b) => (b.t || 0) - (a.t || 0);
      const labs = S.labs.filter(o => o.pid === p.id).sort(byNewest).map(o => (o.status === 'Verified' ? o : {...o, res: undefined}));
      const codes = new Set(labs.map(o => o.test));
      const visits = S.visits.filter(v => v.pid === p.id).sort(byNewest);
      const drugIds = new Set(visits.flatMap(v => (v.rx || []).map(r => r.drug)));
      return send(res, 200, {
        patient: p,
        visits,
        drugs: S.drugs.filter(d => drugIds.has(d.id)).map(d => ({id: d.id, name: d.name, form: d.form})),
        labs,
        tests: S.tests.filter(t => codes.has(t.code)),
        bills: S.bills.filter(b => b.pid === p.id).sort(byNewest),
        appts: (S.appts || []).filter(a => a.pid === p.id).sort((a, b) => (b.date + b.slot).localeCompare(a.date + a.slot)),
        adms: S.adms.filter(a => a.pid === p.id).map(a => ({id: a.id, bed: a.bed, doc: a.doc, dx: a.dx, adm: a.adm, dis: a.dis, status: a.status})),
      });
    }

    if (route === 'POST /appointments') {
      const {pid, doc: docId, date, slot, complaint} = await readJson(req);
      const p = ownPatient(phone, pid);
      const doc = hospital.state.doctors.find(d => d.id === docId);
      if (!doc) throw new HttpError(400, 'Choose a doctor');
      const t0 = today();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date)) || date < t0 || date > addDays(t0, BOOKING_DAYS - 1)) throw new HttpError(400, `Choose a date within the next ${BOOKING_DAYS} days`);
      const reason = String(complaint || '').trim();
      if (reason.length < 2 || reason.length > 200) throw new HttpError(400, 'Tell us briefly why you are visiting');
      const appts = hospital.state.appts || [];
      if (appts.some(a => a.pid === p.id && a.doc === doc.id && a.date === date && a.status === 'Booked')) throw new HttpError(400, `${p.name} already has a booking with this doctor on that day`);
      const free = slotsFor(hoursOf(doc, hospital.state.doctors), date, appts, doc.id).find(s => s.slot === slot);
      if (!free) throw new HttpError(400, 'Choose a time from the list');
      if (!free.free) throw new HttpError(409, 'That slot was just taken. Please pick another.');
      const {n, seq} = nextSeq('ap', 5001);
      const appt = {id: `A${n}`, pid: p.id, doc: doc.id, date, slot, complaint: reason, status: 'Booked', t: Date.now(), src: 'Portal'};
      save(p, `Appointment ${appt.id} booked online: ${p.name} with ${doc.name} on ${date} at ${slot}`, {c: {appts: {up: [appt]}}, o: {seq}});
      return send(res, 201, {appt});
    }

    const cm = url.pathname.match(/^\/api\/portal\/appointments\/([A-Za-z0-9-]+)\/cancel$/);
    if (cm && req.method === 'POST') {
      const {pid} = await readJson(req);
      const p = ownPatient(phone, pid);
      const a = (hospital.state.appts || []).find(x => x.id === cm[1] && x.pid === p.id);
      if (!a) throw new HttpError(404, 'No such appointment');
      if (a.status !== 'Booked') throw new HttpError(400, `This appointment is already ${a.status.toLowerCase()}`);
      const appt = {...a, status: 'Cancelled'};
      save(p, `Appointment ${a.id} cancelled online by ${p.name}`, {c: {appts: {up: [appt]}}});
      return send(res, 200, {appt});
    }

    if (route === 'POST /pay') {
      const {pid, bill: billId} = await readJson(req);
      const p = ownPatient(phone, pid);
      const b = hospital.state.bills.find(x => x.id === billId && x.pid === p.id);
      if (!b) throw new HttpError(404, 'No such bill');
      const due = billDue(b);
      if (due <= 0) throw new HttpError(400, 'Nothing is due on this bill');
      const bill = {...b, pays: [...b.pays, {a: due, m: 'UPI', t: Date.now(), day: today()}]};
      save(p, `Bill ${b.id}: ₹${due.toLocaleString('en-IN')} paid online by ${p.name} (UPI, simulated)`, {c: {bills: {up: [bill]}}});
      return send(res, 200, {bill});
    }

    throw new HttpError(404, 'Not found');
  };
}
