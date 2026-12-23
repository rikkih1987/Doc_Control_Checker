# DC Wizard

**The Magic Behind Document Control**

A browser app for building a drawing register from Revit and AutoCAD PDFs. Processing runs in the browser. The standalone file includes PDF.js, the OCR worker and the English OCR model.

## Build the standalone HTML in Visual Studio

1. On the build PC, use Visual Studio 2022 or later with the **Node.js development** workload and Node.js 22.13 or later on PATH.
2. Open `Doc_Control_Checker.sln`, select **Release**, then choose **Build > Build Solution**. The first build restores the locked npm dependencies.
3. Open **`DC_Wizard.html`** from your Windows Desktop. Release builds update that copy and also save the HTML to `release/DC_Wizard.html` in the repo.

If the build says npm is unavailable, run `node --version` and `npm --version` in a new Command Prompt. On the build PC, install an approved Node.js 22.13 or later with npm if either command is missing, then close and reopen Visual Studio. If Node.js is installed in a custom folder, add it to PATH before restarting Visual Studio.

Open the HTML in Microsoft Edge. The PDF engine, OCR worker and English OCR model are embedded in the file, so users can open it and process drawings offline from the first launch. Drawings stay in the browser. Use **Edit** next to a mapped field to choose Auto, PDF text only or OCR only. Printed sheet size appears in **Mapped fields & OCR** and uses the same editing control. Use **Save layout as…** to keep a portable backup of a title block layout. Edge may treat the layout saved in browser storage as specific to the file's location.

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

## Review a drawing set

A **standards profile** is a reusable, versioned collection of drawing checks, declared field names and export defaults (with an optional default Compare policy). A **project** contains the selected standards version, effective project rules, title-block layouts, package rules, register mapping and team. A **submission / drawing set** is the collection of PDFs and review decisions for this issue. **Drawing packages** group drawings within that set. **Shared review** lets named reviewers work on the same set and optionally filter to **My assigned drawings**. An optional **review backup** is a local recovery copy, not the live shared review. A backup is never required for completing or continuing a shared submission.

1. **Project setup.** Start at **Welcome to DC Wizard**. In **Projects**, open a shared project or saved project file, open a recent project, or create a project. Use **Standards profiles → Manage profiles** to manage reusable checks. Project setup and the manager identify the active project-only rules or pinned standards version separately from the profile you browse. Use **Apply [profile/version] to [project]** to change the project; selecting a library entry does not apply it. **Continue a review → More review options** gives access to shared reviews and review backups. Name it, choose a standards profile or project-only rules, then choose a save location. Use **Choose setup PDF** to map fields on a representative drawing. Start with an existing title block layout or an **A1 example** or **A0 example**. Use **Use preview sheet size** if the drawing differs in orientation or size.
2. **Drawing checks.** Select **Add check** to choose an extracted field, filename or measured PDF size and configure a rule. New projects inherit the selected standards checks or start without checks. For a number or title, **Build from examples** drafts a rule from up to 50 distinct examples per check (one per line). In **Add drawing check**, open **Help: masks and drawing codes** for the symbols, worked examples, and when to use a range or allowed list instead. Try **Run sample test**, **Test setup PDF** (when a setup PDF is loaded) or **Test on extracted drawings**, then **Save check** and **Apply project rules**. Set up **Drawing packages** here to group drawings by text. If using a reference workbook, open **Reference register**, set its worksheet, header and data rows, and map the drawing number and other columns. Expand **Saved mapping** to inspect all applied settings without reopening the workbook. **Save project** keeps the reusable settings.

   For revisions, choose **Revision → Revision format**. Use one format for the profile or map a milestone/status field and enter the exact printed values that select each format. Pre-Final IFC allows `0.1`, `0.2`, `0.10`; Final IFC onwards allows `1`, `2`, `10`; Redline allows `RL`, `RL1`, `RL10`. Leading zeros in the sequence are not allowed. Add **Warn if a revision was skipped** separately. It uses the previous drawing set or the preceding row of mapped revision history when the latest row agrees with the title block. A gap such as `0.1` to `0.3` warns without blocking. Without a reliable previous revision in the same format, it reports not checked and does not block completion.
3. **Add PDFs.** Open **Manage drawings** to add individual files or a folder with its subfolders. Reopen it to append more PDFs, search by filename or drawing number, filter by status or package, or remove selected PDFs from the set without deleting the originals. If you have a list of required PDFs, add it under **Expected drawings**. Keep **Start review while PDFs load** selected (the default) to open each PDF and extract its native text in the same batch. Untick to connect only; then select **Extract drawing data**. **Drawing progress** separates loading, extraction, checks and submission; **View drawing progress** shows per-sheet status and skip reasons. A checked sheet can still have QA findings. The complete native PDF/SHX text pass, including native package discovery, runs before any queued OCR or graphical presence checks (key plan/north arrow). Text results are available for review as they arrive, provided the layout is reliably identified. If layout selection needs OCR, that sheet waits rather than guessing. **Prioritise OCR** orders slow work, but never interrupts the text phase; required fields/graphics run before optional package OCR. **Add PDFs → Extraction performance** lets users choose 2, 4, or 6 (default) concurrent text workers; 1, 2, or 3 (default) independent PDF parser workers; 1 (default) or 2 OCR workers; and a verified session-memory PDF cache (off, 256 MB default, or 512 MB). More workers can increase CPU and memory use. **OCR and graphical renders** defaults to reusing nearby mapped crops at their normal pixel resolution within one sheet. A bounded temporary region is discarded after that sheet; if it cannot be rendered, ordinary independent crop rendering is used. Choose **Render each crop separately (compatibility)** to compare performance or investigate a reading. This setting does not change OCR recognition modes, graphical matching thresholds, or the text-first order. Timing downloads include PDF region renders, image preparation, crop reuse and graphical matching as separate stages; totals may overlap. The in-memory cache does not persist PDF files to disk. Optional local disk staging copies only verified, connected source PDFs into a user-selected private local scratch folder (up to 4 GB), never into shared review records. Use **Clear and stop staging** when finished; remove the named scratch folder manually after an unexpected close. Staged files are rehashed before extraction; if corrupted or missing, the original is read. Both caches fall back to the usual source reads when full or unavailable. Staging is off by default and does not carry over when opening a different project or review. The report includes text-pass elapsed time and cache hits; compare identical drawings with the same settings. Time-to-first-review can include a partially checked sheet. For waiting text fields, open **Waiting for OCR** in the Drawings grid or choose **Verify manually** in drawing details or Quick review. Read the crop, enter the printed value and your name, and choose **Verify value**. This clears the OCR wait for that field, not its QA result. The review backup and HTML QA report retain the verifier and time. Published shared reviews do not rerun extraction. Compare timings and accuracy on the same PDF set. A multi-page PDF produces one register row per page. DC Wizard reads embedded PDF text and AutoCAD SHX comments and uses OCR in mapped areas when needed.
4. **Review.** Use **Issues** to inspect flagged evidence, or **Quick review** to go through it in order. **Approve exception** accepts an individual issue; a blocking exception requires a reason. Use **Mark drawing reviewed** in the sheet review to record completion for the drawing. Open issues stay visible until resolved. **Drawing set readiness** tracks the expected PDFs, extraction and review progress. Re-extraction preserves manual field edits but resets review decisions for the sheets reprocessed.
5. **Compare.** The reference register from Step 2 is used automatically, or you can choose or replace it here. Search by drawing number, title or filename. Filter complete and partial matches, PDF-only and reference-only records, or drawings that need review. Expand a drawing to compare mapped values side by side. A register match does not establish drawing set readiness. Unmatched expected drawings are provisional if PDFs remain unread or pages are pending.

Use **Export draft QA report** to share results and evidence. **Export data CSV** is optional for data import. To move a local review, open **Recovery options** in the toolbar and choose **Save review backup**. On the other computer, open the backup from Recovery options or the welcome screen, then reconnect the original PDFs. This is optional and not a submission step.

**Map printed sheet size** captures the size written in the title block. Use **Expected printed sheet size** when the layout’s size is known, or let DC Wizard infer it from the saved dimensions. The register and exports report the printed and measured PDF sizes. The layout matcher uses those readings alongside the other layout evidence. A unique layout can still be tried provisionally when its dimensions differ. Use **Mapped fields & OCR → Add field** to create additional fields. Use **Test setup drawing** to check the capture zones before processing a drawing set. Select **Re-extract loaded sheets** to apply updated layouts and reset their review decisions; manual field overrides are retained. Open Review while re-extraction runs. Only refreshed rows are reviewable; old results are hidden until replaced. Finished rows can be reviewed as they arrive, and interrupted old rows are marked for retry rather than restored as passes.

Password-protected PDFs require an unlocked copy. Scans and layouts with ambiguous matches can require manual layout selection or field correction.

### Recognise different title blocks in one project

Save A0/A1 or discipline-specific layouts only where their capture areas differ. Select **Use preview sheet size** on each representative setup PDF. For multiple layouts of the same size, use **Identify this layout** to save an exact label in an independently mapped PDF area, a filename prefix, or both. You can copy the current layout's mapped field box or a saved recognition area. The label is read before choosing a layout, using PDF text/SHX first and a bounded OCR read if needed. All specialist clues must agree. If every eligible specialist is definitively ruled out and exactly one compatible layout has no identifying rules, that layout is the default. Unreadable or tied clues, multiple possible defaults, or no compatible layout require manual assignment. Profiles without recognition rules keep their existing matching behaviour.

**Project preflight** automatically tests the selected project's saved setup PDF and recorded page for every layout, reports missing/unreadable/mismatched examples and required readings (OCR values need verification), and checks missing mapped dependencies and potential overlapping recognition rules. It can also test page one of up to 12 sample PDFs without loading them into the submission. It reports which layout was chosen, which clues matched and the outcome of applicable sheet-level checks. In Review, choose **Show unassigned drawings**, expand a row to inspect recognition evidence, select the target sheets, choose a layout and **Assign and re-extract**. Explicit layout choices are bound to the exact PDF hash and page within this submission, including re-extraction and backup recovery; they never carry to new/corrected PDF versions. Use **Use automatic layout recognition** in Sheet review to reset the choice.

## Open-source references

The drawing register and layout workflow were implemented for this project. [Solvey Image to Text](https://github.com/SolveyOfficial/image-to-text) and [pdfextract](https://github.com/tobilg/pdfextract) informed the browser PDF and OCR approach. [PDF Text Extraction Tool](https://github.com/qsmaincontractor-tech/pdf-indetification) was a reference for capture boxes and batch review.

The app uses [PDF.js](https://github.com/mozilla/pdf.js), [Tesseract.js](https://github.com/naptha/tesseract.js) [ExcelJS](https://github.com/exceljs/exceljs) and the [English OCR model](https://github.com/naptha/tessdata). The build includes third-party notices in `dist/engines/notices/`, plus the notices shipped with PDF.js assets. In the standalone app, open **Help → About DC Wizard → Third-party licences** to read them offline.

## Drawing set readiness and batch review

- In **Add PDFs**, open **Expected drawings**, then add filenames individually, paste a list or import a CSV. Review the preview for duplicate or invalid entries, then select **Save expected list**. The register shows missing files, disconnected PDFs, sheets awaiting extraction, unresolved layouts, blocking checks and review progress. Without an expected list, the checker can assess the loaded sheets and cannot verify drawing set completeness.
- In the register, tick individual sheets or use **Select visible**. Choose a layout to assign and re-extract the selection, or select **Mark selected drawings reviewed** to record completion for selected, connected drawings with no open checks. Marking a drawing reviewed acknowledges the evidence and leaves blocking checks visible until resolved.
- **Fit sheet** and **Fit title block** set the preview scale. Select a flagged field to zoom to its evidence. Use **Pan** to drag the drawing in the layout editor. Dragging also pans the drawing in review.
- Select **Compare previous PDFs** in the register to extract the earlier drawing set with your layouts. Match by drawing number and select **Compare title blocks** on a matched sheet. Unidentified or duplicate prior drawing numbers may make the comparison incomplete. After restoring a review backup, use **Compare previous PDFs** again to reconnect the original earlier PDFs for the visual comparison.

## Shared project profiles and QA completion

- The lead chooses **Publish to project folder** in Project setup. Use one dedicated shared folder per project for **Project Profile**, **Example Drawings**, **Issue Register** and **HTML Reports**. Restrict publish/write access via the shared folder permissions.
- Use **Open shared project** to read the latest published setup and **Start a new submission** to add a drawing set against the current version. Reviews keep the version they started with. **Check for newer project setup** offers a deliberate update and recheck, not an automatic switch.
- The reference register stays wherever it already lives. Use the existing file picker, mapped worksheet/columns or supported direct download link in Compare. For local/network files or online files downloaded after signing in, reselect the current copy before completion. Mapped content changes require a fresh comparison. A direct download is re-read, without saving signed or token-bearing URLs in the shared profile.
- **Review → Complete submission** is separate from exporting a draft. It requires a complete expected set, verified checks and revisions, and reviewed drawings. An approved blocking exception is not a pass for this step. Any active reviewer can complete a shared review. Reviewer names are self-declared; central records are not an issue authorisation system.
- **Issue Register** shows **Latest by drawing** and **Submission history**, and links to the verified final HTML. Records and profile versions are append-only in the app. Retry a failed save without creating a second logical submission. Filesystem permissions and backups still matter; test with a real HDR shared folder before production use. Do not treat OneDrive-synced local copies as one live shared folder without validating sync behaviour.

## Standards profiles, projects and checkpoints

**Manage profiles** is accessible on launch and under Project setup. Create standards independently of PDFs, edit using the same drawing check builder and sample tests, add custom field names, duplicate, import or export versioned `.standards.json` files, and set default export columns and Compare policy. These files never include project-specific layouts, register links, package areas, people or review data. Library versions are stored in the browser; export to an approved shared location for other users to import.

**Create project** starts a clean submission workspace and optionally copies a standards version into its `.project.json`. All effective checks and the exact selected version are embedded so another user needs only the project file or published project folder. Project-specific settings and changes are independent; later standards edits do not propagate automatically. Apply a newer version explicitly only with an empty drawing set, preserving layout, register, package and team settings. Then run Project preflight and save/publish. Older project-profile JSON files still open as projects, and their rules can be copied into the standards library.

**Mapped fields & OCR:** each field shows **QA check** when an applied drawing rule references it (including filename components and revision dependencies), otherwise **Metadata**. Both use the configured text/OCR read mode. Metadata does not create a drawing-check failure; an uncertain read can still produce a data-quality warning and the field may be needed for Compare or completion. Use the field editor’s **Use in a drawing check** to add it to the checks, or declare a field name in standards and map it in the project.

Create a project from the dropdown to save its initial JSON file to a local or shared folder. **Save project** updates the same file when the browser retains write access. Otherwise, choose the file again or save the downloaded JSON in the same folder. The project includes all layouts, effective rules, pinned standards, export headings and reference-register mapping settings. The mapped register data stays with the review backup. **Save layout as…** creates a JSON file for a single layout. Save to a folder your colleagues can access. They can use **Open project file** or **Import layout** to load it. DC Wizard also remembers saved profiles in the current browser when storage is available. A named profile can be saved before any layouts have been mapped. These files contain the capture settings and key-plan reference crops. The setup PDF stays outside the drawing set. Choose it in Step 1, then save the profile to attach the PDF and its current page to the profile JSON. The attachment opens when the profile is selected or imported. Use **Remove setup PDF** and save again to detach it.

When the browser offers a save dialog, choose the file name and folder there. If DC Wizard starts a download instead, use your browser's download prompt to choose its destination. In Edge, open `edge://settings/downloads` and enable **Ask me what to do with each download** if you want that prompt.

The app saves a local browser checkpoint after changes and periodically during extraction. On reopening the same HTML at the same path in the same browser profile, select **Resume last review** and reconnect the original PDFs. Use **Recovery options → Save review backup** only if you need a portable recovery copy, for example to move the review to another PC or browser. Checkpoints and review backups contain drawing references and extracted values. PDFs remain in their original files.

## Illustrated workflow guide

[Open the step-by-step illustrated guide](ZZ_Documents/DC%20Wizard%20-%20Illustrated%20workflow%20guide.pdf). The PDF’s download button points to the workflow, not a fixed build artifact.

When an update changes a visible step, label, default, validation rule, or team role, update the guide source, recapture the affected screens, and commit the refreshed PDF and README changes with that same workflow update. Run the [guide rebuild and verification checklist](scripts/workflow-guide/README.md) before handing off the build.

## Download a GitHub Actions build

Open [Actions → Build standalone HTML](https://github.com/rikkih1987/Doc_Control_Checker/actions/workflows/standalone-html.yml) and choose the latest successful run on `main`. Download the **DC Wizard** artifact, unzip it and open `DC_Wizard.html` in Edge. Select **Run workflow** to queue a fresh build. The app header shows the build version. Hover over it to see the build date and commit.

## Title block, capture fields and symbol checks

Choose a saved layout to automatically open its own representative setup PDF, or select **+ Add layout** to name a new layout and choose its own PDF. All saved layouts and example PDFs are retained in one local project JSON. Published shared projects keep verified, content-addressed example PDFs under Example Drawings. In mixed submissions, the sheet size and recognition rules select the applicable layout; Review → Drawings shows and filters by Title block layout, including Unassigned sheets. Older projects with a single unambiguously associated example are migrated automatically; ambiguous older example PDFs remain available for explicit selection. Select **Set title block area** to map the full title block, then map individual fields. New sheets open fitted to the viewer. Select an evidence field or use the zoom controls to inspect details. The capture magnifier sits below and to the left of the cursor when space permits. It shows the fast preview while the pointer moves, then re-renders just that area from the PDF when you pause. This does not change the OCR settings. Use field editing to choose a reading mode. The verification step lists custom fields from your profile for automated required, allowed-value and format checks.

In **Key plan & north arrow**, map each expected symbol and capture one example from a representative drawing. DC Wizard checks those mapped areas during extraction. A blank crop is flagged as missing. A crop that resembles the example is marked detected. A doubtful match enters review. The percentage shows visual similarity to the captured example. Older key-plan layouts are migrated to a presence area and example when available. Re-extract saved sheets to run the new checks.

Add a Printed sheet size check to compare it with the measured PDF page size. The register and exports show the reading source for each extracted field and the OCR engine score when available. On uncertain crops DC Wizard tries alternative segmentation and contrast settings. When it uses several passes, the app reports how many agreed separately from the engine score. Filename checks ignore the PDF extension in both file names and configured masks. The standard drawing-number cross-check accepts descriptive text after a matching number and still checks recognised revision suffixes.

**Group by check** lists outstanding instances of each rule. Quick review shows the reason, source, value and available confidence, and opens the relevant area on the sheet. Use **Ignore all similar** with a reason to ignore the outstanding instances in that group for this register. The decision is saved for each instance and included in the exports.


### Segmented drawing numbers

In **Drawing checks**, choose **Add check → Drawing number → Matches a segmented format**, then **Add segment** to configure each part in order. Enter the separator before each part after the first. Use allowed codes, a letter and digit mask, or a fixed digit count and an inclusive number range. Add conditional rules to override the default based on the value of an earlier segment. Use **Test check** before applying the project rules and saving the profile.

For example, set Discipline to allowed codes `A, S, M, E, FP`. Set Sequence to separator `-` and default mask `####`. Add a range of 1000 to 2000 for Discipline `A` and a range of 2000 to 3000 for `S`, both with four digits. The other disciplines use the default mask until you give them their own rules. Both ranges include their endpoints.


### Comparison and reference register scope

Each workflow step shows its current status. In Step 2, check the reference mapping preview for expected drawings, duplicate numbers, blank numbers and excluded rows. To check a single drawing set, choose a **Scope column** and enter the allowed values, separated by commas. For example, use the register’s Discipline column and enter Structural. The scope is saved with the reference mapping. PDFs whose drawing numbers occur only outside the scope appear under **Outside scope**.

Map standard or custom extraction fields by name. The field’s comparison mode can require exact text, ignore case and extra spacing, or ignore all whitespace and case. The drawing number always uses the normalised identifier for pairing.

In Step 5, open the details for an unmatched drawing to see the exact PDF number and similar reference numbers with their row numbers and differences. Suggested numbers require verification. **Next difference** cycles through fields on partially matched drawings and opens the PDF evidence when connected. **Export comparison Excel** produces a drawing summary, field exceptions and similar-reference suggestions.


### Manage profiles and load a linked register

Use **Project setup → Manage project → Projects** to rename, duplicate, archive or restore browser-saved profiles. **Delete from this browser** is available only for unused archived profiles and does not delete exported JSON. Change the layouts, fields or rules in Steps 1 and 2 and use **Save project** in Project setup to keep them.

Use **Use register link or path** in Step 2 or Step 5. Paste a direct HTTPS workbook or CSV link and select **Load link**. The server must allow cross-origin downloads. For SharePoint, OneDrive or other sign-in links, use **Open in browser**, sign in, download the workbook and use **Choose file**. For a shared network path or a synced cloud folder, use **Choose file** and paste the path into the Windows picker. The link is used on demand.


### Large drawing sets and presence checks

Choose the nearest folder containing the drawing PDFs. Clear **Include subfolders** for a flat folder, or use **Choose PDFs** to avoid folder discovery. **Pick folder** uses the standard browser/Windows file picker and cannot start reading until the browser hands over the selection. For large network folders that stall at handover, prefer **Choose PDFs** in smaller selections, or **Scan folder in app** if available. The optional **Scan folder in app** lists up to four folders at a time and records folders with no response for 15 seconds under **Skipped drawings**. **Stop scan and load PDFs found** keeps what the in-app scan found and records that it was incomplete. If no PDFs were accepted or previously connected, **Reset failed intake** clears the unsuccessful attempts without changing the profile, expected list or recorded exclusions. The standard picker may take time after browser confirmation. **Waiting for the browser** means no PDFs have reached DC Wizard; **Stop waiting for folder** lets you switch to **Choose PDFs** or **Scan folder in app** without replacing the drawing set. Once files arrive, **Loading PDFs** shows the checked count and elapsed time. Up to three PDFs can be opened concurrently. **Stop loading PDFs** keeps connected PDFs and records unchecked files for retry. Manage drawings shows 50 entries per page. Select one, a page, or all filtered entries to assign or remove a manual package. Manual and automatic packages are optional, can coexist, and do not change check results. New PDFs can be extracted without re-extracting the existing set. In Shared review, Manage drawings reconnects published PDFs; the published list and packages cannot be edited there. A small document cache keeps file handles connected without holding every decoded PDF in memory; larger files can be reopened by byte range on browsers that support the PDF worker’s range APIs. PDF loading has a 60-second limit per file and extraction has a separate 60-second limit per page. The batch continues after a failure. Expand **Skipped drawings** to see the filenames, page numbers and reasons. Extraction failures also appear in **Needs review**. Select the PDF again to retry loading, or re-extract a skipped sheet to retry extraction.

In **Step 1**, map the key-plan or north-arrow area and capture a representative image. In **Step 2 → Add check**, choose **Key plan** or **North arrow** and select **Exists**. A detected feature passes. An empty crop is flagged as missing and an uncertain image match is flagged for review.

Unresolved load, folder-scan and extraction failures block drawing set readiness. Unmatched reference drawings stay **Not yet verified** until drawing set processing is complete. A failed sheet cannot match the reference even if a manually entered drawing number is retained. To clear a load failure, retry through the original picker (pick the original folder again for a relative-path entry). If a skipped file or folder is outside this drawing set, explicitly exclude it with a reason under **Skipped drawings**. An exclusion does not satisfy an expected PDF filename or count as a drawing match. Both CSV and Excel exports record processing gaps and exclusions; look for **Pack processing** in Excel. Export column and worksheet names are unchanged for compatibility. Drawing-number uniqueness and reference comparison use the same normalisation.

Run the drawing set regression tests with `npm test`.

### Review large drawing sets

**Review → Issues** opens on **Needs attention**. Search drawing numbers, titles, filenames and issue text, then combine severity, revision and title block layout filters. Discipline is available when it is mapped as a field. Select an issue to see its expected and observed values alongside the PDF crop. The **Drawings** view shows the full register; it supports sorting, grouping, column visibility and exporting the filtered results. Both lists show 50 rows per page. Filter and column preferences are remembered in this browser.

Active Review filters are shown above the list and can be cleared individually. The Drawings grid shows a compact summary; expand the arrow beside a drawing number for its full filename, field sources and checks. Use **Quick review** from a filtered group to check issues one at a time. The selected filters stay visible but locked while the queue is active. Choose **Quick review active · Exit** to return to the list and edit them. Correcting an extracted value recalculates the drawing checks. Approving an exception records a decision without changing the extracted data. To batch equivalent issues, select the current page or all matching issues, review the exact selection and enter a reason. Skipped files and failed extractions cannot be batch-approved; retry them or record a file exclusion where appropriate.

### Build and test drawing checks

In **Drawing checks**, the compact list shows the field, a rule summary and the last test status from this editing session. Use **Add check**, **Edit** or **Duplicate** to open the editor. Choose a rule manually or use **Build from examples** for Drawing number and Drawing title. The wide dialog shows the rule beside its tests; the segmented-number editor shows a live format preview.

- **Drawing number:** Paste correct numbers, one per line, then select **Build draft**. For `S-2000-A100.5.0`, the inferred segments are `@`, `####`, `@###`, `#`, `#`, with separators `-`, `-`, `.`, `.`. For a restricted segment, choose **Use only observed codes** or enter the full allowed list. Confirm ranges, suffixes and conditions yourself; they aren’t guessed.
- **Drawing title:** `Level 02 – General Arrangement` and `Level 03 – General Arrangement` suggest a `Level ## –` prefix and `General Arrangement` as the approved description. Edit the list, or choose **Any non-empty description**. Unstructured examples suggest a non-empty title check instead.
- Verify the draft with a known bad **Sample value** and, when a mapped setup drawing is loaded, **Test setup PDF**. A test doesn't apply the rule or change the drawing set.

For a drawing number such as `S-2000-A100.5.0`, give the segments their own separator: `-`, `-`, `.`, then `.`. On the number segment, add conditional rules based on the earlier discipline segment: for example, `S` allows 1000–2000 inclusive and `A` allows 1000–1999 inclusive. The default rule covers other allowed discipline codes. Set **Allowed suffixes** on any segment, for example `A, B`. This accepts both `S-2000-A100.5.0` and `S-2000A-A100.5.0`; the range checks the base `2000`. An out-of-range base still fails with an allowed suffix, and only the suffixes you list are permitted. Later conditional rules compare the earlier base code without its optional suffix.

Use **Run sample test** for a typed example. **Test on extracted drawings** does not change results or decisions. It separates passed, failed and not-evaluated sheets, and lists drawing numbers, PDF pages and reasons for the last two. Re-run the test when the source drawings change. Presence checks show whether you still need to map the region and capture a reference in Step 1. **Save check** changes only the draft. Select **Apply project rules** in Step 2 to use those changes, then select **Save project** in **Project setup** to make them reusable.

### Review while loading PDFs

With a mapped layout and applied rules, open **Add PDFs → Manage drawings**, tick **Start review while PDFs load**, and choose your PDFs. Once the browser hands over the PDFs, DC Wizard schedules sets of up to 100, with up to three simultaneous PDF opens. Text and SHX reads keep moving while a separate, one-at-a-time OCR queue handles scanned sheets and package crops. **Review loaded drawings** is available as soon as the first sheet is extracted, even if another PDF read is stalled. You can inspect completed sheets and record decisions. Export, shared publication and final readiness wait for processing to finish. New sheets can introduce cross-drawing issues, such as duplicate numbers. If you stop early, completed drawing reviews are retained; retry the unchecked files and extract any connected sheets still pending.

In **Skipped drawings**, **Retry skipped extraction** retries connected sheets that failed extraction. Reconnect any PDFs that could not be read at intake. In **Review**, **Package scans to retry** lists timed-out or failed package reads separately from ordinary ungrouped drawings. **Retry package scans** recomputes those group labels without clearing review decisions.

Use **Download last run timings** after processing. The JSON contains no filenames, paths or drawing values. It reports folder listing (or the full browser picker hand-off), time to first reviewable sheet, elapsed and summed stage times, and skipped counts. Summed work can exceed wall time because reads and OCR overlap. For a fair test use the same profile, PDFs, PC and browser on local disk and on the project share. See [the fictional benchmark script](scripts/benchmark-drawings.py) for a reproducible local or simulated-latency comparison.

### Share QA results as HTML

From **Review → Export draft QA report**, send the one downloaded HTML file through your approved project channel. It opens offline in desktop Edge or another browser. **Action list** starts on Failed when there are failures. **Drawing register** shows the outcome for each configured check. Search, switch **Failed / Passed / All drawings**, or filter by check and drawing package; warning, exception and not-checked results are distinct, never marked as Passed. Coverage lists unresolved skips, missing expected PDFs and recorded exclusions.

Each finding shows its reason, source PDF and page, and expected and observed values when available. Only the relevant mapped crop is embedded, never the whole PDF. Reconnect source PDFs before exporting for evidence. A metadata-only or unavailable crop is labelled, and very large reports can omit clips past the evidence budget without dropping the finding. Final shared QA reports still require a lead to verify the shared folder. Use **Export data CSV** if a flat data file is needed. Compare exports are unchanged.

### Manage exports

In **Review → Manage exports**, choose the drawing fields and heading labels carried into the register export. **Save columns** applies the choices without changing drawing checks or review decisions. **Save project** keeps them for future drawing sets. In **Review → Drawings → Columns**, tick fields to show or hide them and use the arrows to reorder them. **Reset columns** restores the default. Choices are remembered in this browser and do not change register exports.

### Drawing packages

In Step 2, choose **Drawing packages → Add package → Discover packages from drawings**. Under **Look in**, pick a mapped **Field** (e.g. Zone, Phase, Status) or **Draw a package area…**. For a new area, open a representative PDF in Project setup and draw a tight box around the label; map it separately for other layouts. **Auto** reads embedded PDF/SHX text first and OCR if it has no usable label. PDFs without a readable label stay unpackaged for that source; unmapped layouts are skipped, not scanned page-wide. Case and spacing are normalised while punctuation and numbers remain significant. **Review possible package lookalikes** flags confusable OCR labels such as ZONE 01 and ZONE O1 without merging them. This does not affect pass/fail or change drawing decisions. Packages appear in Review search, filters, groups and exports.

Use **Manual assignment only** for a predefined package to assign in **Manage drawings**. Older phrase rules are preserved; **Match known phrases** is still available when exact known expressions are the right tool. A drawing can be assigned to multiple packages by any combination of these methods.

After changing package rules, **Apply project rules** and **Refresh package groups** to rescan connected PDFs without resetting review decisions. Existing layout-identification phrases still identify legacy layouts. Legacy verification phrases no longer raise drawing issues; recreate them as package rules when grouping is wanted.

### Manage project

Open **Project setup → Manage project** to create, import, rename, duplicate or archive profiles saved in this browser. Archiving hides a profile from the picker but does not touch the open workspace or saved review backups. Restore it from **Show archived**. **Delete from this browser** is available for archived profiles that are not open, and does not delete exported JSON files or shared review records. Save the profile again when you need an updated exported JSON copy.

### Reusable teams and profile roles

1. From the welcome page choose **Review team → Manage review team** (or **Project setup → Manage project → Team**) and add the people you work with. This list is saved in this browser. People already assigned to saved or imported profiles appear here automatically; profile roles stay separate.
2. In **Manage project → Projects**, choose **Edit team** for a profile. Set each person to **Reviewer** or **Not assigned**. All reviewers have the same capabilities. You can also use **Edit team** on the Project setup page for the current profile.
3. Select **Save project team**. Use **Save project** in Project setup when you want the exported profile JSON to carry the team to another computer. A profile carries its team names and roles even if imported in a browser with a different directory.
4. A solo profile can have no team. Publishing a shared review copies the selected team into that session and requires at least one active reviewer. Later changes to the local directory or profile do not change a live shared review.

### Solo or shared review pilot

Solo review is unchanged by default. To pilot the optional shared mode:

1. Optionally assign a team in **Project setup → Edit team**. Extract the drawing set and apply its rules before sharing.
2. Open **Review → Share this review** and choose the reviewer publishing the review. Publish to a dedicated, empty folder on an approved shared drive. The versioned JSON baseline is read-only in DC Wizard. Keep source PDFs accessible to all reviewers.
3. Any active reviewer can assign drawings, resolve conflicts, update **Team members**, review any drawing, complete a submission and verify the final QA report. Keep at least one active reviewer. Assignments organise work, not permissions. Use **My assigned drawings** to filter the workbench and working exports; final QA and completion always cover the full drawing set. Renaming a member preserves their assignments and original approval history. Marking a member inactive keeps their history and stops new decisions; reassign their work in **Assignments**. Colleagues choose **Open shared review**, select that folder, pick their names and reconnect the original PDFs. If another workspace is open, choose **Save and switch**, **Switch without saving** or **Cancel**. The review backup keeps extracted data, local setup and applied decisions. Keep the original drawing set PDFs to reconnect them. Reviewer names are self-declared, not authenticated or a substitute for file permissions or formal sign-off.
4. Decisions and assignments are saved as separate immutable records. DC Wizard checks for changes while open and offers **Refresh now**. It does not overwrite one common session file. Briefly incomplete writes retry automatically. A reassignment preserves previous work the assigning reviewer could see, but a concurrent unseen change from the outgoing reviewer is held. In **Sync conflicts**, any active reviewer checks the evidence and can re-record the decision or dismiss the held action with a reason. The original action and the dismissal remain in the log.
5. Shared working exports are marked **Draft**. Any active reviewer can use **Verify & export final QA report** after the expected PDF list, PDF connections, drawing checks, review confirmations and conflicts are clear. The app rereads the shared folder before exporting. The HTML records the verification time and does not include changes after that time. A register comparison or this report does not replace your organisation’s formal issue authorisation.
6. If source PDFs or rules change, leave the old review intact and publish an updated shared review to a separate folder. Do not copy old decision files into the new folder. Use **Leave shared review** to continue working on the current view as an independent local copy.

The pilot requires a supported desktop browser and permissions for the exact network folder. Have everyone use the same updated build. Validate on separate HDR computers with the actual Windows shared folder before rolling it out. Windows sign-in, an authenticated approval trail and a service-hosted database are not part of this pilot.


### Review and register comparison

Review checks drawings against project rules. The status filters use a tick and outline for selection and keep the active scope visible; choose multiple statuses to show any of them. In Drawings, expand a row to see expected and recorded values and mapped PDF evidence. The processing strip and the submission footer keep pending work separate from a QA result.

Compare checks the submitted drawings against the reference register. In Drawing checks → Reference register, set **Register comparison for QA completion** to Optional (the default) or Required for submission, then save or publish the profile. A required comparison must cover the submitted set, use the published mapping and match before QA completion; extra register-only rows do not stop a partial submission. Optional comparison results remain visible but do not block completion. One HTML QA report records both outcomes, including a distinct **Register differences** filter when there are discrepancies. A draft exported while processing is incomplete only covers the results available at the time.

### Native text throughput trial

Use `python scripts/benchmark-drawings.py --baseline /path/to/old/DC_Wizard.html --count 1000 --fields 10 --dense-text 120 --delay-ms 40 --only-delay --text-workers 2 4 6` (Chromium/Playwright and ReportLab required). It generates fictional PDFs, verifies all ten extracted values and writes timing JSON to stdout. The artificial delay applies to each PDF byte read; it is **not** a real network speed measurement.

23 December 2026 synthetic trial: 1,000 PDFs, 10 mapped fields each, 120 unrelated embedded text items per sheet, 40 ms injected per read. Previous text pipeline (three concurrent batch loads): 20.0 s; new pipeline: two workers 28.0 s, four 16.4 s, six 11.6 s. All 10,000 values matched exactly at each setting. Six is the default following the trial; choose four or two to reduce resource use if the network/CPU is saturated. An independent-parser trial (6 text jobs, 360 irrelevant text items per drawing) measured one parser 9.2 s local / 13.1 s at 40 ms injected latency and three 6.6 s / 11.4 s respectively, all 10,000 values exact. Three is the default; one is the compatibility setting. Results exclude real HDR PDFs and real share throughput. For production tuning, use the same representative drawing set and the timing download.

### Corrected drawings

During an active submission, choose **Upload corrected drawings** from Add PDFs or Review. Select revised single-sheet PDFs; native and slow extraction are prepared without editing the drawing set. Confirm each exact drawing-number match (provide a reason for a different number), then choose **Replace & recheck**. New bytes receive a new version identity, cleared approvals and freshly evaluated checks; unchanged drawings retain decisions except where a cross-drawing rule now finds an issue. The same shared review ID and immutable correction history are retained, including prior findings, actor and time. Any active reviewer may replace drawings, assign, resolve conflicts and complete the full submission. Competing versions keep the prior PDF active and block completion until the intended corrected PDF is explicitly uploaded again. Use **Correction history** to inspect the record; the QA report and final submission record retain the audit. Put corrected PDFs on the approved project share so other participants can reconnect current source files. All participants must use the same updated build.

### Review display and sheet navigation

Rejected findings remain blocking but close their check panel (or advance Quick review). Rejected issue and drawing rows are pale red. Field badges distinguish passed rules, warnings/accepted exceptions, blocking/rejected, waiting and not checked; metadata-only fields are never marked passed simply because they were read. Sheet review keeps a compact, scrollable evidence panel and a separate navigation toolbar. Previous/Next sheet uses the starting filtered drawing list across PDFs; Back to register restores the list. Fit sheet/title block, pan and zoom remain available independently.

**Multiple title block layouts:** In Project setup, choose **+ Add layout**, enter a name, and choose a representative PDF. Its measured paper dimensions are detected automatically; existing field definitions can be reused with blank areas. Map and choose **Save layout**; save the project to retain all saved layouts. Use **Identify this layout** for same-size variants, and load the matching sample PDF when editing a saved layout.

### Reading accuracy and previous submissions

Extraction ranks OCR readings by confidence and agreement, never by whether a value passes a QA rule. Readable native text is retained even when it fails format validation. Plausible conflicting OCR or native/SHX readings are shown for explicit verification; required QA and mapped reference checks do not pass on unverified readings. Review records the verified printed value, reviewer, time and competing readings. Conflicts on fields used only as metadata remain warnings.

**Compare → Previous submission** loads verified QA-complete Issue Register records from the current published project. Pair by unique drawing number and compare revisions, comparable recorded fields and PDF hash/page; new, revised, unchanged, same-revision byte changes, missing and uncertain cases are separate. Byte differences are not proof of a design change; missing is provisional if intake or identity is incomplete. Previous comparison is optional, and neither it nor an unchanged PDF carries a prior approval into a fresh submission. The Reference register tab retains its existing comparison policy.

Repeatable synthetic benchmark scripts: node scripts/benchmark-mixed-submissions.mjs (5,000 simulated readings and concurrent journal operations), and python scripts/benchmark-mixed-pdfs.py --html release/DC_Wizard.html --count 5000 (actual standalone browser, fictional native-text PDFs). These do not measure HDR network or production OCR performance.
