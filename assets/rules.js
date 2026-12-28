/* fssai-annual-return-d1-d2-filer — THE data file.
 *
 * Everything this tool would otherwise have to assert lives here, in one file, so it can be
 * corrected in one place:
 *
 *   PARAMS  the filing due dates, the per-day late fee and whether that fee is capped.
 *           Every value ships BLANK. The Open MSME catalog entry for this tool quotes a
 *           filing date and a per-day late fee; a catalog entry is not a source, and figures
 *           like these have been amended before, so no number from it is pre-filled here --
 *           not even as a suggestion, because a suggested figure in a money field is the one
 *           that gets filed. You enter each one from the current regulation, with where you
 *           read it and the date it took effect, and tick the confirmation. Until then the
 *           late-fee meter refuses to show an amount at all (see annual.js lateFee()).
 *
 *   LAYOUT  the figure sheet this tool prints. It is THIS TOOL'S OWN working layout, not the
 *           prescribed Form D1 / Form D2. The prescribed layout is published with the form;
 *           check this against the current form before you key anything in.
 *
 *   UNITS   the units a quantity may be recorded in. Quantities are never converted between
 *           them — see annual.js.
 *
 *   RULES   the few rules this tool states outright -- which return, who files, and what a
 *           missed return does -- each with its source and the date it took effect. The
 *           31 May named in WHO_FILES is said with its source but never fills a parameter:
 *           the due-date parameter still ships blank and needs the operator's confirmation.
 *
 * No section number, no rule number, no rate and no cap is stated anywhere in this tool.
 * Loaded as a browser global (window.Rules) and as a CommonJS module for node --test.
 */
(function (root) {
  "use strict";

  var DATA_VERSION = "rules-v1";

  /* The instruments this tool is about, by their real names. Nothing numeric here. */
  var INSTRUMENTS = {
    act: "Food Safety and Standards Act, 2006",
    regs: "Food Safety and Standards (Licensing and Registration of Food Businesses) Regulations, 2011",
    d1: "Form D1 — annual return",
    d2: "Form D2 — half-yearly return (milk and milk products), for periods up to 31 March 2020 only",
    portal: "FoSCoS (Food Safety Compliance System), the FSSAI online portal"
  };

  /* ---------------------------------------------------------------------------
     RULES THAT CHANGED. Each one is picked by a date the operator already enters:
     the end date of a period, or the due date of a return.
     --------------------------------------------------------------------------- */

  /* Form D2 ended with the financial year 2019-20. From 2020-21 a milk unit files the
     annual Form D1 like any other licensed manufacturer. A period that ended on or before
     lastPeriodEnd keeps Form D2; a later one is a Form D1 period. */
  var D2_ENDED = {
    lastPeriodEnd: "2020-03-31",
    from: "2020-04-01",
    source: "https://fssai.gov.in/upload/media/FSSAI_News_FOSCOS_FNB_29_12_2020.pdf (report hosted by FSSAI, 28 December 2020, of the FSSAI order of 18 December 2020; the order itself was not read)",
    text: "The half-yearly Form D2 for milk and milk products was discontinued from the financial year 2020-21. " +
      "Milk and milk-product units now file the annual Form D1, online on FoSCoS, like other licensed manufacturers. " +
      "Form D2 applies only to periods that ended on or before 31 March 2020."
  };

  /* From this day a return not filed by its due date suspends the licence. Picked by the
     return's due date: one due earlier carried only the late fee of its day. */
  var SUSPENSION = {
    from: "2026-03-10",
    source: "https://taxguru.in/?p=1031206 (gazette text of 10 March 2026 replacing the validity and suspension provision of the " +
      "Licensing and Registration of Food Businesses Regulations, 2011)",
    text: "A return not filed on or before its due date means the licence is deemed suspended. No food business may be done " +
      "until the return is filed with the penalty, and business done meanwhile is a breach that attracts a penalty under the Act."
  };

  /* Who files at all. A restaurant has nothing to prepare here. */
  var WHO_FILES = {
    text: "Only holders of a State or Central licence who manufacture or process, repack, relabel, import, or manufacture for export " +
      "file this return. Milk and milk-product units are among them. Not required: restaurants, fast-food outlets, canteens, grocers " +
      "and other retailers, wholesalers and distributors who neither repack nor relabel, and holders of a Registration rather than a licence. " +
      "A restaurant or cloud kitchen that also makes packaged food under its own brand files as a manufacturer. " +
      "The return is due on 31 May after the financial year ends, on FoSCoS: confirm that date and any extension in step 7 of this page.",
    sources: [
      "https://fssai.gov.in/upload/media/FSSAI_News_FOSCOS_FNB_29_12_2020.pdf (28 December 2020)",
      "https://www.compliancecalendar.in/learn/fssai-annual-return-for-manufacturers (2026)"
    ]
  };

  var FORMS = {
    D1: { id: "D1", label: "Form D1 (annual)", periods: 1, instrument: INSTRUMENTS.d1 },
    D2: { id: "D2", label: "Form D2 (milk), periods up to 31 March 2020 only", periods: 2, instrument: INSTRUMENTS.d2, lastPeriodEnd: D2_ENDED.lastPeriodEnd }
  };

  /* ---------------------------------------------------------------------------
     PARAMS — the figures. All blank. kind: "monthday" | "money" | "choice".
     A param counts as confirmed only when it has a value, a source, an effective
     date and the operator's tick (annual.js confirmErrors()).
     --------------------------------------------------------------------------- */
  var PARAMS = [
    {
      id: "d1_due", kind: "monthday", label: "Form D1 due date (annual return)",
      hint: "Day and month by which the annual return must be filed for a completed period.",
      applies: "D1", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "d2_due_h1", kind: "monthday", label: "Form D2 due date — first half",
      hint: "Due date for the first half-yearly return. Milk and milk products, and only for periods that ended on or before 31 March 2020.",
      applies: "D2", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "d2_due_h2", kind: "monthday", label: "Form D2 due date — second half",
      hint: "Due date for the second half-yearly return. Only for periods that ended on or before 31 March 2020.",
      applies: "D2", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "fee_start", kind: "choice", label: "The late fee starts accruing",
      hint: "Whether day one is the due date itself or the day after it. One day of fee turns on this.",
      choices: [
        { value: "day-after-due", label: "the day after the due date" },
        { value: "due-date", label: "on the due date itself" }
      ],
      applies: "both", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "fee_per_day", kind: "money", label: "Late fee per day",
      hint: "Amount per day of delay, in rupees. Entered exactly; held as paise.",
      applies: "both", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "fee_cap_mode", kind: "choice", label: "Is the late fee capped?",
      hint: "Whether the accrued fee stops at a ceiling. Whether a cap exists at all is itself a thing to check.",
      choices: [
        { value: "uncapped", label: "no cap — it keeps accruing" },
        { value: "capped", label: "capped at an amount" }
      ],
      applies: "both", value: null, source: "", effectiveDate: "", confirmed: false
    },
    {
      id: "fee_cap_amount", kind: "money", label: "Late fee cap amount",
      hint: "Only used when the answer above is “capped”. In rupees.",
      needs: { id: "fee_cap_mode", value: "capped" },
      applies: "both", value: null, source: "", effectiveDate: "", confirmed: false
    }
  ];

  var PARAM_NOTE =
    "No figure above is shipped with this tool. Each one is read from the current " +
    INSTRUMENTS.regs + " (or the notification amending it) by you, and recorded with its " +
    "source and effective date. The late-fee meter computes money you may act on, so it " +
    "stays blocked until every figure it needs carries your confirmation.";

  /* ---------------------------------------------------------------------------
     LAYOUT — this tool's own working layout for the figure sheet. NOT the prescribed form.
     --------------------------------------------------------------------------- */
  var LAYOUT = {
    version: "working-layout-v1",
    notice:
      "This sheet is this tool's own working layout. It is not Form D1 or Form D2 and does not " +
      "reproduce the prescribed form. Check every field against the current form on FoSCoS " +
      "before you key anything in, and check that no field the form asks for is missing here.",
    header: [
      { id: "fbo_name", label: "Name of the food business operator" },
      { id: "licence_no", label: "Licence number" },
      { id: "address", label: "Address of the licensed premises" },
      { id: "kind", label: "Kind of business" },
      { id: "form", label: "Return" },
      { id: "period", label: "Period covered" },
      { id: "prepared_on", label: "Sheet prepared on" }
    ],
    productColumns: [
      { id: "sl", label: "Sl." },
      { id: "product", label: "Product" },
      { id: "category", label: "Product category on the licence" },
      { id: "quantity", label: "Quantity handled" },
      { id: "unit", label: "Unit" },
      { id: "entries", label: "Entries behind this figure" }
    ],
    packagingColumns: [
      { id: "sl", label: "Sl." },
      { id: "packaging", label: "Kind of packaging" },
      { id: "quantity", label: "Quantity handled" },
      { id: "unit", label: "Unit" },
      { id: "products", label: "Products in this figure" }
    ],
    footNotes: [
      "Quantities are the sum of the entries listed against each line, in the unit shown. Nothing is converted between units.",
      "This tool sends nothing anywhere. The figures are keyed into FoSCoS by the operator.",
      "A line marked “not on the licence” is a product whose category was not found among the categories recorded for this licence. It is kept in the totals, not dropped — check it before filing."
    ]
  };

  /* ---------------------------------------------------------------------------
     UNITS — how a quantity may be recorded. `dim` exists so the tool can say WHY two
     units cannot be added; it never converts, not even within a dimension, because the
     unit a return is filed in is the operator's declaration, not this tool's guess.
     --------------------------------------------------------------------------- */
  var UNITS = [
    { id: "kg", label: "kilograms (kg)", dim: "mass", dp: 3 },
    { id: "t", label: "tonnes (t)", dim: "mass", dp: 3 },
    { id: "l", label: "litres (L)", dim: "volume", dp: 3 },
    { id: "kl", label: "kilolitres (kL)", dim: "volume", dp: 3 },
    { id: "nos", label: "number of units (nos.)", dim: "count", dp: 0 },
    { id: "packs", label: "number of packs", dim: "count", dp: 0 }
  ];

  var UNIT_NOTE =
    "Kilograms, tonnes and litres are not interchangeable. Mass and volume need a declared " +
    "density to relate at all, and even kg to tonnes is a conversion this tool will not make " +
    "for you — the unit on the return is your declaration. Record one unit per product. If two " +
    "entries for one product use different units, the tool refuses that product's total and " +
    "says so rather than guessing.";

  var api = {
    DATA_VERSION: DATA_VERSION,
    INSTRUMENTS: INSTRUMENTS,
    FORMS: FORMS,
    D2_ENDED: D2_ENDED,
    SUSPENSION: SUSPENSION,
    WHO_FILES: WHO_FILES,
    PARAMS: PARAMS,
    PARAM_NOTE: PARAM_NOTE,
    LAYOUT: LAYOUT,
    UNITS: UNITS,
    UNIT_NOTE: UNIT_NOTE
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Rules = api;
})(typeof self !== "undefined" ? self : this);
