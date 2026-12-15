# FSSAI annual return (D1/D2) figure preparer

Turn a year of production and sales into the **product-wise and packaging-wise quantities**
an FSSAI-licensed food business has to declare in its annual return, with every total
reconciled to the entries behind it, units never converted, and a late-fee meter that refuses
to show an amount until you have confirmed the rate yourself. Runs entirely in your browser.
Part of the **Open MSME** family of free tools for micro and small businesses in
**India and the Philippines**.

Live tool: <https://sreenivas-sadhu-prabhakara.github.io/fssai-annual-return-d1-d2-filer/>

## Read this first

- **This tool files nothing and sends nothing.** There is no network call in it. It prepares
  figures; you key them into FoSCoS. It tracks *prepared* and *you-said-you-filed-it*
  separately, and never shows a return as filed on its own.
- **The figure sheet is this tool's own working layout, not Form D1 or Form D2.** The
  prescribed layout is published with the form. Check this sheet against the current form on
  FoSCoS before you key anything in — and check that nothing the form asks for is missing from
  it. The layout lives in exactly one place, `assets/rules.js` (`LAYOUT`), so it can be
  corrected once.
- **No deadline and no late-fee rate ships with this tool.** Not even as a suggestion. You
  enter each from the current regulation, with its source and effective date, and tick the
  confirmation; until then the late-fee meter shows no amount at all.
- **An empty worksheet cannot produce a nil return.** See below — it is the point of the tool.
- It is **not legal advice**, not a filing, and it makes nobody compliant.

## A nil return is a declaration — so "nothing recorded" never becomes one

A period is in exactly one of three states, and the tool keeps them apart on purpose:

| State | What it means | What the tool will produce |
|---|---|---|
| **Nothing recorded** | No entries, and no nil declaration | *"No production data recorded"* — no return of any kind |
| **Nil declared** | You have affirmed, by name and date, that the licence handled nothing at all | A nil return, described as **your** declaration |
| **Figures recorded** | There are entries | The prepared figures, once they pass the checks |

Filing nil because you have not got round to entering your figures is a false declaration to a
regulator. So an empty worksheet produces a plain statement that nothing has been recorded,
never a return. The nil declaration needs the tick, your name **and** the date — a half-filled
declaration counts as nothing recorded. Marking a period nil while entries exist is reported as
a conflict, not resolved silently either way.

## What it does

1. **Holds your licences and their periods.** Several licences, each with the periods you still
   have to file. Form D1 (annual) or Form D2 (half-yearly, for milk and milk products).
2. **Records what was handled**, one line per product, packaging and unit.
3. **Aggregates product-wise and packaging-wise**, and proves the two views add up to the same
   entries, exactly, per unit. Every figure shows what it is made of.
4. **Validates against the licence.** A product whose category is not among the categories you
   recorded for the licence is **flagged and kept in the totals** — never dropped. With no
   categories recorded, nothing is validated, and the tool says *unchecked*, not *clear*.
5. **Prints a figure sheet** to key into FoSCoS, stamped with what it is and is not.
6. **Runs a late-fee meter** (DRAFT, and blocked until you confirm the parameters) and a
   **deadline watchdog** across every period of every licence.
7. **Keeps your data in this browser only**, with an export you should actually use.

### Quantities are added, never converted

Kilograms, tonnes, litres and counts are kept strictly apart. Mass and volume cannot be related
without a density you would have to declare, and even kilograms to tonnes is a conversion this
tool will not make for you, because the unit the return is filed in is your declaration. If one
product has entries in two units, the tool **refuses that product's total** and names the
entries that disagree.

Quantities are whole numbers of the smallest unit the measure allows — thousandths of a
kilogram or litre, whole counts — and money is in paise. No figure in this tool is a binary
float, so totals never drift and the same entries always give the same totals.

### What blocks a sheet, and what is only flagged

**Blocks** (nothing is offered for filing): a missing quantity, a missing packaging type, a
missing product name, an unrecognised unit, two units for one product, or totals that fail to
reconcile. A blank quantity is never read as a zero.

**Flagged but kept**: a category not on the licence, a category left blank, a quantity entered
as zero. These stay in the totals and are marked on the sheet.

## Who it's for

Licensed food manufacturers, importers and 100%-export units in India that must file the annual
return, and milk and dairy units that file half-yearly. One person with a licence number, a
year's figures and no compliance department.

## The named rules it implements

| What | Instrument, by its real name | How this tool treats it |
|---|---|---|
| The licensing and return regime | **Food Safety and Standards Act, 2006** | Named only. No section number is stated anywhere in this tool. |
| The annual / half-yearly return | **Food Safety and Standards (Licensing and Registration of Food Businesses) Regulations, 2011** | Named only. No rule or regulation number is stated. |
| The annual return form | **Form D1** | The tool prepares figures for it. It does **not** reproduce the prescribed form — the sheet is this tool's own working layout. |
| The half-yearly return for milk and milk products | **Form D2** | Same: figures only, own layout, half-yearly periods. |
| Where returns are filed | **FoSCoS**, the FSSAI online portal | Named as the place **you** key the figures. The tool never contacts it. |
| Filing due dates (D1, and each half of D2) | *unverified parameter* | Ships blank. You enter it with its source and effective date. |
| Late fee per day, when it starts, whether it is capped, the cap | *unverified parameters* | Ship blank. The meter shows **no amount** until each is confirmed, and is stamped DRAFT even then. |

Every parameter lives in one file, `assets/rules.js` (`PARAMS`), each with its own source note
and effective date. A test in `test/annual.test.cjs` fails the build if a figure, a rate or a
section number ever appears in that file.

## Install and run

No build, no dependencies, no server.

```sh
git clone https://github.com/Sreenivas-Sadhu-Prabhakara/fssai-annual-return-d1-d2-filer.git
cd fssai-annual-return-d1-d2-filer
open index.html          # or: python3 -m http.server 20617   then visit localhost:20617
node --test              # the tests (Node 18+, no packages to install)
```

Or just use the hosted copy — it is the same files, served from this repo, and still runs
entirely in your browser.

## Scope and accuracy — what it does NOT do

- **It does not file anything, and it cannot.** No network call, no portal integration, no
  upload. You key the figures into FoSCoS yourself.
- **It does not reproduce Form D1 or Form D2.** The sheet is this tool's own working layout and
  says so on screen, on every printed copy, and here. It may be missing a field the current
  form asks for.
- **It states no due date, no late-fee rate, no cap, no section number and no rule number.**
  Where a figure is needed it is yours to enter, with its source.
- **The late-fee amount is a draft working**, from parameters you confirmed — not a demand, not
  an assessment, and not a substitute for what the licensing authority says is payable.
- **It does not decide your licence tier** or what must be displayed at the premises. That is a
  sibling Open MSME tool, the
  [FSSAI licence tier & display kit](https://sreenivas-sadhu-prabhakara.github.io/fssai-licence-tier-display-kit/).
- **It does not know your licence.** Product categories are what you type; it cannot check them
  against the register.
- **It is not an accounting system.** It does not read invoices, batches or stock, and it does
  not check that the figures you record match your books.
- **Your data stays in one browser on one machine.** Local storage only: not synced, not backed
  up, readable by anyone who can use this browser profile on this computer, and gone if you
  clear site data. Export a copy.

## Licence

MIT. See [LICENSE](LICENSE).
