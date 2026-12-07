# Project setup
Start with a reusable profile and a representative PDF. This is where you manage profiles and the review team; neither control is repeated on Drawing checks.

1. **Create or import a project profile.** In **Manage project → Profiles**, choose **New profile** or **Import profile**. Open an existing saved profile from **Choose profile**. Archiving hides it without changing an open review; deleting an unused archived profile removes only the browser entry, not exported files.
2. **Open a setup drawing.** Choose **Choose setup PDF** and use a representative sheet. The setup drawing is for mapping; it is not automatically part of the drawing set.
3. **Map the evidence.** Select **Set title block area** and drag around the block. Select each named field in **Mapped fields & OCR**, then draw a tight box around its value. Map drawing number, title, revision and status first. Add custom fields when needed.
4. **Test and save.** Use **Test setup drawing** and check the values against the PDF. Correct the box or its reading mode if necessary. Save the layout and **Save profile** to keep it reusable. Repeat for each materially different title block or orientation.

{img setup|An actual setup screen with synthetic Riverside Works data.}

> **Vandelay starter:** Import the base profile or just the milestone variant you need from [Vandelay profiles](https://github.com/rikkih1987/Doc_Control_Checker/tree/main/ZZ_Documents/Vandelay). Its capture boxes are intentionally blank. Map the phase/status and revision history as well as number, title and revision.

# Drawing checks
Checks determine which issues reviewers see. A new profile starts without checks unless you import a profile that already has them.

1. **Add a check.** Choose **Add check**, select the field or PDF property, then the rule. Use required fields, allowed values, masks or segmented numbers as appropriate. **PDF page count → Is a single-sheet PDF** rejects multi-page PDFs at intake for this profile.
2. **Test it.** Use **Run sample test** for typed examples and **Test on extracted drawings** for the available set. Review failures and untested findings; an unmapped field or unverified reading is not a pass.
3. **Save, then apply.** **Save check** updates the draft list. **Apply project rules** activates it. The button greys out as **Rules applied**. If a setting blocks Continue, the dialogue tells you what to fix. Use **Save profile** in Project setup to update the reusable profile.

{img check|The check builder puts the rule and its sample results side by side.}
{img rules-applied|The grey button means the workspace is using the current rules.}

> **Worked example:** In `S-2000A-A100.5.0`, set the separators to `-`, `-`, `.` and `.`. The Sequence range is 1000–1999 by default; when Discipline is S, override it to 1000–2000. Allow optional suffixes A and B. The numeric check uses the base 2000, so `A-2000A-A100.5.0` fails the default range.

# Drawing packages
Packages group drawings for filtering and assignment. They do not change which checks pass or fail.

1. In **Drawing checks → Drawing packages**, select **Add package** to open the editor. Enter a unique name, such as Structures or Zone A. For a manual-only group, choose **Manual assignment only** and skip the matching settings.
2. Open **Matching phrases**. Add one phrase or use **Paste list**, preview the recognized entries, then select **Save phrases**.
3. Under **Look in**, pick **Whole page**, **Mapped title block area** or a named **Field:** already mapped in Project setup. For a separate crop, choose **Draw a package area…**, drag a box on the setup PDF and select **Save package area**. Map it for each layout you use. Layouts without a mapped area or field are skipped.
4. Match **Any** or **All** phrases. Choose **Auto** for PDF text with OCR fallback, **PDF text only**, or **OCR only** for image text. Choose **Save package**, then **Apply project rules** to share the catalogue with Add PDFs. For already-extracted drawings, **Refresh package groups** updates automatic matches without changing manual assignments or review decisions.

{pair package package-area|The package editor is on the left. A separate PDF area on the right searches only the marked rectangle.}

> **Keep the terms distinct:** A drawing set is the PDFs for this review. Packages are groups inside that set. An expected list checks that specific PDF files are present.

# Add PDFs
Use one PDF per drawing. Keep source PDFs accessible so you can reconnect them later.

1. **Open Manage drawings.** Use **Choose PDFs**, drop files in or select **Pick folder**. Go straight to the folder of single sheets. Clear **Include subfolders** for a flat folder. Reopen the dialogue to add more without replacing your drawings.
2. **Find and organise PDFs.** Search by filename, drawing number or package. Filter by status or package. Tick individual rows, use the page checkbox, or **Select all filtered**. Choose a package **From project rules** or enter a drawing-set label, then choose **Assign package**. Manual and automatic packages can coexist; neither is required. **Remove manual package** leaves automatic matches intact. **Remove selected PDFs** removes them from the set, not from disk.
3. **Set the expected list if needed.** Choose **Done**, then open **Expected drawings**. Add filenames, **Paste list** or **Import CSV**, review the preview and choose **Save expected list**.
4. **Extract the new sheets.** Choose **Extract drawing data** after the PDFs connect. Only **Re-extract loaded sheets** reruns existing results. A single-sheet rule skips multi-page files.

**Review while loading:** In **Manage drawings**, tick **Start review while PDFs load** before choosing PDFs. Select **Review loaded drawings** as soon as the first sheet is extracted. Later windows of up to 100 PDFs continue in the background. Export and final readiness wait; late drawings can introduce cross-drawing issues such as duplicate numbers.

{img intake|Manage drawings: use the status and package filters to narrow the list. Manual assignments are shown separately from automatic matches.}

> **If intake stalls:** **Waiting for the browser** means DC Wizard has not received the files yet. Use **Stop waiting for folder**, then use **Choose PDFs** in smaller selections, or **Scan folder in app** where available. If that scan stalls, **Stop scan and load PDFs found**. **Stop loading PDFs** keeps connected drawings and flags unchecked files. Retry required PDFs instead of excluding them.

# Review
Use the evidence shown alongside each issue. A clear Issues view is not, by itself, sign-off for the drawing set.

1. **Find the right work.** **Issues** opens on **Needs attention**. Search by drawing number, title, filename or issue. Active filters appear above the grid and can be removed one at a time. In **Drawings**, expand the arrow for details. Use **Columns** to show, hide or reorder fields, or **Reset columns** to restore the default. **Quick review** moves through the issue queue. **Skip open warnings in Quick review** leaves them in Issues without changing their status.
2. **Inspect and decide.** Compare the observed and expected values with the PDF evidence. Correct the extracted value, reject an issue, or use **Approve exception** for a justified departure. **Review all similar…** previews equivalent issues in your scope; choose Approve or Reject and give a reason. Use the Approved filter to inspect resolved exceptions.
3. **Confirm drawings separately.** Use **Mark drawing reviewed** for one sheet or **Mark selected drawings reviewed** for connected, clean drawings. Resolve skipped PDFs or record explicit exclusions. Check **Drawing set readiness** before export.
4. **Export failures.** In Issues, **Export failed or rejected CSV** ignores screen filters and separates unresolved blocking checks from QA rejections.
5. **Save the right thing.** Open **Manage exports** to add fields or change column headings, then choose **Save columns**. This does not change what appears in the Drawings grid or recalculate checks. Use **Export Excel** or **Export CSV** for the register, or **Save review backup** to reopen your work.

{img drawing-grid|The Drawings grid stays compact. Expand one row to inspect its full details.}
{img exports|Manage register export columns in Review without changing your checks or decisions.}

# Compare
Compare against a reference register independently of the drawing checks.

1. In **Drawing checks → Reference register**, choose an Excel or CSV file. Pick the worksheet, set the header and first data row, map drawing number and the other fields, then choose **Use mapped register**. Expand **Saved mapping** to inspect the mapped filename, worksheet, rows, columns, modes and scope before reconnecting. Older mappings may not have a filename until applied again. A register can also be selected from **Compare**.
2. Optionally scope the rows to the issue or discipline using a scope column and its accepted values. For an authenticated SharePoint or OneDrive link, download the workbook in your browser first and choose the saved file. A direct HTTPS file link works only if the server allows the browser download.
3. In **Compare**, inspect **Partial matches**, **PDF only**, **Reference only** and **Needs review**. Expand a row to inspect the field differences. Reference-only findings can be provisional if extraction or drawing identification is incomplete.
4. Use **Export comparison Excel** for the comparison. A register match does not certify drawing-set readiness or completion of internal authorisation.

{img saved-reference|Saved mapping shows the applied settings without opening the workbook.}
{img compare|Compare keeps the register evidence and outcome separate from drawing checks.}

> **Vandelay:** A prepared issue-register export can support membership checks. This is not a live DDI status audit, and does not check a combined PDF’s printed index.

# Optional: Set up the review team
A solo profile can have no team. Set up a team before publishing when more than one person will review the drawings.

1. Open **Project setup → Manage project → Team**. Add people once or use **Paste list**, then **Save team list**. Names from saved or imported profiles appear automatically. This reusable list is local to the browser.
2. In **Profiles**, choose **Edit team** on the relevant profile. Set each person to **Reviewer**, **Lead reviewer**, or **Not assigned**. The same person can have a different role on another profile. Select **Save profile team**.
3. Use **Save profile** in Project setup to export a portable JSON with the selected names, roles and layout settings. On another laptop, import it and check **Edit team**; you do not need to enter its people again.
4. A shared review copies the team when published. Later profile or directory edits do not silently change it. Names are self-declared and not Windows sign-in.

{img directory|Reusable people in Manage project → Team.}
{img team|Roles assigned specifically to the Riverside Works profile.}

# Optional: Publish and assign
Use an approved shared project folder. The same folder synchronises reviews; there is no manual merge step.

1. **Prepare the drawing set.** Finish extraction, resolve file skips or explicitly exclude out-of-scope files, apply the rules and enter the expected PDF list. Put the original PDFs where reviewers can reach them.
2. **Publish once.** In **Review → Share this review**, confirm the team. Choose the lead in **Publishing as** and select **Choose folder & publish**. Pick a dedicated empty folder on the approved share. At least one active lead is required; more than one is allowed.
3. **Assign work.** In **Assignments**, search or filter by package, select drawings, choose the reviewer, then **Assign selected**. Reassignment keeps earlier decisions. Use **Team members** in the live review to update its roster or role settings without altering the reusable profile.

{img publish|Choose which Lead reviewer is publishing the session.}
{img assign|A lead’s Assignments view, with drawings and the person assigned to each.}

> **What is shared:** DC Wizard saves separate change records and rereads the folder while open. **Refresh now** checks immediately. Shared-folder permissions still govern file access; role names are not authenticated.

# Optional: Review and issue
Reviewers work from their assigned queue. Any active lead can finish and export, even if the person who published the set is unavailable.

1. **Join.** Select **Open shared review**, open the same folder and choose your name. If you have solo work on screen, use **Save and switch** if you need it later. From **Add PDFs → Manage drawings**, reconnect the original PDFs. The published set cannot be edited here. Reviewers see **My queue**, not the entire set.
2. **Review and sync.** Record decisions against the PDF evidence. Check **Last synced** and use **Refresh now** after handovers or connection problems. The lead handles **Sync conflicts** and held actions; do not assume the most recent visible action won.
3. **Issue the output.** Shared working exports are **Draft**. Any active Lead reviewer can choose **Verify & export final register** once expected PDFs, connections, checks, confirmations and sync conflicts are clear. Verification rereads the share before export; the workbook records that snapshot.

{img queue|A reviewer has a named My queue view and can refresh the shared folder.}

> **HDR pilot:** Use the same build on two managed Edge laptops and the actual Windows share. Import the profile on laptop two, confirm roles carry across, try simultaneous saves, test reconnect/failed sync, and have a second lead finish after the publisher closes the app. Do not treat this pilot as formal sign-off.
