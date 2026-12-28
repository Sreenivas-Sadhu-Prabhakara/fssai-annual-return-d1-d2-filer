/* fssai-annual-return-d1-d2-filer — the page. State, storage and rendering only.
 * Every figure shown here is computed in annual.js; every parameter comes from rules.js.
 * No network call anywhere in this file by design.
 */
(function () {
  "use strict";
  var R = window.Rules, A = window.Annual;
  var KEY = "omsme-fssai-d1d2-v1";
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var todayISO = function () {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  };

  /* ---- state ---------------------------------------------------------------------- */

  var S = null;

  function blankLicence() {
    return { id: uid("l"), name: "", licenceNo: "", kind: "", form: "D1", address: "", categoriesText: "", periods: [], activePeriod: null };
  }

  function freshState() {
    var lic = blankLicence();
    return { version: "state-v1", licences: [lic], activeLicence: lic.id, params: {}, feeAsOf: todayISO() };
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.licences) && p.licences.length) { S = p; }
      }
    } catch (e) { /* unreadable or absent: start fresh rather than crash the page */ }
    if (!S) S = freshState();
    if (!S.params) S.params = {};
    if (!S.feeAsOf) S.feeAsOf = todayISO();
    S.licences.forEach(function (l) { if (!Array.isArray(l.periods)) l.periods = []; });
    if (!lic()) S.activeLicence = S.licences[0].id;
  }

  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { note("data-msg", "This browser refused to save (storage may be full or blocked). Export a copy now.", "bad"); } }

  function lic() {
    for (var i = 0; i < S.licences.length; i++) if (S.licences[i].id === S.activeLicence) return S.licences[i];
    return null;
  }
  function per() {
    var l = lic(); if (!l) return null;
    for (var i = 0; i < l.periods.length; i++) if (l.periods[i].id === l.activePeriod) return l.periods[i];
    return null;
  }
  function categoriesOf(l) {
    return String((l && l.categoriesText) || "").split("\n").map(function (s) { return s.trim(); }).filter(Boolean);
  }
  /* Rules.PARAMS is the shape; S.params holds only what the operator typed. */
  function paramsById() {
    var by = {};
    R.PARAMS.forEach(function (p) {
      var o = S.params[p.id] || {};
      by[p.id] = {
        id: p.id, kind: p.kind, label: p.label, hint: p.hint, choices: p.choices, applies: p.applies, needs: p.needs,
        value: o.value == null ? null : o.value, source: o.source || "", effectiveDate: o.effectiveDate || "", confirmed: !!o.confirmed
      };
    });
    return by;
  }
  function paramEdit(id) { if (!S.params[id]) S.params[id] = { value: null, source: "", effectiveDate: "", confirmed: false }; return S.params[id]; }
  function note(id, text, cls) { var el = $(id); if (!el) return; el.className = "fine" + (cls ? " " + cls : ""); el.textContent = text || ""; }

  /* ---- 1 · licences and periods ------------------------------------------------------ */

  function renderLicences() {
    var l = lic();
    $("lic-pick").innerHTML = S.licences.map(function (x) {
      var label = (x.name || "(unnamed)") + (x.licenceNo ? " · " + x.licenceNo : "") + " · " + x.form;
      return '<option value="' + esc(x.id) + '"' + (x.id === S.activeLicence ? " selected" : "") + ">" + esc(label) + "</option>";
    }).join("");
    ["name", "licenceNo", "kind", "form", "address", "categoriesText"].forEach(function (f) {
      var el = document.querySelector('[data-lic="' + f + '"]');
      if (el && el.value !== (l[f] || "")) el.value = l[f] || "";
    });
    var d2 = l.form === "D2";
    $("per-half-field").style.display = d2 ? "" : "none";
    // A licence saved as Form D2: say since when that is out of date, and offer the switch.
    $("lic-form-note").hidden = !d2;
    $("lic-form-text").textContent = d2 ? R.D2_ENDED.text + " Out of date since " + R.D2_ENDED.from +
      " for this licence. Switching keeps every period and figure; periods that ended by " + R.D2_ENDED.lastPeriodEnd +
      " stay Form D2. Source: " + R.D2_ENDED.source : "";
    $("per-pick").innerHTML = l.periods.length
      ? l.periods.map(function (p) {
        var label = (p.label || "(unlabelled)") + " · ends " + (p.endISO || "?") + (p.half ? " · half " + p.half : "") + " · " + A.formForPeriod(l.form, p);
        return '<option value="' + esc(p.id) + '"' + (p.id === l.activePeriod ? " selected" : "") + ">" + esc(label) + "</option>";
      }).join("")
      : '<option value="">— no period added yet —</option>';
    $("per-del").disabled = l.periods.length === 0;
    $("cat-list").innerHTML = categoriesOf(l).map(function (c) { return '<option value="' + esc(c) + '"></option>'; }).join("");
  }

  function addPeriod() {
    var l = lic();
    var label = $("per-label").value.trim(), end = $("per-end").value.trim();
    if (!label) { note("per-add-msg", "Give the period a name, such as 2025-26.", "bad"); return; }
    if (A.dayOf(end) == null) { note("per-add-msg", "Enter the date the period ends, as a real date.", "bad"); return; }
    // Form D2 only for a period that ended by the last D2 period; a later one is annual.
    var oldD2 = A.formForPeriod(l.form, { endISO: end }) === "D2";
    var half = oldD2 ? parseInt($("per-half").value, 10) : null;
    if (oldD2 && half !== 1 && half !== 2) { note("per-add-msg", "Choose which half of the year this return covers.", "bad"); return; }
    var p = { id: uid("p"), label: label, endISO: end, half: half, entries: [], nil: null, filed: null };
    l.periods.push(p);
    l.activePeriod = p.id;
    $("per-label").value = ""; $("per-end").value = "";
    note("per-add-msg", l.form === "D2" && !oldD2
      ? "Added “" + label + "” as an annual Form D1 period: Form D2 applies only to periods that ended by " + R.D2_ENDED.lastPeriodEnd + "."
      : "Added “" + label + "”.", l.form === "D2" && !oldD2 ? "warn" : "ok");
    save(); render();
  }

  /* ---- 2 · entries ------------------------------------------------------------------- */

  function unitOptions(sel) {
    return '<option value="">— pick a unit —</option>' + R.UNITS.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === sel ? " selected" : "") + ">" + esc(u.label) + "</option>";
    }).join("");
  }

  function renderEntries() {
    var l = lic(), p = per(), body = $("entry-rows");
    $("unit-note").textContent = R.UNIT_NOTE;
    if (!p) {
      body.innerHTML = '<tr><td colspan="7" class="empty">Add a period above, then record what was handled in it.</td></tr>';
      $("entry-add").disabled = true;
      $("nil-box").className = "nilbox off";
      $("nil-declared").disabled = $("nil-by").disabled = $("nil-on").disabled = true;
      note("nil-msg", "No period selected.");
      return;
    }
    $("entry-add").disabled = false;
    body.innerHTML = p.entries.length ? p.entries.map(function (en, i) {
      return '<tr data-row="' + esc(en.id) + '">' +
        '<td class="idx">' + (i + 1) + "</td>" +
        '<td><input type="text" data-entry="' + esc(en.id) + '" data-field="product" value="' + esc(en.product) + '" autocomplete="off" aria-label="Product for line ' + (i + 1) + '"></td>' +
        '<td><input type="text" list="cat-list" data-entry="' + esc(en.id) + '" data-field="category" value="' + esc(en.category) + '" autocomplete="off" aria-label="Category for line ' + (i + 1) + '"></td>' +
        '<td><input type="text" data-entry="' + esc(en.id) + '" data-field="packaging" value="' + esc(en.packaging) + '" autocomplete="off" aria-label="Packaging for line ' + (i + 1) + '"></td>' +
        '<td class="num"><input type="text" inputmode="decimal" data-entry="' + esc(en.id) + '" data-field="qty" value="' + esc(en.qty) + '" autocomplete="off" aria-label="Quantity for line ' + (i + 1) + '"></td>' +
        '<td><select data-entry="' + esc(en.id) + '" data-field="unit" aria-label="Unit for line ' + (i + 1) + '">' + unitOptions(en.unit) + "</select></td>" +
        '<td><button class="btn ghost del" type="button" data-del="' + esc(en.id) + '" aria-label="Remove line ' + (i + 1) + '">Remove</button></td>' +
        "</tr>";
    }).join("") : '<tr><td colspan="7" class="empty">No lines yet. Nothing recorded is not the same as nothing handled — see the nil declaration below.</td></tr>';

    var hasEntries = p.entries.length > 0;
    $("nil-box").className = "nilbox" + (hasEntries ? " off" : "");
    $("nil-declared").disabled = hasEntries;
    $("nil-by").disabled = $("nil-on").disabled = hasEntries;
    $("nil-declared").checked = !!(p.nil && p.nil.declared);
    $("nil-by").value = (p.nil && p.nil.by) || "";
    $("nil-on").value = (p.nil && p.nil.on) || "";
    if (hasEntries) note("nil-msg", "There are " + p.entries.length + " lines recorded for this period, so a nil declaration cannot apply. Remove them first if the period really was nil.", "warn");
    else if (A.periodState(p) === A.DECLARED_NIL) note("nil-msg", "Nil declared by " + (p.nil.by) + " on " + p.nil.on + ".", "ok");
    else if (p.nil && p.nil.declared) note("nil-msg", "A nil declaration needs your name and the date as well as the tick.", "warn");
    else note("nil-msg", "");
    renderCats();
  }

  function renderCats() {
    var cats = categoriesOf(lic());
    note("cats-state", cats.length
      ? cats.length + " categor" + (cats.length === 1 ? "y" : "ies") + " recorded. Products outside them are flagged on the sheet, never dropped."
      : "No categories recorded for this licence, so nothing can be checked against it. Products will be reported as unchecked, not as clear.", cats.length ? "ok" : "warn");
  }

  /* ---- 3 · the figures --------------------------------------------------------------- */

  var CACHE = { report: null, emit: null };

  function unitLabel(id) { var u = A.unitById(id); return u ? u.label : "unknown unit “" + id + "”"; }
  function qty(minor, unitId) { var u = A.unitById(unitId); return u ? A.formatMinor(minor, u.dp) : A.formatMinor(minor, 0); }

  function derivationFor(line) {
    var parts = line.rows.filter(function (r) { return r.status === "counted"; });
    if (line.refused) return "Refused: its entries use more than one unit, and this tool does not convert.";
    if (!parts.length) return "No usable entry behind this line.";
    var sum = parts.map(function (r) { return qty(r.minor, line.unitId); }).join(" + ");
    return (parts.length > 1 ? sum + " = " : "") + qty(line.totalMinor, line.unitId) + " " +
      (A.unitById(line.unitId) || { id: line.unitId }).id + ", from " + parts.length + " entr" + (parts.length === 1 ? "y" : "ies") +
      " (" + line.packagings.map(function (pk) { return pk.packaging; }).join(", ") + ")";
  }

  function renderFigures() {
    var l = lic(), p = per();
    if (!p) {
      CACHE.report = null; CACHE.emit = null;
      setState("emit-state", "none", "No period", "—", "Add a period and record what was handled in it.");
      $("emit-reasons").innerHTML = "";
      ["prod-rows", "pack-rows", "recon-rows"].forEach(function (id) { $(id).innerHTML = '<tr><td colspan="6" class="empty">—</td></tr>'; });
      return;
    }
    var rep = A.aggregate(p, categoriesOf(l));
    var emit = A.canEmit(rep, p);
    CACHE.report = rep; CACHE.emit = emit;

    if (rep.state === A.NOT_ENTERED) {
      setState("emit-state", "none", "Nothing recorded", "No production data recorded",
        "This period has no entries and no nil declaration. There is nothing to file, and this tool will not produce a nil return from an empty register.");
    } else if (emit.ok && emit.kind === "nil") {
      setState("emit-state", "draft", "Nil declared", "Nil return (your declaration)",
        "Declared by " + (p.nil.by) + " on " + p.nil.on + ". Check the sheet, then key it into FoSCoS yourself.");
    } else if (emit.ok) {
      setState("emit-state", "draft", "Figures prepared · DRAFT", rep.byProduct.length + " product line" + (rep.byProduct.length === 1 ? "" : "s") + " · " + rep.byPackaging.length + " packaging line" + (rep.byPackaging.length === 1 ? "" : "s"),
        rep.countedEntries + " of " + rep.entryCount + " entries counted. Nothing is filed until you key it into FoSCoS and say so in section 4.");
    } else {
      setState("emit-state", "blocked", "Not fit to file", emit.reasons.length + " problem" + (emit.reasons.length === 1 ? "" : "s") + " to clear",
        "No sheet is offered for filing while any of these stands.");
    }

    var items = emit.reasons.map(function (r) { return '<li>' + esc(r) + "</li>"; })
      .concat(rep.warnings.map(function (w) { return '<li class="warn">' + esc(w.message) + "</li>"; }));
    $("emit-reasons").innerHTML = items.length ? '<ul class="reasons">' + items.join("") + "</ul>" : "";

    $("prod-rows").innerHTML = rep.byProduct.length ? rep.byProduct.map(function (ln, i) {
      var cls = ln.refused ? " class=\"refused\"" : (ln.categoryKnown !== true ? " class=\"flagged\"" : "");
      var cat = ln.category
        ? esc(ln.category) + (ln.categoryKnown === false ? ' <span class="chip warn">not on the licence</span>' : "")
        : '<span class="empty">not recorded</span> <span class="chip warn">unchecked</span>';
      return "<tr" + cls + '><td class="idx">' + (i + 1) + "</td><td>" + esc(ln.product) + "</td><td>" + cat +
        '</td><td class="num">' + (ln.totalMinor == null ? "refused" : esc(qty(ln.totalMinor, ln.unitId))) +
        "</td><td>" + (ln.unitId ? esc(unitLabel(ln.unitId)) : '<span class="empty">—</span>') +
        '</td><td class="deriv">' + esc(derivationFor(ln)) + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="empty">No product lines.</td></tr>';

    $("pack-rows").innerHTML = rep.byPackaging.length ? rep.byPackaging.map(function (pk, i) {
      return '<tr><td class="idx">' + (i + 1) + "</td><td>" + esc(pk.packaging) + '</td><td class="num">' + esc(qty(pk.totalMinor, pk.unitId)) +
        "</td><td>" + esc(unitLabel(pk.unitId)) + '</td><td class="deriv">' + esc(pk.entryCount + " entr" + (pk.entryCount === 1 ? "y" : "ies") + " · " + pk.products.join(", ")) + "</td></tr>";
    }).join("") : '<tr><td colspan="5" class="empty">No packaging lines.</td></tr>';

    $("recon-rows").innerHTML = rep.reconciliation.perUnit.length ? rep.reconciliation.perUnit.map(function (u) {
      return "<tr><td>" + esc(unitLabel(u.unitId)) + '</td><td class="num">' + esc(qty(u.entriesMinor, u.unitId)) +
        '</td><td class="num">' + esc(qty(u.productMinor, u.unitId)) + '</td><td class="num">' + esc(qty(u.packagingMinor, u.unitId)) +
        "</td><td>" + (u.ok ? '<span class="chip ok">yes</span>' : '<span class="chip bad">NO — do not file</span>') + "</td></tr>";
    }).join("") : '<tr><td colspan="5" class="empty">Nothing to reconcile yet.</td></tr>';
  }

  function setState(id, status, k, v, sub) {
    var el = $(id);
    el.setAttribute("data-status", status);
    el.querySelector(".k").textContent = k;
    el.querySelector(".v").textContent = v;
    el.querySelector(".sub").textContent = sub;
  }

  /* ---- 4 · the figure sheet ----------------------------------------------------------- */

  function dueFor(l, p) {
    var by = paramsById(), id = A.dueParamIdFor(A.formForPeriod(l.form, p), p && p.half);
    var prm = by[id];
    return (prm && A.isConfirmed(prm) && p) ? A.dueDateFor(p.endISO, prm.value) : null;
  }

  function renderSheet() {
    $("layout-notice").textContent = R.LAYOUT.notice;
    var l = lic(), p = per(), rep = CACHE.report, emit = CACHE.emit, box = $("sheet");
    if (!p || !rep) { box.innerHTML = '<p class="blank">No period selected.</p>'; return; }
    if (!emit.ok) {
      box.innerHTML = '<div class="stamp">NO SHEET — THESE FIGURES ARE NOT FIT TO FILE</div>' +
        "<p>" + esc(emit.reasons.length) + " problem" + (emit.reasons.length === 1 ? "" : "s") +
        " must be cleared in sections 2 and 3 before this tool will set out any figures.</p>" +
        "<ol>" + emit.reasons.map(function (r) { return "<li>" + esc(r) + "</li>"; }).join("") + "</ol>";
      return;
    }
    var form = A.formForPeriod(l.form, p);
    var hdr = {
      fbo_name: l.name, licence_no: l.licenceNo, address: l.address, kind: l.kind,
      form: R.FORMS[form].label,
      period: (p.label || "") + (p.endISO ? " (ends " + p.endISO + ")" : "") + (form === "D2" && p.half ? ", half " + p.half : ""),
      prepared_on: todayISO()
    };
    var due = dueFor(l, p);
    var cell = function (v) { return v ? esc(v) : '<span class="blank">not entered</span>'; };
    var html = '<div class="stamp">PREPARED FIGURES — DRAFT. This is this tool\'s own working layout, NOT Form D1 or Form D2. ' +
      'Check every field against the current form on FoSCoS before keying anything in. This tool has filed nothing.</div>' +
      "<h3>" + esc(hdr.form) + " — figures to key into FoSCoS</h3>" +
      "<table><tbody>" + R.LAYOUT.header.map(function (f) {
        return '<tr><th class="hdr" scope="row">' + esc(f.label) + "</th><td>" + cell(hdr[f.id]) + "</td></tr>";
      }).join("") +
      '<tr><th class="hdr" scope="row">Due date (from your confirmed parameter)</th><td>' + (due ? esc(due) : '<span class="blank">not confirmed — see section 7</span>') + "</td></tr>" +
      "</tbody></table>";

    if (emit.kind === "nil") {
      html += "<h4>Declaration</h4><table><tbody><tr><th class=\"hdr\" scope=\"row\">Quantity handled in this period</th><td>NIL — declared by " +
        esc(p.nil.by) + " on " + esc(p.nil.on) + "</td></tr></tbody></table>" +
        "<p>No product-wise or packaging-wise figures, because nothing was handled. This is the operator's declaration, recorded by this tool, not a finding of this tool.</p>";
    } else {
      html += "<h4>Product-wise</h4><table><thead><tr>" + R.LAYOUT.productColumns.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        rep.byProduct.map(function (ln, i) {
          return "<tr><td>" + (i + 1) + "</td><td>" + esc(ln.product) + "</td><td>" +
            (ln.category ? esc(ln.category) : '<span class="blank">not recorded</span>') +
            (ln.categoryKnown === false ? ' <span class="flag">(not on the licence)</span>' : ln.categoryKnown === null ? ' <span class="flag">(unchecked)</span>' : "") +
            '</td><td class="num">' + esc(qty(ln.totalMinor, ln.unitId)) + "</td><td>" + esc(ln.unitId) + "</td><td>" + esc(ln.countedEntries) + "</td></tr>";
        }).join("") + "</tbody></table>" +
        "<h4>Packaging-wise</h4><table><thead><tr>" + R.LAYOUT.packagingColumns.map(function (c) { return "<th>" + esc(c.label) + "</th>"; }).join("") + "</tr></thead><tbody>" +
        rep.byPackaging.map(function (pk, i) {
          return "<tr><td>" + (i + 1) + "</td><td>" + esc(pk.packaging) + '</td><td class="num">' + esc(qty(pk.totalMinor, pk.unitId)) +
            "</td><td>" + esc(pk.unitId) + "</td><td>" + esc(pk.products.join(", ")) + "</td></tr>";
        }).join("") + "</tbody></table>" +
        "<table><tbody>" + rep.reconciliation.perUnit.map(function (u) {
          return '<tr><th class="hdr" scope="row">Reconciles in ' + esc(u.unitId) + "</th><td>" + (u.ok ? "yes — entries, product-wise and packaging-wise all total " + esc(qty(u.entriesMinor, u.unitId)) + " " + esc(u.unitId) : "NO — do not file") + "</td></tr>";
        }).join("") + "</tbody></table>";
    }
    html += "<ol class=\"notes\">" + R.LAYOUT.footNotes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") +
      "<li>Layout " + esc(R.LAYOUT.version) + ", data file " + esc(R.DATA_VERSION) + ". Prepared with the Open MSME FSSAI annual return tool.</li></ol>" +
      '<div class="foot">Status: PREPARED, not filed. ' +
      (p.filed && p.filed.confirmed ? "The operator recorded this return as filed on " + esc(p.filed.onISO || "?") + (p.filed.reference ? ", acknowledgement " + esc(p.filed.reference) : "") + "." : "The operator has not recorded this return as filed.") +
      "</div>";
    box.innerHTML = html;

    var fp = p.filed || {};
    $("filed-confirmed").checked = !!fp.confirmed;
    $("filed-on").value = fp.onISO || "";
    $("filed-ref").value = fp.reference || "";
    if (fp.confirmed && A.dayOf(fp.onISO) == null) note("filed-msg", "You have marked this filed but not given a real filing date.", "warn");
    else if (fp.confirmed) note("filed-msg", "Recorded as filed by you on " + fp.onISO + ". This tool did not file it and cannot check the portal.", "ok");
    else note("filed-msg", "Prepared only. Nothing has been filed.", "warn");
  }

  /* ---- 5 · the late-fee meter ---------------------------------------------------------- */

  function renderFee() {
    var l = lic(), p = per(), by = paramsById();
    $("fee-asof").value = S.feeAsOf;
    var due = p ? dueFor(l, p) : null;
    var dueId = A.dueParamIdFor(A.formForPeriod(l.form, p), p && p.half);
    $("fee-due").textContent = due ? due : (p ? "not known — confirm “" + by[dueId].label + "” in section 7" : "no period selected");
    if (!p) { setState("fee-state", "none", "No period", "—", "Add a period first."); $("fee-detail").innerHTML = ""; return; }

    var r = A.lateFee(by, due, S.feeAsOf);
    var html = "";
    if (r.status === "blocked" || r.status === "no-due-date") {
      var missing = (r.missing || []).slice();
      if (r.status === "no-due-date" && !due) missing.unshift({ label: by[dueId].label, errors: ["is not confirmed for this return"] });
      setState("fee-state", "blocked", "Blocked · DRAFT", "No amount shown", r.message);
      html = '<ul class="reasons">' + missing.map(function (m) {
        return "<li>" + esc(m.label) + " — still needs " + esc(m.errors.join(", ")) + ".</li>";
      }).join("") + "</ul><p class=\"fine\">Fill these in at section 7, from the current regulation. This tool will not supply them.</p>";
    } else if (r.status === "not-late") {
      setState("fee-state", "draft", "Not late · DRAFT", "No fee counted", r.derivation);
    } else {
      setState("fee-state", "draft", "DRAFT working · not a demand", A.formatRupees(r.amountMinor), r.derivation);
      html = '<table class="grid"><tbody>' +
        "<tr><td>Days late</td><td class=\"num\">" + esc(r.days) + "</td></tr>" +
        "<tr><td>Rate per day (your confirmed parameter)</td><td class=\"num\">" + esc(A.formatRupees(r.perDayMinor)) + "</td></tr>" +
        "<tr><td>Days × rate</td><td class=\"num\">" + esc(A.formatRupees(r.grossMinor)) + "</td></tr>" +
        (r.capMinor != null ? "<tr><td>Cap" + (r.capApplied ? " (applied)" : " (not reached)") + "</td><td class=\"num\">" + esc(A.formatRupees(r.capMinor)) + "</td></tr>"
          : "<tr><td>Cap</td><td class=\"num\">none recorded</td></tr>") +
        "<tr><td><strong>Draft amount</strong></td><td class=\"num\"><strong>" + esc(A.formatRupees(r.amountMinor)) + "</strong></td></tr>" +
        "</tbody></table><h2 class=\"sec\">Where these figures came from</h2><table class=\"grid\"><tbody>" +
        r.sources.map(function (s) { return "<tr><td>" + esc(s.label) + "</td><td>" + esc(s.source) + "</td><td>" + esc("effective " + s.effectiveDate) + "</td></tr>"; }).join("") +
        "</tbody></table><p class=\"fine warn\">A draft working from the figures you confirmed, not a demand and not an assessment. Only the licensing authority can say what is payable.</p>";
    }
    var su = due ? A.suspension(due, S.feeAsOf, !!(p.filed && p.filed.confirmed === true)) : { applies: false };
    if (su.text) {
      html = '<p class="fine ' + (su.applies ? "bad" : "warn") + '"><strong>' + (su.applies ? "The licence is deemed suspended. " : "Check the licence status. ") +
        "</strong>" + esc(su.text) + (su.applies ? " Paying a late fee alone does not lift it." : "") + " Source: " + esc(su.source) + "</p>" + html;
    }
    $("fee-detail").innerHTML = html;
  }

  /* ---- 6 · watchdog --------------------------------------------------------------------- */

  function renderWatch() {
    var by = paramsById();
    var licences = S.licences.map(function (l) {
      return { id: l.id, licenceNo: l.licenceNo, name: l.name, form: l.form, categories: categoriesOf(l), periods: l.periods };
    });
    var rows = A.watchdog(licences, by, S.feeAsOf);
    $("watch-rows").innerHTML = rows.length ? rows.map(function (w) {
      var standing = w.dueUnknown ? '<span class="chip warn">due date not known</span>'
        : w.overdue ? '<span class="chip bad">' + (-w.daysToGo) + " day(s) overdue</span>"
          : '<span class="chip ok">' + w.daysToGo + " day(s) to go</span>";
      if (w.suspension.applies) standing += ' <span class="chip bad">licence deemed suspended until filed</span>';
      else if (w.suspension.olderRule) standing += ' <span class="chip warn">check licence status on FoSCoS</span>';
      var data = w.dataState === A.NOT_ENTERED ? '<span class="chip warn">nothing recorded</span>'
        : w.dataState === A.DECLARED_NIL ? '<span class="chip">nil declared</span>'
          : w.canEmit ? '<span class="chip ok">' + w.blockingCount + " blocking</span>"
            : '<span class="chip bad">' + w.emitReasons.length + " to clear</span>";
      return "<tr" + (w.overdue && !w.filed ? ' class="flagged"' : "") + "><td>" + esc(w.name || "(unnamed)") + (w.licenceNo ? "<br><small>" + esc(w.licenceNo) + "</small>" : "") +
        "</td><td>" + esc(w.form) + (w.formNote ? "<br><small>" + esc(w.formNote) + "</small>" : "") + "</td><td>" + esc(w.periodLabel || "(unlabelled)") + "<br><small>ends " + esc(w.endISO) + "</small>" +
        "</td><td>" + (w.dueISO ? esc(w.dueISO) : '<span class="empty">—</span>') + "</td><td>" + standing + "</td><td>" + data +
        "</td><td>" + (w.filed ? '<span class="chip ok">you marked it filed ' + esc(w.filedOn || "") + "</span>" : '<span class="chip warn">not filed</span>') + "</td></tr>";
    }).join("") : '<tr><td colspan="7" class="empty">No periods on any licence yet.</td></tr>';
  }

  /* ---- 7 · parameters --------------------------------------------------------------------- */

  function renderParams() {
    $("param-note").textContent = R.PARAM_NOTE;
    var by = paramsById();
    $("param-list").innerHTML = R.PARAMS.map(function (def) {
      var p = by[def.id], errs = A.confirmErrors(p), ok = errs.length === 0;
      var inactive = def.needs && by[def.needs.id].value !== def.needs.value;
      var input;
      if (def.kind === "choice") {
        input = '<select data-param="' + esc(def.id) + '" data-pfield="value" aria-label="' + esc(def.label) + '">' +
          '<option value="">— not recorded —</option>' +
          def.choices.map(function (c) { return '<option value="' + esc(c.value) + '"' + (p.value === c.value ? " selected" : "") + ">" + esc(c.label) + "</option>"; }).join("") +
          "</select>";
      } else {
        input = '<div class="inp' + (def.kind === "money" ? " has-pre" : "") + '">' + (def.kind === "money" ? '<span class="pre">₹</span>' : "") +
          '<input type="text" data-param="' + esc(def.id) + '" data-pfield="value" value="' + esc(p.value == null ? "" : p.value) +
          '" placeholder="' + (def.kind === "monthday" ? "MM-DD" : "amount in rupees") + '" autocomplete="off" aria-label="' + esc(def.label) +
          '"' + (A.paramValueErrors(p).length && p.value ? ' aria-invalid="true"' : "") + "></div>";
      }
      return '<div class="param' + (inactive ? " off" : "") + '" data-pid="' + esc(def.id) + '">' +
        '<div class="param-head"><h3>' + esc(def.label) + "</h3>" +
        '<span class="chip ' + (ok ? "ok" : "bad") + '">' + (ok ? "confirmed" : "unverified") + "</span></div>" +
        '<p class="fine">' + esc(def.hint) + (def.applies === "D1" ? " Applies to Form D1." : def.applies === "D2" ? " Applies to Form D2." : "") +
        (inactive ? " Not used while the cap answer is not “capped”." : "") + "</p>" +
        '<div class="row3"><div class="field"><label>Value</label>' + input + "</div>" +
        '<div class="field"><label>Where you read it</label><div class="inp"><input type="text" data-param="' + esc(def.id) + '" data-pfield="source" value="' + esc(p.source) + '" placeholder="Regulation / notification and where you saw it" autocomplete="off" aria-label="Source for ' + esc(def.label) + '"></div></div>' +
        '<div class="field"><label>Effective from</label><div class="inp"><input type="date" data-param="' + esc(def.id) + '" data-pfield="effectiveDate" value="' + esc(p.effectiveDate) + '" aria-label="Effective date for ' + esc(def.label) + '"></div></div></div>' +
        '<label class="tick"><input type="checkbox" data-param="' + esc(def.id) + '" data-pfield="confirmed"' + (p.confirmed ? " checked" : "") +
        (A.confirmErrors(Object.assign({}, p, { confirmed: true })).length ? " disabled" : "") +
        '> <span>I have checked this figure against the current regulation today and recorded where it came from.</span></label>' +
        (ok ? "" : '<p class="confirm-hint">Still needs ' + esc(errs.join(", ")) + ".</p>") +
        "</div>";
    }).join("");
  }

  /* ---- 8 · the operator's data ------------------------------------------------------------- */

  function exportData() {
    var blob = new Blob([JSON.stringify(S, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "fssai-annual-return-worksheet.json";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
    note("data-msg", "Exported. The file holds your licence details and figures — keep it where you keep your records.", "ok");
  }

  function importData(file) {
    var fr = new FileReader();
    fr.onerror = function () { note("data-msg", "That file could not be read. Nothing was changed.", "bad"); };
    fr.onload = function () {
      var p;
      try { p = JSON.parse(String(fr.result)); } catch (e) {
        note("data-msg", "That file is not readable JSON, so nothing was imported. Your data is untouched.", "bad"); return;
      }
      if (!p || !Array.isArray(p.licences) || !p.licences.length) {
        note("data-msg", "That file does not hold a worksheet from this tool, so nothing was imported.", "bad"); return;
      }
      S = p; if (!S.params) S.params = {}; if (!S.feeAsOf) S.feeAsOf = todayISO();
      S.licences.forEach(function (l) { if (!Array.isArray(l.periods)) l.periods = []; });
      if (!lic()) S.activeLicence = S.licences[0].id;
      save(); render();
      note("data-msg", "Imported. Check the parameters in section 7 — a confirmation made elsewhere is not your confirmation.", "warn");
    };
    fr.readAsText(file);
  }

  /* ---- render + wiring ----------------------------------------------------------------------- */

  function render() { renderRules(); renderLicences(); renderEntries(); renderDerived(); renderParams(); }

  function renderRules() {
    $("who-files-text").textContent = R.WHO_FILES.text;
    $("who-files-src").textContent = "Sources: " + R.WHO_FILES.sources.join("; ") + ".";
    $("suspension-text").textContent = "From " + R.SUSPENSION.from + ": " + R.SUSPENSION.text + " Source: " + R.SUSPENSION.source + ".";
  }
  function renderDerived() { renderCats(); renderFigures(); renderSheet(); renderFee(); renderWatch(); }

  function wire() {
    $("lic-pick").addEventListener("change", function () { S.activeLicence = this.value; save(); render(); });
    $("lic-add").addEventListener("click", function () { var l = blankLicence(); S.licences.push(l); S.activeLicence = l.id; save(); render(); });
    $("lic-del").addEventListener("click", function () {
      if (S.licences.length === 1) { note("cats-state", "This is the only licence. Erase everything in section 8 if you want to start over.", "warn"); return; }
      if (!window.confirm("Remove this licence and every period and figure under it? This cannot be undone.")) return;
      S.licences = S.licences.filter(function (x) { return x.id !== S.activeLicence; });
      S.activeLicence = S.licences[0].id; save(); render();
    });
    document.querySelectorAll("[data-lic]").forEach(function (el) {
      el.addEventListener("input", function () {
        lic()[el.getAttribute("data-lic")] = el.value;
        save();
        if (el.getAttribute("data-lic") === "form") render(); else { renderLicences(); renderDerived(); }
      });
    });
    $("lic-form-d1").addEventListener("click", function () {
      lic().form = "D1"; save(); render();
      note("per-add-msg", "This licence now files Form D1. No period or figure was changed; any period that ended by " + R.D2_ENDED.lastPeriodEnd + " is still shown as Form D2.", "ok");
    });
    $("per-add").addEventListener("click", addPeriod);
    $("per-pick").addEventListener("change", function () { lic().activePeriod = this.value || null; save(); render(); });
    $("per-del").addEventListener("click", function () {
      var l = lic(), p = per(); if (!p) return;
      if (!window.confirm("Remove the period “" + (p.label || "") + "” and every figure in it?")) return;
      l.periods = l.periods.filter(function (x) { return x.id !== p.id; });
      l.activePeriod = l.periods.length ? l.periods[0].id : null; save(); render();
    });

    $("entry-add").addEventListener("click", function () {
      var p = per(); if (!p) return;
      p.entries.push({ id: uid("e"), product: "", category: "", packaging: "", qty: "", unit: "" });
      save(); renderEntries(); renderDerived();
      var rows = $("entry-rows").querySelectorAll('input[data-field="product"]');
      if (rows.length) rows[rows.length - 1].focus();
    });
    $("entry-rows").addEventListener("input", function (e) {
      var t = e.target, id = t.getAttribute && t.getAttribute("data-entry");
      if (!id) return;
      var p = per(); if (!p) return;
      p.entries.forEach(function (en) { if (en.id === id) en[t.getAttribute("data-field")] = t.value; });
      save(); renderDerived();
    });
    $("entry-rows").addEventListener("change", function (e) {
      var t = e.target;
      if (t.tagName === "SELECT" && t.getAttribute("data-entry")) {
        var p = per(); if (!p) return;
        p.entries.forEach(function (en) { if (en.id === t.getAttribute("data-entry")) en.unit = t.value; });
        save(); renderDerived();
      }
    });
    $("entry-rows").addEventListener("click", function (e) {
      var id = e.target.getAttribute && e.target.getAttribute("data-del");
      if (!id) return;
      var p = per(); if (!p) return;
      p.entries = p.entries.filter(function (en) { return en.id !== id; });
      save(); renderEntries(); renderDerived();
    });

    ["nil-declared", "nil-by", "nil-on"].forEach(function (id) {
      $(id).addEventListener("change", function () {
        var p = per(); if (!p) return;
        p.nil = { declared: $("nil-declared").checked, by: $("nil-by").value.trim(), on: $("nil-on").value };
        save(); renderEntries(); renderDerived();
      });
    });

    ["filed-confirmed", "filed-on", "filed-ref"].forEach(function (id) {
      $(id).addEventListener("change", function () {
        var p = per(); if (!p) return;
        p.filed = { confirmed: $("filed-confirmed").checked, onISO: $("filed-on").value, reference: $("filed-ref").value.trim() };
        save(); renderSheet(); renderWatch();
      });
    });

    $("fee-asof").addEventListener("change", function () { S.feeAsOf = this.value || todayISO(); save(); renderFee(); renderWatch(); });

    $("param-list").addEventListener("input", function (e) { paramInput(e.target); });
    $("param-list").addEventListener("change", function (e) { paramInput(e.target); });

    $("sheet-print").addEventListener("click", function () {
      document.body.setAttribute("data-print", "sheet");
      window.print();
      setTimeout(function () { document.body.removeAttribute("data-print"); }, 0);
    });

    $("data-export").addEventListener("click", exportData);
    $("data-import").addEventListener("change", function () { if (this.files && this.files[0]) importData(this.files[0]); this.value = ""; });
    $("data-reset").addEventListener("click", function () {
      if (!window.confirm("Erase every licence, period, figure and parameter in this browser? This cannot be undone.")) return;
      try { localStorage.removeItem(KEY); } catch (e) { /* nothing to remove */ }
      S = freshState(); save(); render();
      note("data-msg", "Erased.", "ok");
    });
  }

  /* Changing a figure, its source or its date drops the confirmation: a confirmation belongs
     to the exact figure that was checked. */
  function paramInput(t) {
    var id = t.getAttribute && t.getAttribute("data-param");
    if (!id) return;
    var field = t.getAttribute("data-pfield"), rec = paramEdit(id);
    if (field === "confirmed") rec.confirmed = t.checked;
    else if (field === "value") { rec.value = t.value === "" ? null : t.value; rec.confirmed = false; }
    else { rec[field] = t.value; rec.confirmed = false; }
    save();
    if (id === "fee_cap_mode") renderParams();   // the cap amount becomes live or dead
    else refreshParam(id);
    renderDerived();
  }

  function refreshParam(id) {
    var box = $("param-list").querySelector('[data-pid="' + id + '"]');
    if (!box) return;
    var p = paramsById()[id], errs = A.confirmErrors(p), ok = errs.length === 0;
    var chip = box.querySelector(".chip");
    if (chip) { chip.className = "chip " + (ok ? "ok" : "bad"); chip.textContent = ok ? "confirmed" : "unverified"; }
    var tick = box.querySelector('input[data-pfield="confirmed"]');
    if (tick) {
      tick.disabled = A.confirmErrors(Object.assign({}, p, { confirmed: true })).length > 0;
      if (tick.disabled && tick.checked) tick.checked = false;
    }
    var val = box.querySelector('input[data-pfield="value"]');
    if (val) {
      if (A.paramValueErrors(p).length && p.value) val.setAttribute("aria-invalid", "true");
      else val.removeAttribute("aria-invalid");
    }
    var hint = box.querySelector(".confirm-hint");
    if (!hint) { hint = document.createElement("p"); hint.className = "confirm-hint"; box.appendChild(hint); }
    hint.textContent = ok ? "" : "Still needs " + errs.join(", ") + ".";
  }

  load();
  wire();
  render();
})();
