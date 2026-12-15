# The figure sheet layout — this tool's own, not the prescribed form

This tool prints a sheet of figures to key into FoSCoS. **That sheet is not Form D1 or Form
D2, and it does not reproduce the prescribed layout of either.** The prescribed layout is
published with the form itself; this one was written for this tool so that the figures it
computes can be set out, checked and printed.

Before you use it, check it against the current form on FoSCoS: field by field, in both
directions — that every field here is a field the form asks for, and that no field the form
asks for is missing here.

The layout lives in exactly one place: `assets/rules.js`, the `LAYOUT` object. Correct it
there and both the screen and the printed sheet follow. The version string
(`LAYOUT.version`, currently `working-layout-v1`) is printed on every sheet.

## What the sheet sets out

**Header** — name of the food business operator, licence number, address of the licensed
premises, kind of business, which return, the period covered, the date the sheet was prepared,
and the due date if you have confirmed the due-date parameter.

**Product-wise table** — serial number, product, the product category recorded on the licence,
quantity handled, unit, and how many entries are behind the figure. A product whose category
is not among those recorded for the licence is marked *(not on the licence)*; one with no
category is marked *(unchecked)*. Neither is dropped from the totals.

**Packaging-wise table** — serial number, kind of packaging, quantity handled, unit, and the
products that make up the figure. Packaging is grouped by packaging **and** unit, so one
packaging name used for a kilogram product and a litre product gives two lines rather than one
meaningless sum.

**Reconciliation** — per unit, a statement that the entries, the product-wise lines and the
packaging-wise lines all come to the same figure. If they ever do not, the sheet is refused.

**Footnotes** — the notes in `LAYOUT.footNotes`, the layout and data-file versions, and a
status line saying the sheet is prepared and not filed.

## What it never shows

- A nil return from a period with nothing recorded. An empty worksheet prints a statement of
  the problems instead of a sheet.
- A sheet at all while any blocking problem stands (missing quantity, missing packaging,
  missing product name, unknown unit, two units for one product, or a failed reconciliation).
- A late fee. The fee is a separate DRAFT panel, blocked until the operator confirms the rate.
- A return as filed. The footer states "PREPARED, not filed" unless the operator has recorded
  a filing themselves, and then it says so in those words.
