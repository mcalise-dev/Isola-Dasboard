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
  J(17, 4, "Office Park Patch", "Asphalt", "complete", 2900, { completed_date: day(-70), invoiced_date: day(-69), paid_date: day(-30), paid_amount: 2900, qbo_invoice_ref: "S-1009" }),
  J(18, 5, "Church Steps", "Concrete stairs", "complete", 6100, { completed_date: day(-90), invoiced_date: day(-88), paid_date: day(-20), paid_amount: 6100, qbo_invoice_ref: "S-1007", mike_days: 3 }),
  J(20, 4, "Sample Park Drain Tie-in", "Drainage", "complete", 9800, { completed_date: day(-12), invoiced_date: day(-11), paid_date: day(-4), paid_amount: 9800, qbo_invoice_ref: "S-1020", partner: "THM", thm_deal: "split" }),
  J(21, 1, "Maple Court Window Caulking", "Water abatement", "complete", 4800, { completed_date: day(-15), invoiced_date: day(-14), paid_date: day(-6), paid_amount: 4800, qbo_invoice_ref: "S-1021", partner: "NF", thm_deal: "split", partner_share: 1525 }),
  J(22, 2, "Bayside Planter Stone", "Drainage", "complete", 3900, { completed_date: day(-9), invoiced_date: day(-8), paid_date: day(-2), paid_amount: 3900, qbo_invoice_ref: "S-1022" }),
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
  cost(20, -13, "Materials", "Sample Supply Co", null, 1450), cost(20, -13, "Labor", null, "Alex", 400), cost(20, -12, "Labor", null, "Alex", 400), cost(20, -12, "THM", "THM", null, 750), cost(20, -12, "Equipment / Rental", "Isola (Kubota)", null, 250, { notes: "Kubota on site about an hour" }),
  cost(21, -16, "Materials", "Sample Supply Co", null, 390), cost(21, -15, "Labor", null, "Robin", 340), cost(21, -15, "Labor", null, "Mike", 1020),
  cost(22, -9, "Materials", "Sample Supply Co", null, 880), cost(22, -9, "Labor", null, "Alex", 420), cost(22, -9, "Equipment / Rental", "Isola", null, 500, { notes: "Machine charge, machine on site" }),
  { ...cost(1, 0, "Materials", null, null, 0), category: null, amount: null, status: "pending" },
];
const spentOn = (id: string) => job_costs.filter((c) => c.job_id === id).reduce((a, c) => a + (Number(c.amount) || 0), 0);

const ent = (d: number, j: number | null, x: any) => ({ id: newId(), entry_date: day(d), job_id: j ? jid(j) : null, label: null, notes: null, assignee: null, assignees: [], sort: 0, item_type: "crew", vendor_id: null, company: null, qty: null,
  start_time: null, end_time: null, status: "scheduled", phase_id: null, created_at: ts(-5), updated_at: ts(-5), ...x });

export const db: Record<string, any[]> = {
  jobs, job_costs, customers: cust,
  workers: [{ id: newId(), name: "Mike", is_owner: true, is_thm: false, active: true, rate: 85, rate_type: "hourly" }, { id: newId(), name: "Alex", is_owner: false, is_thm: false, active: true, rate: 45, rate_type: "hourly" }, { id: newId(), name: "Robin", is_owner: false, is_thm: false, active: true, rate: 40, rate_type: "hourly" }],
  job_financials: jobs.map((j) => { const co = j.id === jid(1) ? 650 : 0; const paid = j.id === jid(18) ? 7334 : j.paid_date ? Number(j.price_amount) : j.id === jid(1) ? 4900 : 0; const total = (Number(j.price_amount) || 0) + co;
    return { job_id: j.id, job_name: j.job_name, customer: j.customer, status: j.status, completed_date: j.completed_date, contract_base: j.price_amount, contract_total: total, paid_to_date: paid, balance_due: total - paid, partner: j.partner, partner_share: Number(j.partner_share) || 0, change_orders: co, actual_cost: spentOn(j.id), net_profit: total - spentOn(j.id), net_to_isola: total - spentOn(j.id) - (Number(j.partner_share) || 0), work_type: j.job, qbo_invoice_ref: j.qbo_invoice_ref, invoiced_date: j.invoiced_date, estimated_cost: null, spent: spentOn(j.id) }; }),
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
    { ref: "S-1015", customer: "Bayside Plaza", amount: 7850, due: day(-17), days_overdue: 17 }, { ref: "S-1016", customer: "Union Mill Lofts", amount: 9400, due: day(11), days_overdue: -11 }, { ref: "Harborview Condos", customer: "Harborview Condos", amount: 6000, due: day(-4), days_overdue: 4 }] } }],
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
// ---- crew app (sample) ---- who is signed in: ?as=alex (crew), tyler (THM), mike (owner preview)
const who = () => { if (typeof window === "undefined") return "Alex"; const q = new URLSearchParams(window.location.search).get("as"); if (q) sessionStorage.setItem("sample-as", q); const v = q ?? sessionStorage.getItem("sample-as") ?? "alex"; return v[0].toUpperCase() + v.slice(1); };
const thm = () => who() === "Tyler";
const swatch = (a: string, b: string) => "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='400' height='300'><rect width='400' height='300' fill='${a}'/><rect y='190' width='400' height='110' fill='${b}'/><text x='200' y='150' font-family='Arial' font-size='26' fill='white' text-anchor='middle'>Sample photo</text></svg>`);
const need = (j: number, kind: string, item: string, qty: string | null, source: string | null, bring_by: string | null, x: any = {}) => ({ id: newId(), job_id: jid(j), kind, item, qty, source, bring_by, notes: null, got: false, got_by: null, got_at: null, work_date: null, sort: 0, created_at: ts(-3), ...x });
db.job_needs = [
  need(1, "tool", "Demo saw", null, "Shop", "Alex"), need(1, "tool", "Magnesium floats", "2", "Shop", "Alex"), need(1, "tool", "4 ft level", null, "Shop", "Mike", { got: true, got_by: "Mike" }), need(1, "tool", "Plate compactor", null, "Sample Rentals 401-555-0188", "Mike"),
  need(1, "material", "Rebar, #4", "12 pieces", "Sample Supply Co", "Mike", { got: true, got_by: "Mike" }), need(1, "material", "2x12 form boards", "6", "Shop", "Alex"), need(1, "material", "Form release", "1 gal", "Sample Supply Co", null), need(1, "material", "Curing blankets", "4", "Shop", "Mike", { work_date: day(1) }),
  need(2, "tool", "Laser level", null, "Shop", "Robin"), need(2, "tool", "Trench shovel", "2", "Shop", "Robin"), need(2, "material", "6 in. pipe", "80 ft", "Sample Supply Co", "Robin"), need(2, "material", "Filter fabric", "1 roll", "Shop", "Robin"),
];
db.jobs.find((j) => j.id === jid(1))!.crew_notes = "Gate code is on the box by the side door.\nDo not block the fire lane.\nTenants use the side entry all day.";
db.tasks.forEach((t: any, i: number) => { t.crew_visible = i === 3 || i === 4; });
db.tasks.push({ id: newId(), title: "Take a photo of the finished forms", job_id: jid(1), due_date: day(0), priority: "medium", done: false, crew_visible: true, timeframe: null, auto_key: null, completed_at: null, created_at: ts(-1) });
db.punch_list.push({ id: newId(), job_id: jid(1), item: "Touch up the side wall", title: "Touch up the side wall", done: false, due_date: null, priority: null, notes: null, created_at: ts(-1) } as any); db.punch_list.shift();
db.job_places = [{ id: newId(), job_id: jid(1), kind: "disposal", label: "Dump", name: "Sample Transfer Station", address: "9 Example Road, Exampletown", phone: "401-555-0199", notes: "Closes at 3", sort: 0 }, { id: newId(), job_id: jid(1), kind: "pickup", label: "Pickup", name: "Sample Supply Co", address: "40 Example Avenue, Exampletown", phone: null, notes: null, sort: 1 }];
db.workers.push({ id: newId(), name: "Sam", is_owner: false, is_thm: false, active: true, rate: 30, rate_type: "hourly" });
db.app_users = [["Alex", "alex"], ["Robin", "robin"]].map(([n, username]) => ({ user_id: newId(), role: "crew", worker_id: db.workers.find((w) => w.name === n)!.id, username, active: true }));
db.crew_updates = [{ id: newId(), job_id: jid(1), body: "Truck is set for 9. Be there by 7 so the forms are checked before it shows up.", photos: [swatch("#5B6B73", "#8C8C84")], created_at: new Date(new Date().setHours(6, 40, 0, 0)).toISOString() }];
db.siteline_updates = [{ id: newId(), job_id: jid(1), update_date: day(-1), body: "We removed the old front steps and hauled the debris away. Forms go in next.", photo_b64: null, photos: [], daily_log_id: null, created_at: ts(-1, 16), publish_at: ts(-1, 18), notified_at: null }];
db.siteline_shares = [{ job_id: jid(1), token: "sample", created_at: ts(-10), viewed_at: ts(-1), last_viewed_at: ts(-1), view_count: 4 }];
db.siteline_settings = [];
db.siteline_shares.push(...db.jobs.filter((j) => j.id !== jid(1) && j.id !== jid(7)).map((j, i) => ({ job_id: j.id, token: "sample" + i, created_at: ts(-10), viewed_at: null, last_viewed_at: null, view_count: 0 })) as any[]);
const cid = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
db.properties = [[1, "Harborview Main Building", "11 Sample Street"], [2, "Maple Court East", "22 Sample Street"], [4, "Union Mill North", "44 Sample Street"], [5, "Lot C", "55 Sample Street"]].map(([c, label, address]: any) => ({ id: newId(), customer_id: cid(c), label, address, city: "Exampletown", state: "RI" }));
const cp = (x: any) => ({ id: newId(), token: "sample", label: null, welcome_name: null, title: null, customer_ids: [], property_ids: [], include_job_ids: [], exclude_job_ids: [], pending_job_ids: [], recent_days: 60, active: true, created_at: ts(-30), last_viewed_at: null, view_count: 0, notify_emails: [], ...x });
db.siteline_contact_portals = [
  cp({ label: "Dana Sample", welcome_name: "Dana", title: "Harborview Condos", customer_ids: [cid(1)], exclude_job_ids: [jid(19)], pending_job_ids: [jid(6)], view_count: 12, last_viewed_at: ts(-1), notify_emails: ["dana@example.com", "super@example.com"] }),
  cp({ label: "Chris Sample", welcome_name: "Chris", title: "Maple Court Apartments", include_job_ids: [jid(2), jid(7), jid(14)], view_count: 3, last_viewed_at: ts(-6), notify_emails: ["sample2@example.com"] }),
  cp({ label: "Pat Sample", welcome_name: "Pat", title: "Bayside Plaza", include_job_ids: [jid(3), jid(15)] }),
  cp({ label: "Lee Sample", welcome_name: "Lee", title: "Union Mill Lofts", customer_ids: [cid(4)], active: false, view_count: 1, last_viewed_at: ts(-40) }),
];
db.customer_contacts = [{ id: newId(), customer_id: cid(1), name: "Morgan Sample", role: "Bookkeeper", email: "books@example.com", phone: null, is_billing: true, sort: 0 }];
const pa = (x: any) => ({ id: newId(), property_id: null, job_id: null, invite_name: null, name: null, email: null, phone: null, role: null, invite_token: "sample", invite_expires_at: ts(4), claimed_at: null, last_login_at: null, active: true, created_at: ts(-3), invite_email: null, emailed_at: null, ...x });
db.portal_access = [pa({ customer_id: cid(1), name: "Morgan Sample", email: "books@example.com", claimed_at: ts(-20), last_login_at: ts(-2) }), pa({ customer_id: cid(5), invite_name: "Jordan Sample" })];
db.siteline_portal_links = [{ email: "sample2@example.com", last_viewed_at: ts(-8), view_count: 2 }];
db.customers.forEach((c: any) => { if (c.id === cid(6)) c.email = null; });
const J_ = (id: string) => db.jobs.find((j) => j.id === id) as any;
const crewOn = (id: string, d?: string) => { const n = thm() ? "Robin" : who(); return who() === "Mike" || db.schedule_entries.some((s) => s.job_id === id && (!d || s.entry_date === d) && s.assignees.includes(n)); };
const visits = (from: string, to: string) => { const seen = new Set<string>(); return db.schedule_entries.filter((s) => s.assignees.length && s.entry_date >= from && s.entry_date <= to && crewOn(s.job_id, s.entry_date) && !seen.has(s.job_id + s.entry_date) && seen.add(s.job_id + s.entry_date)).map((s) => { const j = J_(s.job_id); const l = db.job_needs.filter((n) => n.job_id === j.id && (!n.work_date || n.work_date === s.entry_date)); const k = db.job_checklist.filter((x) => x.job_id === j.id && x.work_date === s.entry_date); const m = l.filter((n) => n.kind === "material"), tl = l.filter((n) => n.kind === "tool"); const ds = [...new Set(db.schedule_entries.filter((x) => x.job_id === j.id && x.assignees.length).map((x) => x.entry_date))].sort();
  return { date: s.entry_date, job_id: j.id, job_name: j.job_name, location: j.location, work_type: j.job, crew: s.assignee, mine: true, notes: null, steps_total: k.length, steps_done: k.filter((x) => x.done).length, mats_total: m.length, mats_got: m.filter((x) => x.got).length, tools_total: tl.length, tools_got: tl.filter((x) => x.got).length, day_no: ds.indexOf(s.entry_date) + 1, day_count: ds.length, phase: j.id === jid(1) ? { name: "Forms and pour", mine: true, crew: ["Mike", "Alex"] } : null }; }).sort((a, b) => a.date.localeCompare(b.date)); };
const openPunch = () => db.time_clock.find((t) => !t.clock_out) as any;
const hrs = (t: any) => (new Date(t.clock_out ?? Date.now()).getTime() - new Date(t.clock_in).getTime()) / 3600000;
const pt = (n: number, h: number, len: number, j: number) => { const a = new Date(ts(n, h)); return { id: newId(), job_id: jid(j), clock_in: a.toISOString(), clock_out: new Date(a.getTime() + len * 3600000).toISOString(), note: null }; };
db.time_clock.push(pt(-1, 7, 8, 1), pt(-2, 7, 8.5, 1), pt(-5, 7, 7, 13), pt(-6, 7, 8, 13));
db.time_clock.forEach((t) => { t.worker_id = db.workers.find((w) => w.name === "Alex")!.id; });
const setRow = (t: string, id: string, p: any) => { Object.assign(db[t].find((r) => r.id === id) ?? {}, p); return null; };
const money = [{ job: "Labor · 8 hrs", date: "Harborview Front Steps · Sample day 1", amount: 360 }, { job: "Labor · 8.5 hrs", date: "Harborview Front Steps · Sample day 2", amount: 382.5 }];
const pinJobs = () => db.jobs.filter((j) => j.status === "progress").map((j) => ({ id: j.id, label: j.job_name, location: j.location }));
const clockIn = (j: string) => { if (openPunch()) return { ok: false, error: "already_in" }; db.time_clock.push({ id: newId(), worker_id: db.workers.find((w) => w.name === "Alex")!.id, job_id: j, clock_in: new Date().toISOString(), clock_out: null } as any); return { ok: true }; };
const clockOut = () => { const o = openPunch(); if (!o) return { ok: false, error: "not_in" }; o.clock_out = new Date().toISOString(); return { ok: true, hours: hrs(o) }; };
const todayHrs = () => Number(db.time_clock.filter((t) => t.clock_in.slice(0, 10) === new Date().toISOString().slice(0, 10)).reduce((a, t) => a + hrs(t), 0).toFixed(2));

export const rpc: Record<string, any> = {
  crew_me: () => ({ name: who(), role: who() === "Mike" ? "owner" : "crew" }), crew_is_thm: () => thm(), crew_thm_job_list: [], crew_thm_mine: [], crew_thm_jobs: [],
  crew_visits: (a: any) => visits(a.p_from, a.p_to),
  crew_todo: () => ({ checklist: [], tasks: db.tasks.filter((t) => t.crew_visible && !t.done && t.job_id && crewOn(t.job_id)).map((t) => ({ id: t.id, title: t.title, due_date: t.due_date, job_id: t.job_id, job_name: J_(t.job_id).job_name })), punch: db.punch_list.filter((p) => !p.done && crewOn(p.job_id)).map((p) => ({ id: p.id, item: p.item, due_date: null, priority: null, job_id: p.job_id, job_name: J_(p.job_id).job_name })) }),
  crew_my_jobs: () => db.jobs.filter((j) => ["progress", "booked"].includes(j.status) && crewOn(j.id)).map((j) => ({ id: j.id, job_name: j.job_name, location: j.location, work_type: j.job, status: j.status, start_date: null, next_day: db.schedule_entries.filter((s) => s.job_id === j.id && s.entry_date >= day(0)).map((s) => s.entry_date).sort()[0] ?? null, open_items: 0, total_items: 0 })),
  crew_job: ({ p_job }: any) => { const j = J_(p_job); if (!j || !crewOn(p_job)) throw new Error("not allowed"); const f = (t: string) => db[t].filter((r) => r.job_id === p_job); return {
    job: { id: j.id, job_name: j.job_name, customer: j.customer, location: j.location, work_type: j.job, status: j.status, scope: j.scope_of_work, start_date: j.start_date, crew_notes: j.crew_notes }, me: who(), crew: p_job === jid(1) ? ["Alex", "Mike"] : ["Robin"],
    days: f("schedule_entries").filter((s) => s.assignees.length).map((s) => ({ date: s.entry_date, assignee: s.assignee, notes: null })), materials: f("job_needs").filter((n) => n.kind === "material"), tools: f("job_needs").filter((n) => n.kind === "tool"), checklist: f("job_checklist"), punch: f("punch_list"),
    tasks: f("tasks").filter((t) => t.crew_visible), photos: p_job === jid(1) ? [{ id: "ph1", phase: "Before", caption: null, photo: swatch("#6B5B4B", "#9A9A92") }] : [], places: f("job_places"),
    phases: p_job === jid(1) ? [{ id: "p1", name: "Demo", start_date: day(-2), end_date: day(-2), status: "done", crew: ["Mike", "Alex"], mine: true, items: [] }, { id: "p2", name: "Forms and pour", start_date: day(-1), end_date: day(0), status: "in progress", crew: ["Mike", "Alex"], mine: true, items: [{ kind: "material", who: "Sample Ready Mix", what: "6 yards", date: day(0), status: "2", address: null }] }, { id: "p3", name: "Railing and cleanup", start_date: day(1), end_date: day(1), status: "to do", crew: ["Alex"], mine: true, items: [] }] : [] }; },
  crew_update_feed: ({ p_job }: any) => db.crew_updates.filter((u) => (p_job ? u.job_id === p_job : crewOn(u.job_id))).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((u) => ({ ...u, photo_count: u.photos.length, photos: p_job ? u.photos : [] })),
  crew_set_checklist: (a: any) => setRow("job_checklist", a.p_id, { done: a.p_done, done_by: a.p_done ? who() : null }), crew_set_need: (a: any) => setRow("job_needs", a.p_id, { got: a.p_got, got_by: a.p_got ? who() : null }), crew_set_punch: (a: any) => setRow("punch_list", a.p_id, { done: a.p_done }), crew_set_task: (a: any) => setRow("tasks", a.p_id, { done: a.p_done }),
  crew_add_step: (a: any) => { db.job_checklist.push({ id: newId(), job_id: a.p_job, label: a.p_label, done: false, work_date: a.p_date, work_time: null, assignee: null as any, added_by: who(), phase_id: null, sort: 99, created_at: new Date().toISOString() }); return null; },
  crew_clock_status: () => { const o = openPunch(); return { open: o ? { id: o.id, job_id: o.job_id, job_name: J_(o.job_id)?.job_name, clock_in: o.clock_in } : null, jobs: db.jobs.filter((j) => j.status === "progress").map((j) => ({ id: j.id, job_name: j.job_name })), today_hours: todayHrs() }; },
  crew_clock_in: (a: any) => clockIn(a.p_job), crew_clock_out: () => clockOut(),
  crew_schedule: (a: any) => db.schedule_entries.filter((s) => s.assignees.length && s.entry_date >= a.p_from && s.entry_date <= a.p_to && (who() === "Mike" || (s.entry_date === day(0) && crewOn(s.job_id, s.entry_date)))).map((s) => ({ entry_id: s.id, entry_date: s.entry_date, job_id: s.job_id, job_name: J_(s.job_id).job_name, customer: null, location: J_(s.job_id).location, work_type: J_(s.job_id).job, label: null, notes: null, assignee: s.assignee, mine: s.assignees.includes(who()) })),
  crew_hours: () => [...db.time_clock].sort((a, b) => b.clock_in.localeCompare(a.clock_in)).map((t) => ({ id: t.id, job_name: J_(t.job_id)?.job_name, clock_in: t.clock_in, clock_out: t.clock_out, hours: Number(hrs(t).toFixed(2)) })),
  crew_balance_owed: { items: money, total: 742.5 }, crew_my_payments: { payments: [{ date: "Sample date", amount: 900, method: "Check", reference: "1001" }], paid_total: 900, paid_work: [{ job: "Labor · 20 hrs", date: "Harborview Curb Repair · Sample day", amount: 900 }], owed_total: 742.5 },
  crew_state: ({ p_pin }: any) => (p_pin === "1234" ? { ok: true, worker: { name: "Alex", rate_type: "hourly" }, open: openPunch() ? { id: openPunch().id, job_id: openPunch().job_id, clock_in: openPunch().clock_in } : null, today_hours: todayHrs(), jobs: pinJobs() } : { ok: false, error: "bad_pin" }),
  crew_owed: { ok: true, name: "Alex", items: money.map((m) => ({ ...m, hours: 8 })), total: 742.5 }, crew_punch_in: (a: any) => clockIn(a.p_job_id), crew_punch_out: () => clockOut(),
  siteline_next_publish_at: () => { const d = new Date(); const et = new Date(d.toLocaleString("en-US", { timeZone: "America/New_York" })); const off = d.getTime() - et.getTime(); if (et.getHours() >= 18) et.setDate(et.getDate() + 1); et.setHours(18, 0, 0, 0); return new Date(Math.round((et.getTime() + off) / 60000) * 60000).toISOString(); },
  crew_thm_statement: { jobs: stmtJobs, owed_to_thm: 1240, owed_to_isola: 0, net: 1240, waiting: 0 },
  partner_statement: { partner: { code: "NF", short_name: "Nature's Frontier", split_pct: 50 }, jobs: [], owed_to_partner: 0, net: 0, waiting: 0 },
};
