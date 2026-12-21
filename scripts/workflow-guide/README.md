# Maintain the illustrated workflow guide

The PDF and application must describe the same workflow. If you change an app step, label, default, validation rule, or role, update the guide text and affected screens in the **same workflow update**, not a later documentation pass. This applies to solo intake, review, Compare and Shared review. Changes that do not affect how readers use the app do not need new screenshots.

1. Edit [the guide source](../../ZZ_Documents/DC%20Wizard%20-%20Workflow%20guide%20source.md) using the exact current labels. Check the README's quick-start wording too.
2. Build the standalone HTML with npm ci and npm run build:html. Use Python with Playwright, ReportLab and Pillow. Install the browser with python -m playwright install chromium or set DCW_CHROMIUM to a supported installed executable. The screenshot run uses fictional drawings and a simulated shared folder; no production documents are needed. DCW_GUIDE_WORK can point to a scratch directory outside the repository.
3. Run `python scripts/workflow-guide/capture.py`, then `DCW_GUIDE_WORK="$PWD/tmp/workflow-guide" python scripts/test-field-first-ocr.py` for the live OCR screenshot, `DCW_GUIDE_WORK="$PWD/tmp/workflow-guide" python scripts/test-manual-ocr.py` for the manual verification crop, and `DCW_GUIDE_WORK="$PWD/tmp/workflow-guide" python scripts/test-layout-recognition.py` for the recognition and preflight screens. Finally run `python scripts/workflow-guide/render.py`. Use the same `DCW_GUIDE_WORK` override throughout if changed. If generating from an uncommitted build or an artifact from a different commit, supply the exact tested ID with DCW_GUIDE_BUILD_COMMIT. The renderer uses DejaVu Sans; set DCW_GUIDE_FONTS if its directory differs.
4. Render and inspect all pages. Check the cover opens the standalone **workflow** page, not an old artifact, and verify the contents links, the edited workflow, and solo/shared steps against the build. Commit the guide source and PDF together.

The generator uses {img key|caption} and {pair left right|caption} lines for screenshots. Update the capture script along with the guide if an app control it uses changes. Do not commit generated demo PDFs or the temporary screenshot directory.


For a standalone OCR regression, run `python scripts/test-package-discovery.py` after the build. It creates fictional PDFs with native and raster labels, verifies that lookalikes are kept separate, and reloads a review backup. Set `DCW_FIXTURE_FONT` if DejaVuSans-Bold.ttf is in a different location.
