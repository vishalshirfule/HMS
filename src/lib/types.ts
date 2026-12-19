// Shapes of the demo hospital's records. Dates are local 'YYYY-MM-DD' strings; times are epoch ms.

export type Payer = 'Cash' | 'PM-JAY' | 'Insurance';
export type PayMode = 'Cash' | 'UPI' | 'Card' | 'Insurance';

export type Hospital = {name: string; tag: string; addr: string; hfr: string; gstin: string; phone: string; reg: string}
/** OPD hours: days 0 = Sunday … 6 = Saturday; times 'HH:MM'; slot length in minutes. */
export type OpdHours = {days: number[]; from: string; to: string; slot: number}
export type Doctor = {id: string; name: string; dept: string; fee: number; room: string; opd?: OpdHours}
export type Ward = {id: string; name: string; rate: number; n: number; icu?: boolean}
export type TariffItem = {code: string; name: string; rate: number; gst: number}
export type Package = {code: string; name: string; rate: number; days: number}
/** p: [parameter, unit, low, high] */
export type LabTest = {code: string; name: string; price: number; p: [string, string, number, number][]}
export type Drug = {id: string; name: string; form: string; hsn: string; gst: number; mrp: number; stock: number; reorder: number; batch: string; exp: string}

export type Patient = {
  id: string; name: string; sex: 'M' | 'F'; age: number; phone: string; area: string; payer: Payer; reg: string;
  ins?: string; tpa?: string; policy?: string; pmjay?: string; abha?: string; abhaAddr?: string;
}

/** A payment; a refund is a negative amount with refund: true. */
export type Payment = {a: number; m: PayMode; t: number; day: string; refund?: boolean}
export type Charge = {day: string; code: string; d: string; q: number; r: number}
export type Note = {t: number; by: string; txt: string}

export type Admission = {
  id: string; pid: string; bed: string; doc: string; dx: string; adm: string; admT: number; dis?: string;
  status: 'Admitted' | 'Discharged'; payer: Payer; notes: Note[]; charges: Charge[]; deps: Payment[];
  days?: number; claim?: string; summary?: {finalDx: string; course: string; condition: string; advice: string; followUp: string; by?: string; byRole?: string};
  /** Room rate per day fixed at admission or transfer, so a later rate change in Masters does not rewrite running bills. */
  rate?: number;
}

export type ClaimStage = 'Pre-auth sent' | 'Pre-auth approved' | 'Query raised' | 'Discharge approval' | 'Claim submitted' | 'Settled' | 'Rejected';
export type Claim = {
  id: string; ip: string; pid: string; scheme: Payer; payer: string; tpa: string; member: string; pkg: string;
  est: number; approved: number; stage: ClaimStage; docs: Record<string, boolean>; log: {t: number; txt: string}[];
  nhcx: boolean; preT?: number; disT?: number; sub?: string; query?: string;
  settled?: number; ded?: number; reason?: string; setDay?: string; utr?: string;
}

export type RxLine = {drug: string; dose: string; days: number}
export type Visit = {
  id: string; day: string; t: number; token: number; pid: string; doc: string; type: 'New' | 'Follow-up';
  status: 'Waiting' | 'In consultation' | 'Completed'; complaint: string; calledT?: number; bill?: string;
  vitals?: {bp: string; pulse: number; temp: string; spo2: number; wt: number};
  dx?: string; rx?: RxLine[]; advice?: string; rxStatus?: 'Pending' | 'Dispensed'; followUp?: string;
}

export type LabOrder = {
  id: string; day: string; t: number; pid: string; test: string; doc: string; src: 'OPD' | 'IPD';
  status: 'Ordered' | 'Sample collected' | 'Result entered' | 'Verified'; res?: Record<string, number>; verT?: number;
  /** The bill that charges for this test (OPD orders are paid before the sample is taken). */
  bill?: string;
}

export type BillItem = {d: string; q: number; r: number; g: number; doc?: string}
export type Bill = {
  id: string; day: string; t: number; kind: 'OPD' | 'IPD' | 'Pharmacy' | 'Lab' | 'Procedure'; pid: string;
  items: BillItem[]; disc: number; pays: Payment[]; cover: number; claim?: string; ref?: string;
}

/** An OPD appointment for a date and slot, booked by the patient (Portal) or by staff (Desk). */
export type Appointment = {
  id: string; pid: string; doc: string; date: string; slot: string; complaint: string;
  status: 'Booked' | 'Checked in' | 'Cancelled'; t: number; src: 'Portal' | 'Desk'; visit?: string;
}

export type Consent ={id: string; hiu: string; purpose: string; status: 'Requested' | 'Granted' | 'Denied'; day: string; t: number; pid: string}

export type HospitalState = {
  hosp: Hospital; doctors: Doctor[]; wards: Ward[]; tariff: TariffItem[]; packages: Package[]; tests: LabTest[]; drugs: Drug[];
  patients: Patient[]; adms: Admission[]; claims: Claim[]; visits: Visit[]; labs: LabOrder[]; bills: Bill[]; consents: Consent[]; appts: Appointment[];
  seq: {uh: number; ip: number; cl: number; bn: number; lab: number; vid: number; ap?: number}; shared: number; day: string;
}
