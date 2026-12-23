# Standards and projects
Standards define reusable checks. Projects own the title-block mappings, team and register. Submissions contain the PDFs and review decisions.

1. **Manage profiles.** Create a standards profile, declare custom fields and build drawing checks. Set export defaults and Compare policy. **Save profile version** stores it here; **Export JSON** makes a portable standards file.
2. **Create project.** Choose a standards version or project-only rules. The project embeds the selected version, effective rules, mappings and team in one file.
3. **Update deliberately.** The active card identifies project-only rules or the pinned profile/version, active check count, overrides and a newer available version. Browsing a library profile never applies it. Use **Apply [profile/version] to [project]** with an empty drawing set, then run Project preflight and save or publish.

{img standards-usage|Active project standards and the selected library profile are separate. The action names the profile version and target project.}
{pair project-create field-purpose|Create a project with pinned standards; mapped fields show QA check or Metadata separately from reading mode.}

> **Old files:** Open earlier project profile files as projects; copy their rules into Manage profiles. Metadata has no drawing-check rule but may be used for comparison or completion.

# Project setup
Start with a project and a representative PDF. Project setup holds the selected standards, layout mappings and team.

1. **Choose a project.** In the **Projects** card select **Open shared project**, **Create project**, **Open project file** or a recent project. **Standards profiles** is separate. A shared project reads the latest published setup; DC Wizard does not silently use a cached version. Under **Continue a review**, resume the last review or expand **More review options** to open a shared review or optional local backup.
2. **Open a setup drawing.** Under **Title block layouts**, choose a representative setup PDF for the selected layout. It is for mapping only, not part of the submission.
3. **Map the evidence.** Select **Set title block area** and drag around the block. Select each named field in **Mapped fields & OCR**, then draw a tight box around its value. Map drawing number, title, revision and status first. Pause over small text for a sharper magnifier. This does not change OCR. Use **Add field** at the top of **Mapped fields & OCR** to add custom fields.
4. **Test and save.** Use **Test setup drawing** and check the values against the PDF. Correct the box or its reading mode if necessary. Choose **Save layout** and **Save project** to retain all layout mappings. For a different title block, choose **+ Add layout**.

{pair setup magnifier|Project setup and a PDF detail rendered directly in the magnifier when the pointer pauses.}

> **Vandelay starter:** Import the base profile or just the milestone variant you need from [Vandelay profiles](https://github.com/rikkih1987/Doc_Control_Checker/tree/main/ZZ_Documents/Vandelay). Its capture boxes are intentionally blank. Map the phase/status and revision history as well as number, title and revision.

# Add multiple title block layouts
Keep one project. Add a layout whenever the title block size or field positions differ.

1. **Add layout.** Click **+ Add layout**, give it a name, and choose a representative PDF. Reuse existing field names if helpful; capture areas start blank.
2. **Map and save.** The PDF size is detected for this new layout. Map the fields and select **Save layout**. The saved-layout count increases; the previous layout remains in the project.
3. **Repeat.** Add A0, A1 or discipline-specific layouts. Each saved layout retains its own setup PDF. Click a layout to reopen that PDF and its mappings. **Save project** stores them together; shared publication saves verified PDFs in Example Drawings. Select the standard card and choose **Set as default** for that sheet size. Configure **Identify this layout** for the other same-size layouts.

{img add-layout|Choose a name and example PDF, then add and map its fields.}

{pair layout-selector explicit-default-layout|Saved layout cards replace the repeated selector. Choose Set as default; the Default badge persists. More layout options retains blank and size examples.}

# Layout recognition and preflight
Keep one project. Save a separate layout for each title block whose capture areas differ.

1. **Separate by size.** Add and map one layout for each sheet size or different field position. Save each layout.
2. **Identify specialists.** For example, add Civils with a reliable `C-` filename prefix or an exact readable PDF label. Set the ordinary layout as **Default**. The default is used only after every compatible specialist is ruled out. If an identifier is missing or ambiguous, assign the layout explicitly rather than guessing. Save the project.
3. **Run Project preflight.** Saved setup PDFs are checked automatically. See the next page for readiness and also try up to 12 additional sample PDFs.
4. **Review mixed drawings together.** Click **Show unassigned drawings** to filter sheets whose layout cannot be recognised. Expand evidence, select drawings, choose the layout, then **Assign and re-extract**. Manual choices stay with the exact PDF page for this submission.

{img layout-recognition|Recognition uses an independent mapped label area, read before selecting the title block. The same-sized layouts can reuse one box.}

{img layout-preflight|Sample results show that the same-size Default and Civils layouts select their own mapped fields.}

# Check layout readiness
Use Project preflight before loading hundreds or thousands of PDFs.

1. **Open Project preflight.** Each saved PDF and selected page is tested automatically without adding drawings to the submission.
2. **Read the status.** Ready means the expected layout and required native readings were found. Verify readings means inspect uncertain values. Missing or unreadable PDFs and mapping gaps need attention. Expand rows for field sources; sample QA outcomes are separate.
3. **Correct and retest.** Fix the example PDF or capture boxes and save. Select Test saved setup PDFs again. Try a known good and bad sample to test project rules.
4. **Remember manual choices.** Assign and re-extract saves the layout for that PDF page. Sheet review → Title block layout → Use automatic layout recognition resets it. A corrected PDF or new submission is assessed independently.

{img setup-readiness|Automatic readiness evaluates every saved layout, with explicit status for missing and unreadable examples.}

{img manual-layout|The sheet inspector identifies the remembered manual layout and lets you return to automatic recognition.}

# Drawing checks
Checks determine which issues reviewers see. A new project uses its chosen standards checks; project-only rules start blank.

1. **Add a check.** Choose **Add check**, then a field and rule. Open **Help: masks and drawing codes** for examples. For drawing numbers or titles, choose **Build from examples**, paste up to 50 correct values (one per line), then choose **Build draft**. Review the draft before saving. **PDF page count → Is a single-sheet PDF** blocks multi-page PDFs at intake.
2. **Test it.** Use **Run sample test** for a known bad value, **Test setup PDF** for the mapped setup sheet or **Test on extracted drawings** for the available set. Review failures and untested findings; an unmapped field or unverified reading is not a pass.
3. **Save, then apply.** **Save check** updates the draft list. **Apply project rules** activates it. The button greys out as **Rules applied**. If a setting blocks Continue, the dialogue tells you what to fix. Use **Save project** for a standalone file or **Publish to project folder** for a shared profile.

{img check-examples|Build from examples drafts the segments and separators. Each numbered card is one segment. In every card after the first, the outlined separator field controls the boundary immediately before it. Restrict a segment to observed codes or add ranges, suffixes and conditions.}
{img rules-applied|The grey button means the workspace is using the current rules.}

> **Worked examples:** Paste `S-2000-A100.5.0` to draft the number format. Manually add the optional A suffix or the S-specific 1000–2000 range if your project requires it. Paste `Level 02 – General Arrangement` to draft a title prefix. Keep the proposed description, edit the list, or choose **Any non-empty description**.


# Check revisions

1. **Set the format.** In **Drawing checks → Add check → Revision → Revision format**, choose a fixed format or the field that holds the milestone or status. Enter the exact printed values that select each format.
2. **Test a valid and invalid revision.** Pre-Final IFC: `0.1`, `0.10`; Final IFC onwards: `1`, `10`; Redline: `RL`, `RL1`. Values such as `0.01`, `01` and `RL01` fail. A blank or unrecognised stage is flagged, not guessed.
3. **Add a sequence warning separately.** Choose **Warn if a revision was skipped**. A previous `0.1` and current `0.3` warn about `0.2`. It uses the previous drawing set or the previous row in mapped revision history. Without a reliable previous revision in the same format it is not checked, not a blocker.
4. **Save check**, then **Apply project rules**. Save or publish the project to reuse the rules.

{img revision-format|The actual Revision format editor, with the stage field and exact values that choose each scheme.}

# Build a PDF filename check

Check the filename against the actual values DC Wizard reads from that PDF, not just a pattern that could match the wrong drawing.

1. **Map each source field.** In Project setup, map **Drawing number** and **Drawing title** on the title-block layouts you use. If you include another field in the filename, map that as well.
2. **Build the filename.** In **Drawing checks → Add check**, select **PDF filename** and **Matches a combination of drawing fields**. Start with **Drawing number**, a separator such as ` - `, and **Drawing title**. Add, remove or reorder fields to match the project convention. The separator goes **before** the field it belongs to.
3. **Read the preview.** For example, drawing number `S-2000A-A100.5.0` and title `Level 01 general arrangement` give `S-2000A-A100.5.0 - Level 01 general arrangement.pdf`. You do not need to add `.pdf` yourself.
4. **Save and verify.** Choose **Save check**, then **Apply project rules**. After extraction, reopen the check and select **Test on extracted drawings**, or see the filename findings in **Review**. A missing or unread field is not a pass.

{img filename-composition|The actual check builder, with Drawing number, a space-hyphen-space separator and Drawing title.}

> **Use the rule that matches your naming convention.** If a project uses number and revision only, use that existing check instead. A filename check reports differences; it does not rename PDFs.


# Drawing packages
Packages group drawings for filtering and assignment. They do not change which checks pass or fail.

1. In **Drawing checks → Drawing packages → Add package**, leave **Discover packages from drawings** selected. You don’t enter phrases or list the packages in advance.
2. Under **Look in**, choose a mapped **Field**, such as Zone or Phase. Or choose **Draw a package area…**, draw tightly around the label, and save the area for each layout you use.
3. Leave **Auto** to use PDF/SHX text first, then OCR. Choose **Save package**, then **Apply project rules**. Extract the drawings or choose **Refresh package groups** for PDFs already connected. Manual assignments and review decisions are kept.
4. In **Review**, filter by the discovered labels. Blank or unreadable values stay unpackaged. If **Review possible package lookalikes** appears, inspect the examples. The tool never merges similar labels automatically.

{pair package package-area|Choose a mapped field or draw a separate label area. Neither option adds a drawing check.}

> **Keep the terms distinct:** A drawing set is the PDFs for this review. Packages are groups inside that set. An expected list checks that specific PDF files are present.

# Add PDFs
Use one PDF per drawing. Keep source PDFs accessible so you can reconnect them later.

1. **Add or reconnect.** Choose **Manage drawings** to add PDFs or folders. Clear **Include subfolders** for a flat folder. For a saved review use **Reconnect original PDFs**, which accepts exact originals without adding or extracting new drawings.
2. **Find and organise PDFs.** Search by filename, drawing number or package. Filter by status or package. Tick individual rows, use the page checkbox, or **Select all filtered**. Choose a package **From project rules** or enter a drawing-set label, then choose **Assign package**. Manual and automatic packages can coexist; neither is required. **Remove manual package** leaves automatic matches intact. **Remove selected PDFs** removes them from the set, not from disk.
3. **Set the expected list if needed.** Choose **Done**, then open **Expected drawings**. Add filenames, **Paste list** or **Import CSV**, review the preview and choose **Save expected list**.
4. **Extract.** Select **Extract drawing data** for pending sheets. **Re-extract loaded sheets** resets old decisions; Review shows refreshed rows as they finish. The single-sheet rule skips multi-page PDFs.

**Review while loading:** **Start review while PDFs load** is on by default. Untick to connect only. Select **Review loaded drawings** when results arrive. Native text is read before OCR or graphics; final QA waits for the full set.

{img intake|Manage drawings: filter the list and see automatic and manual packages separately.}
{img timing-download|Use the timings report to compare the same set on local disk and on the project share.}

> **If intake stalls:** **Waiting for the browser** means DC Wizard has not received the files yet. Use **Stop waiting for folder**, then use **Choose PDFs** in smaller selections, or **Scan folder in app** where available. If that scan stalls, **Stop scan and load PDFs found**. **Stop loading PDFs** keeps connected drawings and flags unchecked files. **Retry skipped extraction** retries connected sheets. **Download last run timings** saves a diagnostic summary without filenames or drawing values.

# Track drawing progress

1. **Read submission progress.** Use the cards to see PDFs connected, sheets processed and work that needs attention. PDF loading counts files; extraction counts sheets. A green tick on loading can still have a separate skipped-files count. The status shows PDF text first, followed by OCR / graphics after the text pass completes.
2. **Inspect drawing progress.** Search by filename or page, filter **Needs action** or **Skipped**. Click **Preview** for evidence; use **Back to drawing progress** to return. Select **View full list** for detailed status and reasons. **Checked** means the rules ran; the separate **QA result** tells you if the sheet passed or needs review.
3. **Review while batches run.** Text checks are available even when other fields show **Waiting for OCR** or **Waiting for graphical checks**. You can resolve completed findings, but not sign off a partial sheet. Results remain provisional. Use **Retry skipped extraction** for a connected PDF, or select an unreadable/unconnected PDF again after fixing it.

{img intake-dashboard|The Add PDFs dashboard shows what is connected, extracted or ready for review. It replaces the unused PDF preview; open evidence as needed.}
{img progress-details|Per-drawing progress separates the completion of a check from its QA result.}
# Work while OCR runs

1. **Review the fields that are ready.** Text is read first, including native package labels. If the layout is known, review text findings while OCR and graphical checks queue. Key plan and north arrow checks run only after the text pass. Partial sheets cannot be signed off.
2. **Prioritise OCR** moves a matching filename, drawing number, or known package ahead of queued work. The text pass always finishes first. Required text fallback and graphical checks run before optional package OCR.
3. **Extraction performance.** Choose 2/4/6 text workers (default 6), 1/2/3 independent PDF parsers (default 3), and 1/2 OCR workers (default 1). **OCR and graphical renders** reuses nearby same-resolution crops by default; choose **Render each crop separately** to compare a reading. The 256/512 MB memory cache lasts for the session. Optional **Local disk staging** copies verified connected PDFs into a private local scratch folder (4 GB maximum); shared reviews still use original drawing identities. Clear staging when finished; manually remove the named scratch folder after an unexpected close. **Download last run timings** separates PDF rendering, image preparation, OCR and graphical matching.
4. **Finish or resume.** After stopping, use **Extract drawing data** for pending new sheets and **Retry skipped extraction** for unfinished re-extractions or failed reads. Old results cannot be approved as current. Keep the original PDFs if you create an optional recovery copy.

{img ocr-workers|Worker counts and memory budget are remembered by this browser; disk staging is opt-in each session.}
{img ocr-live|Re-extraction allows Review of refreshed sheets while previous results stay hidden.}

# Verify a field manually

1. **Open the field that needs verification.** Select Waiting for OCR or expand a conflicting reading in Review → Drawings and choose **Verify manually**. The tool never chooses an OCR value just because it passes QA. Competing plausible readings are shown together.
2. **Read the mapped PDF crop.** Enter the printed value and your name, or explicitly tick **Confirm the field is blank on the drawing**. Choose **Verify value**. For revision history, enter the latest printed revision and, if visible, its predecessor.
3. **Check the result separately.** A conflicting QA reading cannot pass until verified. Verification records the value, alternatives, reviewer and time. The field can still fail its actual drawing rule. Waiting OCR cannot overwrite verified values.
4. **Keep the record.** Shared decisions are saved centrally; a local recovery copy is optional. In the HTML QA report, open **Manually verified fields** to see the recorded details for the drawing.

{img reading-conflict|Read the actual PDF crop, compare the competing native and SHX readings, and record the printed value and reviewer.}

# Review
Quick review uses your selection or filters, not just the current page.

1. **Find the right work.** Select **Blocking**, **Warnings**, or both. In **Drawings** you can also filter **Waiting for OCR / graphics** or **Passed**. The tick and outline mean a filter is selected; the badge colour and label show a result. Read **Active filters** and the result count to see exactly what’s in view.
2. **Start Quick review.** Tick rows to review the selection in this view, or leave them unticked to review all filtered results. The button shows the count. While active, filters stay visible but locked. Select **Quick review active · Exit** to change them. **Issues** steps through checks; **Drawings** steps through PDFs, including clean sheets. **Skip open warnings** leaves them unchanged. **Back to Issues / Drawings** returns to the list.
3. **Inspect and decide.** Expand a drawing to see **Expected**, **Recorded on drawing** and the mapped PDF crop when available. Correct the recorded value, reject, or **Approve exception** with a reason. Reject closes the check panel (or advances Quick review) but keeps the finding blocking; rejected rows are pale red. **Review all similar…** previews equivalent issues before a batch decision.
4. **Confirm separately.** Use **Mark drawing reviewed** on a clean sheet. Resolve skips and check **Drawing set readiness** below the grid. It separates drawing checks from the register comparison. Use **Retry package scans** for grouping failures; drawing decisions stay unchanged.
5. **Export or recover.** Use **Export draft QA report** to send findings; use **Export failed or rejected CSV** in Issues for data import. **Manage exports** changes export columns only. **Recovery options → Save review backup** is optional, not a QA step.

{img review-filter-empty|With Blocking and a search still active, zero matches does not mean there are no PDFs. **Clear search only** keeps Blocking; **Clear filters** resets the Issues view. In Drawings, use **Show all drawings**.}

{pair review-status review-signoff|Left: badges show results; ticks show the selected filters. Right: the footer separates the two QA results and explains sign-off readiness.}

# Sheet review and field results
The drawing stays visible beside the compact review panel. QA outcome colours are independent of the mapping colours on the PDF.

1. **Read the colours.** Green = passed, including **Passed · approved exceptions**; amber = open warning; red = blocking or rejected; blue = waiting. Metadata is labelled **Metadata · not checked** or **Metadata · verified**, not a QA pass.
2. **Move through the list.** Open **Sheet review** and use **Previous sheet**, **Next sheet** or **Back to register** above the PDF. Navigation follows the starting filtered drawing list, even across single-page PDFs. **Fit sheet**, **Fit title block**, pan and zoom are separate viewing controls.
3. **Review directly.** Click a field’s status badge to open its check, inspect the PDF evidence and approve or reject. A blocking exception requires a reason. Approval closes the check and turns the applicable field green; click it again to see the recorded decision. Rejected and unresolved findings remain blocking.
4. **Verify a reading.** Click a mapped field with no check or choose **Verify manually** to read the actual PDF crop and confirm the printed value. Metadata stays metadata; unrun required checks cannot be turned into a pass. The layout panel still allows reassignment and re-extraction.

{img review-coloured-grid|The rejected drawing is pale red; individual fields show their own check results.}

{img sheet-approval-review|Approved exceptions are green with the original finding and approval retrievable. A manually verified metadata field is neutral.}

# Send a QA report
Send one offline report rather than a spreadsheet and separate screenshots.

1. **Export in Review.** Choose **Export draft QA report**. If processing is still running, the report is a snapshot of the results available so far; pending drawings are not passes. Keep the original PDFs connected if you want evidence crops. Open the downloaded HTML in Edge.
2. **Find the action.** **Action list** opens on **Failed** when there are failures. Click a drawing to see each reason, expected and observed values, and the highlighted title-block crop when available. Metadata-only findings explain the comparison instead.
3. **See the full picture.** Use **Drawing register**, **Passed** or **All drawings**. In a completed report, Passed includes recorded approved exceptions; filter Exceptions to see their original findings and decisions. Search or filter by check or package. Warnings, exceptions and not-checked filters include secondary findings even on failed drawings. Drawing-check results and register results are shown separately. If Compare ran, use **Register differences** to find its unmatched drawings and mismatched fields. Read **Coverage and exclusions** before relying on the report.
4. **Share the snapshot.** The HTML contains crops, not whole PDFs. Send it through the approved project channel. Use **Export data CSV** only for data import; **Compare** still has its own exports.

{img qa-report|An actual draft HTML report. Drawing-check results and register comparison are labelled separately.}

> An HTML report is read-only. Shared drafts and verified final reports are labelled. Missing crops never hide the check result.

# Compare
The **Reference register** tab within Compare checks submitted drawings against a mapped register. Optional unless set to **Required for submission** in project rules.

1. **Map the register.** In Drawing checks → Reference register choose Excel or CSV; map worksheet, rows, drawing number and fields. Use mapped register. Saved mapping shows the source, scope and mappings. Set Optional or Required for submission, then save or publish.
2. **Find paired drawings.** All PDFs lists the extracted set. Paired shows unique register matches; All fields match and Field differences split them. Reference only shows rows with no submitted PDF.
3. **Inspect values.** Select a drawing and compare Reference register with Extracted from PDF. Switch between Differences only and All fields. Click a PDF value to inspect it; Back to comparison retains your selection.
4. **Investigate unpaired drawings.** No match means fields are not compared. Needs review includes duplicate or unverified numbers/readings. Check what DC Wizard read samples both sides, including mapped columns and scope. Use Export comparison Excel if needed.

{img compare|Select a paired drawing on the left. Here Revision is P02 in the register and P01 on the PDF.}

> **Vandelay:** A prepared issue-register export can support membership checks. This is not a live DDI status audit or a combined PDF index check.


# Compare previous submissions
This optional Compare tab uses the verified central Issue Register. It does not carry forward previous QA approvals.

1. Open a published project and start the current submission. Extract the new drawing set and resolve unidentified numbers.
2. Choose **Compare → Previous submission**. Select **Load / refresh completed submissions**, then choose the completed QA record to compare against.
3. Filter **New drawing**, **Revised**, **Unchanged**, **Same revision · PDF changed**, **Missing from current set**, or **Needs review**. Pairings use drawing numbers. A missing result is provisional while identities or intake are incomplete; partial submissions can intentionally omit sheets.
4. Select a drawing to see previous/current revision, comparable mapped fields and PDF identity. A changed SHA-256 hash proves the PDF bytes changed, not that its design or graphical content changed. For visual evidence, use the existing Compare previous PDFs option in Review. Export comparison CSV if needed.

{img previous-submission|The new Previous submission tab separates current and historical drawings and records the reason for each outcome.}

> Reference register comparison remains a separate tab. A new submission starts fresh; previous completion is a comparison baseline only.

# Corrected drawings
Keep the submission intact when the design team returns corrected PDFs.

1. In **Review** or **Add PDFs**, choose **Upload corrected drawings**. Pick only the revised single-sheet PDFs. Readings are prepared separately; current drawings are untouched.
2. **Confirm the match.** A unique extracted drawing number is suggested. If there is no unique match, search for the intended drawing. Enter a reason if its number differs. Unreadable or unchanged PDFs cannot silently replace an original.
3. **Replace & recheck.** Confirm the replacements. The latest PDF becomes active and its approvals reset. Unchanged drawings retain their reviewed status unless cross-drawing checks now find a new issue.
4. **Check history and sync.** Use **Correction history** for previous findings, versions, reviewer and time. On shared reviews any active reviewer can upload. Put corrected PDFs where colleagues can reconnect them. If two corrections conflict, the prior version remains active until a reviewer explicitly uploads the intended correction again. No completed record is overwritten.

{img corrected-drawings|Match each corrected PDF with its existing drawing before replacing it.}

> **Example:** 20 of 1,500 drawings fail. Upload those 20 replacements, not the other 1,480. Review the new findings and complete the same submission when ready.

# Optional: Set up the review team
A solo project can have no team. Set up a team before publishing when more than one person will review the drawings.

1. From the welcome page, choose **Review team → Manage review team**, or open **Project setup → Manage project → Team**. Add people once or use **Paste list**, then **Save team list**. Names from saved or imported profiles appear automatically. This reusable list is local to the browser.
2. In **Projects**, choose **Edit team** on the relevant project. Set each person to **Reviewer** or **Not assigned**. All active reviewers have the same capabilities. Select **Save project team**.
3. Use **Save project** in Project setup to export a portable JSON with the selected reviewers and layout settings. On another laptop, import it and check **Edit team**; you do not need to enter its people again.
4. A shared review copies the team when published. Later profile or directory edits do not silently change it. Names are self-declared and not Windows sign-in.

{img directory|Reusable review team directory. Choose membership separately in each project.}
{img team|Reviewers assigned specifically to the Riverside Works project.}

# Optional: Publish and assign
Use an approved shared project folder. The same folder synchronises reviews; there is no manual merge step.

1. **Prepare the drawing set.** Finish extraction, resolve file skips or explicitly exclude out-of-scope files, apply the rules and enter the expected PDF list. Put the original PDFs where reviewers can reach them.
2. **Publish once.** In **Review → Share this review**, confirm the team. Choose your name in **Publishing as** and select **Choose folder & publish**. Pick a dedicated empty folder on the approved share. At least one active reviewer is required.
3. **Assign work.** In **Assignments**, search or filter by package, select drawings, choose the reviewer, then **Assign selected**. Reassignment keeps earlier decisions. Use **Team members** in the live review to update its roster without altering the project setup.

{img publish|Choose which reviewer is publishing the session.}
{img assign|The Assignments view, with drawings and the person assigned to each.}

> **What is shared:** DC Wizard saves separate change records and rereads the folder while open. **Refresh now** checks immediately. Shared-folder permissions still govern file access; reviewer names are not authenticated.

# Optional: Review and issue
Assignments organise the work; they do not restrict permissions. Any active reviewer can assign, approve, export and complete the submission.

1. **Join.** At startup, expand **Continue a review → More review options** and select **Open shared review** (also available in the workspace), open the same folder and choose your name. If you have solo work on screen, use **Save and switch** if you need it later. From **Add PDFs → Manage drawings**, reconnect the original PDFs. Use **Upload corrected drawings** to replace a version. **My assigned drawings** filters the list; **Show all drawings** restores the complete set.
2. **Review and sync.** Record decisions against the PDF evidence. Check **Last synced** and use **Refresh now** after handovers or connection problems. Any active reviewer can resolve **Sync conflicts** and held actions; do not assume the most recent visible action won.
3. **Verify the output.** Shared working exports are **Draft**. Any active reviewer can verify and download a full QA report once the expected PDFs, checks, confirmations and sync are clear. For a registered submission, use **Complete submission** separately.

{img queue|My assigned drawings filters the worklist; final QA covers the whole submission.}

> **HDR pilot:** Use the same build on two managed Edge laptops and the actual Windows share. Open the project on laptop two, confirm membership carries across, try simultaneous saves, test reconnect/failed sync, and have a second reviewer finish after the publisher closes the app. Do not treat this pilot as formal sign-off.

# Shared project and versioning
The master folder is for DC Wizard records. Reference spreadsheets or online workbooks remain in their original location.

1. **Publish the setup.** In Project setup, choose **Publish to project folder** and select a dedicated folder on the approved share. DC Wizard creates **Project Profile**, **Example Drawings**, **Issue Register** and **HTML Reports**. Give profile publishers and reviewers the required folder permissions.
2. **Open the latest.** Select **Open shared project** or a shared recent project. Choose **Start a new submission** and add only that submission’s PDFs. Reconnect the reference register through the existing Compare workflow. Set expected filenames before completion.
3. **Keep a review pinned.** **Check for newer project setup** checks the shared folder. Updating an in-progress solo review clears results and decisions, but keeps connected PDFs. For a shared review use a new published review to adopt changes. Save an optional recovery copy before switching if you need the old work. Completed records keep their original project and standards versions.
4. **Reconnect if needed.** Reopen the project folder or select it when asked. An unavailable folder is not a verified latest version. If the setup example is missing, choose a replacement PDF in Project setup and republish.

{img project-launch|Projects, standards profiles, review team and review recovery have separate areas; the drawing set never loads automatically.}

# Complete a submission
A draft report can be exported at any point. A completed submission is a separate, checked record of the drawings reviewed.

1. **Clear blockers.** Check every expected PDF, reconnect the sources, resolve findings by correcting and rechecking or explicitly approving an exception, and mark them reviewed. Approved exceptions count toward completion; skipped, rejected or genuinely unchecked requirements do not.
2. **Verify required Compare.** If required, every submitted drawing must match. Reselect the current local/network register or let DC Wizard re-read the connected direct link. Changed required data blocks completion. For a shared review, load the register before publishing; if it changes, update and republish the review. Optional Compare does not block; the QA report records whether you ran it and any differences found.
3. **Record it.** In Review choose **Complete submission**, confirm the name/package, purpose and reviewer, and select **Save QA completion**. In a shared review any active reviewer can complete. DC Wizard lists accepted exceptions and retains the reason, reviewer and time. The completion reviewer attests unnamed local decisions. Retry if saving is interrupted. **QA complete** does not mean issued.

{img complete-submission-exceptions|The completion dialogue shows accepted findings and the named reviewer. Required Compare still checks the reference file without changing it.}

# Drawing Issue Register
Open **Issue Register** from a shared project. Use it to answer both “what is the latest revision?” and “what was checked together?”

1. **Latest by drawing** shows the newest completed entry for each drawing. A partial reissue changes only the drawings included in that later submission.
2. **Submission history** lists each completed set. Expand the drawing list or download the linked final HTML report. Use **Refresh** to read changes from the project folder.
3. **Check distribution scope.** The final report covers the entire submission, not just the current filters. Before sending one outside the review team, test the intended open/download route with a fictional report and confirm the recipient may see the full record. The completed report also records approved exceptions.

{img issue-register|Latest by drawing shows the revision, submission and saved QA report.}


# Optional: Review recovery
Recovery is separate from project setup, shared review and submission completion.

1. **Normal shared reviews.** Open the project and shared review, reconnect PDFs and continue. Decisions are synchronised centrally. Do not create a backup as a routine step.
2. **Save a recovery copy if needed.** In the toolbar select **Recovery options → Save review backup**. This exports the review data, extracted values, layout mappings and decisions separately from the shared record.
3. **Restore a recovery copy.** Use **Recovery options → Open review backup** or the welcome screen's **More review options → Open review backup**. A backup opens as a local review, not a live shared review. Leave a shared review before restoring.
4. **Reconnect the evidence.** Keep and reconnect the original PDFs. This copy does not contain the drawing PDFs; it is not a completed QA record or a substitute for the central Issue Register.

{img review-recovery|The optional Recovery options dialog keeps backup and restore away from the normal submission workflow.}

> **Example:** Move an unfinished solo review from one laptop to another without starting from scratch. For a shared review, open the shared folder instead.
