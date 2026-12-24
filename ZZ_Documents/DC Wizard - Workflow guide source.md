# Standards and projects
Set up the rules once. Reuse them across projects with different drawing layouts.

{flow Standards profile|Rules and required fields|Project|Mapped layouts, team, register|Submission|PDFs and review decisions}

1. **Manage profiles:** create or import reusable drawing checks. Select **Save profile version**; export JSON if you need a portable copy.
2. **Create project:** choose a standards version (or project-only rules), name the project and save it.
3. **Apply changes deliberately:** check the active version. Apply a different version to an empty drawing set, then run preflight and save.

{img standards-usage|The green card shows the standards actually in use. Browsing another profile does not change them.}

{img project-create|Choose the standards profile when creating the project.}

> **Example:** Buckingham and Vandelay can use the same company rules but have different title blocks, registers and teams.

# Project setup
Tell DC Wizard where the information sits on a typical drawing.

1. Open or create a project. Under **Title block layouts**, choose a representative setup PDF.
2. Select **Set title block area** and draw around the block. Select a field in **Mapped fields & OCR**, then draw a box around its value.
3. Use **Test setup drawing**. Fix the capture or reading mode if needed, then **Save layout** and **Save project**.

{pair setup magnifier|Map the actual printed value. Pause over small text to magnify it.}

{img field-purpose|Add field sits inside Mapped fields & OCR. QA fields are checked; metadata is collected but not checked by drawing rules.}

> **Example:** Map the drawing number S-2000-A100.5.0, its title, revision and status. Include the whole value, not its label or the next field.

# Add multiple title block layouts
Keep all layouts in the same project. Each layout has its own example PDF and field positions.

1. Select **+ Add layout**. Name it, select a sample PDF and choose **Add & map fields**.
2. Map and test fields, then **Save layout**. Every saved layout and PDF is remembered on this computer.
3. Set the default and identify specialists. Use **Save project file** (or **Publish project** for shared).

{img add-layout|1 Name it. 2 Choose the PDF. 3 Add & map fields.}

{pair layout-selector explicit-default-layout|Save project file updates the single portable file. Select a card to edit that layout.}

> **Example:** A1 Default, A1 Civils and A0 Default can all belong to one project. Do not stretch an A1 mapping to fit a differently arranged A0 sheet.

# Layout recognition
Identify which layout to use before extracting drawing fields.

1. Open the specialist layout and **Identify this layout**.
2. Use a reliable filename prefix or map an exact text label. If using both, both must match. Save the layout and project.
3. If no unique layout can be identified, filter **Show unassigned drawings**. Choose the correct layout and **Assign and re-extract**.

{flow Read PDF size|A1|Check specialist label|MECHANICAL?|Choose layout|Mechanical if uniquely matched}

{pair layout-recognition layout-preflight|Left: recognition rules using a mapped label or prefix. Right: preflight shows why each layout was selected.}

> **Default rule:** Use the default only when compatible specialist layouts are ruled out. Missing, unreadable or ambiguous identifiers need manual assignment; do not guess.

# Test layout readiness
Test a few representative PDFs before loading thousands.

1. Open **Project preflight**. It checks all saved setup PDFs automatically.
2. Expand anything marked **Needs attention** or **Verify readings**. Fix missing captures, samples or unreadable values.
3. Test again; add up to 12 known good/bad sample PDFs without adding them to your submission.

{img setup-readiness|Ready = the expected layout and required native readings were found; this is not a submission QA pass.}

{flow Test example|Read and identify|Fix problems|Map or replace PDF|Retest|Ready to load}

{img manual-layout|In Sheet review, change the layout for a single page or return to automatic recognition. The manual choice is remembered for that exact PDF page.}

# Drawing checks
Define what a correct drawing looks like.

1. Select **Add check**. Choose a field, severity and rule.
2. Use **Build from examples**: paste up to 50 correct examples (one per line) and choose **Build draft**. Edit the proposed segments and separators.
3. Run a sample test on correct and incorrect values. **Save check**, then **Apply project rules**. Save or publish your project.

{flow Segment 1|S|Segment 2|2000A|Segment 3|A100.5.0}

{img check-examples|Numbered segment cards show separate format rules and the separator before each subsequent segment. Help: masks and drawing codes explains the symbols.}

{img rules-applied|Rules applied means the checks are active. After extraction, Apply rules & recheck drawings reuses existing data. Save the project to keep them.}

> **Example:** If segment 1 is S, require 1000–2000 for segment 2 with an optional A suffix. A draft cannot infer every conditional rule from examples; verify it yourself.

# Revision checks
Check the required revision format, and optionally flag skipped revisions.

1. **Add check → Revision → Revision format**. Choose a fixed format or select the mapped milestone/status field.
2. Expand **Build custom revision formats** to name a mask: P## for P01, @ for A–Z or C{N} for C1 onwards. Map each to exact printed stage values when using a status field. Test valid and invalid revisions.
3. Add **Warn if a revision was skipped** if required. Copy your configured revision format for a custom sequence. Save checks and apply rules.

{cards Pre-Final IFC|0.1, 0.10|Final IFC|1, 10|Redline|RL, RL1}

{img revision-format|Create a named custom format and test it against the printed status.}

> **Example:** P01 → P03 warns that P02 was skipped. Compound masks such as P##.## have no single sequence; without a reliable comparison the sequence is not checked. Invalid formats block.

# PDF filename checks
Check that the file's name agrees with information printed on that PDF.

1. Map the source fields on every applicable layout.
2. **Add check → PDF filename → Matches a combination of drawing fields**. Add the fields in order and specify their separators.
3. Check the preview, save the check and apply project rules. Test on extracted drawings.

{flow Drawing number|S-2000A-A100.5.0|Separator|space - space|Drawing title|Level 01 general arrangement}

{img filename-composition|The filename builder uses the effective extracted or verified values; the .pdf extension is handled automatically.}

> **Expected:** S-2000A-A100.5.0 - Level 01 general arrangement.pdf. A missing or unreadable source cannot pass. The tool reports differences; it does not rename PDFs.

# Drawing packages
Group drawings for filtering or assigning work, without creating extra QA failures.

1. In **Drawing packages → Add package**, choose **Discover packages from drawings**.
2. Under **Look in**, select a mapped field (e.g. Zone) or **Draw a package area…** for each applicable layout.
3. Save the package and apply rules. Extract or **Refresh package groups**. Filter by the discovered values.

{pair package package-area|Choose an existing mapped field or draw a separate label area. Leave Auto to read PDF text first and OCR if needed.}

{flow Extract label|Zone A / Zone B|Discover groups|No list needed|Review|Filter or assign}

> **Example:** Extract Zone A from 320 sheets and Zone B from 180. Group them automatically. Blank labels remain unpackaged; review lookalikes yourself. Manual package assignments can coexist with automatic ones.

# Add PDFs
Use one PDF per drawing. Use the PDF page count → Is a single-sheet PDF check to block multi-page PDFs.

1. Choose **Start submission** and enter **Milestone / Submission ref** (required). Package / discipline and issue purpose are optional. Then **Manage drawings → Choose folder & remember** to retain access on this device. Choose PDFs is also available.
2. Search or filter, tick rows or **Select all filtered**, then assign a manual package or remove selected PDFs from the drawing set.
3. Optional: add **Expected drawings** using a pasted list or CSV. Start extraction with **Extract drawing data** if it has not already started.

{pair start-submission intake|Left: declare the submission before adding PDFs. Right: Manage drawings connects, filters and assigns PDFs without deleting originals.}

{flow Add PDFs|Connect originals|Read text|Review ready fields|OCR and graphics|Finish remaining checks}

> **Review as you go:** Start review while PDFs load is on by default. If restoring a review, use **Reconnect saved folder**. If no folder is remembered on this device, choose it once. Reconnect accepts exact originals only, retaining checks and decisions.

# Track drawing progress
See what the tool has done and what still needs attention.

1. Read the four progress rows. A timed-out file shows Retry queued/running, not Skipped.
2. Filter **Needs action** or **Skipped**. Use **View full list** for reasons and **Preview** for PDF evidence.
3. Select **Review loaded drawings**. Switch back to Add PDFs at any time while processing continues.

{img intake-dashboard-reconnect|Saved extraction remains complete. Only PDF evidence needs reconnecting; select Reconnect saved folder. If access has expired, choose the folder again.}

{img progress-details|Loaded, Extracted and Checked describe processing. QA result says whether it passed.}

> **If progress stalls:** Stop waiting for the browser or stop loading; use smaller selections. Connected drawings are kept. A skipped or unfinished drawing is not a QA pass.

# Work while OCR runs
Review native text results first; slower image-based work continues in the background.

{flow PDF text first|Fast native readings|OCR and graphics|Only where needed|Complete|All required checks}

1. Open Review as soon as results appear. Expand **Drawing progress** or return to Add PDFs. Use **Prioritise OCR** to move work up the queue.
2. Under **Extraction performance → Automatic retries**, the fast pass uses 10s loading/text and 15s OCR. Timeouts retry at 60s, then 120s.
3. Start with 6 text workers, 3 PDF parsers and 1 OCR worker. Trial 2 OCR workers or **Reuse mapped title block** against the same drawings; compare **Download last run timings**.

{img retry-settings|Set timeout limits here. Changes apply to the next run. Restore defaults at any time.}

{img ocr-live|The summary shows each stage; expand Drawing progress for live counts and bars.}

> **Important:** Only exhausted timeouts are skipped; permanent read errors are not repeatedly retried. Partial results cannot be signed off. Local disk staging is optional; the title-block trial preserves OCR scale and graphic thresholds.

# Verify a field manually
Read the printed value yourself when OCR is waiting, uncertain or has exhausted retries.

1. Choose **Reviewing as** in Review. Open the field and click **Verify manually**.
2. Inspect the PDF crop and enter the actual value. The selected reviewer is recorded automatically.
3. Select **Verify value**. DC Wizard reruns the rule; pending OCR cannot overwrite your verified reading.

{img named-verification|The verification uses the selected reviewer without asking for a name again.}

4. After all retries, select **Manual review required** in Review or Add PDFs. Use **Open original PDF** or **Download original PDF**, choose the layout if needed, confirm each outstanding value or graphic, then **Verify & next drawing** confirms inspection.

{img manual-skipped|The manual queue includes only remaining failed sheets; existing extracted values are retained. Reconnect PDFs that could not be loaded.}

> **Manual verification is not approval.** A verified P01 still fails if P03 is required. The reviewer and verified values are recorded.

# Review
Use the fixed Review tabs to keep your place; the reviewer name stays visible.

1. Choose **Reviewing as** from the project team. For solo projects without a team, enter your name once.
2. Choose **Drawings** for the register or **Issues by drawing** for grouped findings. Expand rows or filter by check type; clear active filter chips if the list is empty.
3. Select rows or use filters, then **Quick review** opens findings and conflict crops automatically. Choose **Verify & next** (or Enter), or **Verify & stay**. **Sheet review** shows every field. Assign missing layouts first.

{img quick-verify-next|Quick review opens the crop automatically. Verify & next advances to the next check or drawing; a genuine failed rule stays visible.}

{img review-grouped|A-001 has three individual findings within one drawing group. Expand or collapse its row.}

> **Batch action:** Select page or all matching open warnings, then **Preview decisions** to approve, ignore or reject with a reason. Accept non-blocking reading warnings with a reason; they remain unverified exceptions. Required conflicting readings must be verified. **Review all similar** handles equivalent findings.

# Sheet review and field results
The PDF remains visible while you review its individual fields.

1. Choose **Sheet review** for the selected drawing. Use **Previous sheet**, **Next sheet** or the fixed **Drawings** tab. Fit sheet, fit title block and zoom control the view.
2. Click the field's status badge. Read the evidence, choose your name if requested, and approve an exception (reason required for blocking) or reject.
3. Verify an unread field manually if needed. **To review** lists outstanding checks. **Rejected** lists closed failures in red, with reasons; click a finding to view or change its decision. **Accepted exceptions** is green and collapsible. A rejected drawing needs correction before it can pass.

{status Passed / accepted|green|Warning|amber|Blocking / rejected|red|Waiting|blue|Metadata|grey}

{pair sheet-approval-review sheet-rejected-checks|Left: select a field, verify or record your decision. Right: open and rejected findings have separate sections with counts and reasons.}

> **Metadata is neutral:** verifying a metadata value does not make it a checked QA field. Unrun required checks cannot be approved as passed.

# Send a QA report
Give the design team one visual HTML report with the findings and evidence.

1. In Review → **Submission & exports**, choose **Export draft QA report**. Select screenshot evidence (failures only by default), then **Save QA report** or **Save & prepare email**. For email, enter To, Subject and Message, then **Download email draft (.eml)**. The HTML is attached; open the draft in your mail client and send it yourself.
2. Open the HTML in Edge. Filter the single drawing register; choose check columns and click a drawing or check to open evidence and the full rule. Hide evidence for a wider grid.
3. Check **Coverage and exclusions** and the separate register comparison result. Share through the approved project channel.

{pair review-fixed-tabs-submission qa-email-draft|The export area and prepared unsent email draft with the QA report attached.}

{img qa-report|Example HTML report using fictional drawings. It opens on failures when there are failures.}

> **Draft vs final:** A draft is a snapshot, not completion. The report contains mapped crops, not whole PDFs. Approved exceptions are counted separately within accepted passes; CSV is available for data import.

# Compare against reference register
Compare submitted drawings to a separate reference spreadsheet. This may be optional or required.

1. In Drawing checks → **Reference register**, select the Excel/CSV source and map the worksheet, drawing number and other columns. Set Optional or Required. Count tiles show expected drawings, duplicate numbers, blanks, outside scope and rows read; amber indicates data needing attention.
2. In **Compare → Reference register**, choose Paired, All fields match, Field differences or No match.
3. Select a drawing for reference versus PDF values. **Export comparison Excel** has Summary, filterable Drawing details and Field details, plus Similar references and Processing details. Raw CSV is for data imports.

{img compare-status|A ready reference register shows separate, colour-coded count tiles.}

{img compare|1 Select the paired drawing. 2 Reference register: P02. 3 PDF: P01.}

{status Fields match|green|Differences|amber|No unique match|amber}

> **Paired is not passed.** No match means fields have not been compared. Reference only shows register rows with no submitted drawing. Check duplicate or unverified numbers in Needs review.

# Compare previous submissions
Compare the new drawing set to an earlier completed QA record.

1. Open a published project, start a fresh submission and extract the new PDFs. Resolve unidentified drawing numbers.
2. **Compare → Previous submission → Load / refresh completed submissions**. Choose the completed record.
3. Filter and inspect new, revised, unchanged, missing or same-revision changed drawings. Export the formatted Excel workbook (Summary, Drawing details, Field details and Processing details), or CSV for data imports.

{img previous-submission|Compare current and previous revision, extracted fields and PDF identity for each drawing.}

{flow Prior submission|A-001 P01|Current submission|A-001 P02|Result|Revised}

> **Same revision, changed PDF:** A different file fingerprint means the PDF bytes changed, not necessarily the design. A missing drawing may be intentional on a partial submission. Previous approvals never carry into a new submission.

# Corrected drawings
Replace only the drawings that need fixing, without starting the submission again.

1. In Review → **Submission & exports**, or Add PDFs, choose **Upload corrected drawings**. Select the revised PDFs.
2. Confirm each matching drawing number. If the number differs, choose the intended original and give a reason.
3. Select **Replace & recheck**. Review the new findings. **Correction history** retains previous versions, findings and reviewer details.

{img corrected-drawings|Confirm the replacement before the active drawing changes.}

{flow Original set|1,500 drawings|Corrected PDFs|20 failed drawings|Recheck|1,480 unchanged + 20 updated}

> **Example:** Only 20 failed: replace those 20. Their approvals reset; unchanged drawings retain decisions unless new cross-drawing findings affect them. Shared reviewers must be able to reconnect corrected originals. Conflicting replacements require resolution.

# Optional: Set up the review team
Skip this section for a solo review. Everyone on the active review team has equal capabilities.

1. On the welcome page choose **Review team → Manage review team**. Add members or paste names, then **Save team list**.
2. In Projects choose **Edit team** for your project. Set each member to Reviewer or Not assigned, then **Save project team**.
3. Save the project. The team is copied into a shared review at publication; manage live membership there.

{img directory|Create the reusable team directory once.}

{img team|Select the people assigned to this particular project.}

> **Names are self-declared.** The project's folder permissions determine actual access; selecting a name is not a Windows login.

# Optional: Publish and assign
Use one approved shared folder so everyone sees the latest review decisions.

1. Prepare the drawing set and rules; an expected list is optional. Put the original PDFs where everyone can access them.
2. In Review choose **Share this review**, confirm the team and publishing name, then **Choose folder & publish**.
3. Open **Team & assignments**. See the whole workload; select a reviewer or filter by package, assignee and open issues. Select drawings and choose **Assign selected**.

{img publish|Publish once to a dedicated shared review folder.}

{img assign|The full-width tab shows assigned / unassigned drawings, each reviewer’s workload, filters and bulk assignment. Reassignments retain previous decisions.}

> **Example:** 100 outstanding drawings: assign 40 to Alex, 30 to Priya and 30 to Jordan. Shared-folder synchronisation reads everyone's changes; there is no manual merge.

# Optional: Review together
Join the same review, not separate offline copies. Recent projects distinguishes solo setup, published shared setup and the live shared review.

1. **Resume** the shared review in Recent projects, or use More review options → **Open shared review** and choose the same folder and your name. Reconnect saved folder, or choose the exact originals once on this device.
2. Select **My assigned drawings** or **Show all drawings**. The blue scope indicator shows the personal count out of the total, even in Quick review. **Save review** checks the shared folder; **Refresh now** also brings in changes.
3. Open **Team & assignments** to see everyone, regardless of personal scope. Resolve any **Sync conflicts**. All active reviewers have the same rights.

{cards Alex|40 drawings|Priya|30 drawings|Jordan|30 drawings}

{img queue|The personal blue scope indicator stays visible on Review. Final QA covers the full set.}

> **Example:** Alex finishes and closes DC Wizard. Priya can continue and complete the review. Test your real shared-folder permissions and simultaneous edits before a live project rollout.

# Shared project and versioning
Keep project setup and completed records in a central master folder.

1. In Project setup choose **Publish to project folder**. Select a dedicated approved folder.
2. Use **Open shared project** to load the latest verified project setup and **Start a new submission** to load a new drawing set.
3. Use **Check for newer project setup** if rules change. In-progress reviews stay pinned until deliberately updated; completed records are unchanged.

{cards Project Profile|Rules and settings|Example Drawings|Setup PDFs|Issue Register|QA records|HTML Reports|Final reports}

{img project-launch|Recent projects distinguishes solo setup, shared project setup and live shared reviews; Resume opens the authoritative review.}

> **Reference register:** stays where it is (file or supported live link). If the central folder is unavailable, the latest version cannot be verified. Do not proceed as if a cached setup were current.

# Complete a submission
Create a permanent QA record after all mandatory checks are resolved. For an unlinked shared review choose **Link / publish project**; the drawings and decisions stay intact.

1. Check readiness: all loaded PDFs connected, checks run, blocking findings resolved and review confirmations complete. Use **Mark eligible drawings reviewed** for a confirmed batch. An expected list is optional; without it, QA covers the loaded drawings only.
2. If register Compare is required, verify the current reference file or live link and resolve differences. Optional Compare is recorded but does not block.
3. In Review → **Submission & exports**, select **Complete submission**. Your milestone / submission ref and any optional package or purpose are carried forward. Confirm the reviewer, then **Save QA completion**. Retry if interrupted.

{img complete-submission-exceptions|The dialogue lists accepted exceptions and the reviewer. Optional comparison differences do not block completion. Unnamed local decisions are attested by that person.}

{status Approved exception counts|green|Rejected / unverified|red}

> **Example:** P02 is accepted against a P03 rule with a recorded reason. It counts towards completion, but the original finding, decision, reason, reviewer and time remain in the report and Issue Register. QA complete does not mean issued. Shared reviews also require current synchronisation; any active reviewer can complete.

# Drawing Issue Register
Find the latest checked revision and the history of each completed submission.

1. Open **Issue Register** from the shared project.
2. Choose **Latest by drawing** or **Submission history**. Search by submission reference, milestone or package; expand history to see the original drawing set.
3. Select **Download final QA report** for its evidence and decisions. Refresh to read the latest records.

{img issue-register|The latest revision, completed submission, reviewer and linked HTML report are recorded centrally.}

{flow Submission 01|500 drawings|Partial reissue|5 updated drawings|Latest register|495 unchanged + 5 updated}

> **The report covers its entire completed submission.** Before sharing outside the team, check the recipient may see the full record.

# Optional: Review recovery
Normal reviews autosave. Click **Save review** at the top to confirm your progress before closing.
 
{img save-review|Local review: a green timestamp appears after the browser has saved the review. If saving fails, use Recovery options.}

1. For solo work select **Resume last review**. If it was published as shared, Resume opens the live shared review instead. Choose Reconnect saved folder or reconnect the original PDFs.
2. For shared work, **Save review** checks the shared folder. Reopen the same shared review and choose your name.
3. For an optional portable recovery copy, select **Recovery options → Save review backup**.
4. Restore via **Open review backup**, then **Reconnect original PDFs**. A backup restores data and decisions, not the PDFs or live shared connection.

{img review-recovery|Optional backup and restore are kept outside the day-to-day submission workflow.}

{flow Optional backup|Save recovery copy|Restore on laptop|Reconnect originals|Continue review|Not a completed record}

> **Example:** Move an unfinished solo review to another laptop. If the review is shared, simply open the shared folder rather than restoring a backup.


# Advanced drawing rules
Build reusable rules that apply only to the appropriate drawing types.

1. **Drawing number → Matches a segmented format.** Choose multiple ranges and exclusions, joined parts (no separator) for an optional floor, or alternative formats. Add AND/OR conditions on earlier segments.
2. **Add check → Applies a conditional field rule.** Choose matching conditions, then the requirement. Example: Status S3 AND number VAA01-E-* requires revision P##. If the combined conditions are false, the check is not applicable.
3. Add whole-submission rules only where needed: unique PDF filenames, page-count range, numbered groups with reserved codes, associated drawings, or previous revision progression.

{flow Normal sheet|01|Optional floor|1 + 01 = 101|Excluded values|11–54 except 20, 30, 40, 50}

{img advanced-conditional|The conditional check editor specifies the relevant drawings and required format separately. Use Test on extracted drawings before applying.}

> **Remember:** A partial drawing issue is not an uninterrupted numbering group. Only enable sequence checks when all relevant drawings are included. An unread field or unavailable prior drawing set is not a pass. Optional prior comparisons can be warnings. ACC document-link verification and non-PDF model QA are separate capabilities.
