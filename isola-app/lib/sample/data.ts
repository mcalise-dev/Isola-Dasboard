// PREVIEW ONLY. Made-up customers, jobs and money for looking at screens. Never merge to main.
const pad = (n: number) => String(n).padStart(2, "0");
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const ts = (n: number, h = 9) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.toISOString(); };
let seq = 0;
export const newId = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const jid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const cust = ["Harborview Condos", "Maple Court Apartments", "Bayside Plaza", "Union Mill Lofts", "Sample Property Group", "Elm Street Church"]
  .map((name, i) => ({ id: `20000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`, name, contact_name: ["Dana Sample", "Chris Sample", "Pat Sample", "Lee Sample", "Jordan Sample", "Sam Sample"][i],
    phone: "401-555-01" + pad(10 + i), email: `sample${i + 1}@example.com`, client_type: "commercial", kind: "commercial", payment_terms: "Net 30", qbo_names: [name], created_at: ts(-200), updated_at: ts(-5), archived: false, notes: null }));

const J = (n: number, c: number, job_name: string, job: string, status: string, price: number, x: Record<string, any> = {}) => ({
  id: jid(n), job_name, customer: cust[c].name, customer_id: cust[c].id, property_id: null, location: `${n * 11} Sample Street, Exampletown`, job, status,
  price: price ? "$" + price.toLocaleString("en-US") : null, price_amount: price || null, contact_name: cust[c].contact_name, contact_phone: cust[c].phone,
  contract_holder: "isola", partner: null, thm_deal: null, partner_share: null, isola_cut: null, qbo_invoice_ref: null, billing_type: "fixed", tm_invoice_total: null, paid_amount: null,
  quoted_date: null, start_date: null, completed_date: null, invoiced_date: null, paid_date: null, won_date: null, due_date: null, lost_date: null, lost_reason: null,
  proposal_status: "none", priority: false, notes: null, scope_of_work: null, crew_notes: null, lead_source: "Referral", referred_by: null, terms: null, mike_days: null, mike_days_est: false,
  review_requested_at: null, created_at: ts(-20 - n), updated_at: ts(-(n % 9)), ...x,
});

const jobs = [
  J(1, 0, "Harborview Front Steps", "Concrete stairs", "progress", 14800, { start_date: day(-2), quoted_date: day(-30), won_date: day(-18), priority: true, proposal_status: "signed", mike_days: 4,
    scope_of_work: "Remove the broken front steps and haul away.\nForm and pour five new steps with a broom finish.\nReset the existing railing on new base plates.\nClean up and leave the entry open each night.",
    notes: "Tenants use the side door while the front is closed. Super opens the gate at 7." }),
  J(2, 1, "Maple Court Drainage", "Drainage", "progress", 11250, { start_date: day(-1), quoted_date: day(-26), won_date: day(-15), proposal_status: "signed" }),
  J(3, 2, "Bayside Loading Dock", "Concrete repair", "booked", 8900, { quoted_date: day(-22), won_date: day(-6), proposal_status: "signed" }),
  J(4, 3, "Union Mill Brick Repointing", "Masonry", "booked", 6400, { start_date: day(3), quoted_date: day(-19), won_date: day(-5), proposal_status: "signed" }),
  J(5, 4, "Lot C Asphalt Patch", "Asphalt", "booked", 3200, { quoted_date: day(-12), won_date: day(-2), proposal_status: "signed" }),
  J(6, 0, "Harborview Retaining Wall", "Masonry", "awaiting", 22600, { quoted_date: day(-33), proposal_status: "sent" }),
  J(7, 1, "Maple Court Trip Hazards", "Concrete grinding", "awaiting", 4100, { quoted_date: day(-17), proposal_status: "sent" }),
  J(8, 4, "Building 4 Water Entry", "Water abatement", "awaiting", 18900, { quoted_date: day(-4), proposal_status: "sent" }),
  J(9, 5, "Church Walkway", "Concrete", "quote", 0),
  J(10, 2, "Bayside Dumpster Pad", "Concrete pad", "quote", 0),
  J(11, 3, "Union Mill Lintels", "Masonry", "lead", 0),
  J(12, 4, "Unit 12 Bulkhead Leak", "Water abatement", "lead", 0, { created_at: ts(-3) }),
  J(13, 0, "Harborview Curb Repair", "Concrete", "complete", 5200, { completed_date: day(-6), quoted_date: day(-40), won_date: day(-28), start_date: day(-9), mike_days: 2 }),
  J(14, 1, "Maple Court Catch Basin", "Drainage", "complete", 3600, { completed_date: day(-3), quoted_date: day(-31), won_date: day(-20), start_date: day(-5), mike_days: 2 }),
  J(15, 2, "Bayside Sidewalk", "Concrete", "complete", 7850, { completed_date: day(-48), invoiced_date: day(-47), due_date: day(-17), qbo_invoice_ref: "S-1015", mike_days: 3 }),
  J(16, 3, "Union Mill Steps", "Concrete stairs", "complete", 9400, { completed_date: day(-20), invoiced_date: day(-19), due_date: day(11), qbo_invoice_ref: "S-1016", mike_days: 4 }),
  J(17, 4, "Office Park Patch", "Asphalt", "complete", 2900, { completed_date: day(-70), invoiced_date: day(-69), paid_date: day(-30), paid_amount: 2900, qbo_invoice_ref: "S-1009", mike_days: 1 }),
  J(18, 5, "Church Steps", "Concrete stairs", "complete", 6100, { completed_date: day(-90), invoiced_date: day(-88), paid_date: day(-20), paid_amount: 6100, qbo_invoice_ref: "S-1007", mike_days: 3 }),
  J(19, 0, "Harborview Spring Walls", "Masonry", "future", 9800, { quoted_date: day(-60), updated_at: ts(-50) }),
];

const cost = (j: number, d: number, category: string, vendor: string | null, worker: string | null, amount: number, x: any = {}) => ({ id: newId(), job_id: jid(j), entry_date: day(d), category, vendor, worker, amount,
  hours: worker ? Math.round(amount / 45) : null, rate: worker ? 45 : null, bill_amount: null, notes: null, status: "ok", paid: true, has_receipt: false, receipt_path: null, receipt_thumb_path: null, cost_code: null, created_at: ts(d), updated_at: ts(d), ...x });
const job_costs = [
  cost(1, -2, "Dump / Disposal", "Sample Transfer Station", null, 420), cost(1, -2, "Labor", null, "Alex", 360, { paid: false }), cost(1, -1, "Materials", "Sample Supply Co", null, 1180),
  cost(1, -1, "Labor", null, "Alex", 360, { paid: false }), cost(1, -1, "Labor", null, "Robin", 240, { paid: false }), cost(1, 0, "Equipment / Rental", "Sample Rentals", null, 310),
  cost(2, -1, "Materials", "Sample Supply Co", null, 960), cost(2, -1, "Labor", null, "Robin", 320, { paid: false }), cost(2, 0, "Trucking", "Sample Hauling", null, 280),
  cost(13, -8, "Materials", "Sample Supply Co", null, 740), cost(13, -7, "Labor", null, "Alex", 540), cost(14, -4, "Materials", "Sample Supply Co", null, 610), cost(14, -4, "Labor", null, "Robin", 420),
  cost(15, -50, "Materials", "Sample Ready Mix", null, 1640), cost(15, -49, "Labor", null, "Alex", 980), cost(16, -22, "Materials", "Sample Ready Mix", null, 1820), cost(16, -21, "Labor", null, "Alex", 1260),
  cost(17, -71, "Materials", "Sample Asphalt", null, 640), cost(18, -92, "Materials", "Sample Ready Mix", null, 1290), cost(18, -91, "Labor", null, "Robin", 760),
  { ...cost(1, 0, "Materials", null, null, 0), category: null, amount: null, status: "pending" },
];
const spentOn = (id: string) => job_costs.filter((c) => c.job_id === id).reduce((a, c) => a + (Number(c.amount) || 0), 0);

const ent = (d: number, j: number | null, x: any) => ({ id: newId(), entry_date: day(d), job_id: j ? jid(j) : null, label: null, notes: null, assignee: null, assignees: [], sort: 0, item_type: "crew", vendor_id: null, company: null, qty: null,
  start_time: null, end_time: null, status: "scheduled", phase_id: null, created_at: ts(-5), updated_at: ts(-5), ...x });

export const db: Record<string, any[]> = {
  jobs, job_costs, customers: cust,
  workers: [{ id: newId(), name: "Mike", is_owner: true, is_thm: false, active: true, rate: 85, rate_type: "hourly" }, { id: newId(), name: "Alex", is_owner: false, is_thm: false, active: true, rate: 45, rate_type: "hourly" }, { id: newId(), name: "Robin", is_owner: false, is_thm: false, active: true, rate: 40, rate_type: "hourly" }],
  job_financials: jobs.map((j) => { const co = j.id === jid(1) ? 650 : 0; const paid = j.paid_date ? Number(j.price_amount) : j.id === jid(1) ? 4900 : 0; const total = (Number(j.price_amount) || 0) + co;
    return { job_id: j.id, job_name: j.job_name, customer: j.customer, status: j.status, completed_date: j.completed_date, contract_base: j.price_amount, contract_total: total, paid_to_date: paid, balance_due: total - paid, partner: null, spent: spentOn(j.id) }; }),
  schedule_entries: [
    ent(0, 1, { item_type: "pour", company: "Sample Ready Mix", qty: "6 yd, 4000 psi", start_time: "09:00:00", status: "confirmed" }),
    ent(0, 1, { assignees: ["Mike", "Alex"], assignee: "Mike, Alex", start_time: "07:00:00", sort: 1 }),
    ent(0, 2, { assignees: ["Robin"], assignee: "Robin", sort: 2 }),
    ent(0, 2, { item_type: "delivery", company: "Sample Supply Co", qty: "20 ton stone", start_time: "13:00:00", sort: 3 }),
    ent(1, 1, { assignees: ["Mike", "Alex"], assignee: "Mike, Alex" }), ent(1, 2, { assignees: ["Robin"], assignee: "Robin" }), ent(2, 2, { assignees: ["Mike", "Robin"], assignee: "Mike, Robin" }),
    ent(3, 4, { assignees: ["Mike", "Alex"], assignee: "Mike, Alex" }), ent(5, 4, { assignees: ["Alex"], assignee: "Alex" }), ent(-1, 1, { assignees: ["Mike", "Alex"], assignee: "Mike, Alex" }), ent(-1, 2, { assignees: ["Robin"], assignee: "Robin" }),
  ],
  site_visits: [{ id: newId(), job_id: jid(10), visit_date: day(-2), property_address: "110 Sample Street", client_company: "Bayside Plaza", met_with: "Pat Sample", purpose: "Measure pad" }, { id: newId(), job_id: jid(9), visit_date: day(2), property_address: "99 Sample Street", client_company: "Elm Street Church", met_with: "Sam Sample", purpose: "Walkway" }],
  tasks: [["Order rebar for the front steps", 1, -1, "high"], ["Call the inspector about the dock", 3, 0, "high"], ["Send photos to the property manager", 1, 0, "medium"], ["Confirm stone delivery window", 2, 0, "medium"], ["Pick up form lumber", 4, 2, "medium"], ["Renew the trailer registration", null, 6, "low"]]
    .map(([title, j, d, priority]: any) => ({ id: newId(), title, job_id: j ? jid(j) : null, due_date: day(d), priority, done: false, timeframe: null, auto_key: null, completed_at: null, created_at: ts(-4) }))
    .concat([["Clean out the trailer", "Short term"], ["Price new stair forms", "Long term"], ["Photograph finished jobs", "Ongoing"]].map(([title, timeframe]) => ({ id: newId(), title, job_id: null, due_date: null as any, priority: "low", done: false, timeframe: timeframe as any, auto_key: null, completed_at: null, created_at: ts(-8) }))),
  money_snapshot: [{ id: 1, updated_at: ts(-1), data: { as_of: day(-1), invoices: [
    { ref: "S-1015", customer: "Bayside Plaza", amount: 7850, due: day(-17), days_overdue: 17 }, { ref: "S-1016", customer: "Union Mill Lofts", amount: 9400, due: day(11), days_overdue: -11 }] } }],
  contacts: [{ id: newId(), name: "Taylor Sample", company: "Example Management", next_date: day(-1), next_action: "Call", stage: "Contacted", tier: "A" }],
  vendor_overview: [], mkt_tasks: [], mkt_action_proposals: [], alert_dismissals: [],
  app_settings: [{ key: "pay_model", value: JSON.stringify({ owner_day_target: 600, work_days_per_month: 20, overhead: [{ label: "Truck", monthly: 2500 }, { label: "Insurance", monthly: 2500 }] }) }],
  estimates: [{ id: newId(), job_id: jid(10), sent_at: null, updated_at: ts(-1), created_at: ts(-2) }],
  job_checklist: [["DEMO: Break out the old steps", true, -2], ["DEMO: Load and haul debris", true, -2], ["FORMS: Set forms and check pitch", true, -1], ["FORMS: Tie rebar", false, 0], ["POUR: Pour and broom finish", false, 0], ["FINISH: Strip forms", false, 1], ["FINISH: Reset railing", false, 1]]
    .map(([label, done, d]: any, i) => ({ id: newId(), job_id: jid(1), label, done, work_date: day(d), work_time: label.startsWith("POUR") ? "09:00:00" : null, assignee: i % 2 ? "Alex" : "Mike", phase_id: null, sort: i, created_at: ts(-6) })),
  punch_list: [{ id: newId(), job_id: jid(1), title: "Touch up side wall", done: false, created_at: ts(-1) }],
  change_orders: [{ id: newId(), job_id: jid(1), co_number: 1, title: "Extra landing repair", amount: 650, status: "approved", billed: false, cost_code: null, created_at: ts(-1) }],
  payments: [{ id: newId(), job_id: jid(1), stage: "deposit", amount: 4900, paid_on: day(-14), method: "Check", created_at: ts(-14) }],
  my_rundown: [["Check forms before the truck", 0, "immediate"], ["Walk the dock with Pat", 1, "immediate"], ["Quote the walkway", 2, "short"], ["Plan spring walls", null, "long"]].map(([title, d, horizon]: any, i) => ({ id: newId(), title, notes: null, plan_date: d == null ? null : day(d), horizon, done: false, done_at: null, sort: i, created_at: ts(-2) })),
  cost_codes: [["LAB", "Labor"], ["MAT", "Materials"], ["EQ", "Equipment"], ["DSP", "Disposal"], ["SUB", "Subs"]].map(([code, name], i) => ({ code, name, archived: false, sort: i })),
  thm_snow_entries: [], thm_ledger: [], crew_payments: [], time_clock: [],
};

const stmtJobs = [{ id: jid(2), name: "Maple Court Drainage", location: "22 Sample Street", status: "progress", holder: "isola", deal: "split", direction: "isola_owes_thm", settled: false, estimate: true, paid_date: null, total: 1240,
  lines: [{ kind: "split", label: "Half of the net", detail: "Sample numbers", amount: 990, estimate: true }, { kind: "equipment", label: "Excavator", detail: "Half day", amount: 250, estimate: false }] }];
export const rpc: Record<string, any> = {
  crew_thm_statement: { jobs: stmtJobs, owed_to_thm: 1240, owed_to_isola: 0, net: 1240, waiting: 0 },
  partner_statement: { partner: { code: "NF", short_name: "Nature's Frontier", split_pct: 50 }, jobs: [], owed_to_partner: 0, net: 0, waiting: 0 },
};
