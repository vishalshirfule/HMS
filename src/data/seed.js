// Sample data generator for the WardWise HMS demo. Every name, number and record here is invented.
// @ts-nocheck
export function seed() {
  let s = 20261218;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = a => a[Math.floor(R() * a.length)];
  const int = (a, b) => a + Math.floor(R() * (b - a + 1));
  const pad = n => String(n).padStart(2, '0');
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const at = (n, h, m) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, m, 0, 0); return d.getTime(); };
  const now = Date.now();

  const hosp = {
    name: 'Sahaj Care Hospital', tag: 'Multispeciality · 38 beds', addr: '12 Station Road, Demo Nagar',
    hfr: 'IN2710000123', gstin: '27ABCDE1234F1Z5', phone: '+91 55500 10000', reg: 'CEA/REG/0000/2024'
  };

  const doctors = [
    { id: 'D1', name: 'Dr. Meera Kulkarni', dept: 'Obstetrics & Gynaecology', fee: 600, room: 'OPD 1' },
    { id: 'D2', name: 'Dr. Arvind Deshpande', dept: 'General Surgery', fee: 600, room: 'OPD 2' },
    { id: 'D3', name: 'Dr. Sana Shaikh', dept: 'General Medicine', fee: 500, room: 'OPD 3' },
    { id: 'D4', name: 'Dr. Rohan Patil', dept: 'Orthopaedics', fee: 700, room: 'OPD 4' },
    { id: 'D5', name: 'Dr. Kavita Joshi', dept: 'Paediatrics', fee: 500, room: 'OPD 5' }
  ];

  const wards = [
    { id: 'GM', name: 'General ward (male)', rate: 1200, n: 10 },
    { id: 'GF', name: 'General ward (female)', rate: 1200, n: 10 },
    { id: 'SP', name: 'Semi-private', rate: 2800, n: 6 },
    { id: 'PR', name: 'Private', rate: 5500, n: 6 },
    { id: 'ICU', name: 'ICU', rate: 8000, n: 6, icu: true }
  ];

  const tariff = [
    ['FUP', 'Follow-up consultation', 300], ['DRS', 'Dressing', 250], ['ECG', 'ECG', 300],
    ['XRC', 'X-ray chest PA', 450], ['USG', 'USG abdomen & pelvis', 1200], ['NST', 'NST monitoring', 400],
    ['NUR', 'Nursing charges (per day)', 500], ['VIS', 'Doctor visit (IPD)', 600], ['OTN', 'OT charges (minor)', 6000],
    ['OTM', 'OT charges (major)', 15000], ['ANS', 'Anaesthesia charges', 5000], ['SUR', 'Surgeon fee', 20000],
    ['OXY', 'Oxygen (per hour)', 150], ['MON', 'Cardiac monitor (per day)', 800], ['NEB', 'Nebulisation', 150],
    ['AMB', 'Ambulance (within city)', 800], ['PHC', 'Pharmacy & consumables', 1000]
  ].map(([code, name, rate]) => ({ code, name, rate, gst: 0 }));

  const packages = [
    ['PK-OB1', 'Caesarean delivery', 12000, 4], ['PK-OB2', 'Normal delivery', 6000, 2],
    ['PK-GS1', 'Laparoscopic cholecystectomy', 25000, 3], ['PK-GS2', 'Hernia repair (open)', 15000, 3],
    ['PK-GS3', 'Appendicectomy', 18000, 3], ['PK-OR1', 'Fracture fixation, long bone', 28000, 5],
    ['PK-OR2', 'Closed reduction & cast', 8000, 1], ['PK-GM1', 'Acute febrile illness (per day)', 1800, 1],
    ['PK-GM2', 'Pneumonia (per day)', 2500, 1], ['PK-PD1', 'Paediatric acute illness (per day)', 1800, 1]
  ].map(([code, name, rate, days]) => ({ code, name, rate, days }));

  const tests = [
    { code: 'CBC', name: 'Complete blood count', price: 350, p: [['Haemoglobin', 'g/dL', 12, 16], ['WBC count', '/µL', 4000, 11000], ['Platelets', 'lakh/µL', 1.5, 4.5]] },
    { code: 'FBS', name: 'Blood sugar (fasting)', price: 100, p: [['Glucose, fasting', 'mg/dL', 70, 100]] },
    { code: 'HBA', name: 'HbA1c', price: 500, p: [['HbA1c', '%', 4, 5.6]] },
    { code: 'LFT', name: 'Liver function test', price: 700, p: [['Bilirubin, total', 'mg/dL', 0.2, 1.2], ['SGPT (ALT)', 'U/L', 7, 56], ['SGOT (AST)', 'U/L', 5, 40]] },
    { code: 'RFT', name: 'Renal function test', price: 600, p: [['Urea', 'mg/dL', 15, 40], ['Creatinine', 'mg/dL', 0.6, 1.2]] },
    { code: 'TSH', name: 'Thyroid stimulating hormone', price: 400, p: [['TSH', 'µIU/mL', 0.4, 4]] },
    { code: 'URI', name: 'Urine routine', price: 200, p: [['Pus cells', '/hpf', 0, 5], ['RBC', '/hpf', 0, 2]] },
    { code: 'DEN', name: 'Dengue NS1 antigen', price: 600, p: [['NS1 index', 'ratio', 0, 0.9]] },
    { code: 'CRP', name: 'C-reactive protein', price: 450, p: [['CRP', 'mg/L', 0, 6]] }
  ];

  const drugs = [
    ['Paracetamol 650 mg', 'Tab', '3004', 2.1, 1840, 500, 420], ['Amoxicillin + Clavulanate 625 mg', 'Tab', '3004', 19.6, 320, 200, 300],
    ['Pantoprazole 40 mg', 'Tab', '3004', 7.8, 960, 300, 62], ['Ondansetron 4 mg', 'Tab', '3004', 5.2, 410, 200, 380],
    ['Metformin 500 mg', 'Tab', '3004', 2.4, 1200, 400, 510], ['Amlodipine 5 mg', 'Tab', '3004', 3.1, 150, 300, 600],
    ['Atorvastatin 10 mg', 'Tab', '3004', 6.5, 540, 200, 480], ['Cefixime 200 mg', 'Tab', '3004', 11.2, 90, 150, 270],
    ['Azithromycin 500 mg', 'Tab', '3004', 24.5, 210, 100, 330], ['Iron + Folic acid', 'Tab', '3004', 1.6, 2400, 600, 540],
    ['Calcium + Vitamin D3', 'Tab', '3004', 5.9, 800, 300, 400], ['Diclofenac 50 mg', 'Tab', '3004', 2.6, 600, 200, 45],
    ['Cetirizine 10 mg', 'Tab', '3004', 1.8, 700, 200, 700], ['Vitamin B-complex', 'Tab', '3004', 2.2, 900, 300, 350],
    ['ORS sachet', 'Sachet', '3004', 21, 140, 100, 250], ['Ibuprofen syrup 100 mL', 'Syrup', '3004', 38, 60, 50, 190],
    ['Ceftriaxone 1 g', 'Inj', '3004', 62, 85, 100, 300], ['Insulin regular 40 IU/mL', 'Vial', '3004', 152, 40, 30, 28],
    ['Normal saline 500 mL', 'IV', '3004', 28, 260, 150, 600], ['Ringer lactate 500 mL', 'IV', '3004', 32, 180, 150, 520],
    ['Dextrose 5% 500 mL', 'IV', '3004', 30, 120, 100, 75], ['Salbutamol respules', 'Resp', '3004', 9.5, 160, 100, 410],
    ['IV cannula 20G', 'Unit', '9018', 45, 300, 100, 900], ['Surgical gloves 7.0', 'Pair', '4015', 28, 450, 200, 800]
  ].map(([name, form, hsn, mrp, stock, reorder, exp], i) => ({
    id: 'M' + pad(i + 1), name, form, hsn, gst: 5, mrp, stock, reorder,
    batch: name.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'X') + (2400 + int(10, 99)), exp: day(exp)
  }));

  // Patients
  const fm = ['Ramesh', 'Vijay', 'Suresh', 'Ganesh', 'Prakash', 'Sachin', 'Rahul', 'Kiran', 'Anil', 'Nitin', 'Sandeep', 'Rajesh', 'Mahesh', 'Amol', 'Dattatray', 'Shubham'];
  const ff = ['Sunita', 'Anjali', 'Priya', 'Lata', 'Neha', 'Pooja', 'Kalpana', 'Rekha', 'Yogita', 'Manisha', 'Swati', 'Nandini', 'Asha', 'Sneha', 'Vaishali', 'Jyoti', 'Archana', 'Rupali'];
  const mm = ['Imran', 'Mohammed', 'Faizan', 'Salim'], mf = ['Fatima', 'Shabana', 'Ayesha', 'Nazia'];
  const hl = ['Pawar', 'Jadhav', 'Deshmukh', 'Shinde', 'Kulkarni', 'More', 'Gaikwad', 'Thorat', 'Bhosale', 'Pande', 'Salunkhe', 'Chavan', 'Rathod', 'Wagh', 'Sonawane', 'Kale', 'Kadam', 'Mane', 'Kamble', 'Patil', 'Joshi', 'Nair'];
  const ml = ['Shaikh', 'Sayyed', 'Khan', 'Pathan', 'Ansari'];
  const kidM = ['Aarav', 'Ishaan', 'Vihaan', 'Arjun'], kidF = ['Anvi', 'Saanvi', 'Myra', 'Kavya'];
  const areas = ['Station Road', 'Old Town', 'MIDC Colony', 'Gandhi Nagar', 'Shivaji Chowk', 'Market Yard', 'Ganesh Colony', 'Bus Stand Road'];
  const insurers = ['Suraksha Health Insurance', 'Bharat Shield General', 'Arogya Plus Insurance', 'Sanjivani Health Cover'];
  const tpas = ['MediLink TPA', 'CarePoint TPA', 'HealthBridge TPA'];

  const patients = [];
  for (let i = 0; i < 64; i++) {
    const f = i % 2 === 1, kid = i % 8 === 0, mus = !kid && R() < 0.15;
    const first = kid ? pick(f ? kidF : kidM) : mus ? pick(f ? mf : mm) : pick(f ? ff : fm);
    const last = mus ? pick(ml) : pick(hl);
    const r = R(), payer = r < 0.34 ? 'PM-JAY' : r < 0.64 ? 'Insurance' : 'Cash';
    const p = {
      id: 'UH' + (240101 + i), name: first + ' ' + last, sex: f ? 'F' : 'M', age: kid ? int(1, 11) : int(19, 76),
      phone: '+91 55500 ' + String(20000 + i * 137).slice(-5), area: pick(areas), payer, reg: day(-int(0, 400))
    };
    if (payer === 'Insurance') { p.ins = pick(insurers); p.tpa = pick(tpas); p.policy = 'POL' + int(100000, 999999); }
    if (payer === 'PM-JAY') p.pmjay = 'PMJ' + int(10000000, 99999999);
    if (R() < 0.62) {
      const n = () => String(int(1000, 9999));
      p.abha = `91-${n()}-${n()}-${n()}`;
      p.abhaAddr = (first + '.' + last).toLowerCase() + '@sbx';
    }
    patients.push(p);
  }

  const dx = {
    D1: ['Term pregnancy, LSCS', 'Term pregnancy, normal delivery', 'Fibroid uterus', 'Ovarian cyst'],
    D2: ['Cholelithiasis', 'Inguinal hernia', 'Acute appendicitis', 'Cellulitis, left leg'],
    D3: ['Acute febrile illness', 'Dengue fever', 'Community-acquired pneumonia', 'Uncontrolled type 2 diabetes', 'Acute gastroenteritis'],
    D4: ['Fracture shaft of femur', 'Fracture distal radius', 'Lumbar disc prolapse'],
    D5: ['Bronchiolitis', 'Acute gastroenteritis with dehydration', 'Febrile seizure']
  };
  const pkgFor = d => ({
    'Term pregnancy, LSCS': 'PK-OB1', 'Term pregnancy, normal delivery': 'PK-OB2', 'Cholelithiasis': 'PK-GS1', 'Inguinal hernia': 'PK-GS2',
    'Acute appendicitis': 'PK-GS3', 'Fracture shaft of femur': 'PK-OR1', 'Fracture distal radius': 'PK-OR2',
    'Community-acquired pneumonia': 'PK-GM2', 'Bronchiolitis': 'PK-PD1', 'Acute gastroenteritis with dehydration': 'PK-PD1', 'Febrile seizure': 'PK-PD1'
  }[d] || 'PK-GM1');
  const surgical = d => /LSCS|Cholelith|hernia|appendicitis|femur|radius|Fibroid|Ovarian/.test(d);

  const beds = [];
  wards.forEach(w => { for (let k = 1; k <= w.n; k++) beds.push({ id: w.id + '-' + pad(k), ward: w.id }); });
  const free = new Set(beds.map(b => b.id));
  const takeBed = pref => { for (const w of pref) { const b = beds.find(b => b.ward === w && free.has(b.id)); if (b) { free.delete(b.id); return b.id; } } return null; };

  const nurses = ['Sr. Sushma', 'Sr. Rinku', 'Br. Akash', 'Sr. Teresa'];
  const docKeys = ['ID proof / ABHA', 'Policy card or PM-JAY e-card', 'Signed pre-auth form', 'Doctor notes & diagnosis', 'Investigation reports', 'Cost estimate', 'Discharge summary', 'Final bill & receipts', 'Implant sticker / invoice'];
  const docsUpTo = n => Object.fromEntries(docKeys.map((k, i) => [k, i < n]));
  const adms = [], claims = [];
  let ip = 1180, cl = 310;

  const mkClaim = (a, p, extra) => {
    const pk = packages.find(x => x.code === pkgFor(a.dx));
    const est = p.payer === 'PM-JAY' ? pk.rate * (pk.days === 1 ? Math.max(2, a.days || 3) : 1) : Math.round((pk.rate * 2.2 + int(5, 40) * 1000) / 100) * 100;
    return Object.assign({
      id: 'CL' + (cl++), ip: a.id, pid: p.id, scheme: p.payer, payer: p.payer === 'PM-JAY' ? 'State Health Agency (PM-JAY)' : p.ins,
      tpa: p.tpa || 'Direct (TMS)', member: p.policy || p.pmjay, pkg: pk.code, est, approved: 0, stage: 'Pre-auth sent',
      docs: docsUpTo(5), log: [], nhcx: R() < 0.4
    }, extra);
  };

  // Current inpatients
  let admitted = 0;
  for (const p of patients) {
    if (admitted >= 25) break;
    if (R() < 0.42) continue;
    const kid = p.age < 12;
    const doc = kid ? 'D5' : p.sex === 'F' && p.age >= 18 && p.age <= 40 && R() < 0.6 ? 'D1' : pick(['D2', 'D3', 'D3', 'D4']);
    const icu = !kid && R() < 0.14;
    const base = p.sex === 'F' ? 'GF' : 'GM';
    const pref = icu ? ['ICU', base] : p.payer === 'Insurance' ? (R() < 0.5 ? ['PR', 'SP', base] : ['SP', 'PR', base]) : [base, 'SP'];
    const bed = takeBed(pref);
    if (!bed) continue;
    admitted++;
    const ago = int(0, 6);
    // Today's admissions happened earlier today, never later than now.
    let admT = at(-ago, int(8, 20), int(0, 59));
    if (ago === 0) admT = Math.max(at(0, 0, 5), Math.min(admT, now - int(60, 180) * 60000));
    const a = {
      id: 'IP' + (ip++), pid: p.id, bed, doc, dx: pick(dx[doc]), adm: day(-ago), admT,
      status: 'Admitted', payer: p.payer, notes: [], charges: [], deps: []
    };
    for (let d = 0; d <= ago; d++) {
      a.charges.push({ day: day(-ago + d), code: 'NUR', d: 'Nursing charges (per day)', q: 1, r: 500 });
      a.charges.push({ day: day(-ago + d), code: 'VIS', d: 'Doctor visit (IPD)', q: int(1, 2), r: 600 });
      a.charges.push({ day: day(-ago + d), code: 'PHC', d: 'Pharmacy & consumables', q: 1, r: int(4, 18) * 100 });
    }
    if (surgical(a.dx)) {
      const od = day(-ago + Math.min(1, ago));
      a.charges.push({ day: od, code: 'OTM', d: 'OT charges (major)', q: 1, r: 15000 }, { day: od, code: 'ANS', d: 'Anaesthesia charges', q: 1, r: 5000 }, { day: od, code: 'SUR', d: 'Surgeon fee', q: 1, r: 20000 });
    }
    if (bed.startsWith('ICU')) a.charges.push({ day: a.adm, code: 'MON', d: 'Cardiac monitor (per day)', q: ago + 1, r: 800 });
    a.notes.push({ t: Math.min(now - 60000, a.admT + 30 * 60000), by: pick(nurses), txt: 'Admitted and shifted to ' + bed + '. Vitals recorded, IV line secured. Consent signed.' });
    if (ago > 0) a.notes.push({ t: Math.min(now - 120000, at(0, 7, int(0, 50))), by: pick(nurses), txt: `BP ${int(110, 138)}/${int(70, 88)}, pulse ${int(72, 96)}, temp ${(97.8 + R() * 1.6).toFixed(1)}°F, SpO2 ${int(95, 99)}%. Comfortable, taking orally.` });
    if (p.payer === 'Cash') a.deps.push({ a: int(5, 30) * 1000, m: pick(['Cash', 'UPI', 'Card']), t: Math.min(now - 90000, a.admT + 20 * 60000), day: a.adm });
    a.days = ago || 1;
    if (p.payer !== 'Cash') {
      const st = ago === 0 ? 'Pre-auth sent' : pick(['Pre-auth approved', 'Pre-auth approved', 'Pre-auth approved', 'Query raised', 'Discharge approval']);
      const c = mkClaim(a, p, { stage: st, preT: ago === 0 ? now - int(18, 85) * 60000 : a.admT + int(15, 50) * 60000 });
      if (st !== 'Pre-auth sent') { c.approved = Math.round(c.est * (0.82 + R() * 0.18) / 100) * 100; c.docs = docsUpTo(6); }
      c.log.push({ t: c.preT, txt: 'Pre-auth submitted with estimate ' + c.est });
      if (st === 'Query raised') { c.query = pick(['Share latest CBC and USG report', 'Clarify duration of symptoms', 'Upload indoor case papers for day 1']); c.log.push({ t: c.preT + 3 * 3600000, txt: 'Query: ' + c.query }); }
      else if (st !== 'Pre-auth sent') c.log.push({ t: c.preT + int(30, 160) * 60000, txt: 'Pre-auth approved for ' + c.approved });
      if (st === 'Discharge approval') { c.disT = now - int(40, 230) * 60000; c.docs = docsUpTo(8); c.log.push({ t: c.disT, txt: 'Discharge approval requested' }); }
      a.claim = c.id;
      claims.push(c);
    }
    adms.push(a);
  }

  // Past (discharged) insured admissions for claim history and ageing
  const reasons = ['Proportionate room-rent deduction', 'Non-payable consumables', 'Stay beyond package days', 'Investigation not covered', 'Pharmacy above package limit'];
  const pastIns = patients.filter(p => p.payer !== 'Cash' && !adms.some(a => a.pid === p.id));
  for (let i = 0; i < 22; i++) {
    const p = pastIns[i % pastIns.length];
    const doc = p.age < 12 ? 'D5' : p.sex === 'F' && p.age >= 18 && p.age <= 40 && R() < 0.5 ? 'D1' : pick(['D2', 'D3', 'D4']);
    const disAgo = int(3, 130), stay = int(2, 6);
    const a = { id: 'IP' + (ip++), pid: p.id, bed: '—', doc, dx: pick(dx[doc]), adm: day(-disAgo - stay), dis: day(-disAgo), admT: at(-disAgo - stay, 11, 0), status: 'Discharged', payer: p.payer, notes: [], charges: [], deps: [], days: stay };
    const st = disAgo < 12 ? pick(['Claim submitted', 'Query raised']) : disAgo < 60 ? pick(['Claim submitted', 'Settled', 'Query raised', 'Settled']) : pick(['Settled', 'Settled', 'Claim submitted']);
    const c = mkClaim(a, p, { stage: st, docs: docsUpTo(9) });
    c.approved = Math.round(c.est * (0.85 + R() * 0.15) / 100) * 100;
    c.preT = a.admT + 3600000; c.sub = day(-disAgo + int(0, 2));
    c.log.push({ t: c.preT, txt: 'Pre-auth submitted with estimate ' + c.est }, { t: c.preT + 5400000, txt: 'Pre-auth approved for ' + c.approved }, { t: at(-disAgo + 1, 12, 0), txt: 'Final claim submitted' });
    if (st === 'Query raised') { c.query = pick(['Original final bill required', 'Implant invoice missing', 'Explain extra day of stay']); c.log.push({ t: at(-Math.max(1, disAgo - 4), 15, 0), txt: 'Query: ' + c.query }); }
    if (st === 'Settled') {
      const dedRate = R() < 0.35 ? 0 : 0.04 + R() * 0.16;
      c.ded = Math.round(c.approved * dedRate / 10) * 10; c.settled = c.approved - c.ded;
      c.reason = c.ded ? pick(reasons) : '';
      c.setDay = day(-Math.max(0, disAgo - int(12, 55)));
      c.utr = 'UTR' + int(100000000, 999999999);
      c.log.push({ t: at(-Math.max(0, disAgo - 20), 16, 0), txt: 'Settled ' + c.settled + (c.ded ? ', deducted ' + c.ded + ' (' + c.reason + ')' : '') });
    }
    a.claim = c.id; adms.push(a); claims.push(c);
  }

  // OPD visits
  const complaints = {
    D1: ['Routine antenatal check-up', 'Irregular periods', 'Lower abdominal pain', 'White discharge'],
    D2: ['Swelling in groin', 'Pain right upper abdomen', 'Wound on foot', 'Lump in breast'],
    D3: ['Fever for 3 days', 'Cough and cold', 'Burning micturition', 'High sugar readings', 'Giddiness'],
    D4: ['Knee pain', 'Low back pain', 'Fall, wrist pain', 'Neck stiffness'],
    D5: ['Fever and cough', 'Loose motions', 'Vaccination visit', 'Rash on body']
  };
  const opdDx = {
    D1: ['Antenatal visit, 28 weeks', 'Polycystic ovary syndrome', 'Pelvic inflammatory disease'], D2: ['Inguinal hernia', 'Cholelithiasis', 'Diabetic foot ulcer'],
    D3: ['Viral fever', 'Upper respiratory infection', 'Urinary tract infection', 'Type 2 diabetes'], D4: ['Osteoarthritis knee', 'Mechanical low back pain', 'Cervical spondylosis'],
    D5: ['Viral fever', 'Acute gastroenteritis', 'Allergic dermatitis']
  };
  const rxFor = {
    D1: [['M10', '1-0-0', 30], ['M11', '0-0-1', 30]], D2: [['M02', '1-0-1', 5], ['M01', '1-1-1', 3]], D3: [['M01', '1-1-1', 3], ['M13', '0-0-1', 5], ['M03', '1-0-0', 5]],
    D4: [['M12', '1-0-1', 5], ['M03', '1-0-0', 5], ['M11', '0-0-1', 30]], D5: [['M16', '1-1-1', 3], ['M15', '1-1-1', 2]]
  };
  const outPts = patients.filter(p => !adms.some(a => a.pid === p.id && a.status === 'Admitted'));
  const visits = [];
  let vid = 5000;
  // Children see the paediatrician; only women of child-bearing age see the gynaecologist.
  const docFor = p => (p.age < 15 ? 'D5' : p.sex === 'F' && p.age >= 18 && p.age <= 45 && R() < 0.5 ? 'D1' : pick(['D2', 'D3', 'D3', 'D4']));
  const mkVisit = (dOff, tok, h, m, status, p) => {
    const docId = docFor(p);
    const v = { id: 'V' + (vid++), day: day(dOff), t: at(dOff, h, m), token: tok, pid: p.id, doc: docId, type: R() < 0.7 ? 'New' : 'Follow-up', status, complaint: pick(complaints[docId]) };
    if (status === 'Completed') {
      v.vitals = { bp: `${int(110, 140)}/${int(70, 90)}`, pulse: int(70, 98), temp: (97.6 + R() * 2.2).toFixed(1), spo2: int(95, 99), wt: p.age < 12 ? int(9, 32) : int(45, 88) };
      v.dx = pick(opdDx[docId]);
      v.rx = rxFor[docId].map(([drug, dose, days]) => ({ drug, dose, days }));
      v.advice = 'Plenty of oral fluids. Review if symptoms persist.';
      v.rxStatus = dOff < 0 ? 'Dispensed' : R() < 0.5 ? 'Pending' : 'Dispensed';
    }
    if (status === 'In consultation') v.calledT = v.t + 18 * 60000;
    return v;
  };
  // today: 14 visits
  const nowH = new Date().getHours();
  for (let i = 0; i < 14; i++) {
    const p = outPts[(i * 3 + Math.floor((i * 3) / outPts.length)) % outPts.length];
    const mins = 9 * 60 + i * 14 + int(0, 6);
    const status = i < 8 ? 'Completed' : i < 10 ? 'In consultation' : 'Waiting';
    const v = mkVisit(0, i + 1, Math.floor(mins / 60), mins % 60, status, p);
    // Today's tokens run up to the current time, so waits look real whenever the demo is opened.
    v.t = now - (14 - i) * 13 * 60000 - int(5, 20) * 60000;
    if (v.calledT) v.calledT = v.t + 18 * 60000;
    visits.push(v);
  }
  // past visits
  for (let d = -6; d <= -1; d++) {
    // Each patient comes at most once a day.
    const pool = outPts.slice();
    const n = Math.min(int(16, 26), pool.length);
    for (let k = 0; k < n; k++) visits.push(mkVisit(d, k + 1, 9 + Math.floor(k / 3), int(0, 50), 'Completed', pool.splice(int(0, pool.length - 1), 1)[0]));
  }

  // Lab orders
  const labs = [];
  let lab = 8800;
  const mkRes = (t, abn) => Object.fromEntries(t.p.map(([n, u, lo, hi]) => {
    let v = lo + (hi - lo) * (0.2 + R() * 0.6);
    if (abn && R() < 0.6) v = R() < 0.5 ? lo * 0.75 : hi * (1.2 + R() * 0.5);
    if (hi === 0) v = 0;
    return [n, hi >= 100 ? Math.round(v) : Math.round(v * 10) / 10];
  }));
  const labToday = [['CBC', 'Verified'], ['FBS', 'Verified'], ['DEN', 'Result entered'], ['LFT', 'Result entered'], ['CBC', 'Sample collected'], ['URI', 'Sample collected'], ['RFT', 'Ordered'], ['TSH', 'Ordered'], ['CRP', 'Ordered'], ['HBA', 'Verified']];
  labToday.forEach(([code, st], i) => {
    const p = i < 4 ? patients.find(x => x.id === adms[i % adms.length].pid) : outPts[(i * 5) % outPts.length];
    const t = tests.find(x => x.code === code);
    const o = { id: 'L' + (lab++), day: day(0), t: now - (10 - i) * 22 * 60000, pid: p.id, test: code, doc: i < 4 ? adms[i % adms.length].doc : docFor(p), src: i < 4 ? 'IPD' : 'OPD', status: st };
    if (st === 'Result entered' || st === 'Verified') o.res = mkRes(t, R() < 0.5);
    if (st === 'Verified') o.verT = o.t + 90 * 60000;
    labs.push(o);
  });
  // Past lab tests come from past OPD visits: the same patient, doctor and day.
  visits.filter(v => v.day < day(0) && R() < 0.3).forEach(v => {
    const t = pick(tests);
    labs.push({ id: 'L' + (lab++), day: v.day, t: v.t + 40 * 60000, pid: v.pid, test: t.code, doc: v.doc, src: 'OPD', status: 'Verified', res: mkRes(t, R() < 0.3), verT: v.t + 4 * 3600000 });
  });

  // Bills
  const bills = [];
  let bn = 30410;
  const modes = ['Cash', 'UPI', 'UPI', 'UPI', 'Card'];
  const bill = (dOff, h, kind, pid, items, payAll = true, extra = {}) => {
    const t = at(dOff, h, int(0, 59));
    const b = Object.assign({ id: 'B' + (bn++), day: day(dOff), t, kind, pid, items, disc: 0, pays: [], cover: 0 }, extra);
    const tot = items.reduce((s, x) => s + x.q * x.r * (1 + x.g / 100), 0) - b.disc - b.cover;
    if (payAll && tot > 0) b.pays.push({ a: Math.round(tot), m: pick(modes), t, day: b.day });
    bills.push(b);
    return b;
  };
  const drugItem = (m, q) => ({ d: m.name + ' (' + m.batch + ')', q, r: Math.round(m.mrp / 1.05 * 100) / 100, g: 5 });
  // Past bills belong to the visit, test or prescription they charge for, so a patient's bills match their records.
  const perDay = dose => String(dose).split('-').reduce((a, x) => a + (Number(x) || 0), 0) || 1;
  visits.filter(v => v.day < day(0)).forEach(v => {
    const dc = doctors.find(d => d.id === v.doc);
    const dOff = Math.round((new Date(v.day) - new Date(day(0))) / 86400000);
    const b = bill(dOff, 9, 'OPD', v.pid, [{ d: 'Consultation, ' + dc.name, q: 1, r: v.type === 'Follow-up' ? 300 : dc.fee, g: 0, doc: dc.id }]);
    b.t = v.t - 5 * 60000; b.pays[0].t = b.t; v.bill = b.id;
    if (v.rx && R() < 0.75) {
      const items = v.rx.map(r => drugItem(drugs.find(m => m.id === r.drug), perDay(r.dose) * r.days)).filter(x => x.r);
      if (items.length) { const pb = bill(dOff, 10, 'Pharmacy', v.pid, items); pb.t = v.t + 30 * 60000; pb.pays[0].t = pb.t; }
    }
  });
  labs.filter(o => o.day < day(0)).forEach(o => {
    const t = tests.find(x => x.code === o.test);
    const dOff = Math.round((new Date(o.day) - new Date(day(0))) / 86400000);
    const b = bill(dOff, 10, 'Lab', o.pid, [{ d: t.name, q: 1, r: t.price, g: 0 }]);
    b.t = o.t - 5 * 60000; b.pays[0].t = b.t; o.bill = b.id;
  });
  for (let d = -6; d <= -1; d++) {
    for (let k = 0; k < int(1, 3); k++) {
      const w = pick(wards), days = int(2, 5), surg = R() < 0.5;
      const items = [{ d: w.name + ' room rent × ' + days + ' days', q: days, r: w.rate, g: !w.icu && w.rate > 5000 ? 5 : 0 }, { d: 'Nursing charges', q: days, r: 500, g: 0 }, { d: 'Doctor visits', q: days * 2, r: 600, g: 0 }, { d: 'Pharmacy & consumables', q: 1, r: int(30, 90) * 100, g: 0 }];
      if (surg) items.push({ d: 'OT charges (major)', q: 1, r: 15000, g: 0 }, { d: 'Surgeon fee', q: 1, r: 20000, g: 0 });
      bill(d, int(11, 17), 'IPD', pick(patients.filter(p => p.payer === 'Cash')).id, items);
    }
  }
  // today's bills: OPD consults for every visit, plus lab and pharmacy
  visits.filter(v => v.day === day(0)).forEach(v => {
    const dc = doctors.find(d => d.id === v.doc);
    const b = bill(0, 9, 'OPD', v.pid, [{ d: 'Consultation, ' + dc.name, q: 1, r: v.type === 'Follow-up' ? 300 : dc.fee, g: 0, doc: dc.id }]);
    b.t = v.t - 5 * 60000; b.pays[0].t = b.t; v.bill = b.id;
  });
  labs.filter(o => o.day === day(0) && o.src === 'OPD').forEach(o => { const t = tests.find(x => x.code === o.test); const b = bill(0, 10, 'Lab', o.pid, [{ d: t.name, q: 1, r: t.price, g: 0 }]); b.t = o.t; b.pays[0].t = o.t; });
  for (let k = 0; k < 5; k++) { const b = bill(0, 10, 'Pharmacy', pick(outPts).id, [drugItem(pick(drugs), int(6, 20)), drugItem(pick(drugs), int(5, 12))]); b.t = now - (k + 1) * 35 * 60000; b.pays[0].t = b.t; }
  // a couple of unpaid dues
  bill(0, 11, 'Lab', outPts[7].id, [{ d: 'USG abdomen & pelvis', q: 1, r: 1200, g: 0 }], false);
  bill(-2, 15, 'IPD', outPts[9].id, [{ d: 'General ward (male) room rent × 3 days', q: 3, r: 1200, g: 0 }, { d: 'Nursing charges', q: 3, r: 500, g: 0 }, { d: 'Pharmacy & consumables', q: 1, r: 4200, g: 0 }], false, { pays: [] })
    .pays.push({ a: 5000, m: 'Cash', t: at(-2, 15, 30), day: day(-2) });

  // ABDM consent requests
  const abhaPts = patients.filter(p => p.abha);
  const consents = [
    ['Sample Diagnostics (HIU)', 'Care management', 'Requested', -0], ['City Heart Clinic (HIU)', 'Referral follow-up', 'Requested', -1],
    ['Sample Diagnostics (HIU)', 'Care management', 'Granted', -3], ['Patient app (PHR)', 'Self requested', 'Granted', -4], ['Insurance desk (HIU)', 'Claim verification', 'Denied', -6]
  ].map(([hiu, purpose, status, d], i) => ({ id: 'CR' + (700 + i), hiu, purpose, status, day: day(d), t: at(d, 10 + i, 15), pid: abhaPts[(i * 4) % abhaPts.length].id }));

  // Upcoming OPD appointments (today and the next few days), mostly booked online, plus a few past ones.
  const apptHours = [['10:00', 15], ['11:00', 15], ['09:30', 10], ['16:00', 15], ['17:00', 15]];
  // Reasons that suit each doctor's patients (D1 women's health, D5 children).
  const apptReasons = {
    D1: ['Follow-up review', 'Antenatal check-up', 'Irregular periods', 'Lower abdominal pain', 'Pregnancy confirmation'],
    D2: ['Follow-up review', 'Hernia swelling', 'Stomach pain', 'Wound dressing review', 'Lump to be checked'],
    D3: ['Follow-up review', 'Fever and body ache', 'BP check', 'Cough for a week', 'Sugar review', 'Skin rash'],
    D4: ['Follow-up review', 'Knee pain', 'Back pain', 'Shoulder pain', 'Fracture review'],
    D5: ['Follow-up review', 'Child vaccination query', 'Fever in child', 'Cough and cold', 'Growth check-up'],
  };
  const appts = [];
  const used = new Set();
  for (let i = 0; i < 18; i++) {
    const p = outPts[(i * 5 + 3) % outPts.length];
    const pickedDoc = docFor(p);
    const di = doctors.findIndex(x => x.id === pickedDoc);
    const d = i < 4 ? -int(1, 5) : int(0, 5);
    const dt = new Date(); dt.setDate(dt.getDate() + d);
    const wd = dt.getDay();
    if (wd === 0 || (di === 3 && ![1, 3, 5].includes(wd))) continue;
    const [from, len] = apptHours[di];
    const startMin = Number(from.slice(0, 2)) * 60 + Number(from.slice(3)) + len * int(0, 8);
    if (d === 0 && startMin < new Date().getHours() * 60 + new Date().getMinutes() + 30) continue;
    const slot = pad(Math.floor(startMin / 60)) + ':' + pad(startMin % 60);
    const key = doctors[di].id + day(d) + slot;
    if (used.has(key)) continue;
    used.add(key);
    appts.push({ id: 'A' + (5001 + appts.length), pid: p.id, doc: doctors[di].id, date: day(d), slot, complaint: pick(apptReasons[doctors[di].id]),
      status: d < 0 ? (i % 3 === 0 ? 'Cancelled' : 'Checked in') : 'Booked', t: at(Math.min(d, 0) - int(1, 3), int(8, 21), int(0, 59)), src: i % 4 === 0 ? 'Desk' : 'Portal' });
  }

  // A few bookings later today, so the front desk always has someone to check in during a demo.
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const fits = (di, p) => (di === 4 ? p.age < 15 : di === 0 ? p.sex === 'F' && p.age >= 18 && p.age <= 45 : p.age >= 15);
  if (new Date().getDay() !== 0) {
    let k = 0;
    doctors.forEach((doc, di) => {
      if (di === 3 && ![1, 3, 5].includes(new Date().getDay())) return;
      const [from, len] = apptHours[di];
      const start = Number(from.slice(0, 2)) * 60 + Number(from.slice(3));
      const end = [13, 14, 13.5, 19, 20][di] * 60;
      let mine = 0;
      for (let m = start; m + len <= end && mine < 2; m += len * 2) {
        if (m < nowMin + 45) continue;
        const slot = pad(Math.floor(m / 60)) + ':' + pad(m % 60);
        if (used.has(doc.id + day(0) + slot)) continue;
        const pool = outPts.filter(x => fits(di, x) && !appts.some(y => y.pid === x.id && y.date === day(0)) && !visits.some(v => v.pid === x.id && v.day === day(0)));
        const p = pool[(k * 3) % Math.max(1, pool.length)];
        if (!p) break;
        used.add(doc.id + day(0) + slot);
        appts.push({ id: 'A' + (5001 + appts.length), pid: p.id, doc: doc.id, date: day(0), slot, complaint: pick(apptReasons[doc.id]), status: 'Booked', t: at(-1, int(8, 21), int(0, 59)), src: 'Portal' });
        k++;
        mine++;
      }
    });
  }

  return {
    hosp, doctors, wards, tariff, packages, tests, drugs, patients, adms, claims, visits, labs, bills, consents, appts,
    seq: { uh: 240101 + patients.length, ip, cl, bn, lab, vid, ap: 5001 + appts.length }, shared: 46
  };
}
