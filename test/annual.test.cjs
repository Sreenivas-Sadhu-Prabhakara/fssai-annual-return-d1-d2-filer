"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const A = require("../assets/annual.js");
const R = require("../assets/rules.js");

/* Any rate or date in these tests is INVENTED FOR THE TESTS. The shipped parameter file
   carries no figures at all — the guard tests at the bottom hold that true. */

const CATS = ["Dairy products and analogues", "Beverages"];

function entry(over) {
  return Object.assign({ id: "e", product: "Mango pulp", category: "Beverages", packaging: "Tin 850 g", qty: "100", unit: "kg" }, over);
}
function period(entries, over) {
  return Object.assign({ id: "p1", label: "2025-26", endISO: "2026-03-31", entries: entries }, over);
}
function confirmedParams(over) {
  const byId = {};
  R.PARAMS.forEach((p) => { byId[p.id] = Object.assign({}, p); });
  const set = (id, value) => Object.assign(byId[id], { value, source: "test fixture", effectiveDate: "2026-01-01", confirmed: true });
  set("d1_due", "05-31");
  set("fee_start", "day-after-due");
  set("fee_per_day", "100");          // invented for the test
  set("fee_cap_mode", "uncapped");
  Object.keys(over || {}).forEach((id) => Object.assign(byId[id], over[id]));
  return byId;
}

/* ---------------------------------------------------------------------- exact decimals */

test("quantities parse to exact integer minor units, never floats", () => {
  assert.equal(A.parseMinor("1,250.125", 3).minor, 1250125);
  assert.equal(A.parseMinor("0.1", 3).minor, 100);
  assert.equal(A.parseMinor("1234567.891", 3).minor, 1234567891);
  // 0.1 + 0.2 in thousandths is exactly 300, where binary floats give 0.30000000000000004
  assert.equal(A.parseMinor("0.1", 3).minor + A.parseMinor("0.2", 3).minor, 300);
  assert.equal(A.parseMinor("  ", 3).empty, true);
  assert.equal(A.parseMinor("", 3).minor, null);
  assert.match(A.parseMinor("-5", 3).error, /not a quantity/);
  assert.match(A.parseMinor("1.5", 0).error, /whole number/);
  assert.match(A.parseMinor("1.2345", 3).error, /more than 3 decimal places/);
  assert.equal(A.formatMinor(1250125, 3), "1,250.125");
  assert.equal(A.formatMinor(5, 3), "0.005");
  assert.equal(A.formatMinor(12345678, 0), "1,23,45,678");
  assert.equal(A.formatRupees(100 * 100), "₹100.00");
});

/* ------------------------------------------------------------------------- the calendar */

test("dates are whole-day arithmetic with no timezone and no invalid dates", () => {
  assert.equal(A.dayOf("2026-02-30"), null);
  assert.equal(A.dayOf("2026-02-29"), null);
  assert.ok(A.dayOf("2024-02-29") != null);
  assert.equal(A.dayOf("31-05-2026"), null);
  assert.equal(A.dayDiff("2026-05-31", "2026-06-10"), 10);
  assert.equal(A.dayDiff("2026-05-31", "2026-05-31"), 0);
  assert.equal(A.dayDiff("2025-12-31", "2026-01-01"), 1);
});

test("the due date is the first occurrence of the due month-day on or after the period end", () => {
  assert.equal(A.dueDateFor("2026-03-31", "05-31"), "2026-05-31");
  assert.equal(A.dueDateFor("2026-06-30", "05-31"), "2027-05-31");
  assert.equal(A.dueDateFor("2026-05-31", "05-31"), "2026-05-31");
  assert.equal(A.dueDateFor("not a date", "05-31"), null);
  assert.equal(A.dueDateFor("2026-03-31", "31-05"), null);
  assert.equal(A.dueDateFor("2026-03-31", ""), null);
});

/* ------------------------------------------------------- THE GUARD: no data, no return */

test("an empty tool cannot emit a return", () => {
  const per = period([]);
  const rep = A.aggregate(per, CATS);
  assert.equal(rep.state, A.NOT_ENTERED);
  const emit = A.canEmit(rep, per);
  assert.equal(emit.ok, false);
  assert.equal(emit.kind, null);
  assert.match(emit.reasons[0], /No production data recorded/);
  assert.match(emit.reasons[0], /false declaration/);
  assert.equal(rep.byProduct.length, 0);
  assert.equal(rep.byPackaging.length, 0);
});

test("a half-filled nil declaration is still not-entered", () => {
  for (const nil of [
    { declared: true },
    { declared: true, by: "A. Operator" },
    { declared: true, by: "", on: "2026-05-01" },
    { declared: false, by: "A. Operator", on: "2026-05-01" },
    { declared: true, by: "A. Operator", on: "not a date" }
  ]) {
    const per = period([], { nil });
    assert.equal(A.periodState(per), A.NOT_ENTERED);
    assert.equal(A.canEmit(A.aggregate(per, CATS), per).ok, false);
  }
});

test("an affirmative nil declaration — and only that — produces a nil return", () => {
  const per = period([], { nil: { declared: true, by: "A. Operator", on: "2026-05-01" } });
  assert.equal(A.periodState(per), A.DECLARED_NIL);
  const emit = A.canEmit(A.aggregate(per, CATS), per);
  assert.equal(emit.ok, true);
  assert.equal(emit.kind, "nil");
});

test("a nil declaration with entries recorded is a conflict, not a return", () => {
  const per = period([entry({ id: "a" })], { nil: { declared: true, by: "A. Operator", on: "2026-05-01" } });
  assert.equal(A.periodState(per), A.RECORDED);
  const emit = A.canEmit(A.aggregate(per, CATS), per);
  assert.equal(emit.ok, false);
  assert.ok(emit.reasons.some((r) => /cannot both be true/.test(r)));
});

/* --------------------------------------------------------------------- the aggregation */

test("one product in two pack sizes: product total sums, packaging totals split", () => {
  const per = period([
    entry({ id: "a", packaging: "Tin 850 g", qty: "120.500" }),
    entry({ id: "b", packaging: "Drum 20 kg", qty: "1,000.250" })
  ]);
  const rep = A.aggregate(per, CATS);
  assert.equal(rep.blocking.length, 0, JSON.stringify(rep.blocking));
  assert.equal(rep.byProduct.length, 1);
  assert.equal(rep.byProduct[0].totalMinor, 120500 + 1000250);
  assert.equal(rep.byProduct[0].unitId, "kg");
  assert.equal(rep.byProduct[0].countedEntries, 2);
  assert.deepEqual(rep.byProduct[0].packagings, [
    { packaging: "Tin 850 g", minor: 120500 },
    { packaging: "Drum 20 kg", minor: 1000250 }
  ]);
  assert.equal(rep.byPackaging.length, 2);
  assert.equal(rep.byPackaging[0].totalMinor, 120500);
  assert.equal(rep.byPackaging[1].totalMinor, 1000250);
  assert.equal(rep.reconciliation.ok, true);
  assert.deepEqual(rep.reconciliation.perUnit, [
    { unitId: "kg", entriesMinor: 1120750, productMinor: 1120750, packagingMinor: 1120750, ok: true }
  ]);
  assert.equal(A.canEmit(rep, per).kind, "figures");
});

test("two units for one product is refused, not converted", () => {
  const per = period([
    entry({ id: "a", qty: "500", unit: "kg" }),
    entry({ id: "b", qty: "2", unit: "t" })   // 2 t is 2000 kg, but this tool will not say so
  ]);
  const rep = A.aggregate(per, CATS);
  const d = rep.defects.find((x) => x.code === "unit-mismatch");
  assert.ok(d, "expected a unit-mismatch defect");
  assert.equal(d.severity, "block");
  assert.match(d.message, /does not convert between units/);
  assert.equal(rep.byProduct[0].totalMinor, null);
  assert.equal(rep.byProduct[0].refused, true);
  assert.equal(rep.byPackaging.length, 0, "a refused product contributes nothing");
  assert.equal(rep.excluded.length, 2);
  assert.equal(rep.reconciliation.ok, true, "a refused line must not break reconciliation");
  const emit = A.canEmit(rep, per);
  assert.equal(emit.ok, false);
  assert.ok(emit.reasons.some((r) => /does not convert/.test(r)));
});

test("mass against volume says why it cannot be related at all", () => {
  const rep = A.aggregate(period([entry({ id: "a", qty: "5", unit: "kg" }), entry({ id: "b", qty: "5", unit: "l" })]), CATS);
  assert.match(rep.defects.find((x) => x.code === "unit-mismatch").message, /declared density/);
});

test("a packaging type with no quantity blocks the return and is never read as zero", () => {
  const per = period([
    entry({ id: "a", packaging: "Tin 850 g", qty: "120" }),
    entry({ id: "b", packaging: "Pouch 200 ml", qty: "" })
  ]);
  const rep = A.aggregate(per, CATS);
  const d = rep.defects.find((x) => x.code === "quantity-missing");
  assert.ok(d);
  assert.equal(d.severity, "block");
  assert.match(d.message, /Pouch 200 ml/);
  assert.match(d.message, /blank is not a zero/);
  assert.equal(rep.byProduct[0].totalMinor, 120000, "the good entry still totals");
  assert.equal(rep.countedEntries, 1);
  assert.equal(rep.byPackaging.length, 1, "the blank packaging line is not invented as 0");
  assert.equal(A.canEmit(rep, per).ok, false);
  assert.equal(rep.reconciliation.ok, true);
});

test("a quantity recorded as zero is flagged but allowed through as a declaration", () => {
  const rep = A.aggregate(period([entry({ id: "a", qty: "0" })]), CATS);
  assert.equal(rep.blocking.length, 0);
  assert.ok(rep.warnings.some((w) => w.code === "quantity-zero"));
  assert.equal(rep.byProduct[0].totalMinor, 0);
});

test("a product outside the licence's declared categories is flagged, not dropped", () => {
  const per = period([
    entry({ id: "a", product: "Mango pulp", category: "Beverages", qty: "100" }),
    entry({ id: "b", product: "Chicken nuggets", category: "Meat and meat products", qty: "250" })
  ]);
  const rep = A.aggregate(per, CATS);
  const line = rep.byProduct.find((l) => l.product === "Chicken nuggets");
  assert.ok(line, "the line must still be present");
  assert.equal(line.categoryKnown, false);
  assert.equal(line.totalMinor, 250000, "it stays in the totals");
  const d = rep.defects.find((x) => x.code === "category-not-declared");
  assert.equal(d.severity, "warn");
  assert.match(d.message, /not among the product categories recorded for this licence/);
  assert.equal(rep.reconciliation.perUnit[0].entriesMinor, 350000);
  assert.equal(A.canEmit(rep, per).ok, true, "a flag does not block — but it is on the sheet");
});

test("a blank category is reported as unchecked, never as clear", () => {
  const rep = A.aggregate(period([entry({ id: "a", category: "" })]), CATS);
  assert.equal(rep.byProduct[0].categoryKnown, null);
  assert.match(rep.defects.find((x) => x.code === "category-blank").message, /unchecked, not as clear/);
});

test("with no categories recorded for the licence nothing is validated, and it shows", () => {
  const rep = A.aggregate(period([entry({ id: "a" })]), []);
  assert.equal(rep.categoriesDeclared, 0);
  assert.equal(rep.byProduct[0].categoryKnown, false);
});

test("an unknown unit is reported, not guessed", () => {
  const rep = A.aggregate(period([entry({ id: "a", unit: "quintal" })]), CATS);
  const d = rep.defects.find((x) => x.code === "unknown-unit");
  assert.equal(d.severity, "block");
  assert.match(d.message, /quintal/);
  assert.equal(rep.countedEntries, 0);
});

test("a quantity with no product name cannot go on a return", () => {
  const rep = A.aggregate(period([entry({ id: "a", product: "  " })]), CATS);
  assert.equal(rep.defects.find((x) => x.code === "product-missing").severity, "block");
});

test("the same product name in two cases is one line; two categories stay two lines", () => {
  let rep = A.aggregate(period([entry({ id: "a", product: "Mango Pulp" }), entry({ id: "b", product: "mango pulp" })]), CATS);
  assert.equal(rep.byProduct.length, 1);
  assert.equal(rep.byProduct[0].totalMinor, 200000);
  rep = A.aggregate(period([entry({ id: "a", category: "Beverages" }), entry({ id: "b", category: "Dairy products and analogues" })]), CATS);
  assert.equal(rep.byProduct.length, 2, "two categories for one name are shown, not merged away");
});

test("totals reproduce identically twice", () => {
  const per = period([
    entry({ id: "a", qty: "120.500", packaging: "Tin 850 g" }),
    entry({ id: "b", qty: "1000.250", packaging: "Drum 20 kg" }),
    entry({ id: "c", product: "Buffalo milk", category: "Dairy products and analogues", qty: "4000", unit: "l", packaging: "Can 40 L" }),
    entry({ id: "d", product: "Chicken nuggets", category: "Meat and meat products", qty: "250", packaging: "Carton 5 kg" })
  ]);
  const strip = (r) => JSON.stringify({
    byProduct: r.byProduct.map((l) => [l.product, l.category, l.unitId, l.totalMinor, l.packagings]),
    byPackaging: r.byPackaging.map((p) => [p.packaging, p.unitId, p.totalMinor, p.products]),
    recon: r.reconciliation,
    defects: r.defects.map((d) => d.code + "|" + d.message)
  });
  const first = strip(A.aggregate(per, CATS));
  const second = strip(A.aggregate(per, CATS));
  assert.equal(first, second);
  const rep = A.aggregate(per, CATS);
  assert.equal(rep.reconciliation.ok, true);
  assert.deepEqual(rep.reconciliation.perUnit.map((u) => [u.unitId, u.entriesMinor]), [["kg", 1370750], ["l", 4000000]]);
});

test("packaging totals never merge two units under one packaging name", () => {
  const rep = A.aggregate(period([
    entry({ id: "a", product: "Mango pulp", qty: "10", unit: "kg", packaging: "Carton" }),
    entry({ id: "b", product: "Mango drink", qty: "10", unit: "l", packaging: "Carton" })
  ]), CATS);
  assert.equal(rep.byPackaging.length, 2);
  assert.deepEqual(rep.byPackaging.map((p) => p.unitId).sort(), ["kg", "l"]);
  assert.equal(rep.reconciliation.ok, true);
});

/* -------------------------------------------------------------------- the late-fee meter */

test("the late-fee meter shows no amount until every parameter is confirmed", () => {
  const byId = {};
  R.PARAMS.forEach((p) => { byId[p.id] = Object.assign({}, p); });
  const blocked = A.lateFee(byId, "2026-05-31", "2026-07-10");
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.amountMinor, undefined);
  assert.equal(blocked.draft, true);
  assert.ok(blocked.missing.length >= 3);
  assert.match(blocked.message, /blocked/);

  // value + source + date but no tick is still blocked
  const untick = confirmedParams({ fee_per_day: { confirmed: false } });
  assert.equal(A.lateFee(untick, "2026-05-31", "2026-07-10").status, "blocked");
  assert.ok(A.lateFee(untick, "2026-05-31", "2026-07-10").missing.some((m) => /confirmation tick/.test(m.errors.join())));

  // value + tick but no source is still blocked
  const nosrc = confirmedParams({ fee_per_day: { source: "" } });
  assert.equal(A.lateFee(nosrc, "2026-05-31", "2026-07-10").status, "blocked");
});

test("a confirmed late fee shows days, amount and its derivation", () => {
  const r = A.lateFee(confirmedParams(), "2026-05-31", "2026-07-10");
  assert.equal(r.status, "late");
  assert.equal(r.draft, true, "the meter is always DRAFT");
  assert.equal(r.days, 40);
  assert.equal(r.perDayMinor, 10000);
  assert.equal(r.amountMinor, 400000);
  assert.equal(r.capApplied, false);
  assert.match(r.derivation, /40 day\(s\) late × ₹100\.00 per day = ₹4,000\.00/);
  assert.match(r.derivation, /day after the due date/);
  assert.equal(r.sources.length, 3);
});

test("the day the fee starts accruing changes the amount by exactly one day", () => {
  const after = A.lateFee(confirmedParams(), "2026-05-31", "2026-06-01");
  const onDue = A.lateFee(confirmedParams({ fee_start: { value: "due-date" } }), "2026-05-31", "2026-06-01");
  assert.equal(after.days, 1);
  assert.equal(onDue.days, 2);
  assert.equal(onDue.amountMinor - after.amountMinor, 10000);
});

test("a cap stops the meter; an uncapped fee keeps running", () => {
  const capped = confirmedParams({
    fee_cap_mode: { value: "capped" },
    fee_cap_amount: { value: "2000", source: "test fixture", effectiveDate: "2026-01-01", confirmed: true }
  });
  const r = A.lateFee(capped, "2026-05-31", "2026-07-10");
  assert.equal(r.grossMinor, 400000);
  assert.equal(r.capMinor, 200000);
  assert.equal(r.amountMinor, 200000);
  assert.equal(r.capApplied, true);
  assert.match(r.derivation, /capped at ₹2,000\.00/);
  // "capped" chosen but the cap amount left unconfirmed must block, never fall back to uncapped
  const half = confirmedParams({ fee_cap_mode: { value: "capped" } });
  assert.equal(A.lateFee(half, "2026-05-31", "2026-07-10").status, "blocked");
  assert.match(A.lateFee(confirmedParams(), "2026-05-31", "2026-07-10").derivation, /no cap recorded/);
});

test("before the due date there is no fee, and no due date means no figure at all", () => {
  const r = A.lateFee(confirmedParams(), "2026-05-31", "2026-05-20");
  assert.equal(r.status, "not-late");
  assert.equal(r.days, 0);
  assert.equal(r.amountMinor, undefined);
  assert.equal(A.lateFee(confirmedParams(), "", "2026-07-10").status, "no-due-date");
  assert.equal(A.lateFee(confirmedParams(), "2026-05-31", "10/07/2026").status, "no-due-date");
});

/* ------------------------------------------------------------------- deadline watchdog */

test("the watchdog covers every licence and period, and never marks anything filed itself", () => {
  const licences = [
    { id: "l1", licenceNo: "1234", name: "A Foods", form: "D1", categories: CATS, periods: [period([entry({ id: "a" })])] },
    {
      // A milk unit saved as Form D2 by the earlier version of this tool.
      id: "l2", licenceNo: "5678", name: "B Dairy", form: "D2", categories: CATS, periods: [
        { id: "o1", label: "2019-20 H1", half: 1, endISO: "2019-09-30", entries: [] },
        { id: "o2", label: "2019-20 H2", half: 2, endISO: "2020-03-31", entries: [], filed: { confirmed: true, onISO: "2020-04-20", reference: "ACK-0" } },
        { id: "h1", label: "H1", half: 1, endISO: "2025-09-30", entries: [] },
        { id: "h2", label: "H2", half: 2, endISO: "2026-03-31", entries: [entry({ id: "b", unit: "l", qty: "10" })], filed: { confirmed: true, onISO: "2026-06-01", reference: "ACK-1" } }
      ]
    }
  ];
  const byId = confirmedParams({
    d2_due_h1: { value: "10-31", source: "test fixture", effectiveDate: "2019-01-01", confirmed: true }
  });
  const rows = A.watchdog(licences, byId, "2026-06-10");
  assert.equal(rows.length, 5);
  assert.equal(rows[0].dueISO, "2026-05-31");
  assert.equal(rows[0].overdue, true);
  assert.equal(rows[0].daysToGo, -10);
  assert.equal(rows[0].filed, false, "nothing is filed unless the operator says so");
  // Periods that ended by 31 March 2020 keep Form D2 and its own due dates.
  assert.equal(rows[1].form, "D2");
  assert.equal(rows[1].dueISO, "2019-10-31");
  assert.equal(rows[2].form, "D2");
  assert.equal(rows[2].dueUnknown, true, "Form D2 second-half due date was never confirmed");
  assert.match(rows[2].dueUnknownReason, /Form D2 is not confirmed/);
  assert.equal(rows[2].filedRef, "ACK-0");
  // Later periods are Form D1 periods, due on the D1 date, and say why.
  assert.equal(rows[3].form, "D1");
  assert.equal(rows[3].savedForm, "D2");
  assert.match(rows[3].formNote, /Form D2 ended/);
  assert.doesNotMatch(rows[3].formNote, /this period is a Form D1 return/, "half a year is not a return of its own");
  assert.match(rows[3].formNote, /no return of its own/);
  assert.equal(rows[3].dueISO, "2026-05-31");
  assert.equal(rows[3].canEmit, false);
  assert.equal(rows[4].form, "D1");
  assert.equal(rows[4].dueISO, "2026-05-31");
  assert.equal(rows[4].filed, true);
  assert.equal(rows[4].filedRef, "ACK-1");
  assert.equal(rows[4].canEmit, false, "a half-year after Form D2 ended is not a return of its own");
  assert.equal(A.dueParamIdFor("D2", 2), "d2_due_h2");
  assert.equal(A.dueParamIdFor("D1"), "d1_due");
  // The same half-year still says so after the licence is switched to Form D1.
  licences[1].form = "D1";
  assert.match(A.watchdog(licences, byId, "2026-06-10")[3].formNote, /no return of its own/);
  // A full-year period on a saved Form D2 licence is a Form D1 return.
  licences[1].form = "D2";
  licences[1].periods.push({ id: "y", label: "2025-26", endISO: "2026-03-31", entries: [] });
  assert.match(A.watchdog(licences, byId, "2026-06-10")[5].formNote, /this period is a Form D1 return/);
});

test("Form D2 is picked by the period end: 31 March 2020 is the last D2 period, 1 April 2020 starts Form D1", () => {
  assert.equal(R.D2_ENDED.lastPeriodEnd, "2020-03-31");
  assert.match(R.D2_ENDED.source, /^https:\/\/fssai\.gov\.in\//);
  assert.equal(A.formForPeriod("D2", { endISO: "2020-03-31", half: 2 }), "D2");
  assert.equal(A.formForPeriod("D2", { endISO: "2020-04-01", half: 1 }), "D1");
  assert.equal(A.formForPeriod("D2", { endISO: "2021-03-31" }), "D1");
  assert.equal(A.formForPeriod("D1", { endISO: "2020-03-31" }), "D1", "a D1 licence stays D1");
  // After the owner switches a D2 licence to D1, its old half-year periods keep Form D2.
  assert.equal(A.formForPeriod("D1", { endISO: "2019-09-30", half: 1 }), "D2");
  assert.equal(A.formForPeriod("D2", { endISO: "not a date", half: 1 }), "D1");
  assert.equal(A.halfYearAfterD2({ endISO: "2020-03-31", half: 2 }), false);
  assert.equal(A.halfYearAfterD2({ endISO: "2020-09-30", half: 1 }), true);
  assert.equal(A.halfYearAfterD2({ endISO: "2026-03-31" }), false);
});

test("a half-year period after Form D2 ended is refused a sheet, its figures kept", () => {
  const p = period([entry({ id: "a" })], { endISO: "2025-09-30", half: 1 });
  const rep = A.aggregate(p, CATS);
  const r = A.canEmit(rep, p);
  assert.equal(r.ok, false);
  assert.ok(r.reasons.some((x) => /Form D2 applies only to periods that ended on or before 2020-03-31/.test(x)));
  assert.equal(rep.byProduct[0].totalMinor, 100000, "the figures are still there, unchanged");
  const old = period([entry({ id: "a" })], { endISO: "2020-03-31", half: 2 });
  assert.equal(A.canEmit(A.aggregate(old, CATS), old).ok, true, "a 2019-20 Form D2 period still prepares");
});

test("a missed return suspends the licence from a due date of 10 March 2026, not before", () => {
  assert.equal(R.SUSPENSION.from, "2026-03-10");
  const before = A.suspension("2026-03-09", "2026-12-28", false);
  assert.equal(before.applies, false);
  assert.equal(before.olderRule, true);
  assert.match(before.text, /check on FoSCoS/);
  const first = A.suspension("2026-03-10", "2026-03-11", false);
  assert.equal(first.applies, true);
  assert.match(first.text, /deemed suspended/);
  assert.equal(A.suspension("2026-05-31", "2026-05-31", false).applies, false, "the due date itself is in time");
  assert.equal(A.suspension("2026-05-31", "2026-06-01", false).applies, true);
  assert.equal(A.suspension("2026-05-31", "2026-06-01", true).applies, false, "a return the operator filed suspends nothing");
  assert.equal(A.suspension("2026-05-31", "2026-06-01", true).text, undefined);
  const rows = A.watchdog([{ id: "l", form: "D1", categories: CATS, periods: [period([entry({ id: "a" })])] }], confirmedParams(), "2026-06-01");
  assert.equal(rows[0].suspension.applies, true);
});

test("who must file is stated, with a source, and a restaurant is told it does not", () => {
  assert.match(R.WHO_FILES.text, /manufacture or process, repack, relabel, import/);
  assert.match(R.WHO_FILES.text, /Not required: restaurants/);
  assert.ok(R.WHO_FILES.sources.length >= 1 && R.WHO_FILES.sources.every((s) => /^https:\/\//.test(s)));
  assert.match(R.FORMS.D2.label, /up to 31 March 2020 only/);
});

/* ----------------------------------------------------------- guards on the shipped data */

test("the shipped parameter file states no figure at all", () => {
  R.PARAMS.forEach((p) => {
    assert.equal(p.value, null, p.id + " must ship blank");
    assert.equal(p.source, "", p.id + " must ship with no source");
    assert.equal(p.effectiveDate, "", p.id + " must ship with no effective date");
    assert.equal(p.confirmed, false, p.id + " must ship unconfirmed");
    assert.equal(A.isConfirmed(p), false);
  });
  const text = fs.readFileSync(path.join(__dirname, "..", "assets", "rules.js"), "utf8");
  assert.ok(!/Rs\.?\s*100\b|₹\s*100\b/.test(text), "no rate may be stated in the data file");
  assert.ok(!/\bsection\s+\d|\bRule\s+\d|\bRegulation\s+\d+\.\d/i.test(text), "no section or rule number may be stated");
  assert.ok(/Licensing and Registration of Food Businesses\) Regulations, 2011/.test(text), "the real instrument must be named");
});

test("the figure sheet is labelled as this tool's own layout, in the data file and the page", () => {
  assert.match(R.LAYOUT.notice, /own working layout/);
  assert.match(R.LAYOUT.notice, /not Form D1 or Form D2/);
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(/own working layout/.test(html), "the page must say so too");
  const readme = fs.readFileSync(path.join(__dirname, "..", "README.md"), "utf8");
  assert.ok(/own working layout/.test(readme), "the README must say so too");
});

test("every <option> in the page and in the app carries an explicit value", () => {
  // An <option> with no value="" submits its own label text.
  let seen = 0;
  for (const f of ["index.html", path.join("assets", "app.js")]) {
    const src = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    (src.match(/<option\b[^>]*>/g) || []).forEach((o) => {
      seen++;
      assert.match(o, /\svalue="/, "option without an explicit value in " + f + ": " + o);
    });
  }
  assert.ok(seen >= 5, "expected the page and app to build several options, saw " + seen);
});
