# FSSAI annual return (Form D1) figure preparer

Turn a year of production and sales into the **product-wise and packaging-wise quantities**
a licensed food manufacturer, repacker, relabeller or importer has to declare in its FSSAI
annual return (Form D1), with every total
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
   have to file. Form D1 (annual) for every period since 2020-21, milk units included. Form D2
   (half-yearly, milk) is offered only for periods that ended by 31 March 2020.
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

Holders of an FSSAI State or Central licence in India who manufacture or process, repack,
relabel, import or manufacture for export, milk and dairy units included: one person with a
licence number, a year's figures and no compliance department.

**Not for** restaurants, fast-food outlets, canteens, grocers and other retailers, wholesalers
and distributors who neither repack nor relabel, or holders of a Registration rather than a
licence: they file no annual return. A restaurant or cloud kitchen that also makes packaged
food under its own brand files as a manufacturer.

## The named rules it implements

| What | Instrument, by its real name | How this tool treats it |
|---|---|---|
| The licensing and return regime | **Food Safety and Standards Act, 2006** | Named only. No section number is stated anywhere in this tool. |
| The annual return | **Food Safety and Standards (Licensing and Registration of Food Businesses) Regulations, 2011** | Named in the tool; the regulation number is given only in this table. |
| The annual return form | **Form D1** | The tool prepares figures for it. It does **not** reproduce the prescribed form — the sheet is this tool's own working layout. |
| Who files: State or Central licence holders who manufacture or process, repack, relabel, import or manufacture for export; not restaurants, retailers, non-repacking wholesalers or Registration holders | [FSSAI-hosted report, 28 December 2020](https://fssai.gov.in/upload/media/FSSAI_News_FOSCOS_FNB_29_12_2020.pdf); [guide, 2026](https://www.compliancecalendar.in/learn/fssai-annual-return-for-manufacturers) | Stated on the page (`WHO_FILES`). Not checked against your licence: you decide whether you file. |
| Milk and milk-product units file the annual Form D1; the half-yearly **Form D2** was discontinued **from FY 2020-21** | [FSSAI-hosted report, 28 December 2020](https://fssai.gov.in/upload/media/FSSAI_News_FOSCOS_FNB_29_12_2020.pdf), of the FSSAI order of 18 December 2020 | Picked by the period's end date (`D2_ENDED`): ended on or before **31 March 2020**, Form D2; from 1 April 2020, Form D1. |
| A return not filed by its due date: the licence is deemed suspended until it is filed with the penalty | Regulation 2.1.7(2) as replaced on **10 March 2026** — [gazette text](https://taxguru.in/?p=1031206) | Picked by the return's due date (`SUSPENSION`): due on or after 10 March 2026, shown as suspended once late; due earlier, the tool says to check the status on FoSCoS. |
| Where returns are filed | **FoSCoS**, the FSSAI online portal | Named as the place **you** key the figures. The tool never contacts it. |
| Filing due date | 31 May after the financial year, per the sources above | Stated as information only. The parameter ships blank: you enter it with its source and effective date, and any extension. |
| Form D2 due dates (each half) | *unverified parameter* | Ships blank, and is used only for periods that ended by 31 March 2020. |
| Late fee per day, when it starts, whether it is capped, the cap | *unverified parameters* | Ship blank. The meter shows **no amount** until each is confirmed, and is stamped DRAFT even then. |

Every parameter lives in one file, `assets/rules.js` (`PARAMS`), each with its own source note
and effective date. A test in `test/annual.test.cjs` fails the build if a parameter ever ships
filled in, or a rate or a section number appears in that file.

### Records saved before December 2026

Nothing you saved is changed for you. A licence saved as Form D2 still opens with every period
and figure. Its periods that ended by 31 March 2020 stay Form D2. Its later periods are treated
as Form D1 periods, due on your Form D1 due date, and the page says so beside the licence, says
the rule has been out of date since 1 April 2020, and gives one button to switch the licence to
Form D1. A half-year period that ends after 31 March 2020 keeps its figures but gets no figure
sheet: there is no return for half a year any more, so record those figures in a full-year
period ending 31 March. The tool does not merge them for you.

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
