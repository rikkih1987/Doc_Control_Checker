# Vandelay drawing QC for DC Wizard

This profile covers the individual-PDF workflow. Use the standalone build that includes **PDF page count → Is a single-sheet PDF** and supports unmapped profiles. Do not use the old build linked in the earlier illustrated guide. The [GitHub build workflow](https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml) lists the latest successful build on main.

## Set up once

1. In **Project setup → Manage project → Import profile**, open `Vandelay - Drawing QC.profile.json`. If you know the issue milestone already, you can instead unzip **Vandelay - Milestone profiles.zip** and import just the matching profile (13 supplied).
2. Choose a representative **setup PDF**. Select the **Vandelay title block - map areas** draft; it is preselected on import. Map the title block and the **drawing number**, **drawing title**, **revision**, **phase/issue status**, and **revision history**. Map the entire revision table, and set whether the most recent row is at the top or bottom. Project number and issue date capture fields are ready to map if printed separately. No fake capture boxes or assumed sheet size are included.
3. Run **Test setup drawing**. In **Drawing checks**, verify the rule list. In the base profile, status is required but not restricted to a milestone: add an **Equals an allowed value** rule to pin today's issue. The milestone profiles already do this. If your approved filenames do not include a revision, change the filename check to **Matches the drawing number in the title block** rather than treating every file as wrong.
4. Use **Apply project rules** after any rule changes. In **Project setup**, save the title block layout, then **Save profile**. Reuse the mapped profile for future issues and edit its status allowed values; do not reimport the unmapped starter over your mapped one.
5. In **Add PDFs**, select the single-sheet PDFs or their folder, optionally supply the exact filenames under **Expected drawings**, then extract. Split any flagged multi-page PDF and load the separate files; if the original is outside the issue, record an exclusion reason. Remove the original from the expected list only if it is not a deliverable. Review OCR uncertainty rather than treating the extracted text as verified.
6. In **Compare**, load an Excel/CSV export of the DDI or other issue register and map drawing number and any expected values. To compare a specific issue, use a prepared issue-only export or scope to the issue column with its agreed inclusion codes. Keep the manual status exclusions separate from a field match.

## Coverage

| Reference rules | Coverage in DC Wizard |
|---|---|
| CAL-01, ID-01, TITLE-01 | Title block and sheet fields ready to map. Required drawing number and title; duplicate drawing numbers flagged. No blanket calibration for the old PDF index zone. |
| LEG-01 to LEG-05, PHASE-01 | Extract PDF/SHX text or OCR; flag unread/uncertain results. Revision, mapped phase/status and revision history required. Milestone versions accept the chosen phase's exact labels/codes, not arbitrary text containing them. An unsuffixed label such as IFC cannot establish EP versus BOP; remove that alias if the family must appear. The draft presets do not accept bare IFC. Legacy expected revision, project number, issue date and project-specific filename masks need your approved inputs. |
| PKG-01 | Replaced for this workflow by one page per file and filename-to-drawing-number/revision. Combined-PDF tokens, candidate ranking and auto-filled issue date are intentionally not used. Project-specific naming patterns can be added once supplied. |
| REV-01 to REV-04 | Checks that revision history can be read and the selected top/bottom history revision agrees with the title-block revision. Does not find the row by milestone, prove its date is on the same row, or reject old rows on final IFC. Do those manually; IFC phase checking is not proof of IFC revision-table compliance. |
| INDEX-01 to INDEX-04 | Printed combined-PDF index checks are out of scope. Use the issue register for membership and missing/extra drawings instead. |
| DDI-01 | Compare drawing membership against an Excel/CSV export. Mapped fields, including title and revision, can also be compared. |
| DDI-02 and DDI-03 | No direct Google Sheets DDI audit or dedicated DEL, FRO or blank-status findings. A filtered workbook can scope the comparison; **Outside scope** does not distinguish deletion from blank or other excluded statuses. |
| GRAPH-01, LEG-06, LEG-07 | No graphic quality, source-standard interpretation or automatic full-template compliance check. Optional DC Wizard checks for presence of a key plan or north arrow and for printed versus measured PDF size need additional setup and are not switched on in these profiles. |

The phase values and field semantics were derived from the Vandelay technical reference, not validated against live Vandelay drawings or an actual DDI.
