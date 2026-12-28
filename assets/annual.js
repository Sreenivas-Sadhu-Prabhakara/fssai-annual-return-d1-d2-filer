/* fssai-annual-return-d1-d2-filer — the engine. Pure functions: no DOM, no storage, no network.
 *
 * Three ideas run through all of it:
 *
 *  1. A period is in exactly one of three states: NOT-ENTERED (nothing recorded, and no
 *     declaration either), DECLARED-NIL (the operator has affirmatively declared that nothing
 *     was handled) or RECORDED (there are entries). A nil return may only come from
 *     DECLARED-NIL. An empty register produces "no production data recorded" — never a return.
 *  2. Quantities are integers in minor units (thousandths of a kg/litre, whole numbers for
 *     counts) and are never converted between units. Money is paise. No binary floats.
 *  3. Nothing is asserted from memory. Every figure out of here carries where it came from,
 *     and the late-fee meter is blocked outright until the operator confirms the parameters.
 *
 * Loaded as a browser global (window.Annual) and as a CommonJS module for node --test.
 */
(function (root) {
  "use strict";

  var RULES = (typeof module === "object" && module.exports) ? require("./rules.js") : (root.Rules || {});
  var UNITS = RULES.UNITS || [];

  function unitById(id) {
    for (var i = 0; i < UNITS.length; i++) if (UNITS[i].id === id) return UNITS[i];
    return null;
  }

  /* ---- exact decimals ------------------------------------------------------------- */

  /* Text -> integer minor units. String surgery only, so "1,250.125" kg is exactly
     1250125 thousandths and never 1250124.999…. Exactly one of minor/empty/error is set. */
  function parseMinor(text, dp) {
    var raw = String(text == null ? "" : text).trim();
    var s = raw.replace(/[,\s₹]/g, "");
    if (s === "") return { minor: null, empty: true, error: null };
    if (!/^\d+(\.\d+)?$/.test(s)) {
      return { minor: null, empty: false, error: "“" + raw + "” is not a quantity. Digits only, no minus sign." };
    }
    var parts = s.split(".");
    var frac = parts[1] || "";
    if (frac.length > dp) {
      return {
        minor: null, empty: false,
        error: dp === 0
          ? "“" + raw + "” must be a whole number in this unit."
          : "“" + raw + "” has more than " + dp + " decimal places for this unit."
      };
    }
    var digits = (parts[0] + (frac + "0000000000").slice(0, dp)).replace(/^0+(?=\d)/, "");
    if (digits.length > 15) return { minor: null, empty: false, error: "“" + raw + "” is too large for this tool to hold exactly." };
    return { minor: parseInt(digits, 10), empty: false, error: null };
  }

  function groupIndian(intStr) {
    if (intStr.length <= 3) return intStr;
    var head = intStr.slice(0, -3), tail = intStr.slice(-3), out = "";
    while (head.length > 2) { out = "," + head.slice(-2) + out; head = head.slice(0, -2); }
    return head + out + "," + tail;
  }

  function formatMinor(minor, dp) {
    if (minor == null) return "—";
    var s = String(minor);
    if (dp === 0) return groupIndian(s);
    while (s.length <= dp) s = "0" + s;
    return groupIndian(s.slice(0, s.length - dp)) + "." + s.slice(s.length - dp);
  }

  function formatRupees(paise) { return paise == null ? "—" : "₹" + formatMinor(paise, 2); }

  function formatQty(minor, unitId) {
    var u = unitById(unitId);
    if (!u) return formatMinor(minor, 0) + " (unknown unit “" + unitId + "”)";
    return formatMinor(minor, u.dp) + " " + u.label.replace(/^[^(]*\(|\)$/g, "") ;
  }

  /* ---- calendar: whole days, no Date object, no timezone ---------------------------- */

  function daysFromCivil(y, m, d) {
    y -= m <= 2 ? 1 : 0;
    var era = Math.floor(y / 400), yoe = y - era * 400;
    var doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
    var doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
    return era * 146097 + doe - 719468;
  }

  function civilFromDays(z) {
    z += 719468;
    var era = Math.floor(z / 146097), doe = z - era * 146097;
    var yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
    var y = yoe + era * 400, doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
    var mp = Math.floor((5 * doy + 2) / 153), d = doy - Math.floor((153 * mp + 2) / 5) + 1;
    var m = mp + (mp < 10 ? 3 : -9);
    return { y: y + (m <= 2 ? 1 : 0), m: m, d: d };
  }

  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function toISO(c) { return c.y + "-" + pad2(c.m) + "-" + pad2(c.d); }

  /* YYYY-MM-DD -> day number, or null if it is not a real calendar date. */
  function dayOf(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    var n = daysFromCivil(y, mo, d);
    return toISO(civilFromDays(n)) === m[0] ? n : null; // m[0] is the whole YYYY-MM-DD match
  }

  function dayDiff(fromISO, toISOStr) {
    var a = dayOf(fromISO), b = dayOf(toISOStr);
    return (a == null || b == null) ? null : b - a;
  }

  /* MM-DD -> {m,d}, or null. */
  function parseMonthDay(md) {
    var m = /^(\d{2})-(\d{2})$/.exec(String(md || "").trim());
    if (!m) return null;
    var mo = +m[1], d = +m[2];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    if (dayOf("2024-" + m[1] + "-" + m[2]) == null) return null; // 2024 is a leap year: 02-29 allowed
    return { m: mo, d: d };
  }

  /* The due date is the first occurrence of the due month-day on or after the period end.
     Stated so the convention is checkable: a period ending 2026-03-31 with a due month-day
     of 05-31 is due 2026-05-31; a period ending 2026-06-30 with 05-31 is due 2027-05-31. */
  function dueDateFor(periodEndISO, monthDay) {
    var end = dayOf(periodEndISO), md = parseMonthDay(monthDay);
    if (end == null || !md) return null;
    var y = civilFromDays(end).y;
    if (md.m === 2 && md.d === 29) { while (dayOf(y + "-02-29") == null) y++; }
    var due = dayOf(y + "-" + pad2(md.m) + "-" + pad2(md.d));
    if (due == null) return null;
    if (due < end) {
      y += 1;
      if (md.m === 2 && md.d === 29) { while (dayOf(y + "-02-29") == null) y++; }
      due = dayOf(y + "-" + pad2(md.m) + "-" + pad2(md.d));
    }
    return due == null ? null : toISO(civilFromDays(due));
  }

  /* ---- parameters: a figure counts only when it is fully confirmed ------------------ */

  function paramValueErrors(p) {
    var e = [];
    if (p.kind === "monthday") { if (!parseMonthDay(p.value)) e.push("a due date as MM-DD"); }
    else if (p.kind === "money") {
      var r = parseMinor(p.value, 2);
      if (r.empty || r.error) e.push(r.error || "an amount in rupees");
    } else if (p.kind === "choice") {
      var ok = false;
      for (var i = 0; i < (p.choices || []).length; i++) if (p.choices[i].value === p.value) ok = true;
      if (!ok) e.push("a choice");
    }
    return e;
  }

  /* What is still missing before this parameter may be used in an output figure. */
  function confirmErrors(p) {
    var e = paramValueErrors(p);
    if (!String(p.source || "").trim()) e.push("where you read it");
    if (!String(p.effectiveDate || "").trim()) e.push("the date it took effect");
    if (!p.confirmed) e.push("your confirmation tick");
    return e;
  }

  function isConfirmed(p) { return !!p && confirmErrors(p).length === 0; }

  function paramMinor(p) { var r = parseMinor(p.value, 2); return r.minor; }

  /* ---- the three states ------------------------------------------------------------ */

  var NOT_ENTERED = "not-entered", DECLARED_NIL = "declared-nil", RECORDED = "recorded";

  /* A period's state. The nil declaration is a separate, affirmative act: a tick plus the
     name of whoever declared it. Without it an empty period is NOT a nil return. */
  function periodState(period) {
    var entries = (period && period.entries) || [];
    var nil = (period && period.nil) || null;
    if (entries.length > 0) return RECORDED;
    if (nil && nil.declared === true && String(nil.by || "").trim() && dayOf(nil.on) != null) return DECLARED_NIL;
    return NOT_ENTERED;
  }

  /* ---- aggregation ------------------------------------------------------------------ */

  function norm(s) { return String(s == null ? "" : s).trim().replace(/\s+/g, " "); }
  function key(s) { return norm(s).toLowerCase(); }

  function addTo(map, k, minor) { map[k] = (map[k] || 0) + minor; }

  /* Aggregate a period's entries into product-wise and packaging-wise totals.
     Entry: {id, product, category, packaging, qty, unit}. `categories` is the list of
     product categories recorded for the licence. */
  function aggregate(period, categories) {
    var entries = (period && period.entries) || [];
    var cats = (categories || []).map(norm).filter(Boolean);
    var catKeys = cats.map(function (c) { return c.toLowerCase(); });
    var defects = [], lines = {}, order = [];

    /* pass 1 — parse each entry, group by product+category */
    entries.forEach(function (en, i) {
      var label = "entry " + (i + 1) + (norm(en.product) ? " (" + norm(en.product) + ")" : "");
      var row = { id: en.id || ("e" + i), index: i, label: label, entry: en, status: "counted", minor: null, note: "" };
      var u = unitById(en.unit);
      if (!norm(en.product)) { row.status = "invalid"; defects.push({ code: "product-missing", severity: "block", entry: row.id, message: label + ": no product name. A quantity with no product cannot go on a return." }); }
      if (!u) {
        row.status = "invalid";
        defects.push({ code: "unknown-unit", severity: "block", entry: row.id, message: label + ": unit “" + String(en.unit) + "” is not one this tool knows. Pick a unit from the list." });
      } else {
        var q = parseMinor(en.qty, u.dp);
        if (q.empty) {
          row.status = "invalid";
          defects.push({ code: "quantity-missing", severity: "block", entry: row.id, message: label + ": no quantity recorded" + (norm(en.packaging) ? " against packaging “" + norm(en.packaging) + "”" : "") + ". A blank is not a zero — enter the figure, or remove the line." });
        } else if (q.error) {
          row.status = "invalid";
          defects.push({ code: "quantity-invalid", severity: "block", entry: row.id, message: label + ": " + q.error });
        } else {
          row.minor = q.minor;
          if (q.minor === 0) defects.push({ code: "quantity-zero", severity: "warn", entry: row.id, message: label + ": quantity recorded as zero. That is a declaration of nothing handled for this line — check it is not a blank in disguise." });
        }
      }
      if (!norm(en.packaging)) defects.push({ code: "packaging-missing", severity: "block", entry: row.id, message: label + ": no kind of packaging recorded. The return is packaging-wise, so every quantity needs one." });

      var k = key(en.product) + "\u0000" + key(en.category);
      if (!lines[k]) {
        var cat = norm(en.category);
        var known = cat === "" ? null : catKeys.indexOf(cat.toLowerCase()) >= 0;
        lines[k] = {
          key: k, product: norm(en.product) || "(no product name)", category: cat,
          categoryKnown: known, unitId: null, unitMixed: false, totalMinor: null,
          refused: false, rows: [], packagings: []
        };
        order.push(k);
      }
      lines[k].rows.push(row);
    });

    /* pass 2 — one unit per product line, or the line is refused */
    order.forEach(function (k) {
      var ln = lines[k], units = {};
      ln.rows.forEach(function (r) { if (r.status === "counted") units[r.entry.unit] = true; });
      var ids = Object.keys(units);
      ln.unitId = ids.length === 1 ? ids[0] : null;
      if (ids.length > 1) {
        ln.unitMixed = true; ln.refused = true;
        var dims = {}; ids.forEach(function (id) { var u = unitById(id); if (u) dims[u.dim] = true; });
        var sameDim = Object.keys(dims).length === 1;
        defects.push({
          code: "unit-mismatch", severity: "block", line: k,
          message: "“" + ln.product + "”: entries use " + ids.map(function (id) { var u = unitById(id); return u ? u.label : id; }).join(" and ") +
            ". This tool does not convert between units" +
            (sameDim ? " — not even within the same kind of measure, because the unit on the return is your declaration." :
              ", and mass and volume cannot be related at all without a declared density.") +
            " No total is given for this product. Re-enter its entries in one unit.",
          fix: "Re-enter every entry for this product in a single unit."
        });
        ln.rows.forEach(function (r) { if (r.status === "counted") { r.status = "refused"; r.note = "excluded: its product's total is refused"; } });
      }
      if (ln.categoryKnown === false) {
        defects.push({
          code: "category-not-declared", severity: "warn", line: k,
          message: "“" + ln.product + "” is recorded under category “" + ln.category + "”, which is not among the product categories recorded for this licence. It is kept in the totals and marked on the sheet — check the licence before filing."
        });
      }
      if (ln.categoryKnown === null) {
        defects.push({
          code: "category-blank", severity: "warn", line: k,
          message: "“" + ln.product + "” has no product category. It cannot be checked against the licence, so it is reported as unchecked, not as clear."
        });
      }
      var sum = 0, n = 0;
      ln.rows.forEach(function (r) { if (r.status === "counted") { sum += r.minor; n++; } });
      ln.totalMinor = (ln.refused || n === 0) ? null : sum;
      ln.countedEntries = n;
      /* packaging split inside this product, for the derivation */
      var pk = {}, pkOrder = [];
      ln.rows.forEach(function (r) {
        if (r.status !== "counted") return;
        var p = norm(r.entry.packaging) || "(not recorded)";
        if (!(p in pk)) { pk[p] = 0; pkOrder.push(p); }
        pk[p] += r.minor;
      });
      ln.packagings = pkOrder.map(function (p) { return { packaging: p, minor: pk[p] }; });
    });

    var byProduct = order.map(function (k) { return lines[k]; });

    /* pass 3 — packaging-wise totals, grouped by packaging AND unit (units never merge) */
    var pmap = {}, pOrder = [];
    byProduct.forEach(function (ln) {
      ln.rows.forEach(function (r) {
        if (r.status !== "counted") return;
        var p = norm(r.entry.packaging) || "(not recorded)";
        var k2 = p.toLowerCase() + "\u0000" + r.entry.unit;
        if (!pmap[k2]) { pmap[k2] = { packaging: p, unitId: r.entry.unit, totalMinor: 0, products: [], entryCount: 0 }; pOrder.push(k2); }
        pmap[k2].totalMinor += r.minor;
        pmap[k2].entryCount++;
        if (pmap[k2].products.indexOf(ln.product) < 0) pmap[k2].products.push(ln.product);
      });
    });
    var byPackaging = pOrder.map(function (k2) { return pmap[k2]; });

    /* pass 4 — reconciliation. The three sums are computed independently and compared
       exactly, per unit: the entries themselves, the product lines, the packaging lines. */
    var fromEntries = {}, fromProducts = {}, fromPackaging = {}, unitsSeen = {};
    byProduct.forEach(function (ln) {
      ln.rows.forEach(function (r) {
        if (r.status !== "counted") return;
        unitsSeen[r.entry.unit] = true; addTo(fromEntries, r.entry.unit, r.minor);
      });
      if (ln.totalMinor != null && ln.unitId) { unitsSeen[ln.unitId] = true; addTo(fromProducts, ln.unitId, ln.totalMinor); }
    });
    byPackaging.forEach(function (p) { unitsSeen[p.unitId] = true; addTo(fromPackaging, p.unitId, p.totalMinor); });

    var perUnit = Object.keys(unitsSeen).sort().map(function (id) {
      var a = fromEntries[id] || 0, b = fromProducts[id] || 0, c = fromPackaging[id] || 0;
      return { unitId: id, entriesMinor: a, productMinor: b, packagingMinor: c, ok: a === b && b === c };
    });
    var reconciled = perUnit.every(function (r) { return r.ok; });
    if (!reconciled) {
      defects.push({
        code: "reconciliation-failed", severity: "block",
        message: "The product-wise and packaging-wise totals do not add up to the entries behind them. This is a fault in the tool, not in your data — do not file these figures. Export your data and report it."
      });
    }

    var excluded = [];
    byProduct.forEach(function (ln) { ln.rows.forEach(function (r) { if (r.status !== "counted") excluded.push(r); }); });

    return {
      state: periodState(period),
      entryCount: entries.length,
      countedEntries: entries.length - excluded.length,
      categoriesDeclared: cats.length,
      byProduct: byProduct,
      byPackaging: byPackaging,
      excluded: excluded,
      defects: defects,
      reconciliation: { perUnit: perUnit, ok: reconciled },
      blocking: defects.filter(function (d) { return d.severity === "block"; }),
      warnings: defects.filter(function (d) { return d.severity === "warn"; })
    };
  }

  /* ---- may a return be produced at all? --------------------------------------------- */

  /* The guard that matters most. A return is a declaration to a regulator, so this returns
     ok:false with a plain reason far more often than it returns ok:true. */
  function canEmit(report, period) {
    var reasons = [], kind = null;
    var nil = (period && period.nil) || null;
    if (report.state === NOT_ENTERED) {
      reasons.push("No production data recorded for this period. There is nothing to file yet. " +
        "A nil return says you handled nothing — filing it because you have not entered your " +
        "figures is a false declaration, so this tool will not produce one from an empty register.");
    } else if (report.state === DECLARED_NIL) {
      kind = "nil";
    } else {
      kind = "figures";
      if (nil && nil.declared === true) {
        reasons.push("This period is marked as a nil declaration but has " + report.entryCount +
          " entries recorded. Withdraw the nil declaration or remove the entries — the two cannot both be true.");
      }
      if (report.countedEntries === 0) {
        reasons.push("Every entry in this period is excluded by a problem below, so there are no figures to put on a return.");
      }
    }
    if (halfYearAfterD2(period)) {
      reasons.push("This half-year period, ending " + period.endISO + ", was set up for Form D2. Form D2 applies only to periods " +
        "that ended on or before " + RULES.D2_ENDED.lastPeriodEnd + "; since 2020-21 the year is filed as one annual Form D1. " +
        "Record these figures in a full-year period ending 31 March instead. Nothing here was moved for you.");
    }
    report.blocking.forEach(function (d) { reasons.push(d.message); });
    return { ok: reasons.length === 0 && kind !== null, kind: kind, reasons: reasons };
  }

  /* ---- the late-fee meter ------------------------------------------------------------ */

  /* Refuses to show an amount until every parameter it uses is confirmed. `byId` is the
     parameter set keyed by id. Returns status: "blocked" | "no-due-date" | "not-late" | "late". */
  function lateFee(byId, dueISO, asOfISO) {
    var need = ["fee_start", "fee_per_day", "fee_cap_mode"];
    if (byId.fee_cap_mode && byId.fee_cap_mode.value === "capped") need.push("fee_cap_amount");
    var missing = [];
    need.forEach(function (id) {
      var p = byId[id];
      if (!p) { missing.push({ id: id, label: id, errors: ["is not in this tool's parameter file"] }); return; }
      var errs = confirmErrors(p);
      if (errs.length) missing.push({ id: id, label: p.label, errors: errs });
    });
    if (missing.length) {
      return {
        status: "blocked", missing: missing, draft: true,
        message: "No amount is shown. The late fee is money you may act on, so this meter stays blocked " +
          "until each figure below carries its source, its effective date and your confirmation against the current regulation."
      };
    }
    if (dayOf(dueISO) == null) {
      return { status: "no-due-date", draft: true, missing: [], message: "No due date for this period yet — confirm the due date parameter for this return." };
    }
    var diff = dayDiff(dueISO, asOfISO);
    if (diff == null) return { status: "no-due-date", draft: true, missing: [], message: "“" + String(asOfISO) + "” is not a date this tool can read (use YYYY-MM-DD)." };
    var startRule = byId.fee_start.value;
    var days = startRule === "due-date" ? diff + 1 : diff;
    if (days <= 0) {
      return {
        status: "not-late", draft: true, days: 0, dueISO: dueISO, asOfISO: asOfISO,
        daysToGo: startRule === "due-date" ? diff : diff - 0,
        derivation: "Due " + dueISO + "; as of " + asOfISO + " that is " + (-diff) + " day(s) before the due date, so no fee is counted."
      };
    }
    var perDay = paramMinor(byId.fee_per_day);
    var gross = perDay * days;
    var capped = byId.fee_cap_mode.value === "capped";
    var cap = capped ? paramMinor(byId.fee_cap_amount) : null;
    var amount = (capped && cap != null && gross > cap) ? cap : gross;
    return {
      status: "late", draft: true, days: days, dueISO: dueISO, asOfISO: asOfISO,
      perDayMinor: perDay, grossMinor: gross, capMinor: cap, capApplied: amount !== gross, amountMinor: amount,
      derivation: days + " day(s) late × " + formatRupees(perDay) + " per day = " + formatRupees(gross) +
        (capped ? (amount !== gross ? ", capped at " + formatRupees(cap) : ", under the cap of " + formatRupees(cap)) : ", with no cap recorded") +
        ". Days counted from " + (startRule === "due-date" ? "the due date itself" : "the day after the due date") +
        " (" + dueISO + ") to " + asOfISO + " inclusive.",
      sources: need.map(function (id) { return { label: byId[id].label, source: byId[id].source, effectiveDate: byId[id].effectiveDate }; })
    };
  }

  /* ---- deadline watchdog across every licence held ------------------------------------ */

  /* ---- which return, and what a missed one does ------------------------------------------ */

  function endedBy(endISO, lastISO) { return dayOf(endISO) != null && dayDiff(endISO, lastISO) >= 0; }

  /* The return a period is filed on, by the date it ends. A Form D2 licence keeps Form D2 for
     periods that ended on or before the last D2 period, so old records keep their old rule;
     every later period is a Form D1 period. */
  function formForPeriod(licForm, period) {
    var half = period && (period.half === 1 || period.half === 2);
    if ((licForm === "D2" || half) && endedBy(period && period.endISO, RULES.D2_ENDED.lastPeriodEnd)) return "D2";
    return "D1";
  }

  /* A half-year period that ends after Form D2 stopped: there is no return for it on its own. */
  function halfYearAfterD2(period) {
    return !!period && (period.half === 1 || period.half === 2) && dayOf(period.endISO) != null &&
      !endedBy(period.endISO, RULES.D2_ENDED.lastPeriodEnd);
  }

  /* Whether a return still not filed has suspended the licence, picked by its due date. */
  function suspension(dueISO, asOfISO, filed) {
    var late = dayOf(dueISO) != null && dayOf(asOfISO) != null && dayDiff(dueISO, asOfISO) > 0;
    if (!late || filed) return { applies: false };
    if (dayDiff(RULES.SUSPENSION.from, dueISO) >= 0) {
      return { applies: true, text: RULES.SUSPENSION.text, source: RULES.SUSPENSION.source, from: RULES.SUSPENSION.from };
    }
    return {
      applies: false, olderRule: true,
      text: "This return fell due on " + dueISO + ", before " + RULES.SUSPENSION.from + ", when a missed return carried a late fee and " +
        "did not by itself suspend the licence. It is still unfiled: check on FoSCoS whether the licence now shows as suspended.",
      source: RULES.SUSPENSION.source
    };
  }

  function dueParamIdFor(form, half) {
    if (form === "D2") return half === 2 ? "d2_due_h2" : "d2_due_h1";
    return "d1_due";
  }

  /* One row per licence period: when it is due, how it stands, and whether the operator has
     said they filed it. Nothing here is ever marked filed by the tool itself. */
  function watchdog(licences, byId, asOfISO) {
    var rows = [];
    (licences || []).forEach(function (lic) {
      (lic.periods || []).forEach(function (per) {
        var form = formForPeriod(lic.form, per);
        var pid = dueParamIdFor(form, per.half);
        var p = byId[pid];
        var due = (p && isConfirmed(p)) ? dueDateFor(per.endISO, p.value) : null;
        var rep = aggregate(per, lic.categories);
        var emit = canEmit(rep, per);
        var days = due ? dayDiff(asOfISO, due) : null;
        var filed = !!(per.filed && per.filed.confirmed === true);
        rows.push({
          licenceId: lic.id, licenceNo: lic.licenceNo, name: lic.name, form: form, savedForm: lic.form,
          formNote: halfYearAfterD2(per)
            ? "Half a year, saved for Form D2. Form D2 ended with 2019-20 and half a year has no return of its own: these figures belong in the Form D1 return for the year ending 31 March, due as shown."
            : lic.form === "D2" && form === "D1" ? "Saved as Form D2; Form D2 ended with 2019-20, so this period is a Form D1 return." : null,
          suspension: due ? suspension(due, asOfISO, filed) : { applies: false },
          periodId: per.id, periodLabel: per.label, half: per.half || null,
          endISO: per.endISO, dueISO: due, dueParamId: pid,
          dueUnknown: due == null,
          dueUnknownReason: due == null
            ? ((p && isConfirmed(p)) ? "The period end date for this return is not a date this tool can read." : "The due date for " + (form === "D2" ? "Form D2" : "Form D1") + " is not confirmed yet.")
            : null,
          daysToGo: days, overdue: days != null && days < 0,
          dataState: rep.state, canEmit: emit.ok, emitReasons: emit.reasons,
          filed: filed,
          filedOn: per.filed && per.filed.onISO ? per.filed.onISO : null,
          filedRef: per.filed && per.filed.reference ? per.filed.reference : null,
          blockingCount: rep.blocking.length, warningCount: rep.warnings.length
        });
      });
    });
    return rows;
  }

  var api = {
    NOT_ENTERED: NOT_ENTERED, DECLARED_NIL: DECLARED_NIL, RECORDED: RECORDED,
    unitById: unitById, parseMinor: parseMinor, formatMinor: formatMinor, formatRupees: formatRupees,
    formatQty: formatQty, groupIndian: groupIndian,
    daysFromCivil: daysFromCivil, civilFromDays: civilFromDays, dayOf: dayOf, dayDiff: dayDiff,
    parseMonthDay: parseMonthDay, dueDateFor: dueDateFor,
    paramValueErrors: paramValueErrors, confirmErrors: confirmErrors, isConfirmed: isConfirmed, paramMinor: paramMinor,
    periodState: periodState, aggregate: aggregate, canEmit: canEmit,
    lateFee: lateFee, dueParamIdFor: dueParamIdFor, watchdog: watchdog,
    formForPeriod: formForPeriod, halfYearAfterD2: halfYearAfterD2, suspension: suspension
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Annual = api;
})(typeof self !== "undefined" ? self : this);
