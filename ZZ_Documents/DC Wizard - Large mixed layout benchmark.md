# DC Wizard – large mixed-layout benchmark

**23 December 2026 · Synthetic local validation, not an HDR production timing**

## Standalone Chromium, actual PDF files

| Metric | Result |
|---|---:|
| Fictional single-sheet PDFs | 5,000 |
| Total source file size | 8.86 MiB |
| Fields | 10 native-text fields per mapped sheet |
| Layouts | A0 and A1, default and Civil title blocks |
| First results available to Review | 1.59 s |
| Full local intake and extraction | 40.75 s |
| Layout decisions correct | 5,000/5,000 |
| Extracted fields exact | 49,900/49,900 |
| Intentionally unmatched A2 PDFs | 10 (all safely unassigned) |
| Expected drawings flagged | 30 (20 invalid statuses + 10 unassigned) |
| Unexpected mismatches / page errors | 0 / 0 |

Files were generated with ReportLab. Each mapped sheet had 10 native text fields and 50 unrelated text items; specialist layout fields were deliberately located in different positions. Six native text workers, three default PDF parsers and session cache defaults were used. The timer began at the folder input and ended after extraction completed. Every saved review record was compared against the fixture's known layout and field values. Generation time was excluded. These lightweight synthetic PDFs are unlike dense CAD and scanned project drawings and are on local disk, not an HDR network share. Do not extrapolate the timing to production OCR or network extraction.

## 5,000-sheet production-module simulation

Four mixed layouts and ten values per sheet; 20 unreadable layout identifiers remained unassigned, 25 deliberate invalid statuses produced exactly 45 flagged sheets. 4,980 layouts and 49,800 captured field values were exact. All 60 simulated slow OCR jobs waited for the full 5,000-sheet native probe pass.

Four independent simulated reviewer handles shared the same in-memory immutable review journal. All 4,955 clean drawing confirmations synchronised identically. Conflicting decisions were held until explicitly resolved; unrelated confirmations stayed intact. This verifies software logic, **not** real SMB file locking, network latency, actual identity or parallel Windows/browser interaction.

## Reproduce

From the source checkout, install the normal build dependencies and run the standalone build. The browser harness additionally requires Python, Playwright, ReportLab and the Chromium executable (set DCW_CHROMIUM to its path).

- node scripts/benchmark-mixed-submissions.mjs
- python scripts/benchmark-mixed-pdfs.py --html release/DC_Wizard.html --count 5000

## Before wider release

1. Run the same real 5,000 HDR single-sheet PDFs through the latest build from the intended network or SharePoint-synced location, measuring cold/warm cache separately with Download last run timings.
2. Include the full range of sheet sizes, disciplines, rotated layouts, CAD native/SHX text, scanned title blocks, and key-plan/north-arrow crops. Manually verify a representative sample of known good and bad checks for every layout; confirm discrepancies are not silently turned into passes.
3. Run 3–4 separate HDR Windows/Edge sessions on a copy of one shared review. Verify distinct decisions, deliberate same-issue conflicts, reconnect, stop/restart, corrected PDF versions, previous-submission comparison, and the final QA report / central completion record.
4. Record timings, coverage, extraction errors and evidence. Fix unexpected discrepancies before releasing to a larger group.
