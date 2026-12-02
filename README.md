# HDR Doc Control Checker

A browser app for building a drawing register from Revit and AutoCAD PDFs. Processing runs in the browser. The app serves PDF.js, the OCR worker and the English OCR model from the same origin.

## Build the standalone HTML in Visual Studio

1. On the build PC, use Visual Studio 2022 or later with the **Node.js development** workload and Node.js 22.13 or later on PATH.
2. Open `Doc_Control_Checker.sln`, select **Release**, then choose **Build > Build Solution**. The first build restores the locked npm dependencies.
3. Open **`HDR_Doc_Control_Checker.html`** from your Windows Desktop. Release builds update that copy and also save the HTML to `release/HDR_Doc_Control_Checker.html` in the repo.

If the build says npm is unavailable, run `node --version` and `npm --version` in a new Command Prompt. On the build PC, install an approved Node.js 22.13 or later with npm if either command is missing, then close and reopen Visual Studio. If Node.js is installed in a custom folder, add it to PATH before restarting Visual Studio.

Open the HTML in Microsoft Edge. The PDF engine, OCR worker and English OCR model are embedded in the file, so users can open it and process drawings offline from the first launch. Drawings stay in the browser. Use **Export JSON** to keep a portable backup of a title-block template. Edge may treat the template saved in browser storage as specific to the file's location.

To generate the repo's release file without copying to the Desktop, run:

```powershell
npm ci
npm run build:html
```

## Run the browser version locally

Install Node.js 22.13 or later. From this repository, run:

```sh
npm ci
npm run dev
```

Open the address printed by Vite in Edge or Chrome. The install prepares the PDF and OCR assets from the locked npm packages.

To build and preview the static site:

```sh
npm run build
npm run preview
```

Deploy the contents of `dist/` on an internal static web server. Serve it over HTTPS for use away from localhost.

## Review a drawing pack

1. In **Add PDFs**, open single-sheet or combined PDFs. A combined PDF produces one row per page.
2. In **Set up templates**, preview a representative sheet. Select a field and draw a tight capture box. Use **Use preview sheet size** for a size-specific layout and **Matching text** for selectable text unique to the title block. Save each layout for reuse or import its JSON. Existing version 1 templates can still be imported.
3. For **Revision history**, capture the revision rows with their date and description. Choose whether the latest row is at the top or bottom. Each layout can also capture the drawing number, title, current revision and suitability.
4. Under **Project checks and export columns**, choose required fields, drawing number masks, allowed revision and suitability codes, and the filename rule. Apply the rules before extracting. Filename checks apply to single-sheet PDFs. Enter masks such as `RX-HDR-@@-##-DR-S-####` and use the arrows to reorder export columns.
5. Select **Extract drawing data**. The app matches templates using sheet size, matching text and native text in the capture boxes. It flags uncertain sheets for manual assignment. It reads embedded text, positioned AutoCAD SHX comments and OCR crops. OCR flags stay visible until reviewed. A unique OCR suggestion can be applied from a field's review panel.
6. Use **Needs review** in the register, then **Open sheet review** to inspect the capture area, edit fields, confirm the sheet or jump to the next flagged sheet. To override a template, choose one in sheet review and select **Re-extract this sheet**. Re-extraction retains manual field edits and clears the sheet confirmation so the new evidence can be checked.
7. Use **Compare previous issue** to load a CSV or XLSX register. A drawing number column is required, and title, revision and suitability are used when present. The app shows new, revised and changed drawings, and lists previous drawing numbers absent from the current register. Resolve unidentified current sheets before using the absence list for issue.
8. **Export Excel** writes the register and an exceptions sheet, including previous issue values, original extracted values, sources and review outcomes. The workbook carries its column mapping for the next comparison. **Export CSV** writes the full register.
9. **Save session** writes the layouts, project rules, drawing references, extracted values and review decisions to JSON. **Open session** restores the register. Add the original PDFs again to reconnect the evidence using the file content. The session does not contain the PDFs.

Password-protected PDFs require an unlocked copy. Scans and layouts with ambiguous matches can require manual template selection or field correction.

## Open-source references

The drawing register and template workflow were implemented for this project. [Solvey Image to Text](https://github.com/SolveyOfficial/image-to-text) and [pdfextract](https://github.com/tobilg/pdfextract) informed the browser PDF and OCR approach. [PDF Text Extraction Tool](https://github.com/qsmaincontractor-tech/pdf-indetification) was a reference for capture boxes and batch review.

The app uses [PDF.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js) [ExcelJS](https://github.com/exceljs/exceljs) and the [English OCR model](https://github.com/naptha/tessdata). The build includes third-party notices in `dist/engines/notices/`, plus the notices shipped with PDF.js assets.

## Issue readiness and batch review

- In **Add PDFs**, paste your expected PDF filenames, one per line, and select **Apply expected list**. The register shows missing files, disconnected PDFs, sheets awaiting extraction, unresolved templates, blocking checks and review progress. Without an expected list, the checker can assess the loaded sheets and cannot verify pack completeness.
- In the register, tick individual sheets or use **Select visible**. Choose a template to assign and re-extract the selection, or select **Confirm clean** to confirm the selected, connected sheets that have no checks. A manual confirmation acknowledges OCR evidence and leaves blocking checks visible until resolved.
- **Fit sheet** and **Fit title block** set the preview scale. Select a flagged field to zoom to its evidence. Use **Pan** to drag the drawing in the template editor. Dragging also pans the drawing in review.
- Select **Compare previous PDFs** in the register to extract the earlier pack with your templates. Match by drawing number and select **Compare title blocks** on a matched sheet. Unidentified or duplicate prior drawing numbers may make the comparison incomplete. After restoring a saved session, use **Compare previous PDFs** again to reconnect the original prior pack for the visual comparison.

## Profiles and checkpoints

Name and export a **Project profile** from the template step to share its templates, project rules and Excel headings. Importing a profile applies those settings to the workspace. Profile exports contain no drawing files or review results.

The app saves a local browser checkpoint after changes and periodically during extraction. On reopening the same HTML at the same path in the same browser profile, select **Resume last review** and reconnect the original PDFs. Keep using **Save session** if you need to move the review to another PC or browser. Checkpoints and session files contain drawing references and extracted values. PDFs remain in their original files.

## Download a GitHub Actions build

Open [Actions → Build standalone HTML](https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml) and choose the latest successful run on `main`. Download the **HDR_Doc_Control_Checker** artifact, unzip it and open `HDR_Doc_Control_Checker.html` in Edge. Select **Run workflow** to queue a fresh build. The app header shows the build date and commit.

## Title block, capture fields and key plans

Select **Set title block area** and drag around the whole title block. This optional boundary tells **Fit title block** and the previous-issue comparison which area to show. Individual field boxes still control extraction. Scroll over the PDF to zoom around the pointer. Hold the middle mouse button and drag to pan, including while editing a template.

Use **Add field** or the **Edit** and **Remove** actions to define the capture fields for a layout. The field swatch matches its outline on the PDF. Custom fields can be required for that layout and appear in the sheet review, CSV and Excel. The project rules still control whether standard fields such as Drawing number are required. Older templates can be imported.

1. In **Key plan types**, add a named type for each expected highlighted area, such as East wing or West wing.
2. With a representative PDF open, draw the key plan box and select **Capture reference**. Repeat for each type, then save the template. A template can store a different crop position and reference for each type.
3. In **Sheet review**, select the expected type. **Review crop against reference** shows the current PDF crop next to the saved image. Record the outcome and save the key plan review. The reviewer selects the type and verifies the hatch visually.
4. A missing key plan or hatch mismatch remains a blocking check. If a sheet does not require a key plan, record **Not applicable** and enter a reason. Re-extracting a sheet clears its key plan review.
