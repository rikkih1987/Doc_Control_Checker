# DC Wizard performance baseline

## Measure a real project drawing set

Use the same Edge profile and HDR laptop, the same 1,000 PDFs, and the same mapped DC Wizard profile for each run. Choose a representative mix of Revit, AutoCAD SHX and scanned PDFs. Check drawing number, revision and status against a small hand-verified sample. Do not send drawings for troubleshooting unless authorised.

1. Open the updated standalone HTML and start a fresh drawing set.
2. In **Manage drawings**, tick **Start review while PDFs load**. Use **Scan folder in app** if available, so folder discovery is timed separately. **Pick folder** instead measures the full picker hand-off, including user interaction.
3. Run one copy from local disk and the other from the HDR share. Record which is which. Leave the tab visible and note when you can first open Review.
4. Click **Download last run timings** after each run. Keep each JSON with its source label. These reports contain aggregate counts and durations, not filenames, paths or drawing values.
5. Compare end-to-end and time to first review, then PDF read/hash/open, text extraction, OCR, package classification and Review updates. Summed work is not elapsed time: these stages can overlap. Check skipped counts and exact matches as well as speed.

**Retry skipped extraction** retries connected sheets. Reconnect intake failures before retrying. **Review → Package scans to retry → Retry package scans** recomputes package grouping without modifying drawing checks or decisions.

## Reproduce the fictional benchmark

Use the production standalone build, a local Chromium executable, Python Playwright, ReportLab and Pillow.

```sh
npm ci
npm test
npm run build:html
python scripts/benchmark-drawings.py --count 1000 --raster 12 --delay-ms 40 --baseline /path/to/previous/DC_Wizard.html
python scripts/test-ocr-lanes.py
python scripts/test-drawing-batches.py
```

The artificial delay is added to each initial PDF byte read. It tests latency and queuing, not network transfer rates, server contention, Edge's Windows picker, or access to an HDR share. The fictional drawings are small, with one mapped drawing number; real drawings may have larger file sizes, more layouts, many OCR crops or missing labels.

## Controlled run, 12 December 2026

Chromium on the same cloud test machine, 1,000 fictional single-sheet PDFs (988 with embedded text, 12 raster-only). The prior build was the version on main at 6d3b5516d624. Times below come from the browser driver and include selecting the prepared folder; one run per condition.

| Source condition | Previous: finish | Updated: finish | Previous: first Review | Updated: first Review |
| --- | ---: | ---: | ---: | ---: |
| Local files | 31.52 s | 18.85 s | 1.33 s | 1.35 s |
| Local with 40 ms added to each initial read | 36.17 s | 31.08 s | 1.28 s | 0.83 s |

The updated app connected and processed all 1,000 PDFs without skips in both runs. The change makes the biggest difference when slow scans and clean PDFs arrive together. A separate deliberately stalled OCR regression checks that clean PDFs can reach Review across a 100-file scheduling boundary while OCR is stalled; its timeout/retry test does not represent average processing speed.
An additional local verification compared the exported drawing numbers against all 1,000 expected fixture IDs: 1,000 exact matches. It was not used for the timing table.

**Not a measurement of the HDR share.** The local and injected-delay times do not predict your throughput on project drawings. The real comparison still needs the same drawing set locally and on the HDR network.
