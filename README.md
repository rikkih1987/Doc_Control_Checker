# DC Wizard

**The Magic Behind Document Control**

A browser app for building a drawing register from Revit and AutoCAD PDFs. Processing runs in the browser. The standalone file includes PDF.js, the OCR worker and the English OCR model.

## Build the standalone HTML in Visual Studio

1. On the build PC, use Visual Studio 2022 or later with the **Node.js development** workload and Node.js 22.13 or later on PATH.
2. Open `Doc_Control_Checker.sln`, select **Release**, then choose **Build > Build Solution**. The first build restores the locked npm dependencies.
3. Open **`DC_Wizard.html`** from your Windows Desktop. Release builds update that copy and also save the HTML to `release/DC_Wizard.html` in the repo.

If the build says npm is unavailable, run `node --version` and `npm --version` in a new Command Prompt. On the build PC, install an approved Node.js 22.13 or later with npm if either command is missing, then close and reopen Visual Studio. If Node.js is installed in a custom folder, add it to PATH before restarting Visual Studio.

Open the HTML in Microsoft Edge. The PDF engine, OCR worker and English OCR model are embedded in the file, so users can open it and process drawings offline from the first launch. Drawings stay in the browser. Use **Edit** next to a mapped field to choose Auto, PDF text only or OCR only. Printed sheet size appears in **Mapped fields & OCR** and uses the same editing control. Use **Save template as…** to keep a portable backup of a title-block template. Edge may treat the template saved in browser storage as specific to the file's location.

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

Hover over workflow controls or focus them with the keyboard for help. Select the question marks beside the filename settings for details. The five workflow steps separate profile setup, verification, pack intake, review and reference comparison.

1. Open **1. Profile set up**. Choose a saved profile or select **New profile…** in the dropdown. Enter a name and choose the save location before configuring a new profile. Select **Choose setup PDF** to map the title block and fields on a representative drawing. Use **A1 example** or **A0 example** as a starting point, or open an existing layout. The examples start with landscape paper dimensions and empty capture areas. Use **Use preview sheet size** for a different orientation or size and rename the layout before saving if needed. A profile can hold several templates, project checks and export headings.
2. On **2. Drawing checks & verification**, use **Matching text** to add multiple phrases that identify a template. Each phrase can look at the whole page, the mapped title block or a region you draw. Set each phrase to **Identify template**, **Verify on sheet**, or both. Template phrases guide automatic layout selection. Verification phrases show their outcomes in the register, and missing required phrases go to review. Mapped verification crops can use OCR when no embedded text is available.
3. In **Drawing checks & verification → Add check**, select a captured field, PDF filename or measured PDF size, then choose a rule. New profiles start with an empty list. Pick **Has a value**, **Equals an allowed value**, **Matches a format mask** or **Matches a segmented format**. Related checks are offered on the applicable fields. Use **Test check** with a sample value or **Test on extracted drawings** before applying the changes. Filename format checks ignore the PDF extension. Measured PDF size uses standard paper codes such as A1 and A0 where recognised. Use **Apply project rules** to update the register and **Save profile** to keep the rules. Export columns are configured independently.
4. Open **3. Pick PDFs** to add files or a folder, including its subfolders. Filename rule results appear alongside the files. Select **Extract drawing data**. A multi-page PDF produces one register row per page. DC Wizard reads embedded text and positioned AutoCAD SHX comments and uses OCR for mapped areas when needed.
5. In **4. Review register**, click an extracted value to inspect its source region. Click a specific reason in **Checks** to review that evidence. **Quick review** visits each open check in order and moves to the next check when you record a decision. Approving a blocking exception requires a reason. Rejected checks remain open. Use **Open sheet review** to correct fields, assign a template and confirm the sheet. Re-extraction keeps manual field edits and resets the review decisions for that sheet.
6. Set up a reference workbook under **Drawing checks & verification → Compare against register**. Choose a worksheet, header row and first data row. Leave the last row blank to read to the end or enter a row number to exclude footers. Map the drawing number and optionally the title, revision and suitability. Check the preview and continue. Step 5 automatically uses the workbook and mapping from Step 2. Select **Save profile** to keep the mapping. On later runs, choose the current workbook to reuse the mapping. If the workbook structure changes, review its headings and remap before comparing. Open **5. Compare against register** to see all expected and extracted values side by side. You can also choose or replace a workbook directly in Step 5. Export the comparison to CSV for follow-up. The comparison pairs PDFs and reference rows by drawing number and checks every mapped column. Search by drawing number, title or filename. Filter the results by complete matches, partial matches, PDF only, reference only or needs review. Expand the mapped fields to see the PDF and reference values, including blanks. A partial match pairs the drawing numbers but has at least one mapped field that differs or is blank. Drawing numbers are normalised for dash variants and spaces around separators. Similar reference numbers are shown as suggestions for unmatched PDFs. Duplicate reference drawing numbers appear under **Needs review** with the original row numbers. All reference rows for that drawing number are skipped and the other comparisons continue. Duplicate and unread PDF drawing numbers also appear under **Needs review**. It marks an unmatched expected drawing as provisional if the pack still has unread drawing numbers or pending pages.
7. Use **Export Excel** or **Export CSV** for results and **Save session** to keep a portable record of the review. To resume on another computer, open the session and add the original PDFs to reconnect the evidence.

**Map printed sheet size** captures the size written in the title block. Use **Expected printed sheet size** when the layout’s size is known, or let DC Wizard infer it from the saved dimensions. The register and exports report the printed and measured PDF sizes. The layout matcher uses those readings alongside the other layout evidence. A unique layout can still be tried provisionally when its dimensions differ. Use **Test setup drawing** to check the capture zones before processing a pack. Select **Re-extract loaded sheets** to apply updated layouts to the current register and reset review decisions. Manual field overrides are retained.

Password-protected PDFs require an unlocked copy. Scans and layouts with ambiguous matches can require manual template selection or field correction.

## Open-source references

The drawing register and template workflow were implemented for this project. [Solvey Image to Text](https://github.com/SolveyOfficial/image-to-text) and [pdfextract](https://github.com/tobilg/pdfextract) informed the browser PDF and OCR approach. [PDF Text Extraction Tool](https://github.com/qsmaincontractor-tech/pdf-indetification) was a reference for capture boxes and batch review.

The app uses [PDF.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js) [ExcelJS](https://github.com/exceljs/exceljs) and the [English OCR model](https://github.com/naptha/tessdata). The build includes third-party notices in `dist/engines/notices/`, plus the notices shipped with PDF.js assets. In the standalone app, open **Help → About DC Wizard → Third-party licences** to read them offline.

## Issue readiness and batch review

- In **Add PDFs**, paste your expected PDF filenames, one per line, and select **Apply expected list**. The register shows missing files, disconnected PDFs, sheets awaiting extraction, unresolved templates, blocking checks and review progress. Without an expected list, the checker can assess the loaded sheets and cannot verify pack completeness.
- In the register, tick individual sheets or use **Select visible**. Choose a template to assign and re-extract the selection, or select **Confirm clean** to confirm the selected, connected sheets that have no checks. A manual confirmation acknowledges OCR evidence and leaves blocking checks visible until resolved.
- **Fit sheet** and **Fit title block** set the preview scale. Select a flagged field to zoom to its evidence. Use **Pan** to drag the drawing in the template editor. Dragging also pans the drawing in review.
- Select **Compare previous PDFs** in the register to extract the earlier pack with your templates. Match by drawing number and select **Compare title blocks** on a matched sheet. Unidentified or duplicate prior drawing numbers may make the comparison incomplete. After restoring a saved session, use **Compare previous PDFs** again to reconnect the original prior pack for the visual comparison.

## Profiles and checkpoints

Create a profile from the dropdown to save its initial JSON file to a local or shared folder. **Save profile** updates the same file when the browser retains write access. Otherwise, choose the file again or save the downloaded JSON in the same folder. The profile includes templates, project rules, export headings and reference-register mapping settings. The mapped register data stays with the review session. **Save template as…** creates a JSON file for a single layout. Save to a folder your colleagues can access. They can use **Import profile** or **Import template** to load it. DC Wizard also remembers saved profiles in the current browser when storage is available. A named profile can be saved before any layouts have been mapped. These files contain the capture settings and key-plan reference crops. The setup PDF stays outside the issue pack. Choose it in Step 1, then save the profile to attach the PDF and its current page to the profile JSON. The attachment opens when the profile is selected or imported. Use **Remove setup PDF** and save again to detach it.

When the browser offers a save dialog, choose the file name and folder there. If DC Wizard starts a download instead, use your browser's download prompt to choose its destination. In Edge, open `edge://settings/downloads` and enable **Ask me what to do with each download** if you want that prompt.

The app saves a local browser checkpoint after changes and periodically during extraction. On reopening the same HTML at the same path in the same browser profile, select **Resume last review** and reconnect the original PDFs. Keep using **Save session** if you need to move the review to another PC or browser. Checkpoints and session files contain drawing references and extracted values. PDFs remain in their original files.

## Download a GitHub Actions build

Open [Actions → Build standalone HTML](https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml) and choose the latest successful run on `main`. Download the **DC Wizard** artifact, unzip it and open `DC_Wizard.html` in Edge. Select **Run workflow** to queue a fresh build. The app header shows the build version. Hover over it to see the build date and commit.

## Title block, capture fields and symbol checks

Choose an existing layout, **New template…** or an A0/A1 example from the title block template dropdown. Select **Set title block area** to map the full title block, then map individual fields. New sheets open fitted to the viewer. Select an evidence field or use the zoom controls to inspect details. The capture magnifier sits below and to the left of the cursor when space permits. Use field editing to choose a reading mode. The verification step lists custom fields from your profile for automated required, allowed-value and format checks.

In **Key plan & north arrow**, map each expected symbol and capture one example from a representative drawing. DC Wizard checks those mapped areas during extraction. A blank crop is flagged as missing. A crop that resembles the example is marked detected. A doubtful match enters review. The percentage shows visual similarity to the captured example. Older key-plan layouts are migrated to a presence area and example when available. Re-extract saved sheets to run the new checks.

Add a Printed sheet size check to compare it with the measured PDF page size. The register and exports show the reading source for each extracted field and the OCR engine score when available. On uncertain crops DC Wizard tries alternative segmentation and contrast settings. When it uses several passes, the app reports how many agreed separately from the engine score. Filename checks ignore the PDF extension in both file names and configured masks. The standard drawing-number cross-check accepts descriptive text after a matching number and still checks recognised revision suffixes.

**Group by check** lists outstanding instances of each rule. Quick review shows the reason, source, value and available confidence, and opens the relevant area on the sheet. Use **Ignore all similar** with a reason to ignore the outstanding instances in that group for this register. The decision is saved for each instance and included in the exports.


### Segmented drawing numbers

In **Drawing checks & verification**, choose **Add check → Drawing number → Matches a segmented format**, then **Add segment** to configure each part in order. Enter the separator before each part after the first. Use allowed codes, a letter and digit mask, or a fixed digit count and an inclusive number range. Add conditional rules to override the default based on the value of an earlier segment. Use **Test check** before applying the project rules and saving the profile.

For example, set Discipline to allowed codes `A, S, M, E, FP`. Set Sequence to separator `-` and default mask `####`. Add a range of 1000 to 2000 for Discipline `A` and a range of 2000 to 3000 for `S`, both with four digits. The other disciplines use the default mask until you give them their own rules. Both ranges include their endpoints.


### Comparison readiness and issue-pack scope

Each workflow step shows its current status. In Step 2, check the reference mapping preview for expected drawings, duplicate numbers, blank numbers and excluded rows. To check a single issue pack, choose a **Scope column** and enter the allowed values, separated by commas. For example, use the register’s Discipline column and enter Structural. The scope is saved with the reference mapping. PDFs whose drawing numbers occur only outside the scope appear under **Outside scope**.

Map standard or custom extraction fields by name. The field’s comparison mode can require exact text, ignore case and extra spacing, or ignore all whitespace and case. The drawing number always uses the normalised identifier for pairing.

In Step 5, open the details for an unmatched drawing to see the exact PDF number and similar reference numbers with their row numbers and differences. Suggested numbers require verification. **Next difference** cycles through fields on partially matched drawings and opens the PDF evidence when connected. **Export comparison Excel** produces a drawing summary, field exceptions and similar-reference suggestions.


### Manage profiles and load a linked register

Use **Edit profile name** to change the name shown in DC Wizard. Change the profile's templates, fields or rules in Steps 1 and 2 and save to keep them. **Remove profile** removes the saved browser entry after confirmation, and clears the active profile and review. You can still import a previously exported JSON file.

Use **Use register link or path** in Step 2 or Step 5. Paste a direct HTTPS workbook or CSV link and select **Load link**. The server must allow cross-origin downloads. For SharePoint, OneDrive or other sign-in links, use **Open in browser**, sign in, download the workbook and use **Choose file**. For a shared network path or a synced cloud folder, use **Choose file** and paste the path into the Windows picker. The link is used on demand.


### Large drawing packs and presence checks

Pick a folder to see activity while DC Wizard lists its PDFs. The progress indicator switches to a count once loading starts. PDF loading has a 60-second limit per file and extraction has a separate 60-second limit per page. The batch continues after a failure. Expand **Skipped drawings** to see the filenames, page numbers and reasons. Extraction failures also appear in **Needs review**. Select the PDF again to retry loading, or re-extract a skipped sheet to retry extraction.

In **Step 1**, map the key-plan or north-arrow area and capture a representative image. In **Step 2 → Add check**, choose **Key plan** or **North arrow** and select **Exists**. A detected feature passes. An empty crop is flagged as missing and an uncertain image match is flagged for review.

Unresolved load, folder-scan and extraction failures block issue readiness. Unmatched reference drawings stay **Not yet verified** until pack processing is complete. A failed sheet cannot match the reference even if a manually entered drawing number is retained. To clear a load failure, retry through the original picker (pick the original folder again for a relative-path entry). If a skipped file or folder is outside this pack, explicitly exclude it with a reason under **Skipped drawings**. An exclusion does not satisfy an expected PDF filename or count as a drawing match. Both CSV and Excel exports record processing gaps and exclusions; look for **Pack processing** in Excel. Drawing-number uniqueness and reference comparison use the same normalisation.

Run the issue-pack regression tests with `npm test`.

### Review large packs

**Review → Issues** opens on **Needs attention**. Search drawing numbers, titles, filenames and issue text, then combine severity, revision and template filters. Discipline is available when it is mapped as a field. Select an issue to see its expected and observed values alongside the PDF crop. The **Drawings** view shows the full register; it supports sorting, grouping, column visibility and exporting the filtered results. Both lists show 50 rows per page. Filter and column preferences are remembered in this browser.

Use **Quick review** from a filtered group to check issues one at a time. Correcting an extracted value recalculates the drawing checks. Approving an exception records a decision without changing the extracted data. To batch equivalent issues, select the current page or all matching issues, review the exact selection and enter a reason. Skipped files and failed extractions cannot be batch-approved; retry them or record a file exclusion where appropriate.

### Build and test drawing checks

In **Drawing checks & verification**, the compact list shows the field, a rule summary and the last test status from this editing session. Use **Add check**, **Edit** or **Duplicate** to open the editor. New checks are always created manually. The wide dialog shows the rule beside its tests; the segmented-number editor shows a live format preview.

For a drawing number such as `S-2000-A100.5.0`, give the segments their own separator: `-`, `-`, `.`, then `.`. On the number segment, add conditional rules based on the earlier discipline segment: for example, `S` allows 1000–2000 inclusive and `A` allows 1000–1999 inclusive. The default rule covers other allowed discipline codes. Set **Allowed suffixes** on any segment, for example `A, B`. This accepts both `S-2000-A100.5.0` and `S-2000A-A100.5.0`; the range checks the base `2000`. An out-of-range base still fails with an allowed suffix, and only the suffixes you list are permitted. Later conditional rules compare the earlier base code without its optional suffix.

Use **Run sample test** for a typed example. **Test on extracted drawings** does not change results or decisions. It separates passed, failed and not-evaluated sheets, and lists drawing numbers, PDF pages and reasons for the last two. Re-run the test when the source drawings change. Presence checks show whether you still need to map the region and capture a reference in Step 1. **Save check** changes only the draft. Select **Apply project rules** in Step 2 to use those changes, then **Save profile** to make them reusable.

### Drawing packages

In Step 2, use **Drawing packages** to name groups such as Zone A, Tender or Phase 2 and provide the phrases to find. Match **any** phrase or **all** phrases in the whole sheet or in the mapped title-block area. **Auto** reads embedded PDF/SHX text and falls back to OCR when the selected area has no readable text; choose **OCR** if the label is baked into an image alongside readable vector text. Unpackaged and multi-package drawings are supported. A missing package phrase does not create an issue or affect pass/fail. Package names appear in Review search, filters, groups and exports.

After changing package rules, **Apply project rules** and **Refresh package groups** to rescan connected PDFs without resetting review decisions. Existing layout-identification phrases still identify legacy templates. Legacy verification phrases no longer raise drawing issues; recreate them as package rules when grouping is wanted.

### Solo or shared review pilot

Solo review is unchanged by default. To pilot the optional shared mode:

1. Add an optional lead name and reviewer list in **Profile set up → Review team**. Extract the pack and apply its rules before sharing.
2. Open **Review → Share this review** and publish to a dedicated, empty folder on an approved shared drive. The versioned JSON baseline is read-only in DC Wizard. Keep source PDFs accessible to all reviewers.
3. The lead assigns drawings. Colleagues choose **Open shared review**, select that folder, pick their names and reconnect the original PDFs. If another workspace is open, choose **Save and switch**, **Switch without saving** or **Cancel**. The session backup keeps extracted data, local setup and applied decisions. Keep the original pack PDFs to reconnect them. Names and lead roles are self-declared, not authenticated or a substitute for file permissions or formal sign-off.
4. Decisions and assignments are saved as separate immutable records. DC Wizard checks for changes while open and offers **Refresh now**. It does not overwrite one common session file. Briefly incomplete writes retry automatically. A reassignment preserves previous work the lead could see, but a concurrent unseen change from the outgoing reviewer is held. In **Sync conflicts**, the lead checks the evidence and can re-record the decision or dismiss the held action with a reason. The original action and the dismissal remain in the log.
5. Shared working exports are marked **Draft**. The named lead can use **Verify & export final register** after the expected PDF list, PDF connections, drawing checks, review confirmations and conflicts are clear. The app rereads the shared folder before exporting. The workbook records the verification time and does not include changes after that time. A register comparison or this workbook does not replace your organisation’s formal issue authorisation.
6. If source PDFs or rules change, leave the old review intact and publish an updated pack to a separate folder. Do not copy old decision files into the new folder. Use **Leave shared review** to continue working on the current view as an independent local copy.

The pilot requires a supported desktop browser and permissions for the exact network folder. Have everyone use the same updated build. Validate on separate HDR computers with the actual Windows shared folder before rolling it out. Windows sign-in, an authenticated approval trail and a service-hosted database are not part of this pilot.
