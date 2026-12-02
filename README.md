# DumbleDoc

A browser app for building a drawing register from Revit and AutoCAD PDFs. Processing runs in the browser. The standalone file includes PDF.js, the OCR worker and the English OCR model.

## Build the standalone HTML in Visual Studio

1. On the build PC, use Visual Studio 2022 or later with the **Node.js development** workload and Node.js 22.13 or later on PATH.
2. Open `Doc_Control_Checker.sln`, select **Release**, then choose **Build > Build Solution**. The first build restores the locked npm dependencies.
3. Open **`DumbleDoc.html`** from your Windows Desktop. Release builds update that copy and also save the HTML to `release/DumbleDoc.html` in the repo.

If the build says npm is unavailable, run `node --version` and `npm --version` in a new Command Prompt. On the build PC, install an approved Node.js 22.13 or later with npm if either command is missing, then close and reopen Visual Studio. If Node.js is installed in a custom folder, add it to PATH before restarting Visual Studio.

Open the HTML in Microsoft Edge. The PDF engine, OCR worker and English OCR model are embedded in the file, so users can open it and process drawings offline from the first launch. Drawings stay in the browser. Use **Edit** next to a mapped field to choose Auto, PDF text only or OCR only. Printed sheet size has its own reading-mode setting. Use **Save template as…** to keep a portable backup of a title-block template. Edge may treat the template saved in browser storage as specific to the file's location.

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

Hover over workflow controls or focus them with the keyboard for help. Select the question marks beside the filename settings for details. The four workflow steps separate profile setup, verification, pack intake and review.

1. Open **1. Profile set up**. Choose a saved profile or select **New profile…** in the dropdown. Enter a name and choose the save location before configuring a new profile. Select **Choose setup PDF** to map the title block and fields on a representative drawing. Use **A1 example** or **A0 example** as a starting point, or open an existing layout. The examples start with landscape paper dimensions and empty capture areas. Use **Use preview sheet size** for a different orientation or size and rename the layout before saving if needed. A profile can hold several templates, project checks and export headings.
2. On **2. Drawing checks & verification**, use **Matching text** to add multiple phrases that identify a template. Each phrase can look at the whole page, the mapped title block or a region you draw. Required phrases must match for automatic selection when the page has readable text. Optional phrases help rank candidates. A scanned page may need manual template selection.
3. In **Drawing checks & verification**, mark required fields and add specific checks for standard or custom fields. Use **Advanced options** for drawing number masks, revision and suitability codes, and filename masks. In a mask, use `#` for a digit, `@` for a letter, `?` for either and an optional final `*` for the rest. For example, `RX-HDR-@@-##-DR-S-####_P##` checks the entire filename without `.pdf`. The separate title-block cross-check applies to single-sheet files. Edit and reorder drawing field export columns for Excel and CSV. Keep the drawing number column if the exported register will be used for comparison. Use **Apply project rules** to update the current register or **Save profile** to include these rules in the JSON file.
4. Open **3. Pick PDFs** to add files or a folder, including its subfolders. Filename rule results appear alongside the files. Select **Extract drawing data**. A multi-page PDF produces one register row per page. DumbleDoc reads embedded text and positioned AutoCAD SHX comments and uses OCR for mapped areas when needed.
5. In **4. Review register**, click an extracted value to inspect its source region. Click a specific reason in **Checks** to review that evidence. **Quick review** visits each open check in order and moves to the next check when you record a decision. Approving a blocking exception requires a reason. Rejected checks remain open. Use **Open sheet review** to correct fields, assign a template and confirm the sheet. Re-extraction keeps manual field edits and resets the review decisions for that sheet.
6. Set up a reference workbook under **Drawing checks & verification → Compare against register**. Choose a worksheet, header row and first data row. Leave the last row blank to read to the end or enter a row number to exclude footers. Map the drawing number and optionally the title, revision and suitability. Check the preview, select **Use mapped register**, then **Save profile**. On later runs, choose the current workbook to reuse the mapping. If the workbook structure changes, review its headings and remap before comparing. From the review register, **Compare previous issue** reuses saved mappings or tries the standard headings when no mapping is saved. The register shows new, revised and changed drawings, plus previous drawings absent from the current register. Resolve unidentified current drawings before relying on the absence list.
7. Use **Export Excel** or **Export CSV** for results and **Save session** to keep a portable record of the review. To resume on another computer, open the session and add the original PDFs to reconnect the evidence.

**Map printed sheet size** captures the size written in the title block. Use **Expected printed sheet size** when the layout’s size is known, or let DumbleDoc infer it from the saved dimensions. The register and exports report the printed and measured PDF sizes. The layout matcher uses those readings alongside the other layout evidence. A unique layout can still be tried provisionally when its dimensions differ. Use **Test setup drawing** to check the capture zones before processing a pack. Select **Re-extract loaded sheets** to apply updated layouts to the current register and reset review decisions. Manual field overrides are retained.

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

Create a profile from the dropdown to save its initial JSON file to a local or shared folder. **Save profile** updates the same file when the browser retains write access. Otherwise, choose the file again or save the downloaded JSON in the same folder. The profile includes templates, project rules, export headings and reference-register mapping settings. The mapped register data stays with the review session. **Save template as…** creates a JSON file for a single layout. Save to a folder your colleagues can access. They can use **Import profile** or **Import template** to load it. DumbleDoc also remembers saved profiles in the current browser when storage is available. A named profile can be saved before any layouts have been mapped. These files contain the capture settings and key-plan reference crops. The setup PDF stays outside the issue pack and must be selected again when you reopen the app.

When the browser offers a save dialog, choose the file name and folder there. If DumbleDoc starts a download instead, use your browser's download prompt to choose its destination. In Edge, open `edge://settings/downloads` and enable **Ask me what to do with each download** if you want that prompt.

The app saves a local browser checkpoint after changes and periodically during extraction. On reopening the same HTML at the same path in the same browser profile, select **Resume last review** and reconnect the original PDFs. Keep using **Save session** if you need to move the review to another PC or browser. Checkpoints and session files contain drawing references and extracted values. PDFs remain in their original files.

## Download a GitHub Actions build

Open [Actions → Build standalone HTML](https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml) and choose the latest successful run on `main`. Download the **DumbleDoc** artifact, unzip it and open `DumbleDoc.html` in Edge. Select **Run workflow** to queue a fresh build. The app header shows the build date and commit.

## Title block, capture fields and key plans

Select **Set title block area** and drag around the whole title block. This optional boundary tells **Fit title block** and the previous-issue comparison which area to show. Individual field boxes still control extraction. Scroll over the PDF to zoom around the pointer. Hold the middle mouse button and drag to pan, including while editing a template.

Use **Add field** or the **Edit** and **Remove** actions to define the capture fields for a layout. The field swatch matches its outline on the PDF. Custom fields can be required for that layout and appear in the sheet review, CSV and Excel. The project rules still control whether standard fields such as Drawing number are required. Older templates can be imported.

1. In **Key plan types**, open the sheet with the unhatched outline, choose **Set empty outline area** and draw around it. Select **Capture empty outline**.
2. Add a named type for each expected hatch, including combinations such as East + West. Open a representative drawing for each type and use **Capture reference**. Keep the crop framing and orientation consistent across the empty and hatched examples. Save the template and then the profile.
3. Extraction compares the drawing crop with the saved references and suggests a type when the outline and hatch are sufficiently similar. Use **Compare key plan** in Quick review to see the drawing crop alongside its reference, then confirm the result. For an unclear match, choose and compare the expected type in **Sheet review**.
4. Record a mismatch or missing key plan if the drawing needs correction. If a sheet does not require a key plan, record **Not applicable** and enter a reason.
