// @ts-check
// What each staff role may see and change. The browser hides screens a role cannot use; these rules are what
// the server enforces, so a role cannot do more by calling the API directly.
import {keyOf} from '../src/lib/ops.js';

const ADMIN = 'Owner / Admin';
const FRONT = 'Front desk';
const DOCTOR = 'Doctor';
const NURSE = 'Nurse';
const BILLING = 'Billing & TPA desk';
const PHARMACY = 'Pharmacist';
const LAB = 'Lab technician';

/** Collections each role may change (besides the admin, who may change everything). */
const WRITE = {
  [FRONT]: ['patients', 'visits', 'appts', 'bills', 'adms', 'claims', 'drugs'],
  [DOCTOR]: ['patients', 'visits', 'labs', 'bills', 'adms', 'claims'],
  [NURSE]: ['adms'],
  [BILLING]: ['patients', 'bills', 'claims', 'adms', 'drugs', 'visits'],
  [PHARMACY]: ['drugs', 'bills', 'visits'],
  [LAB]: ['labs', 'bills'],
};

/** Roles that take money: they may add payments, deposits and refunds. */
const CASHIER = new Set([ADMIN, FRONT, BILLING, PHARMACY, LAB]);
/** Roles that work the insurance desk: they may change any part of a claim. */
const CLAIMS_DESK = new Set([ADMIN, BILLING]);
/** Payments each cashier role may take, by bill kind (front desk and billing take any). */
const CASH_KINDS = {[PHARMACY]: ['Pharmacy'], [LAB]: ['Lab']};

/** Which records of a collection a role receives. undefined = all of them; null = none. */
function visible(role) {
  switch (role) {
    case ADMIN:
    case BILLING:
      return {};
    case FRONT:
      return {};
    case DOCTOR:
      return {bills: null};
    case NURSE:
      return {bills: null, claims: null};
    case PHARMACY:
      return {bills: b => b.kind === 'Pharmacy', claims: null};
    case LAB:
      return {bills: b => b.kind === 'Lab', claims: null};
    default:
      return {bills: null, claims: null, patients: null};
  }
}

/** The state as `role` may see it. */
export function stateFor(state, role) {
  const rules = visible(role);
  const out = {...state};
  for (const [k, rule] of Object.entries(rules)) {
    if (!Array.isArray(state[k])) continue;
    out[k] = rule === null ? [] : state[k].filter(rule);
  }
  return out;
}

/** A change as `role` may see it: hidden records are left out. */
export function opsFor(ops, role) {
  const rules = visible(role);
  if (!ops?.c) return ops;
  const c = {...ops.c};
  for (const [k, rule] of Object.entries(rules)) {
    if (!c[k]) continue;
    if (rule === null) delete c[k];
    else c[k] = {...c[k], up: c[k].up?.filter(rule)};
  }
  return {...ops, c};
}

const err = msg => Object.assign(new Error(msg), {status: 403});
const paid = x => (x?.pays || []).reduce((t, p) => t + (Number(p.a) || 0), 0);
const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Throws a 403 when `user` may not make this change to `state`.
 * `createdBy(coll, key)` answers who created a record, so a user may delete (undo) their own new records.
 */
export function checkChange(state, ops, user, createdBy) {
  const role = user.role;
  if (role === ADMIN) return;
  const allowed = new Set(WRITE[role] || []);
  const byKey = k => new Map((state[k] || []).map(x => [keyOf(x), x]));
  const adms = byKey('adms');

  for (const [k, c] of Object.entries(ops.c || {})) {
    if (!allowed.has(k)) throw err(`Your role (${role}) cannot change ${k}`);
    const old = byKey(k);

    for (const id of c.del || []) {
      if (!old.has(id)) continue;
      if (createdBy(k, id) !== user.username) throw err('Only the owner/admin can delete records');
    }

    for (const item of c.up || []) {
      const prev = old.get(keyOf(item));

      if (k === 'bills') {
        const kinds = CASH_KINDS[role];
        if (kinds && !kinds.includes(item.kind)) throw err(`Your role (${role}) cannot change ${item.kind} bills`);
        const added = paid(item) - paid(prev);
        const changedPays = !sameJson(item.pays, prev?.pays);
        if (prev && !CASHIER.has(role)) {
          // Doctors may not edit an existing bill at all.
          throw err(`Your role (${role}) cannot change an existing bill`);
        }
        if (changedPays && !CASHIER.has(role) && prev) throw err(`Your role (${role}) cannot take payments`);
        if (!prev && added && !CASHIER.has(role)) {
          // A final IPD bill raised at discharge carries the deposits already taken; nothing else.
          const a = item.ref && adms.get(item.ref);
          const movedDeps = a ? paid({pays: a.deps}) : 0;
          const after = (ops.c.adms?.up || []).find(x => x.id === item.ref);
          if (!a || added !== movedDeps || !after || (after.deps || []).length) throw err(`Your role (${role}) cannot take payments`);
        }
      }

      if (k === 'adms' && prev) {
        // Deposits are money: only cashiers may add them.
        // Undoing your own discharge puts the deposits back from the final bill it deletes; that is allowed.
        const undoesOwnBill = (ops.c.bills?.del || []).some(id => createdBy('bills', id) === user.username && byKey('bills').get(id)?.ref === item.id);
        if (paid({pays: item.deps}) > paid({pays: prev.deps}) && !CASHIER.has(role) && !undoesOwnBill) throw err(`Your role (${role}) cannot take deposits`);
        if (role === NURSE) {
          const changed = Object.keys({...prev, ...item}).filter(f => !sameJson(prev[f], item[f]));
          const nurseFields = new Set(['notes', 'charges', 'bed', 'rate']);
          if (changed.some(f => !nurseFields.has(f))) throw err('Nurses may add notes and charges or move a patient, not discharge or change the admission');
        }
      }
      if (k === 'adms' && !prev && role === NURSE) throw err('Nurses cannot admit patients');

      if (k === 'claims' && prev && !CLAIMS_DESK.has(role)) {
        // Outside the insurance desk, discharge may mark documents ready and ask for discharge approval; nothing else.
        const changed = Object.keys({...prev, ...item}).filter(f => !sameJson(prev[f], item[f]));
        const ok = new Set(['docs', 'stage', 'disT', 'log']);
        const undoingOwnDischarge = prev.stage === 'Discharge approval' && (ops.c.bills?.del || []).some(id => createdBy('bills', id) === user.username);
        if (changed.some(f => !ok.has(f)) || (item.stage !== prev.stage && item.stage !== 'Discharge approval' && !undoingOwnDischarge)) {
          throw err('Only the billing & TPA desk can change a claim');
        }
      }
    }
  }
}
