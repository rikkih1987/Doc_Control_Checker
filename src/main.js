import {needsManualReview,skippedManualFields,finishSkippedReview} from './manual-skipped-review.js';
import {installReleaseStatus} from './release-status.js';
import {fieldReviewStatus,rowRejected,drawingReviewStatus,fieldReviewIssues,reviewCheckBlocker} from './field-review-status.js';
import {replacementMatches,replacementRecord,deriveReplacementSnapshot,rawDrawingNumber,oldDrawingNumber} from './drawing-replacements.js';
import {writeSharedReplacements,writeSharedProjectLink} from './shared-review.js';
import { openStandardsManager } from './standards-controls.js';
import { addStandardsVersion, adoptStandards, hasProjectOverrides, latestStandards, mappedFieldPurpose, parseStandardsProfile, standardsFields, standardsRules, standardsUsage, projectType } from './standards-profile.js';
import { digest, findPublication, latestDrawings, latestPublication, listSubmissions, loadPublishedExample, loadPublishedLayoutExamples, openProject, publishProfile, readSubmissionReport, savePublishedExample, saveSubmission, submissionBlockers, submissionDrawings, submissionExceptions, submissionIdentityFindings } from './project-register.js';
import { drawingNumberKey } from './drawing-identity.js';
import { recogniseLayout, layoutSizeCompatible, layoutDefaultKind, defaultLayoutConflicts } from './layout-recognition.js';
import { AUTOMATIC_LAYOUT, manualLayoutAssignment, resolveManualLayout } from './manual-layout.js';
import { uniqueExtractionQueue, reviewFresh, interruptedReExtraction } from './reextract-review.js';
import { profilePreflight, setupFieldReadiness } from './profile-preflight.js';
import { openLayoutRecognition, openProfilePreflight } from './layout-recognition-controls.js';
import { captureQaEvidence, exportQaReport } from './qa-report-export.js';
import { makeQaEmailDraft, qaMailto } from './qa-email-draft.js';
import { buildSubmissionDetails, submissionReference } from './submission-details.js';
import { recentWorkspaces, rememberWorkspace, usableFolder, sharedResumeTarget } from './recent-workspaces.js';
import { loadingCoverage, runDrawingBatches } from './drawing-batches.js';
import { createDrawingPipeline, deferDrawingOcr, requireDrawingOcr } from './drawing-pipeline.js';
import { drawingProgressItems, progressPageKey } from './drawing-progress.js';
import { processingStages, processingGlyphs, processingLabels, processingPercent } from './processing-stages.js';
import { renderDrawingProgressDialog } from './drawing-progress-dialog.js';
import { createIntakeDashboard } from './intake-dashboard.js';
import { createPdfDiskStage } from './pdf-disk-stage.js';
import { createPdfByteCache } from './pdf-byte-cache.js';
import { installPerformanceChoice, reviewPublishThreshold } from './text-performance.js';
import { installOcrWorkerPreference } from './ocr-worker-preference.js';
import { checkDependencies, currentManualOcrVerification, mergeOcrFields, rowAwaitingOcr, verifyWaitingOcrField, isGraphicalField, mappedReading, uncertainReading, pendingReadingLabel } from './ocr-review.js';
import { createDrawingTimings } from './drawing-timings.js';
import { loupeCrop } from './capture-loupe.js';
import { runPdfIntake } from './pdf-intake.js';
import { openDrawingManager } from './drawing-manager.js';
import { combinePackageNames, drawingManagerRows, manualPackageLimit, packageKey, setAutomaticPackages } from './drawing-manager-model.js';
import { createPdfCache } from './pdf-cache.js';
import { scanPdfFolders } from './folder-scan.js';
import {mergePdfFolderSources, matchingPdfFolders, savedPdfFiles} from './pdf-folder-reconnect.js';
import { action, createManagementDialog, el, field, group, openListDialog } from './list-dialog.js';
import { editProfileTeam, editTeamDirectory } from './review-team.js';
import { collectTeamDirectory, normaliseProfileTeam, personKey, resolveProfileTeam } from './team-model.js';
import { createSharedReviewControls } from './shared-review-controls.js';
import { sharedSheetKey, sharedSheetReviewBasis } from './shared-review.js';
import { applySharedReviewState, captureSharedBaseline } from './shared-review-projection.js';
import { createReviewControls } from './review-controls.js';
import { compareReviewText, matchesReviewFacets, matchesReviewKinds, matchesReviewSearch, reviewDrawingGroup, isQuickReviewCandidate } from './review-workbench.js';
import { createBatchOcr, whileDrawingActive, withDrawingDeadline } from './drawing-deadline.js';
import { retryTimeoutMs, installRetryTimeoutPreference } from './retry-timeouts.js';
import { encodeSetupDrawing, readProfileDrawing, serialiseProfileDrawing } from './profile-drawing.js';
import { layoutSetupMap, layoutSetupEntries, updateLayoutSetup } from './layout-setup-drawings.js';
import { fetchReferenceFile, referenceAddress } from './reference-link.js';
import { makeManageExports } from './manage-exports.js';
import { makePackageControls } from './package-controls.js';
import { openPackageAreaDialog } from './package-area-dialog.js';
import { packageAreaOptions, packageLayoutKey, packageLookalikes } from './drawing-packages.js';
import { checkEvaluationBlocker, checkRuleSummary } from './check-builder-model.js';
import { makeDrawingCheckBuilder } from './check-builder.js';
import {drawReferenceStatusMetrics} from './reference-status.js';
import { compareAgainstReference, comparisonFieldDisplay, drawingOutcomes, explainDrawingDifference, fieldOutcomes, searchComparison } from './reference-comparison.js';
import { describeReadSource, ocrConfidence, readingConflictText } from './ocr-evidence.js';
import { createOcr, createSheetRenderScope, extractPage, openPdf, setPdfParserCount, resetPdfParsers, previewViewport, readLayoutLabelText, readLayoutLabelOcr, readPageEvidence, readPrintedSize, renderPreview, renderRegionPreview, classifyDrawingPackages } from './extraction.js';
import { isAdvancedSetKind, canonical, captureFields, checkConfiguredDrawings, checkRegister, defaultRules, extractionFields, filenameCheck, fields, ocrSuggestion, parseRules, requiresSinglePage, reviewFields, ruleFieldKey, singlePageIssue, valueOf } from './checks.js';
import { download, matchTemplate, parseTemplate, saveJson, toCsv, workspaceKey } from './templates.js';
import { createReferenceComparisonWorkbook, createPreviousComparisonWorkbook, downloadComparisonWorkbook } from './comparison-workbook.js';
import { addCoverageColumns, exportRegister, openReferenceRegister, parseSession, readMappedReference, referenceMappingForBook, saveSession, suggestedReferenceColumns, validateExportHeadings } from './register-files.js';

import { comparisonModes, parseReferenceMapping } from './reference-mapping.js';
import { summariseSubmissionComparison } from './submission-comparison.js';
import { installPreviousSubmissionCompare } from './previous-submission-controls.js';
import { drawSavedReferenceMapping, referenceColumnLetter as columnLetter } from './saved-reference-mapping.js';
import { expectedPdfNames, indexPreviousPack, issueReadiness, packCoverage, titleBlockBounds } from './issue-pack.js';
import { clearCheckpoint, readCheckpoint, readProfiles, writeCheckpoint, writeProfiles, readLayoutDraft, writeLayoutDraft, clearLayoutDraft, updateTeamDirectory, readStandardsProfiles, updateStandardsProfiles, readPdfFolderSources, updatePdfFolderSources, readRecentSharedWorkspaces, updateRecentSharedWorkspaces } from './checkpoint.js';
import { colours, fieldColour, isCustomField, readModes, titleBlockField } from './layout-fields.js';

import { blockingIssues, decisionFor, issueKey, openIssues, saveDecision } from './review-decisions.js';
import {createReviewerIdentity} from './reviewer-identity.js';
import { recognisePresence } from './key-recognition.js';
import { presenceFields, presenceLabel } from './presence-fields.js';
import { installHelp, updateStepHelp } from './help.js';
import { paperSizes, pdfSizeLabel, pdfPaperSize, sheetSizeField } from './sheet-size.js';

const ui = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
ui['capture-read-mode'].replaceChildren(...Object.entries(readModes).map(([mode, label]) => new Option(label, mode)));
ui['sheet-format'].append(...Object.keys(paperSizes).map(size => new Option(size, size)));
const resultsPanel = document.querySelector('.results');
const setupPanel = document.querySelector('.setup');
const intakeDashboard = createIntakeDashboard(ui, { drawingNumber: row => valueOf(row,'number'), onPreview: item => openIntakePreview(item) });

const newTemplate = (name = 'HDR title block', size = null) => ({
  version: 4, name, boxes: {}, fields: structuredClone(captureFields),
  presenceReferences: {}, criteria: [], size, historyOrder: 'top',
});
const exampleSizes = {
  A1: { width: 841 * 72 / 25.4, height: 594 * 72 / 25.4 },
  A0: { width: 1189 * 72 / 25.4, height: 841 * 72 / 25.4 },
};
let template = newTemplate();
let templateSource = '';
let templates = [];
let layoutSetups = new Map();
let legacySetupDrawing;
let layoutDraftKey, layoutDraftState = 'clean';
let layoutSaveSequence=Promise.resolve();
let rules = parseRules(defaultRules);
let baseline = null;
let comparisonViewed = false, referenceOutdated = false, comparisonCache;
let comparisonSource = '';
let comparisonFilter = 'all';
let comparisonSelected = '';
let comparisonFieldsMode = '';
let comparePdfTrigger;
let comparisonMapping = null;
let referenceStats = null;
let excludedReferenceNumbers = [];
let comparisonReviewIndex = -1;
let comparisonPage = 0;
let comparisonDrawings = [];
const comparisonPageSize = 100;
let referenceBook;
let referenceColumns = new Map();
let referenceModes = new Map();
let referenceName = '';
let referenceSelectionReady = false;
let referenceDraftPending = false;
let referenceDraftError = '';
let profileHandle;
let project, publication, projectPin, observedPublication, referenceRead, referenceInput;
let submissionDetails=null,reviewOriginId=crypto.randomUUID();
const projectStartup = () => document.body.classList.contains('choosing-project');
function enterWorkspace() {
  document.body.classList.remove('choosing-project');
  ui['project-launch'].hidden = true;
}
function resetProjectConnection() {
  project = publication = projectPin = observedPublication = undefined;
}

const newProfileOption = '__dumbledoc_new_profile__';
let missing = [];
let inputs = [];
let skippedLoads = new Map();
let excludedLoads = new Map();
const currentCoverage = () => loadingCoverage(packCoverage(inputs, results.filter(reviewAvailable), skippedLoads, excludedLoads), progressiveIntake);
// Set-level checks may run only once the entire declared drawing set is present.
const fullRuleScope = () => {
  if(progressiveIntake||currentCoverage().incomplete||excludedLoads.size)return false;
  const present=new Set(inputs.map(input=>canonical(input.name)));
  return !expected.some(name=>!present.has(canonical(name)));
};
const drawingRuleContext=()=>({fullScope:fullRuleScope(),inputs,previousByNumber:new Map((previousPack?.baseline??[]).map(row=>[canonical(row.number),row])),
  hasPreviousBaseline:Boolean(previousPack&&!previousPack.unread&&!previousPack.ambiguous?.size)});
const supportsFolderScan = typeof window.showDirectoryPicker === 'function';
let activeFolderScan, activePdfIntake, pendingFolderPicker;
let pdfFolderSources=[], pdfFolderSaveProblem=false;
const documents = new Map();
let activeDocument;
let runTimings, latestTimings;
const byteCache=createPdfByteCache();
const diskStage=createPdfDiskStage({onChange:drawDiskStage});
function drawDiskStage(){
  const mb=Math.round(diskStage.bytes/1024**2);
  ui['local-staging-status'].textContent=diskStage.active
    ? 'Local staging active · '+mb+' MB of 4096 MB · '+diskStage.name+(diskStage.failures?' · '+diskStage.failures+' cache failures; original files used':'')
    : 'Local staging off.';
  if(diskStage.cleanupFailures.length)ui['local-staging-status'].textContent+=' Remove leftover scratch folders manually: '+diskStage.cleanupFailures.join(', ');
  ui['local-staging-start'].hidden=diskStage.active;
  ui['local-staging-clear'].hidden=!diskStage.active&&!diskStage.cleanupFailures.length;
}
const openDrawingPdf = async (file, options = {}) => {
  const cached=options.knownHash && byteCache.get(options.knownHash,file.size);
  if(cached)runTimings?.record('pdfCacheHit',0);
  if(!cached&&options.knownHash&&diskStage.active){
    const staged=await withDrawingDeadline(()=>diskStage.get(options.knownHash,file.size),5000,{signal:options.signal}).catch(()=>undefined);
    options.signal?.throwIfAborted();
    if(staged){
      try{
        const opened=await openPdf(staged,{...options,knownHash:undefined,expectedHash:options.knownHash,ranged:false,cached:true,timings:runTimings});
        runTimings?.record('pdfDiskStageHit',0);
        return opened;
      }catch(error){options.signal?.throwIfAborted();await diskStage.delete(options.knownHash);}
    }
  }
  let stageCandidate;
  const opened=await openPdf(cached||file,{...options,...(cached?{ranged:false,cached:true}:{}),timings:runTimings,
    retainVerifiedBytes:(hash,source,data)=>{
      const start=performance.now();
      try{if(byteCache.put(hash,source,data))runTimings?.record('pdfCacheStore',performance.now()-start);}
      catch{/* Cache allocation is best-effort; extraction remains authoritative. */}
      if(diskStage.active&&options.stageOnConnect){
        try{stageCandidate=byteCache.get(hash,source.size)??new File([data],source.name,{type:'application/pdf'});}catch{}
      }
    }});
  return {...opened,stageCandidate};
};
const pdfCache = createPdfCache(openDrawingPdf,{pinned:entry => entry === activeDocument});
const pageCount = entry => entry.input?.pages ?? entry.pdf?.numPages;
const acquirePdf = (entry,signal) => entry.acquire ? entry.acquire(signal) : Promise.resolve({pdf:entry.pdf,release() {}});
let drawingManager;
let setupDocument;
let setupPage = 1;
let registerLinkStep = 'setup';
let pageNumber = 1;
const wholeSheet = { x: 0, y: 0, width: 1, height: 1 };
let zoom = 1;
let fittedArea = wholeSheet;
let activeField = fields[0].id;
let selectedResult;
let drawing;
let loupeFrame = 0;
let loupeTimer, loupeDetailTask;
let previewRevision = 0;
let previewTask;
let previewPage;
let previewTimer;
let results = [];
let busy = false;
let draftQaExporting = false;
const retryTimeouts = installRetryTimeoutPreference(ui,{isBusy:()=>busy});
const getOcrWorkers = installOcrWorkerPreference(ui['ocr-worker-count'],{isBusy:()=>busy});
const getRenderReuse=installPerformanceChoice(ui['render-reuse'],'hdr.doc-control.render-reuse.v1',[0,1,2],1,{isBusy:()=>busy});
const getTextWorkers=installPerformanceChoice(ui['text-worker-count'],'hdr.doc-control.text-workers.v1',[2,4,6],6,{isBusy:()=>busy});
const getCacheMb=installPerformanceChoice(ui['pdf-byte-cache'],'hdr.doc-control.byte-cache.v1',[0,256,512],256,{isBusy:()=>busy,onChange:mb=>byteCache.setLimit(mb*1024*1024)});
const getPdfParsers=installPerformanceChoice(ui['pdf-parser-count'],'hdr.doc-control.pdf-parsers.v1',[1,2,3],3,{isBusy:()=>busy,onChange:setPdfParserCount});
ui['local-staging-start'].addEventListener('click',async()=>{
  if(busy||diskStage.active)return;
  if(!supportsFolderScan){message('Local disk staging needs a browser that supports folder access. Memory caching remains available.');return;}
  if(!window.confirm('Use a private, approved local disk folder, not a shared or synced folder. DC Wizard will copy verified PDFs into a new temporary subfolder (up to 4 GB). If the browser closes unexpectedly, delete that subfolder manually. Continue?'))return;
  try{
    const root=await window.showDirectoryPicker({mode:'readwrite',id:'dc-wizard-local-staging'});
    if(busy||diskStage.active)return;
    await diskStage.start(root);
    message('Local PDF staging enabled for drawings connected from now on. Shared review data is unchanged.');
  }catch(error){if(error?.name!=='AbortError')message('Could not start local staging: '+error.message);}
});
ui['local-staging-clear'].addEventListener('click',async()=>{
  if(busy)return;
  const clean=await diskStage.clear();
  message(clean?'Local staging cleared. Original PDFs and review decisions are unchanged.':'Staging stopped. Delete the listed scratch folder manually.');
});
drawDiskStage();

let progressiveIntake, progressRun, recentReconnectSkips, recentIntake;
let reconnectFromDashboard=false;
let lastProgressPaint = -Infinity, lastProgressDetailPaint = -Infinity, progressPaintTimer;
const newProgressRun = options => ({ targets:new Set(), pageStates:new Map(), extracted:0, extractFailures:0, retryTimeouts:retryTimeouts(), ...options });
const reviewBusy = () => busy && !progressiveIntake;
const reviewAvailable = row => reviewFresh(row,progressiveIntake);
let step = 'template';
let filter = 'all';
let selectedRow;
let sheetReviewQueue=[];
let sheetReturnMode='drawings';
let columnDraft = [];
let columnsEdited = false;
let checkDraft = [];
let packageDraft = [];
let packageRunNeeded = false;
const sharedActive = () => Boolean(sharedReview?.active);
const sharedScope = row => !sharedActive() || sharedReview.inScope(row);
const sharedViewScope = row => reviewAvailable(row) && (!sharedActive() || sharedReview.inView(row));
const sharedWriteAllowed = row => reviewAvailable(row) && (!sharedActive() || Boolean(sharedReview.actor && sharedScope(row)));
let sharedReview, sharedBaseline, sharedPackId, sharedStale = 0;
let replacementHistory=[];
const pendingReplacementEntries=new Map();
let switchingWorkspace = false, verifyingFinal = false;
let rosterDraft = {members:[]};
const localReviewer=createReviewerIdentity();
const selectedReviewer=()=>sharedActive()?sharedReview.actorName:localReviewer.name(rosterDraft);
function requireReviewer(){
  if(sharedActive())return !!sharedReview.actor;
  if(selectedReviewer())return true;
  if(!rosterDraft.members.length){
    const name=window.prompt('Choose your name for this review (self-declared).','');
    if(localReviewer.declare(name,rosterDraft)){paintReviewerIdentity();return true;}
  }
  message('Choose your name in the Review tab before recording decisions.');
  document.querySelector('#reviewer-identity-select')?.focus();return false;
}
function configureDecisionReviewer(container){
    container.replaceChildren();
    const name=selectedReviewer();
    if(name){
      container.append(el('p','Reviewing as: '+name,'hint'));
      return ()=>{if(selectedReviewer()!==name)throw new Error('The active reviewer changed. Reopen this review action.');};
    }
    if(sharedActive()){
      container.append(el('p','Choose your reviewer name in the shared review before applying decisions.','hint'));
      return ()=>{throw new Error('Cancel this dialog and select your name under Reviewing as.');};
    }
    const members=rosterDraft.members.filter(member=>member.active!==false);
    const control=el(members.length?'select':'input');
    if(members.length)control.append(new Option('Choose your name',''),...members.map(member=>new Option(member.name,member.id)));
    else {control.maxLength=80;control.placeholder='Enter your name';}
    control.setAttribute('aria-label','Reviewing as');
    container.append(field('Reviewing as (required)',control),el('p','Your name is recorded on the decision.','hint'));
    return ()=>{
      const ok=members.length?localReviewer.select(control.value,rosterDraft):localReviewer.declare(control.value,rosterDraft);
      if(!ok){control.focus();throw new Error('Choose your name before applying decisions.');}
      paintReviewerIdentity();
    };
  }
function paintReviewerIdentity(){
  let mount=document.getElementById('reviewer-identity');
  if(!mount){mount=document.createElement('div');mount.id='reviewer-identity';mount.className='actions register-note';ui['shared-review-tools'].before(mount);}
  mount.hidden=sharedActive();if(mount.hidden)return;
  const members=rosterDraft.members,actor=localReviewer.name(rosterDraft);
  const signature=JSON.stringify([members.map(m=>[m.id,m.name]),actor]);
  if(mount.dataset.signature===signature)return;mount.dataset.signature=signature;
  mount.replaceChildren();
  const label=document.createElement('label');label.textContent='Reviewing as (self-declared) ';
  if(members.length){
    const select=document.createElement('select');select.id='reviewer-identity-select';select.setAttribute('aria-label','Reviewing as');
    select.append(new Option('Choose your name',''),...members.map(m=>new Option(m.name,m.id)));select.value=localReviewer.selected(rosterDraft);
    select.onchange=()=>{localReviewer.select(select.value,rosterDraft);paintReviewerIdentity();drawCheckReview();};label.append(select);
  }else{
    const input=document.createElement('input');input.id='reviewer-identity-name';input.maxLength=80;input.placeholder='Your name';input.value=actor;input.setAttribute('aria-label','Reviewing as');
    input.onchange=()=>{if(!input.value.trim()){localReviewer.reset();paintReviewerIdentity();return;}if(!localReviewer.declare(input.value,rosterDraft)){input.value=selectedReviewer();message('Enter a valid reviewer name.');return;}paintReviewerIdentity();};label.append(input);
  }
  mount.append(label);const note=document.createElement('span');note.className='hint';note.textContent=actor?'Verification and decisions use this name.':'Choose your reviewer once for this review.';mount.append(note);
}
let teamDirectory = [], directoryLoaded = false;
function setReviewRoster(value) {
  rosterDraft = {members:resolveProfileTeam(value,teamDirectory)};
  const count = rosterDraft.members.length;
  ui['review-team-summary'].textContent = count ? `${count} ${count === 1 ? 'reviewer' : 'reviewers'} assigned` : 'Optional for solo review; needed for shared assignments.';
}
function reviewRoster() { return rosterDraft; }
async function adoptProfilePeople(...rosters) {
  const updated = await updateTeamDirectory(existing => collectTeamDirectory(existing,rosters));
  teamDirectory = updated;
  if (!sharedActive()) setReviewRoster(rosterDraft);
}

async function openTeamDirectory(onClose) {
  if (!directoryLoaded) { message('The saved team list is unavailable in this browser.'); onClose?.(); return; }
  try {
    await adoptProfilePeople(rosterDraft,...profiles.filter(item => !item.archived).map(item => item.reviewRoster));
  } catch (error) { message(`Could not open the saved team list. ${error.message}`); onClose?.(); return; }
  if (busy || sharedActive()) return;
  const original = new Map(teamDirectory.map(person => [person.id,JSON.stringify(person)]));
  editTeamDirectory(teamDirectory, async value => {
    teamDirectory = await updateTeamDirectory(existing => {
      const current = new Map(existing.map(person => [person.id,person]));
      const ids = new Set(value.map(person => person.id));
      const merged = value.map(person => {
        const known = original.get(person.id);
        const latest = current.get(person.id);
        if (!latest || JSON.stringify(latest) === known) return person;
        if (JSON.stringify(person) === known) return latest;
        throw new Error('This person was changed in another tab. Reopen Team to refresh the list.');
      }).concat(existing.filter(person => !ids.has(person.id)));
      if (new Set(merged.map(person => personKey(person.name))).size !== merged.length) {
        throw new Error('This name was added in another tab. Reopen Team to refresh the list.');
      }
      return merged;
    });
    setReviewRoster(rosterDraft);
    storeSettings();
    scheduleCheckpoint();
    message('Reusable team list saved in this browser.');
  },onClose);
}
function openTeamMembers(profile, onClose) {
  if (busy || sharedActive()) return;
  const name = profile?.name ?? profileName;
  const current = name === profileName;
  const roster = resolveProfileTeam(current ? rosterDraft : profile?.reviewRoster,teamDirectory);
  return editProfileTeam({
    name, roster, directory:teamDirectory, onClose,
    onManage:directoryLoaded ? () => openTeamDirectory(() => openTeamMembers(profile,onClose)) : undefined,
    async onSave(value) {
      if (busy || sharedActive()) return false;
      const saved = profiles.find(item => item.name === name);
      if (saved) {
        const next = profiles.map(item => item === saved ? {...item,reviewRoster:value} : item);
        await writeProfiles(next);
        profiles = next;
      }
      if (current) {
        setReviewRoster(value);
        storeSettings();
        scheduleCheckpoint();
      }
      message(saved ? 'Team saved for this profile. Use Save project to update the exported JSON.' :
        'Team saved in this workspace. Use Save project to make it reusable.');
    },
  });
}
ui['open-team-members'].addEventListener('click', () => openTeamMembers());
let profileTab = 'extraction';
let expected = [];
let profileName = '';
let standardsPin = null, standardsLibrary = [];

let profiles = [], recentSharedWorkspaces = [];
let currentCheck;
let quick = false;
let quickKeys = [];
let quickIndex = -1;
let pausedQuickCheck;
const visited = new Set();
let panMode = false;
let dragPan;
let editCapture;
let grabbingReference = false;
let checkpoint;
let checkpointTimer;
let checkpointAvailable = false;
let checkpointWarning = false;
let lastCheckpointAt = 0;
let checkpointPending = false, checkpointError = '', checkpointGeneration = 0;
let manualReviewSaving = false;
let checkpointVersion = 0;
const bulkSelection = new Set();
const previousDocuments = new Map();
let previousInputs = [];
let previousRows = [];
let previousPack;
let previousReadFailures = 0;
let comparisonRevision = 0;
const minZoom = .15;
const maxZoom = 8;

const { version, date: buildDate, commit: buildCommit } = __BUILD_INFO__;
installReleaseStatus(ui['build-info'], __BUILD_INFO__);

function message(text) {
  ui.status.textContent = text;
  ui.status.dataset.processingSummary=String(/^(Loading PDFs|PDF loading finished|Text pass complete|Extracting PDF text first)/.test(text));
}

function button(label, onClick, attributes = {}) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  for (const [key, value] of Object.entries(attributes)) control.setAttribute(key, value);
  control.addEventListener('click', onClick);
  return control;
}

function sharedExportInfo(final = false) {
  if (!sharedActive()) return null;
  const { pack, lastSyncedAt } = sharedReview.state;
  return {
    final,
    status: final ? 'Final QA report · verified snapshot' :
      sharedReview.lastError || !lastSyncedAt ? 'DRAFT · sync unavailable' : 'DRAFT · last synced snapshot',
    pack: `${pack.id} / v${pack.version}`,
    synced: lastSyncedAt ? new Date(lastSyncedAt).toISOString() : '',
    actor: sharedReview.actorName,
  };
}

function exportCoverage(coverage = currentCoverage(), final = false) {
  return { ...coverage, sharedExport: sharedExportInfo(final) };
}

function finalRegisterBlocker(status = currentReadiness()) {
  if (!sharedReview?.canManage) return 'Choose an active reviewer before exporting the final QA report.';
  if(sharedReview.state.projectLinkConflict)return 'Conflicting or invalid project links exist. Resolve the project association before final export.';
  if (sharedReview.lastError || !sharedReview.state.lastSyncedAt) return 'Reconnect or refresh the shared folder.';
  if (sharedStale || sharedReview.state.conflicts?.length || sharedReview.state.held?.length) {
    return 'Resolve shared conflicts and held changes first.';
  }
  if (expected.length) {
    const names=new Set(expected.map(canonical));
    if(inputs.some(input=>!names.has(canonical(input.name))))return 'Some PDFs are not on the expected list. Confirm the submission scope before final export.';
  }
  if (!status.ready) return 'Resolve the outstanding drawing set readiness items first.';
  return currentRegisterComparison().blockers[0] || '';
}

function updateExportControls() {
  const shared = sharedActive(), actor = sharedReview?.actor;
  ui['manage-exports'].disabled = busy;
  ui['review-loaded-batches'].hidden = !progressiveIntake;
  ui['review-loaded-batches'].textContent=progressiveIntake?.reextracting?'Review refreshed drawings':'Review loaded drawings';
  ui['review-loaded-batches'].disabled = !results.some(row => !row.error && reviewAvailable(row));
  ui['export-csv'].textContent = shared ? 'Export draft data CSV' : 'Export data CSV';
  const unavailable = (shared && !actor) || (!results.length && !skippedLoads.size && !excludedLoads.size);
  ui['export-qa-report'].textContent = draftQaExporting ? 'Preparing draft QA report…' : 'Export draft QA report';
  ui['export-csv'].disabled = busy || unavailable;
  ui['export-qa-report'].disabled = reviewBusy() || draftQaExporting || unavailable;
  ui['review-drawing-export'].textContent = shared ? 'Export filtered draft CSV' : 'Export filtered CSV';
  const final = ui['export-final-register'];
  final.hidden = !shared || !sharedReview.canManage;
  final.textContent = projectPin ? 'Verify & download QA report' : 'Verify & export final QA report';
  final.disabled = busy || draftQaExporting || verifyingFinal || !shared || Boolean(finalRegisterBlocker());
  final.title = shared && sharedReview.canManage ? finalRegisterBlocker() : '';
  final.textContent = verifyingFinal ? 'Verifying shared folder…' : 'Verify & export final QA report';
}

function updateControls() {
  const mapped = Object.keys(template.boxes).length > 0;
  for (const control of document.querySelectorAll('.setup input, .setup select, .setup button, .workflow input, .workflow button')) {
    if (control.matches('.context-help') || control.closest('#fields, #presence-controls, #extra-checks')) continue;
    control.disabled = busy;
  }
  const setupReady = !!setupDocument && activeDocument === setupDocument && !!previewPage && !ui.sheet.hidden;
  const sizeControl = ui.fields.querySelector('#map-sheet-size');
  if (sizeControl) sizeControl.disabled = busy || !setupReady;
  ui['test-template'].disabled = busy || !setupReady || !mapped;
  for (const id of ['step-template', 'step-verification', 'reference-link-compare', 'review-reference-mapping']) {
    ui[id].disabled = busy || sharedActive();
  }
  for (const control of ui['presence-controls'].querySelectorAll('button')) {
    const mapped = template.boxes[control.dataset.presence];
    control.disabled = busy || grabbingReference || (control.dataset.action === 'clear' ? !mapped :
      !setupReady || (control.dataset.action === 'reference' && !mapped));
  }
  ui['set-title-block'].disabled = busy || !setupReady;
  ui['set-title-block'].textContent = template.boxes.titleBlock ? 'Redraw title block area' : 'Set title block area';
  ui['set-title-block'].setAttribute('aria-pressed', String(activeField === titleBlockField.id));
  // Viewing the live dashboard does not mutate the running drawing set.
  ui['step-files'].disabled = busy && !progressiveIntake;
  if (progressiveIntake) {
    ui['step-review'].disabled = !progressiveIntake.reextracting && !results.some(reviewAvailable);
    ui['step-compare'].disabled = true;
  }
  ui['review-in-progress'].hidden = !['review','sheet'].includes(step)||!progressRun;
  if(['review','sheet'].includes(step))reviewControls.updateNavigation();
  ui['next-compare'].disabled = busy;
  ui['review-prioritise-ocr'].hidden = !progressRun?.extract || !progressRun.prioritize;
  ui['extract-in-batches'].disabled = busy || sharedActive() || reconnectFromDashboard;
  ui['clear-title-block'].disabled = busy || !template.boxes.titleBlock;
  ui['save-profile'].disabled = busy || !profileName || Boolean(projectPin) || isActiveProfileArchived();
  ui['open-expected-pdfs'].disabled = busy;
  ui['open-drawing-manager'].disabled = busy;
  const missingConnections = inputs.length > documents.size;
  const storedSources = missingConnections ? matchingPdfFolders(pdfFolderSources,inputs,documents) : [];
  const rememberedCount = storedSources.reduce((count,source)=>count+source.entries.length,0);
  ui['pdf-reconnect-info'].hidden = !missingConnections;
  ui['reconnect-original-pdfs'].hidden = !missingConnections;
  ui['reconnect-original-pdfs'].disabled = busy;
  ui['reconnect-original-pdfs'].textContent = rememberedCount ? 'Reconnect saved folder'+(storedSources.length>1?'s':'') : 'Reconnect original PDFs';
  ui['choose-reconnect-folder'].hidden = !rememberedCount;
  ui['choose-reconnect-folder'].disabled = busy;
  ui['pdf-source-status'].textContent = rememberedCount
    ? rememberedCount.toLocaleString('en-GB')+' of '+(inputs.length-documents.size).toLocaleString('en-GB')+' missing PDFs have a saved folder on this device: '+storedSources.map(source=>source.name).join(', ')+'. No re-extraction.'
    : pdfFolderSaveProblem ? 'This browser could not keep folder access. Choose the original folder or files again.'
      : 'No saved folder access on this device. Choose the original folder once using Choose folder & remember. Saved checks and decisions are retained.';
  ui['open-drawing-manager'].classList.toggle('primary',!missingConnections);
  ui['intake-auto-label'].hidden = sharedActive();
  ui['intake-auto-extract'].checked = ui['extract-in-batches'].checked;
  ui['intake-auto-extract'].disabled = busy || sharedActive();
  const canReviewAvailable = results.some(row=>reviewAvailable(row) && sharedScope(row));
  ui['intake-review-available'].hidden = !canReviewAvailable;
  ui['intake-review-available'].disabled = reviewBusy();
  ui['intake-review-available'].textContent = progressiveIntake ? 'Review available drawings' : 'Open review';
  const canReplace=!busy&&!draftQaExporting&&!verifyingFinal&&results.some(row=>row.input.pages===1)&&(!sharedActive()||!!sharedReview.actor);
  for(const id of ['upload-corrected-files','upload-corrected-review'])ui[id].disabled=!canReplace;
  ui['replacement-history'].disabled=!replacementHistory.length;
  ui['edit-layout-recognition'].disabled=busy || sharedActive();
  ui['open-profile-preflight'].disabled=ui['intake-profile-preflight'].disabled=busy || sharedActive();
  if (drawingManager?.dialog.open) {
    for (const control of ui['drawing-intake-pickers'].querySelectorAll('button,input')) control.disabled = busy || (control.id==='extract-in-batches' && (sharedActive()||reconnectFromDashboard));
  }
  ui['open-team-members'].disabled = busy || !profileName;
  ui['single-page-pdf-note'].hidden = !requiresSinglePage(rules);
  ui['reset-failed-intake'].disabled = busy;
  ui['expected-pdfs-summary'].textContent = expected.length ? `${expected.length} PDF ${expected.length === 1 ? 'filename' : 'filenames'} on the intake checklist.` : 'No expected filenames added (optional).';
  drawLayoutSaveState();
  ui['save-template'].disabled=ui['save-template-bottom'].disabled=ui['export-template'].disabled=busy||!mapped||sharedActive();
  ui['add-layout'].disabled=busy||sharedActive();
  ui['saved-templates'].disabled=busy||sharedActive();
  for(const row of ui['saved-layout-list'].querySelectorAll('button'))row.disabled=busy||sharedActive();
  const savedLayout=templateSource.startsWith('saved:');
  ui['set-default-layout'].disabled=busy||sharedActive()||!savedLayout||!mapped;
  ui['set-default-layout'].textContent=template.defaultLayout?'Clear default':'Set as default';
  ui['set-default-layout'].setAttribute('aria-pressed',String(template.defaultLayout===true));
  ui['delete-template'].disabled = busy || sharedActive() || !savedLayout;
  ui['use-sheet-size'].disabled = busy || !setupReady;
  ui['clear-sheet-size'].disabled = busy || !template.size;
  ui.scan.disabled = busy || sharedActive() || !(mapped || templates.length) || !documents.size || pendingSheets() === 0;
  ui.rescan.hidden = !results.length;
  ui.rescan.disabled = busy || sharedActive() || !(mapped || templates.length) || !results.some(row => documents.has(row.input.key));
  const reviewing = ['review', 'sheet', 'compare'].includes(step);
  const adjacent = offset => results.some(row => row.input === selectedRow?.input && row.number === pageNumber + offset);
  ui.prev.disabled = reviewBusy() || (reviewing ? !adjacent(-1) : pageNumber <= 1 || !activeDocument);
  ui.next.disabled = reviewBusy() || (reviewing ? !adjacent(1) : !activeDocument || pageNumber >= pageCount(activeDocument));
  drawSheetNavigation();
  ui['zoom-out'].disabled = reviewBusy() || !activeDocument || zoom <= minZoom;
  ui['zoom-in'].disabled = reviewBusy() || !activeDocument || zoom >= maxZoom;
  ui['save-session'].disabled = busy || (!sharedActive() && !hasLocalWorkspace());
  ui['open-session'].disabled = busy || sharedActive();
  updateExportControls();
  ui['previous-register'].disabled = ui['clear-baseline'].disabled = ui['clear-previous-pdfs'].disabled = busy || sharedActive();
  ui['reference-link-compare'].disabled = busy || sharedActive();
  ui['remove-setup-pdf'].disabled = busy || (!setupDocument && !layoutSetups.get(template.name)?.example);
  ui['clear-reference-mapping'].disabled = busy || !rules.referenceMapping;
  ui['reference-comparison-mode'].disabled = busy || sharedActive();
  ui['review-reference-mapping'].disabled = busy || sharedActive();
  ui['apply-reference'].disabled = busy || !referenceDraftPending || !referenceSelectionReady;
  ui['pack-count'].textContent = sharedActive() ? `${documents.size}/${inputs.length} published PDFs reconnected · extraction is locked for this drawing set` : documents.size ? `${documents.size} PDFs connected · ${pendingSheets()} sheets awaiting extraction` : inputs.length ? `${inputs.length} original PDF${inputs.length===1?'':'s'} to reconnect · saved results retained` : 'Choose individual PDFs or a folder to begin.';
  updateRuleControls();
  drawProjectRulesButton();
  updateProjectControls();
  const hasPage = !!previewPage && !ui.sheet.hidden;
  const canPan = panMode || step !== 'template';
  ui['fit-sheet'].disabled = reviewBusy() || !hasPage;
  ui['fit-sheet'].setAttribute('aria-pressed', String(hasPage && fittedArea === wholeSheet));
  ui['fit-title-block'].disabled = reviewBusy() || !hasPage || !titleBlockBounds(currentBoxes());
  ui['pan-mode'].disabled = reviewBusy() || !hasPage;
  ui['pan-mode'].setAttribute('aria-pressed', String(panMode));
  ui.preview.classList.toggle('pannable', hasPage && canPan);
  const mapping = Boolean(step === 'template' && setupReady && activeField && !busy && !panMode);
  ui.regions.classList.toggle('editing', mapping);
  if (!mapping && !ui['capture-loupe'].hidden) hideLoupe();
  ui['previous-pdfs'].disabled = busy || sharedActive() || (!previousInputs.length && !templates.length && !Object.keys(template.boxes).length);
  ui['restore-checkpoint'].disabled = ui['clear-checkpoint'].disabled = busy || sharedActive();
  paintReviewSave();
}

function drawSetup(background = false) {
  drawStageStatus();
  drawDrawingProgress();
  ui['reuse-legacy-setup'].hidden=!legacySetupDrawing;
  ui['reuse-legacy-setup'].disabled=busy||sharedActive();
  ui['setup-pdf-status'].textContent = setupDocument
    ? `${setupDocument.file.name} · example PDF for this layout`
    : (layoutSetups.get(template.name)?.example ? 'Published setup PDF unavailable. Reconnect or choose it again.' : 'No setup PDF for this layout.');
  const recognitionCount=template.recognition?.length ?? 0;
  ui['layout-recognition-status'].textContent=template.defaultLayout
    ? 'Default for compatible PDF sizes, only after every specialist identifier is conclusively ruled out.'
    : recognitionCount
      ? `${recognitionCount} specialist rule${recognitionCount===1?'':'s'} to identify this layout before extraction. Save layout and project to keep edits.`
      : 'No identifier. Set as default, or identify this specialist. A unique rule-free layout may be the automatic fallback.';
  const failures = currentCoverage().failed;
  ui['intake-next-action'].textContent = progressRun
    ? 'Drawing processing is in progress. View the stages and review available drawings.'
    : inputs.length>documents.size ? 'Your extraction and review decisions are saved. Connect the original PDFs to view evidence and make new decisions; reconnecting does not re-extract drawings.'
      : !inputs.length ? 'Add PDF files or a folder to start a new drawing set.'
        : sharedActive() ? 'Published drawing set. Extraction is locked; review connected originals.'
          : pendingSheets()>0 ? 'Connected drawings are waiting for extraction.' : 'Review the extracted drawing results.';
  ui['drawing-intake-summary'].textContent =
    `${documents.size} PDFs connected${inputs.length > documents.size ? ` · ${inputs.length - documents.size} to reconnect` : ''}${failures ? ` · ${failures} skipped` : ''}`;
  drawingManager?.draw();
  if(background && busy){updateControls();return;}
  ui.fields.replaceChildren(...template.fields.map(captureControls),
    captureControls({ ...sheetSizeField, readMode: template.sheetSizeReadMode }));
  ui['presence-controls'].replaceChildren(...presenceFields.map(({ id, label }) => {
    const part = cell('section', '', 'presence-setting');
    const mapped = Boolean(template.boxes[id]);
    const hasReference = Boolean(template.presenceReferences[id]);
    const controls = cell('div', '', 'actions');
    controls.append(
      button(mapped ? 'Redraw area' : 'Map area', () => activateCapture(id), {
        'aria-label': `Map ${label.toLowerCase()} area`, 'aria-pressed': String(id === activeField),
        'data-presence': id, 'data-action': 'map', class: 'selection-action', 'data-help': `Draw around the ${label.toLowerCase()} on a representative sheet.`,
      }),
      button(hasReference ? 'Replace example' : 'Capture example', () => void capturePresenceExample(id, label), {
        'aria-label': `Capture ${label.toLowerCase()} example`, 'data-presence': id, 'data-action': 'reference',
        'data-help': `Save the mapped ${label.toLowerCase()} crop so DC Wizard can recognise it on other sheets.`,
      }),
      button('Clear', () => clearCapture(id), {
        'data-presence': id, 'data-action': 'clear', class: 'destructive-action', 'aria-label': `Clear ${label.toLowerCase()} area`,
      }),
    );
    part.append(cell('h4', label), cell('p', hasReference ? 'Example saved' : mapped ? 'Area mapped' : 'Not mapped', 'hint'), controls);
    return part;
  }));
  ui['template-size'].textContent = template.size
    ? `Match size · ${Math.round(template.size.width * 25.4 / 72)} × ${Math.round(template.size.height * 25.4 / 72)} mm`
    : 'Match any sheet size';
  updateControls();
}

function focusRegion() {
  const region = ui.regions.querySelector('.active');
  if (!region || ui.sheet.hidden) return;
  const target = region.getBoundingClientRect();
  const frame = ui.preview.getBoundingClientRect();
  if (target.top < frame.top || target.bottom > frame.bottom) {
    ui.preview.scrollTop += target.top - frame.top - (frame.height - target.height) / 2;
  }
  if (target.left < frame.left || target.right > frame.right) {
    ui.preview.scrollLeft += target.left - frame.left - (frame.width - target.width) / 2;
  }
}

function currentBoxes() {
  if (!selectedResult) return template.boxes;
  const row = selectedResult.row;
  return row.sheetSize?.box ? { ...row.template?.boxes, sheetSize: row.sheetSize.box } : row.template?.boxes;
}

function previewSpace() {
  const style = getComputedStyle(ui.preview);
  return {
    width: ui.preview.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    height: ui.preview.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
  };
}

function fitZoom(page, box, frame) {
  const { width, height } = page.getViewport({ scale: 1 });
  return Math.min(maxZoom, .97 / box.width, .97 * frame.height * width / (box.height * frame.width * height));
}

function centreFit(box) {
  const view = ui.preview.getBoundingClientRect();
  const sheet = ui.sheet.getBoundingClientRect();
  ui.preview.scrollLeft += sheet.left - view.left + (box.x + box.width / 2) * sheet.width - view.width / 2;
  ui.preview.scrollTop += sheet.top - view.top + (box.y + box.height / 2) * sheet.height - view.height / 2;
}

function fitPreview(box = wholeSheet) {
  if (!previewPage || ui.sheet.hidden || !box) return;
  fittedArea = box;
  zoom = fitZoom(previewPage, box, previewSpace());
  resizeSheet();
  centreFit(box);
}

function drawRegions() {
  ui.regions.replaceChildren();
  const boxes = currentBoxes() ?? {};
  const layout = selectedResult ? selectedResult.row.template : template;
  for (const { id, label, colour } of captureDefinitions(layout)) {
    const box = drawing?.id === id ? drawing.box : boxes[id];
    if (!box) continue;
    const region = document.createElement('div');
    region.className = id === (selectedResult?.field ?? activeField) ? 'region active' : 'region';
    region.title = label;
    region.classList.toggle('title-block', id === titleBlockField.id);
    region.classList.toggle('presence-region', presenceFields.some(field => field.id === id));
    region.style.setProperty('--capture-colour', colour);
    for (const [property, value] of Object.entries({
      left: box.x, top: box.y, width: box.width, height: box.height,
    })) region.style[property] = `${value * 100}%`;
    ui.regions.append(region);
  }
}

function resizeSheet() {
  hideLoupe();
  ui.sheet.style.setProperty('--sheet-width', `${zoom * 100}%`);
  updateControls();
  schedulePreview();
}

function schedulePreview() {
  clearTimeout(previewTimer);
  if (previewPage) previewTimer = setTimeout(() => void refreshPreview(), 90);
}

new ResizeObserver(schedulePreview).observe(ui.preview);
window.addEventListener('resize', schedulePreview);

async function refreshPreview() {
  const page = previewPage;
  if (!page) return;

  const space = previewSpace();
  if (space.width <= 0 || space.height <= 0) return;
  if (fittedArea) {
    const next = fitZoom(page, fittedArea, space);
    if (Math.abs(next - zoom) > .0001) {
      zoom = next;
      ui.sheet.style.setProperty('--sheet-width', `${zoom * 100}%`);
      if (!ui.sheet.hidden) centreFit(fittedArea);
    }
  }
  const contentWidth = space.width;
  const displayWidth = ui.sheet.hidden ? contentWidth * zoom : ui.sheet.getBoundingClientRect().width;
  const viewport = previewViewport(page, Math.max(1, displayWidth), window.devicePixelRatio);
  const width = Math.max(1, Math.floor(viewport.width));
  const height = Math.max(1, Math.floor(viewport.height));
  const currentCanvas = ui['page-canvas'];

  if (previewTask?.width === width && previewTask.height === height) return;
  previewTask?.render.cancel();
  previewTask = undefined;
  if (!ui.sheet.hidden && currentCanvas.width === width && currentCanvas.height === height) return;

  const canvas = document.createElement('canvas');
  canvas.id = currentCanvas.id;
  const request = { width, height };
  try {
    request.render = renderPreview(page, canvas, viewport);
    previewTask = request;
    await request.render.promise;
    if (previewTask !== request) return;

    const firstPaint = ui.sheet.hidden;
    currentCanvas.replaceWith(canvas);
    currentCanvas.width = currentCanvas.height = 0;
    ui['page-canvas'] = canvas;
    ui.sheet.hidden = false;
    ui['preview-empty'].hidden = true;
    if (firstPaint) {
      drawRegions();
      if (fittedArea) centreFit(fittedArea);
      updateControls();
    }
  } catch {
    if (previewPage === page && ui.sheet.hidden && (!previewTask || previewTask === request)) {
      ui['preview-empty'].textContent = 'This sheet could not be rendered.';
    }
  } finally {
    if (previewTask === request) previewTask = undefined;
    if (ui['page-canvas'] !== canvas) canvas.width = canvas.height = 0;
  }
}

async function showPage(entry, number, result) {
  hideLoupe();
  const revision = ++previewRevision;
  clearTimeout(previewTimer);
  previewTask?.render.cancel();
  previewTask = undefined;
  previewPage = undefined;
  drawing = undefined;
  dragPan = undefined;
  ui.preview.classList.remove('panning');
  activeDocument = entry;
  pageNumber = number;
  if (entry && entry === setupDocument) setupPage = number;
  selectedResult = result;
  fittedArea = (result?.field && currentBoxes()?.[result.field]) || wholeSheet;
  zoom = 1;
  ui.sheet.hidden = true;
  ui['page-canvas'].width = ui['page-canvas'].height = 0;
  ui['preview-empty'].hidden = false;
  ui['preview-empty'].textContent = entry ? 'Rendering sheet…' : result ? 'Reconnect this PDF from Add PDFs to preview it.' : step === 'template' ? 'Choose a setup PDF to map the layout.' : 'Open a PDF to preview its sheets.';
  ui['preview-name'].textContent = entry?.file.name ?? result?.row.input.name ?? '';
  ui['page-number'].textContent = entry ? `${number} / ${pageCount(entry)}` : '';
  drawSetup();
  resizeSheet();
  if (!entry) return;
  let lease;
  try {
    lease = await acquirePdf(entry);
    const page = await lease.pdf.getPage(number);
    if (revision !== previewRevision) return;
    previewPage = page;
    await refreshPreview();
  } catch {
    if (revision === previewRevision) ui['preview-empty'].textContent = 'This sheet could not be rendered.';
  } finally { lease?.release(); }
}

function drawDrawingProgress(force = false) {
  const board = ui['drawing-run-checklist'];
  const dialog = ui['drawing-progress-dialog'];
  // The same checklist remains available in Manage drawings and other review
  // stages. Reparent only when it is not being hosted by the manager dialog.
  if (!board.closest('dialog')) {
    if (step==='files') {
      if (board.parentElement!==ui['intake-progress-mount']) ui['intake-progress-mount'].append(board);
    } else if(['review','sheet'].includes(step)&&progressRun) {
      if(board.parentElement!==ui['review-in-progress'])ui['review-in-progress'].prepend(board);
    } else if (board.parentElement===ui['intake-progress-mount']||board.parentElement===ui['review-in-progress']) ui['drawing-run-home'].after(board);
  }
  const visible = ['files','review','sheet'].includes(step) &&
    Boolean(inputs.length || skippedLoads.size || excludedLoads.size || progressRun);
  board.hidden = !visible;
  if (!board.closest('dialog')) {
    const compact=step==='review'||step==='sheet';
    const mode=compact?'compact':'rows';
    if(board.dataset.mode!==mode){board.dataset.mode=mode;board.open=!compact;}
  }
  ui['review-progress-history'].hidden = !['review','sheet'].includes(step) || !visible || Boolean(progressRun);
  if (!visible) {
    clearTimeout(progressPaintTimer);progressPaintTimer=undefined;
    if (step==='files') intakeDashboard.update({items:[],files:0,connected:0,extracted:0,partial:0,ready:0,skipped:0,run:null,shared:sharedActive(),canPreview:!reviewBusy(),scopeLimited:false});
    return;
  }
  ui['prioritise-ocr'].hidden = !progressRun?.extract || !progressRun.prioritize;
  // Keep the queue action available even when the Review checklist is collapsed.
  ui['review-prioritise-ocr'].hidden=!progressRun?.extract||!progressRun.prioritize;
  const now = performance.now();
  if (!force && progressRun && now - lastProgressPaint < 230) {
    // Paint the last scheduler state even if held OCR jobs emit no more
    // progress events. This avoids a stale queue count or text-phase label.
    progressPaintTimer??=setTimeout(()=>{progressPaintTimer=undefined;drawDrawingProgress(true);},230-(now-lastProgressPaint));
    return;
  }
  clearTimeout(progressPaintTimer);progressPaintTimer=undefined;
  lastProgressPaint = now;
  const shared = sharedActive();
  const rows = shared ? results.filter(sharedScope) : results.filter(reviewAvailable);
  const allowed = shared && !sharedReview.canManage ? new Set(rows.map(row => row.input.key)) : null;
  const scopedInputs = allowed ? inputs.filter(input => allowed.has(input.key)) : inputs;
  let connected = 0, pages = 0, failed = 0, partial = 0, ocrFailed=0, evaluated=0, openChecks = 0, needsReview = 0, blockedSheets = 0;
  const visibleKeys=new Set();
  for (const input of scopedInputs) { if (documents.has(input.key)) connected++; pages += input.pages; }
  for (const row of rows) {
    visibleKeys.add(progressPageKey(row.input,row.number));
    if (row.error) failed++;
    if (rowAwaitingOcr(row)) partial++;
    if (row.ocrError) ocrFailed++;
    if (!row.error&&!rowAwaitingOcr(row)&&Array.isArray(row.issues)) evaluated++;
    if (isFlagged(row)) openChecks++;
    if (openIssues(row).length) needsReview++;
    if (blockingIssues(row).length) blockedSheets++;
  }
  const pending = Math.max(0,pages-rows.length+partial);
  // A layout/field can need OCR before a provisional row can be displayed.
  // Count that finished text pass exactly once using its scheduler identity.
  if(['review','sheet'].includes(step)&&progressRun){
    const stale=progressiveIntake?.reextracting?.size??0;
    ui['review-processing-detail'].textContent=stale?stale+' previous row'+(stale===1?'':'s')+' awaiting re-extraction (hidden until refreshed).':'Review available drawings now. Results are provisional while processing continues.';
  }
  let textAttempted=rows.length;
  if(!allowed)for(const [key,state] of progressRun?.pageStates??[])
    if(!visibleKeys.has(key)&&['waitingOcr','ocr','retry2','retry3','retrying2','retrying3'].includes(state))textAttempted++;
  const ruleCount = rules.drawingChecks.length;
  const incompleteCheck = row => rules.drawingChecks.find((check,index) =>
    check.kind !== 'revisionSequence' && reviewCheckBlocker(check,row,index));
  const requiredIncomplete = !progressRun && !pending && ruleCount && rows.some(row => !row.error && incompleteCheck(row));
  const canComplete = Boolean(!shared && !busy && rows.length && !pending && !failed &&
    !skippedLoads.size && !needsReview && !blockedSheets && !requiredIncomplete && readyToCompleteDrawingSet());
  const reconnectSkips = recentReconnectSkips?.inputs === inputs ? recentReconnectSkips.files : null;
  const specs = processingStages({
    run:allowed?null:progressRun, lastLoad:!allowed&&recentIntake?.inputs === inputs ? recentIntake.counts : null,
    files:scopedInputs.length, connected, pages, rows:rows.length, failed, partial, ocrFailed,
    textAttempted, evaluated, openChecks, loadSkips:allowed?0:skippedLoads.size+(reconnectSkips?.size??0),
    rulesCount:ruleCount, shared, scopeLimited:Boolean(allowed),
  });
  const list=ui['drawing-run-stages'];
  const retryCount=allowed?0:(progressRun?.loadRetryWaiting??0)+(progressRun?.loadRetryActive??0)+(progressRun?.lanes?.retryWaiting??0)+(progressRun?.lanes?.retryActive??0);
  const signature=JSON.stringify([specs,canComplete,requiredIncomplete,pending,blockedSheets,retryCount]);
  if(list.dataset.state!==signature){
    list.dataset.state=signature;
    list.replaceChildren(...specs.map(spec=>{
      const item=cell('li','','drawing-run-stage');
      item.dataset.stage=spec.state;item.dataset.process=spec.id;
      const symbol=cell('span',processingGlyphs[spec.state],'drawing-run-symbol');symbol.setAttribute('aria-hidden','true');
      const content=cell('div','','drawing-run-copy');content.append(cell('strong',spec.title),cell('p',spec.detail,'hint'));
      const meter=cell('div','','drawing-run-meter');
      const bar=document.createElement('progress');bar.max=Math.max(1,spec.total);bar.value=spec.done;
      bar.setAttribute('aria-label',spec.title+' progress');
      const percent=processingPercent(spec);
      meter.append(bar,cell('span',percent===null?'No '+spec.unit+' yet':
        spec.done.toLocaleString('en-GB')+' / '+spec.total.toLocaleString('en-GB')+' '+spec.unit+' · '+percent+'%','hint'));
      const badge=cell('span',processingLabels[spec.state],'drawing-run-badge');
      if(spec.id==='load'&&(progressRun?.loadFailures||skippedLoads.size||reconnectSkips?.size)){
        const skipped=button(processingLabels[spec.state]+' · View skips',()=>openDrawingProgress('failed'));
        skipped.classList.add('drawing-run-badge');item.append(symbol,content,meter,skipped);
      }else item.append(symbol,content,meter,badge);
      return item;
    }));
    const summary=board.querySelector('summary');
    let strip=summary.querySelector('.drawing-run-strip');
    if(!strip){strip=cell('span','','drawing-run-strip');summary.append(strip);}
    strip.replaceChildren(...specs.map(spec=>{
      const status=cell('span',processingGlyphs[spec.state]+' '+spec.title+' · '+(processingPercent(spec)===null?'–':processingPercent(spec)+'%'),'drawing-run-chip');
      status.dataset.stage=spec.state;status.title=spec.detail;return status;
    }));
    if(retryCount){const chip=cell('span','↻ '+retryCount+' automatic '+(retryCount===1?'retry':'retries')+' queued / active','drawing-run-chip');chip.dataset.stage='active';strip.append(chip);}
    let note=board.querySelector('.drawing-run-note');
    if(!note){note=cell('p','','drawing-run-note hint');list.after(note);}
    note.textContent=progressRun?(retryCount?retryCount+' automatic '+(retryCount===1?'retry is':'retries are')+' queued or active. Review available drawings now.':'Review available drawings while processing continues. Processed does not mean passed.'):
      canComplete?'Ready to complete submission. Exporting a draft does not complete it.':'Check evaluation is not QA approval or submission sign-off. Resolve skips and outstanding findings before completing the submission.';
    ui['drawing-run-caption'].textContent=progressRun?'· In progress':failed||pending||openChecks||skippedLoads.size?'· Needs attention':'';
  }
  ui['open-drawing-progress-failed'].hidden = !Boolean((allowed ? 0 : skippedLoads.size || excludedLoads.size) ||
    failed || blockedSheets || progressRun?.loadFailures || reconnectSkips?.size);
  if (step==='files' && !drawingManager?.dialog.open &&
      (!progressRun || force || intakeDashboard.elapsed(now)>=800)) {
    const loadFailures = reconnectSkips?.size ? new Map([...(allowed ? [] : skippedLoads),...reconnectSkips]) :
      allowed ? new Map() : skippedLoads;
    const items = drawingProgressItems({inputs:scopedInputs,rows,documents,run:progressRun,shared,
      skippedLoads:loadFailures,excludedLoads:allowed ? new Map() : excludedLoads,ruleCount,
      unresolved:openIssues,blocking:blockingIssues,reviewStatus:drawingQaStatus,incompleteCheck:row=>{
        const check=incompleteCheck(row);
        return check ? checkEvaluationBlocker(check,row) : '';
      }});
    intakeDashboard.update({items,files:scopedInputs.length,connected,extracted:rows.length-partial-failed,partial,
      ready:rows.filter(row=>!row.error&&!rowAwaitingOcr(row)&&documents.has(row.input.key)).length,
      skipped:loadFailures.size+rows.filter(row=>row.error||row.ocrError).length,run:progressRun,shared,canPreview:!reviewBusy(),scopeLimited:Boolean(allowed)});
  }
  if (dialog.open && (!progressRun || force || now - lastProgressDetailPaint >= 800)) {
    renderProgressDetails('all', {rows, scopedInputs, allowed, incompleteCheck, reconnectSkips, shared, ruleCount});
  }
}

function readyToCompleteDrawingSet() {
  if (rules.drawingChecks.length === 0) return false;
  return !completionReasons().length;
}

function renderProgressDetails(filter, state) {
  lastProgressDetailPaint = performance.now();
  const dialog = ui['drawing-progress-dialog'];
  const shared = state?.shared ?? sharedActive();
  const rows = state?.rows ?? (shared ? results.filter(sharedScope) : results.filter(reviewAvailable));
  const allowed = state?.allowed ?? (shared && !sharedReview.canManage ? new Set(rows.map(row => row.input.key)) : null);
  const scopedInputs = state?.scopedInputs ?? (allowed ? inputs.filter(input => allowed.has(input.key)) : inputs);
  const reconnectSkips = state?.reconnectSkips ?? (recentReconnectSkips?.inputs === inputs ? recentReconnectSkips.files : null);
  const loadFailures = reconnectSkips?.size ? new Map([...(allowed ? [] : skippedLoads),...reconnectSkips]) :
    allowed ? new Map() : skippedLoads;
  const items = drawingProgressItems({inputs:scopedInputs,rows,documents,run:progressRun,shared,
    skippedLoads:loadFailures,excludedLoads:allowed ? new Map() : excludedLoads,ruleCount:rules.drawingChecks.length,
    unresolved:openIssues,blocking:blockingIssues,reviewStatus:drawingQaStatus,incompleteCheck:row => {
      const check = state?.incompleteCheck ? state.incompleteCheck(row) :
        rules.drawingChecks.find((check,index)=>check.kind !== 'revisionSequence' && reviewCheckBlocker(check,row,index));
      return check ? checkEvaluationBlocker(check,row) : '';
    }});
  renderDrawingProgressDialog(dialog,{items,initialFilter:filter,onReview:reviewBusy() ? null : item => {
    if (!item.row || !results.includes(item.row) || !sharedViewScope(item.row)) return;
    dialog.close();
    drawingManager?.dialog.close();
    selectedRow = item.row;
    setStep('sheet');
  }});
}
function openDrawingProgress(filter) {
  renderProgressDetails(filter);
  ui['drawing-progress-dialog'].showModal();
}
ui['open-drawing-progress'].addEventListener('click',()=>openDrawingProgress('all'));
ui['intake-full-progress'].addEventListener('click',()=>openDrawingProgress('all'));
function chooseReconnectFolder(){
  if(busy||drawingManager)return;
  reconnectFromDashboard=true;
  ui['open-drawing-manager'].click();
}
ui['choose-reconnect-folder'].addEventListener('click',chooseReconnectFolder);
ui['reconnect-original-pdfs'].addEventListener('click',async()=>{
  if(busy||drawingManager)return;
  const sources=matchingPdfFolders(pdfFolderSources,inputs,documents);
  if(!sources.length){chooseReconnectFolder();return;}
  busy=true;updateControls();
  const files=[];let unavailable=0;
  try{
    for(const source of sources){
      try{
        const handle=source.folder;
        if(typeof handle.queryPermission==='function'&&await handle.queryPermission({mode:'read'})!=='granted'&&
          (typeof handle.requestPermission!=='function'||await handle.requestPermission({mode:'read'})!=='granted'))throw new Error('Folder permission needed');
        files.push(...savedPdfFiles(source,inputs));
      }catch{unavailable+=source.entries.length;}
    }
  }finally{busy=false;updateControls();}
  if(!files.length){message('Saved folder access unavailable. Choose a different folder or files; your saved review is unchanged.');return;}
  void addFiles(files,unavailable?' '+unavailable+' PDFs need folder access again. Choose a different folder / files if necessary.':'',null,true);
});
ui['intake-auto-extract'].addEventListener('change',()=>{if (!busy&&!sharedActive()) ui['extract-in-batches'].checked=ui['intake-auto-extract'].checked;});
ui['extract-in-batches'].addEventListener('change',()=>{ui['intake-auto-extract'].checked=ui['extract-in-batches'].checked;});
ui['intake-review-available'].addEventListener('click',()=>{
  if(reviewBusy()||!results.some(row=>reviewAvailable(row)&&sharedScope(row)))return;
  if(progressiveIntake) ui['review-loaded-batches'].click();
  else setStep('review');
});
function showIntakePdf(entry, page=1, row) {
  if(!entry||step!=='files'||reviewBusy())return;
  ui.workspace.dataset.filesPdf='true';
  ui['intake-close-pdf'].hidden=false;
  ui['intake-dashboard'].hidden=true;
  void showPage(entry,page,row?{row}:undefined);
}
function openIntakePreview(item) {
  if(item.loaded!=='done'||reviewBusy())return;
  // Item IDs are exact input identity + page, not a filename match.
  let key,page;
  try {[key,page]=JSON.parse(item.id);} catch{return;}
  if(item.row&&!sharedScope(item.row))return;
  const entry=documents.get(key);
  showIntakePdf(entry,page,item.row);
}
ui['intake-close-pdf'].addEventListener('click',()=>{
  if(step!=='files')return;
  delete ui.workspace.dataset.filesPdf;
  ui['intake-close-pdf'].hidden=true;
  ui['intake-dashboard'].hidden=false;
  void showPage(undefined,1);
});
ui['review-progress-open'].addEventListener('click',()=>openDrawingProgress('all'));
ui['review-progress-history'].addEventListener('click',()=>openDrawingProgress('all'));
ui['open-drawing-progress-failed'].addEventListener('click',()=>openDrawingProgress('failed'));
function openOcrPriority(){
  const run=progressRun;
  if (!run?.prioritize) return;
  const {dialog,body,footer,show}=createManagementDialog('Prioritise OCR',
    'Move matching drawings ahead of other queued OCR. Jobs already running keep going.','ocr-priority-dialog');
  const query=el('input'); query.type='search'; query.value=run.priorityQuery??'';
  query.placeholder='e.g. S-2000 or part of a PDF filename';
  const packages=el('select'); packages.add(new Option('Any known drawing package',''));
  const candidates=[...new Set([...inputs.flatMap(input=>input.manualPackages??[]),...results.flatMap(row=>row.packages??[])])];
  for(const name of candidates.sort((a,b)=>a.localeCompare(b))) packages.add(new Option(name,name));
  packages.value=run.priorityPackage??'';
  body.append(field('Drawing number or filename',query),field('Drawing package (already known)',packages),
    el('p','Leave both blank to restore the normal order. Package priority uses drawings already linked to that package; it does not guess unclassified drawings.','hint'));
  footer.append(action('Cancel',()=>dialog.close()),action('Apply priority',()=>{
    if(progressRun!==run) { dialog.close();return; }
    const term=canonical(query.value), pack=packages.value;
    const existing=new Map(results.map(row=>[progressPageKey(row.input,row.number),row]));
    run.priorityQuery=query.value.trim(); run.priorityPackage=pack;
    run.prioritize(term || pack ? (job=>{
      const {input,number}=job.target;
      const row=job.seed ?? existing.get(progressPageKey(input,number));
      return (!term || [input.name,input.path,row ? valueOf(row,'number') : ''].some(value=>canonical(value).includes(term))) &&
        (!pack || (input.manualPackages??[]).includes(pack) || row?.packages?.includes(pack));
    }) : null);
    dialog.close();
    message(term || pack ? 'OCR priority updated. Matching queued drawings will go first.' : 'Normal OCR queue order restored.');
  },'primary'));
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();});
  show();
}
ui['prioritise-ocr'].addEventListener('click',openOcrPriority);
ui['review-prioritise-ocr'].addEventListener('click',openOcrPriority);

function beginDrawingProgress(label, total) {
  ui.progress.hidden = false;
  ui.progress.setAttribute('aria-label', label);
  ui.progress.max = total;
  ui.progress.value = 0;
}

const canResetFailedIntake = () => !busy && !sharedActive() && !inputs.length && !results.length && skippedLoads.size > 0;
ui['reset-failed-intake'].addEventListener('click', resetFailedIntake);
function resetFailedIntake() {
  if (!canResetFailedIntake()) return;
  if (!window.confirm('Reset this failed intake? No PDFs are connected. The project setup, expected drawings and any exclusions will be kept.')) return;
  skippedLoads.clear();
  ui['skipped-drawings'].open = false;
  refresh();
  message('Failed intake reset. Use Pick folder or Choose PDFs to retry.');
}

function finishTimings(timings, counts) {
  latestTimings = timings.finish(counts);
  if (runTimings === timings) runTimings = undefined;
  ui['download-drawing-timings'].hidden = false;
}
ui['download-drawing-timings'].addEventListener('click', () => {
  if (latestTimings) download('dc-wizard-drawing-timings.json', JSON.stringify(latestTimings,null,2), 'application/json');
});
ui['retry-skipped-extraction'].addEventListener('click', () => {
  try {
    ensureDrawingChecksApplied(readRuleForm());
    void runExtraction(results.filter(row => (row.error || row.ocrError) && documents.has(row.input.key)), availableTemplates());
  } catch (error) { showExtractionBlocker(error); }
});
// Final failed sheets are still part of the submission. They must be checked,
// never bulk-approved; a disconnected or failed-to-load PDF needs reconnecting.
function manualSkippedRows(){return sharedActive()?[]:results.filter(row=>reviewAvailable(row)&&needsManualReview(row));}
for(const id of ['manual-skipped-queue','review-manual-skipped'])ui[id].addEventListener('click',()=>openSkippedManualQueue());
function openSkippedManualQueue(start){
  if(busy||sharedActive())return;
  const queue=manualSkippedRows();
  if(!queue.length)return;
  const {dialog,body,footer,status,show}=createManagementDialog('Manually verify skipped drawings',
    'Read the actual PDF and verify each missing field. Existing extracted values stay unchanged. Normal project checks run after you save.','manual-skipped-dialog');
  let index=Math.max(0,queue.indexOf(start)),generation=0,render,lease,page,originalUrl;
  const reviewer=rosterDraft.members.length?el('select'):el('input');
  if(rosterDraft.members.length){reviewer.append(new Option('Choose your name',''),...rosterDraft.members.map(member=>new Option(member.name,member.id)));reviewer.value=localReviewer.selected(rosterDraft);}
  else{reviewer.maxLength=80;reviewer.value=selectedReviewer();}
  reviewer.disabled=Boolean(selectedReviewer());
  const cleanup=()=>{generation++;render?.cancel();render=undefined;lease?.release();lease=undefined;page=undefined;if(originalUrl){const url=originalUrl;originalUrl=undefined;setTimeout(()=>URL.revokeObjectURL(url),600000);}};
  const cancel=()=>dialog.close();
  dialog.addEventListener('cancel',event=>{event.preventDefault();cancel();});
  dialog.addEventListener('close',cleanup,{once:true});
  function draw(){
    cleanup();status.textContent='';
    const token=generation,row=queue[index],entry=documents.get(row.input.key);
    const heading=el('h3',row.input.name+' · Page '+row.number+' · '+(index+1)+' of '+queue.length);
    const reason=el('p',row.error||row.ocrError||'Already verified','hint');
    const prev=action('Previous drawing',()=>{index--;draw();});prev.disabled=index===0;
    const next=action('Next drawing',()=>{index++;draw();});next.disabled=index===queue.length-1;
    footer.replaceChildren(action('Close',cancel),prev,next);
    body.replaceChildren(heading,reason);
    if(!needsManualReview(row)){body.append(el('p','✓ Manual verification saved.','hint'));return;}
    if(!entry){body.append(el('p','Reconnect the original PDF in Add PDFs before verifying. This drawing remains outstanding.','hint'));return;}
    let candidates;try{candidates=row.error?availableTemplates():[row.template].filter(Boolean);}catch(error){status.textContent=error.message;return;}
    const layoutChoice=el('select');
    layoutChoice.append(new Option('Choose the matching layout',''),...candidates.map((layout,i)=>new Option(layout.name,String(i))));
    const known=candidates.findIndex(layout=>layout.name===row.template?.name);
    if(known>=0)layoutChoice.value=String(known);
    layoutChoice.disabled=!row.error;
    const editor=el('div','','manual-skipped-editor'),preview=el('canvas','','manual-ocr-crop');
    preview.hidden=true;preview.setAttribute('aria-label','Original PDF evidence');
    const previewInfo=el('p','Opening PDF page…','hint');
    // Use a real, synchronous link rather than window.open; a local file can
    // arrive without a MIME type. Expose a download even if a browser's native
    // PDF viewer or popup policy prevents opening a new tab.
    const pdfUrl=originalUrl=URL.createObjectURL(entry.file.type==='application/pdf'?entry.file:entry.file.slice(0,entry.file.size,'application/pdf'));
    const open=el('a','Open original PDF','manual-pdf-link');
    open.href=pdfUrl+'#page='+row.number;open.target='_blank';open.rel='noopener noreferrer';
    const downloadOriginal=el('a','Download original PDF','manual-pdf-link');
    downloadOriginal.href=pdfUrl;downloadOriginal.download=row.input.name||entry.file.name||'original.pdf';
    const pdfActions=el('div','','manual-pdf-actions');pdfActions.append(open,downloadOriginal);
    const viewer=el('div','','manual-skipped-viewer');viewer.append(pdfActions,previewInfo,preview);
    const columns=el('div','','manual-skipped-columns');columns.append(viewer,editor);
    body.append(field('Verified by',reviewer),field('Title block layout',layoutChoice),columns);
    let size=row.sheetSize?.pdf,fields=[],layout,checked=false;
    const save=action('Verify & next drawing',()=>{
      try{
        if(!checked||busy||sharedActive()||!results.includes(row)||documents.get(row.input.key)!==entry)throw new Error('Inspect the original connected PDF before saving.');
        const responses=Object.fromEntries(fields.map(({id,input,blank,confirm,previous})=>[id,{
          value:blank?.checked?'':input.value,blank:!!blank?.checked,confirmed:confirm.checked,previousRevision:previous?.value
        }]));
        if(!selectedReviewer()){if(rosterDraft.members.length)localReviewer.select(reviewer.value,rosterDraft);else localReviewer.declare(reviewer.value,rosterDraft);}
        if(!selectedReviewer())throw new Error('Choose your reviewer name.');
        paintReviewerIdentity();
        const finished=finishSkippedReview(row,layout,size,responses,{actor:selectedReviewer(),at:new Date().toISOString()});
        if(row.error&&rules.drawingPackages?.some(pkg=>!pkg.manualOnly))finished.packageScanIssue='pending';
        if(row.error)delete row.matchingText;
        Object.assign(row,finished);delete row.error;delete row.ocrError;delete row.extractionTimedOut;
        resetQuickCheck();refresh();message('Manual verification saved. Project checks recalculated for '+row.input.name+'.');
        const following=queue.findIndex((item,i)=>i>index&&needsManualReview(item));
        if(following>=0){index=following;draw();}else{dialog.close();}
      }catch(error){status.textContent=error.message;}
    },'primary');
    footer.append(el('p','Verify confirms you inspected the original PDF and checked every field entered.','hint manual-verify-attestation'),save);
    function update(){save.disabled=!checked||!size||!layout||!reviewer.value.trim()||!fields.length||fields.some(f=>!f.confirm.checked||(!f.blank?.checked&&!f.input.value.trim()));}
    reviewer.oninput=update;reviewer.onchange=update;
    function viewBox(box){
      if(!page||!box)return;
      render?.cancel();const task=renderRegionPreview(page,preview,box,1600);render=task;
      previewInfo.textContent='Rendering PDF evidence…';
      task.promise.then(()=>{if(token!==generation||render!==task)return;preview.hidden=false;previewInfo.textContent='PDF evidence · use the field zoom buttons or open the original PDF.';}).catch(()=>{if(token===generation&&render===task)previewInfo.textContent='Preview unavailable. Open the original PDF separately to inspect it.';});
    }
    function buildFields(){
      layout=layoutChoice.value===''?null:candidates[Number(layoutChoice.value)];
      editor.replaceChildren();fields=[];
      if(!layout){editor.append(el('p','Choose the correct layout before verifying fields.','hint'));update();return;}
      for(const id of skippedManualFields(row,layout)){
        const label=id==='history'?'Latest revision history':id==='sheetSize'?'Printed sheet size':presenceFields.find(f=>f.id===id)?.label??reviewFields(layout).find(f=>f.id===id)?.label??id;
        const panel=el('section','','manual-skipped-field');panel.append(el('strong',label),action('Zoom to field',()=>viewBox(layout.boxes[id])));
        const graphic=isGraphicalField(id),input=el(graphic?'select':'input');input.setAttribute('aria-label',label);
        if(graphic)input.append(new Option('Choose result',''),new Option('Present','present'),new Option('Missing','missing'));
        else input.maxLength=4000;
        panel.append(input);
        let blank,previous;
        if(!graphic&&id!=='sheetSize'){blank=el('input');blank.type='checkbox';const blankLabel=el('label','','hint');blankLabel.append(blank,' Blank on PDF');panel.append(blankLabel);blank.addEventListener('change',()=>{input.disabled=blank.checked;update();});}
        if(id==='history'){previous=el('input');previous.maxLength=120;panel.append(field('Previous revision (if shown)',previous));}
        const confirm=el('input');confirm.type='checkbox';const confirmed=el('label','','hint');confirmed.append(confirm,' Verified from PDF');panel.append(confirmed);
        for(const node of [input,blank,previous].filter(Boolean))node.addEventListener('input',()=>{confirm.checked=false;update();});
        confirm.addEventListener('change',update);
        fields.push({id,input,blank,confirm,previous});editor.append(panel);
      }
      if(!fields.length)editor.append(el('p','There are no mapped unresolved fields. Check the project layout.','hint'));
      if(page)viewBox(titleBlockBounds(layout.boxes)??wholeSheet);
      update();
    }
    layoutChoice.addEventListener('change',buildFields);
    buildFields();
    void(async()=>{try{
      const loaded=await acquirePdf(entry);
      if(token!==generation){loaded.release();return;}
      lease=loaded;const openedPage=await loaded.pdf.getPage(row.number);
      if(token!==generation)return;page=openedPage;
      const viewport=page.getViewport({scale:1});size={width:viewport.width,height:viewport.height};checked=true;
      viewBox(layout?titleBlockBounds(layout.boxes)??wholeSheet:wholeSheet);update();
    }catch{if(token===generation){previewInfo.textContent='Could not open the original PDF. Reconnect or retry loading it. This skip remains unresolved.';update();}}})();
  }
  show();draw();
}
function drawSkippedDrawings() {
  const { items, failed } = currentCoverage();
  ui['skipped-drawings'].hidden = !items.length;
  ui['folder-scan-recovery'].hidden = !items.some(item => item.stage === 'Folder scan' && !item.excluded);
  ui['reset-failed-intake'].hidden = !canResetFailedIntake();
  const retry = ui['retry-skipped-extraction'];
  const manualRows=manualSkippedRows();
  const manualCount=manualRows.length;
  const manualByPath=new Map(manualRows.map(item=>[JSON.stringify([item.input.path||item.input.name,item.number]),item]));
  for(const id of ['manual-skipped-queue','review-manual-skipped']){
    ui[id].hidden=!manualCount;ui[id].disabled=busy;
    ui[id].textContent='Manual review required ('+manualCount+')';
  }
  retry.hidden = sharedActive() || !results.some(row => (row.error || row.ocrError) && documents.has(row.input.key));
  retry.disabled = busy;
  ui['skipped-drawings-title'].textContent = `Skipped drawings (${failed})${excludedLoads.size ? ` · ${excludedLoads.size} excluded` : ''}`;
  ui['skipped-drawings-list'].replaceChildren(...items.map(item => {
    const { file, stage, reason, page, excluded, note } = item;
    const row = cell('li', `${stage} · ${file}${page ? ` · Page ${page}` : ''} · ${reason}${excluded ? ` · Excluded: ${note}` : ''}`);
    if(stage==='Extraction'&&!sharedActive()){
      const sheet=manualByPath.get(JSON.stringify([file,page]));
      if(sheet){const manual=button('Verify manually',()=>openSkippedManualQueue(sheet));manual.disabled=busy;row.append(' ',manual);}
    }
    if (stage !== 'Extraction' && !sharedActive()) {
      const action = button(excluded ? 'Undo exclusion' : 'Exclude from this drawing set', () => {
        if (excluded) {
          excludedLoads.delete(file);
          skippedLoads.set(file, reason);
        } else {
          const note = window.prompt(`Why are you excluding “${file}”? This reason is saved and exported.`)?.trim().slice(0, 500);
          if (!note) return;
          skippedLoads.delete(file);
          excludedLoads.set(file, { stage, reason, note });
        }
        refresh();
      }, { 'aria-label': `${excluded ? 'Undo exclusion for' : 'Exclude from this drawing set:'} ${file}` });
      action.disabled = busy;
      row.append(' ', action);
    }
    return row;
  }));
}

const sourcePath = file => file.path || file.webkitRelativePath || '';
const sourceLabel = file => sourcePath(file) || file.name;
function intakeStop(label) {
  ui['stop-pdf-intake'].hidden = !label;
  ui['stop-pdf-intake'].disabled = false;
  if (label) ui['stop-pdf-intake'].textContent = label;
}
ui['stop-pdf-intake'].addEventListener('click',() => {
  if (pendingFolderPicker) {
    const elapsedMs = Date.now() - pendingFolderPicker.started;
    finishFolderPicker(true);
    finishTimings(createDrawingTimings('folder hand-off',0,{method:'browser folder picker',elapsedMs}),{stopped:true});
    message('Stopped waiting for the browser. Existing drawings are unchanged. Try Choose PDFs or Scan folder in app.');
  } else if (activePdfIntake) {
    ui['stop-pdf-intake'].disabled = true;
    activePdfIntake.abort(new DOMException('Stopped by user.','AbortError'));
  }
});

ui['review-loaded-batches'].addEventListener('click', () => {
  if (!progressiveIntake || !results.some(row => !row.error && reviewAvailable(row))) return;
  drawingManager?.dialog.close();
  if (step !== 'review' && step !== 'sheet') setStep('review');
});

async function addFiles(files, scanNote = '', discovery = null, reconnectOnly = reconnectFromDashboard, sourceFolder = null) {
  if (busy || !files.length) return;
  if (pendingFolderPicker) finishFolderPicker(true);
  let candidates;
  if (!reconnectOnly && !sharedActive() && ui['extract-in-batches'].checked) {
    try {
      candidates = availableTemplates();
      if (!candidates.length) candidates=undefined; // A project without mappings may still connect PDFs.
      else ensureDrawingChecksApplied(readRuleForm());
    } catch (error) { showExtractionBlocker(error); return; }
  }
  busy = true;
  recentReconnectSkips = undefined;
  const ocrWorkers = getOcrWorkers(), textWorkers=getTextWorkers(), existingPartial = new Map(), previews = new Set();
  const run = progressRun = newProgressRun({kind:'load',extract:Boolean(candidates),ocrWorkers,total:files.length,
    checked:0,connected:0,duplicates:0,loadFailures:0,loadRetryWaiting:0,loadRetryActive:0,pendingFiles:new Map(files.map((file,i)=>[file,
      {id:`load:${i}:${sourceLabel(file)}`,name:sourceLabel(file),loaded:'waiting'}])), reconnectFailures:new Map()});
  progressiveIntake = candidates ? { pending: new Set(files), extracted: 0 } : undefined;
  const timings = runTimings = createDrawingTimings(candidates ? 'progressive' : 'connect', files.length, discovery);
  let pipeline;
  let processed = 0, extractSkipped = 0;
  const packageProblems = new Set();
  const intakeStarted = Date.now();
  const extractedPages = new Map();
  if (candidates) for (const row of results) {
    if (rowAwaitingOcr(row)) { previews.add(row); existingPartial.set(progressPageKey(row.input,row.number),row); continue; }
    if (!extractedPages.has(row.input.key)) extractedPages.set(row.input.key,new Set());
    extractedPages.get(row.input.key).add(row.number);
  }
  const {signal} = activePdfIntake = new AbortController();
  intakeStop('Stop loading PDFs');
  beginDrawingProgress('PDF loading progress', files.length);
  let failures = 0, connected = 0, duplicates = 0, remaining = 0;
  let unexpected, publishTimer;
  const byHash = new Map(), seen = new Map(), folderMatches = [];
  function indexInput(input) {
    const group = byHash.get(input.hash) ?? [];
    group.push(input);
    byHash.set(input.hash,group);
    const paths = seen.get(input.hash) ?? new Set();
    paths.add(input.path || input.name);
    seen.set(input.hash,paths);
  }
  for (const input of inputs) indexInput(input);
  message(`${files.length} PDFs received. Starting PDF reads…`);
  drawSetup();
  // A timeout is provisional until the longer retry passes have exhausted.
  const deferredLoads=[[],[],[]];
  let loadAttempts=0,loadTimeouts=0;
  const load = async (file, attempt=0) => {
    const path = sourcePath(file), label = sourceLabel(file);
    const pendingFile = run.pendingFiles.get(file);
    if(attempt){run.loadRetryWaiting=Math.max(0,run.loadRetryWaiting-1);run.loadRetryActive++;}
    loadAttempts++;
    if (pendingFile) {pendingFile.loaded = 'active';pendingFile.retryPass=attempt?attempt+1:undefined;}
    let opened, defer=false;
    try {
      if (!/\.pdf$/i.test(file.name)) throw new Error('The file is not a PDF.');
      opened = await timings.measure('pdfIntake', () => withDrawingDeadline(async signal => {
        const readable = typeof file.getFile === 'function' ? await timings.measure('fileHandle', () => file.getFile()) : file;
        signal.throwIfAborted();
        return { ...await openDrawingPdf(readable, {signal,stageOnConnect:true}), readable };
      },retryTimeoutMs(run.retryTimeouts,'load',attempt),{signal}));
      signal.throwIfAborted();
      const { pdf, hash, close, readable } = opened;
      if (!sharedActive()&&!reconnectOnly && requiresSinglePage(rules) && pdf.numPages !== 1) {
        throw Object.assign(new Error(singlePageIssue(pdf.numPages)), { name:'SinglePageRequired' });
      }
      const group = byHash.get(hash) ?? [];
      const matches = group.filter(input => input.pages === pdf.numPages && !documents.has(input.key));
      const exact = matches.find(input => (input.path || input.name) === label);
      const input = file.sourceInputKey ? matches.find(item=>item.key===file.sourceInputKey) : exact ?? (matches.length === 1 && (!path || !matches[0].path || matches[0].path.split('/').slice(1).join('/') === path.split('/').slice(1).join('/')) ? matches[0] : null);
      const alreadyConnected = !file.sourceInputKey && !input && (seen.get(hash)?.has(label) || group.some(candidate =>
        documents.has(candidate.key) && candidate.name === file.name && (!path || !candidate.path)));
      if (alreadyConnected) {
        const same=group.find(candidate=>candidate.pages===pdf.numPages&&documents.has(candidate.key)&&(candidate.path||candidate.name)===label);
        if(same&&sourceFolder&&path.startsWith(sourceFolder.name+'/'))folderMatches.push({key:same.key,parts:path.slice(sourceFolder.name.length+1).split('/')});
        if (!sharedActive()) { skippedLoads.delete(label); excludedLoads.delete(label); }
        duplicates++;
        return true;
      }
      if ((sharedActive()||reconnectOnly) && !input) {
        failures++;
        run.reconnectFailures.set(label,sharedActive()?'This PDF does not match a published drawing in this shared review.':'This PDF does not match an original drawing in the saved review. Use Manage drawings to add new PDFs or Upload corrected drawings to replace a version.');
        return true;
      }
      if (!sharedActive()) {
        skippedLoads.delete(label);
        excludedLoads.delete(label);
      }
      const reference = input ?? { key:JSON.stringify([hash,label]), path, name:file.name, hash, pages:pdf.numPages };
      if(opened.stageCandidate&&diskStage.active){
        await timings.measure('pdfDiskStageWrite',()=>withDrawingDeadline(stageSignal=>diskStage.put(hash,opened.stageCandidate,stageSignal),10000,{signal})).catch(()=>{});
        signal.throwIfAborted();
      }
      if (!input) { inputs.push(reference); indexInput(reference); }
      if(sourceFolder&&path.startsWith(sourceFolder.name+'/'))folderMatches.push({key:reference.key,parts:path.slice(sourceFolder.name.length+1).split('/')});
      documents.set(reference.key,pdfCache.register(reference,readable,{pdf,close}));
      opened = undefined; // Ownership moved to the cache.
      await pdfCache.trim();
      connected++;
      run.targets.add(reference.key);
      return reference.key;
    } catch (error) {
      if (signal.aborted) return false;
      if(error.name==='TimeoutError'){
        loadTimeouts++;
        if(attempt<2){
          defer=true;deferredLoads[attempt+1].push(file);run.loadRetryWaiting++;
          if(pendingFile){pendingFile.loaded='waiting';pendingFile.retryPass=attempt+2;pendingFile.reason='Attempt '+(attempt+1)+' timed out. Automatic retry queued.';}
          return true; // No connected drawing to extract yet.
        }
      }
      failures++;
      if (sharedActive()||reconnectOnly) run.reconnectFailures.set(label,error.name==='TimeoutError'?'Loading timed out after all three attempts. Reconnect this original PDF to retry.':'This PDF could not be read or reconnected to the existing review.');
      if (!sharedActive()&&!reconnectOnly) {
        excludedLoads.delete(label);
        skippedLoads.set(label, error.name==='TimeoutError' ? 'Loading timed out after all three attempts. '+error.message : ['SinglePageRequired'].includes(error.name) || !/\.pdf$/i.test(file.name) ? error.message :
          error.name === 'PasswordException' ? 'This PDF requires a password.' :
          error.name === 'NotReadableError' || error.name === 'NotAllowedError' ? 'The browser could not read this file. Check it opens in File Explorer, then select it again in Choose PDFs.' : 'This PDF could not be opened.');
      }
      return true;
    } finally {
      if (opened) void opened.close().catch(() => {});
      if(attempt)run.loadRetryActive--;
      if (!signal.aborted&&!defer) run.pendingFiles.delete(file);
      if (!signal.aborted&&!defer) progressiveIntake?.pending.delete(file);
    }
  };
  try {
    // Let the browser paint the “received” message before opening any files.
    await new Promise(resolve => setTimeout(resolve,0));
    let extractionState = { text:0, ocrActive:0, ocrWaiting:0,retryActive:0,retryWaiting:0 };
    let checkedTotal = 0;
    let currentReaders = [];
    let unpublished = 0;
    let firstSuccess = false, lastPaint = -Infinity;
    const showProgress = (force = false) => {
      checkedTotal=connected+duplicates+failures;
      ui.progress.value=checkedTotal;
      Object.assign(run,{checked:checkedTotal,connected,duplicates,loadFailures:failures,lanes:extractionState,
        extracted:progressiveIntake?.extracted ?? 0,extractFailures:extractSkipped});
      drawDrawingProgress(force);
      const now = performance.now();
      if (!force && now - lastPaint < 120) return;
      lastPaint = now;
      const elapsed = Math.floor((Date.now() - intakeStarted) / 1000);
      const reading = currentReaders[0] ? ` · Reading ${sourceLabel(currentReaders[0])}${currentReaders.length > 1 ? ` and ${currentReaders.length-1} more` : ''}` : '';
      const {text, ocrActive, ocrWaiting, textPhase} = extractionState;
      const activeExtraction = candidates ? ' · '+(textPhase==='complete'?'Text pass complete':'PDF text first')+' · Text ' + text + ' active · OCR / graphics ' + ocrActive + ' active / ' + ocrWaiting + ' waiting' : '';
      const review = progressiveIntake ? ' · ' + progressiveIntake.extracted + ' sheets ready for Review' : '';
      const retries=run.loadRetryWaiting+run.loadRetryActive+(extractionState.retryWaiting??0)+(extractionState.retryActive??0);
      message((checkedTotal === files.length && candidates ? 'PDF loading finished · Extracting drawing data · ' : 'Loading PDFs · ') + checkedTotal + ' of ' + files.length + ' checked · ' + connected + ' connected · ' + failures + ' skipped · ' + elapsed + 's' + reading + activeExtraction + (retries?' · '+retries+' retries pending or active':'') + review);
    };
    const publish = () => {
      clearTimeout(publishTimer);
      publishTimer = undefined;
      if (!unpublished) return;
      unpublished = 0;
      timings.review(() => refresh(false,true));
      if (firstSuccess) timings.firstShown();
    };
    const complete = row => {
      const old=existingPartial.get(progressPageKey(row.input,row.number));
      if (old && old!==row) { Object.assign(old,row); row=old; }
      if (!previews.delete(row)) results.push(row);
      processed++;
      if (row.error || row.ocrError) extractSkipped++;
      if (row.packageScanIssue) packageProblems.add(row);
      unpublished++;
      if (!row.error && !rowAwaitingOcr(row)) {
        progressiveIntake.extracted++;
        timings.firstReady();
      }
      if (!row.error && !firstSuccess) { firstSuccess = true; publish(); }
      else if (unpublished >= reviewPublishThreshold(files.length)) publish();
      else publishTimer ??= setTimeout(publish,850);
    };
    const newPipeline = () => makeSheetPipeline(candidates,undefined,{signal,timings,complete,ocrWorkers,
      preview(row) {
        if (!previews.has(row)) { previews.add(row); results.push(row); }
        unpublished++;
        if (!firstSuccess) { firstSuccess=true; publish(); }
        else publishTimer ??= setTimeout(publish,850);
      },updated(row) {
      if (!row.packageScanIssue) packageProblems.delete(row);
      unpublished++;
      publishTimer ??= setTimeout(publish,850);
    },run,changed(state) {
      const phaseChanged=extractionState.textPhase!==state.textPhase;
      extractionState = state;
      showProgress(phaseChanged);
    }});
    if(candidates)pipeline=newPipeline();
    const consume = candidates ? async key => {
      if (typeof key !== 'string') return;
      const entry = documents.get(key);
      const {input} = entry;
      const done = extractedPages.get(key) ?? new Set();
      for (let number = 1; number <= input.pages && !signal.aborted; ++number) {
        if (done.has(number)) continue;
        await pipeline.submit({ entry, target:existingPartial.get(progressPageKey(input,number)) ?? {input,number} });
        done.add(number);
      }
    } : undefined;
    const loadBatch = async (chunk, offset, attempt=0) => {
      const unchecked = await runPdfIntake(chunk,{signal,load:file=>load(file,attempt),consume,concurrency:textWorkers,update({current}) {
        currentReaders = current;
        showProgress(connected+duplicates+failures === files.length);
      }});
      publish();
      return unchecked;
    };
    const finishPipeline = async () => {
      if(!pipeline)return;
      if (!signal.aborted) intakeStop('Stop drawing extraction');
      await pipeline.finish();
      pipeline=undefined;
      publish();
    };
    // All normal files (and their extraction queues) finish first. Only then
    // spend time opening the slow files with a larger deadline. A fresh
    // extraction pipeline is needed for any PDFs connected by a retry.
    if(candidates)await runDrawingBatches(files,{signal,loadBatch});else await loadBatch(files,0);
    await finishPipeline();
    for(let attempt=1;attempt<=2&&!signal.aborted;attempt++){
      const deferred=deferredLoads[attempt];
      if(!deferred.length)continue;
      intakeStop('Stop automatic retries');
      if(candidates)pipeline=newPipeline();
      await runDrawingBatches(deferred,{signal,loadBatch:(chunk,offset)=>loadBatch(chunk,offset,attempt)});
      await finishPipeline();
      showProgress(true);
    }
    const unfinished=[...run.pendingFiles.keys()];
    remaining=unfinished.length;
    if (!sharedActive()&&!reconnectOnly) for (const file of unfinished) {
      const label = sourceLabel(file);
      if (!skippedLoads.has(label) && !excludedLoads.has(label)) skippedLoads.set(label,'Loading stopped before this PDF was checked. Select it again to retry.');
    }
  } catch (error) {
    unexpected = error;
    remaining = run.pendingFiles.size;
    if (!sharedActive()&&!reconnectOnly) {
      for (const file of run.pendingFiles.keys()) {
        const label = sourceLabel(file);
        if (!skippedLoads.has(label) && !excludedLoads.has(label))
          skippedLoads.set(label,'Loading was interrupted before this PDF was checked. Select it again to retry.');
      }
    }
  } finally {
    if (pipeline) await pipeline.finish().catch(error => { unexpected ??= error; });
    clearTimeout(publishTimer);
    activePdfIntake = undefined;
    const finishedBatches = progressiveIntake;
    recentIntake = {inputs,counts:{total:run.total,checked:run.checked,connected,duplicates,loadFailures:failures}};
    recentReconnectSkips = run.reconnectFailures.size ? {inputs,files:run.reconnectFailures} : undefined;
    progressRun = undefined;
    progressiveIntake = undefined;
    if(sourceFolder&&folderMatches.length)try{
      pdfFolderSources=await updatePdfFolderSources(previous=>mergePdfFolderSources(previous,sourceFolder,folderMatches));
      pdfFolderSaveProblem=false;scanNote+=' Original folder remembered on this device.';
    }catch{pdfFolderSaveProblem=true;scanNote+=' Folder access could not be remembered by this browser.';}
    busy = false;
    intakeStop();
    ui.progress.hidden = true;
    // The dashboard owns Add PDFs; no automatic PDF rendering after intake.
    timings.review(() => refresh(!finishedBatches,Boolean(finishedBatches)));
    if (finishedBatches?.extracted) timings.firstShown();
    finishTimings(timings,{textWorkers,pdfParsers:getPdfParsers(),renderReuse:Boolean(getRenderReuse()),renderReuseMode:getRenderReuse()===2?'titleblock-trial':getRenderReuse()?'nearby':'separate',cacheMb:getCacheMb(),ocrWorkers:candidates ? ocrWorkers : undefined,retryTimeouts:run.retryTimeouts,loadAttempts,loadTimeouts,connected, loadSkipped:failures, processed, extractionSkipped:extractSkipped, packageScansSkipped:packageProblems.size, stopped:signal.aborted, interrupted:Boolean(unexpected)});
    if (skippedLoads.size || extractSkipped) ui['skipped-drawings'].open = true;
    const outcome = reconnectOnly&&!sharedActive() ? `${connected} original PDFs reconnected.${failures ? ` ${failures} unmatched or unreadable files were not added.` : ''} Saved results were not extracted again.` : sharedActive() ? `${connected} published PDFs reconnected.${failures ? ` ${failures} unmatched or unreadable files were not added. Reconnect the original PDFs for this drawing set.` : ''}` :
      `${connected} PDF${connected === 1 ? '' : 's'} connected · ${failures} skipped this batch.`;
    message(outcome + (duplicates ? ` ${duplicates} already connected.` : '') +
      (remaining ? ` Loading stopped: ${remaining} not checked. Previously connected PDFs were kept.` : '') +
      (finishedBatches ? ` ${finishedBatches.extracted} sheets extracted for review.${pendingSheets() ? ' Use Extract drawing data for connected sheets not yet extracted.' : ''}` : '') +
      (unexpected ? ` Loading interrupted: ${unexpected.message}` : '') + scanNote);
  }
}

ui['open-drawing-manager'].addEventListener('click', () => {
  if (busy || drawingManager) return;
  drawingManager = openDrawingManager({
    pickers:ui['drawing-intake-pickers'],
    feedback:{ status:ui.status, progress:ui.progress, stop:ui['stop-folder-scan'], stopIntake:ui['stop-pdf-intake'], checklist:ui['drawing-run-checklist'] },
    read:{
      busy:() => busy,
      pickerPending:() => Boolean(pendingFolderPicker),
      canReview:() => Boolean(progressiveIntake && results.some(row => !row.error)),
      snapshot() {
        const coverage = currentCoverage();
        const rows = drawingManagerRows(inputs,documents,results,coverage.items,name => filenameCheck(name,rules));
        const configuredPackages = rules.drawingPackages?.filter(rule => !rule.discover).map(rule => rule.name) ?? [];
        const packages = combinePackageNames(configuredPackages,
          [...new Set(rows.flatMap(row => row.manual.concat(row.auto)))])
          .sort((a,b) => a.localeCompare(b));
        return {rows,packages,configuredPackages,shared:sharedActive(),reconnectOnly:reconnectFromDashboard,canReset:canResetFailedIntake(),singlePage:requiresSinglePage(rules)};
      },
    },
    preview:input => { const entry = documents.get(input.key); if (entry) showIntakePdf(entry,1); },
    remove:removeDocuments, edit:editManualPackages, reset:resetFailedIntake,
    reviewReady:() => ui['review-loaded-batches'].click(),
  });
  drawingManager.dialog.addEventListener('close', () => { drawingManager = undefined; reconnectFromDashboard=false; drawDrawingProgress(true); updateControls(); }, {once:true});
});

function editManualPackages(selection,rawName,remove) {
  if (busy || sharedActive()) return 0;
  const label = combinePackageNames([rawName])[0];
  if (!label) throw new Error('Enter a package name of up to 80 characters.');
  const key = packageKey(label);
  const name = rules.drawingPackages?.find(rule => !rule.discover && packageKey(rule.name) === key)?.name ??
    inputs.flatMap(input => input.manualPackages ?? []).find(name => packageKey(name) === key) ?? label;
  const changed = inputs.filter(input => selection.has(input.key) &&
    Boolean(input.manualPackages?.some(item => packageKey(item) === key)) === remove);
  if (!remove && changed.some(input => input.manualPackages?.length >= manualPackageLimit)) {
    throw new Error(`Use up to ${manualPackageLimit} manual packages per PDF. Nothing was changed.`);
  }
  const affected = new Set(changed);
  for (const input of changed) input.manualPackages = remove ? input.manualPackages.filter(item => packageKey(item) !== key) :
    [...(input.manualPackages ?? []),name];
  for (const row of results) if (affected.has(row.input)) setAutomaticPackages(row,row.automaticPackages ?? row.packages ?? []);
  if (changed.length) refresh();
  return changed.length;
}

async function removeDocuments(selection) {
  if (busy || sharedActive()) return 0;
  const removing = inputs.filter(input => selection.has(input.key));
  if (!removing.length) return 0;
  const keys = new Set(removing.map(input => input.key));
  const extracted = results.filter(row => keys.has(row.input.key)).length;
  const example = removing.length === 1 ? `“${removing[0].name}”` : `${removing.length} selected PDFs`;
  if (!window.confirm(`Remove ${example} from this drawing set?${extracted ? ` This also removes ${extracted} register row${extracted === 1 ? '' : 's'} and any review decisions on them.` : ''} The original files and expected list are not changed.`)) return 0;
  const entries = removing.map(input => documents.get(input.key)).filter(Boolean);
  inputs = inputs.filter(input => !keys.has(input.key));
  for (const key of keys) documents.delete(key);
  const retainedHashes=new Set(inputs.map(input=>input.hash));
  for(const input of removing)if(!retainedHashes.has(input.hash)){byteCache.delete(input.hash);await diskStage.delete(input.hash);}
  results = results.filter(row => !keys.has(row.input.key));
  if (selectedRow && keys.has(selectedRow.input.key)) selectedRow = undefined;
  for (const row of bulkSelection) if (keys.has(row.input.key)) bulkSelection.delete(row);
  if (activeDocument && entries.includes(activeDocument)) void showPage(documents.values().next().value, 1);
  refresh();
  void Promise.all(entries.map(entry => entry.close().catch(() => {})));
  return removing.length;
}

function position(event) {
  const bounds = ui.regions.getBoundingClientRect();
  const clamp = value => Math.max(0, Math.min(1, value));
  return { x: clamp((event.clientX - bounds.left) / bounds.width),
    y: clamp((event.clientY - bounds.top) / bounds.height) };
}

ui.regions.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary || !activeField || busy || step !== 'template' ||
      !setupDocument || activeDocument !== setupDocument || panMode) return;
  ui.regions.setPointerCapture(event.pointerId);
  const start = position(event);
  drawing = { id: activeField, pointerId: event.pointerId, start, box: { ...start, width: 0, height: 0 } };
  drawRegions();
  updateLoupe(event);
});

function moveBox(event) {
  if (!drawing || event.pointerId !== drawing.pointerId) return;
  const end = position(event);
  drawing.box = {
    x: Math.min(drawing.start.x, end.x),
    y: Math.min(drawing.start.y, end.y),
    width: Math.abs(drawing.start.x - end.x),
    height: Math.abs(drawing.start.y - end.y),
  };
  drawRegions();
}

function cancelLoupeWork() {
  cancelAnimationFrame(loupeFrame);
  clearTimeout(loupeTimer);
  const task = loupeDetailTask;
  loupeDetailTask = undefined;
  task?.cancel();
}

function hideLoupe() {
  cancelLoupeWork();
  const lens = ui['capture-loupe'];
  lens.hidden = true;
  delete lens.dataset.render;
}

function updateLoupe(event) {
  if (!ui.regions.classList.contains('editing') || (event.pointerType === 'touch' && !drawing)) {
    hideLoupe();
    return;
  }
  const preview = ui.preview.getBoundingClientRect();
  if (event.clientX < preview.left || event.clientX > preview.right ||
      event.clientY < preview.top || event.clientY > preview.bottom) {
    hideLoupe();
    return;
  }
  cancelLoupeWork();
  loupeFrame = requestAnimationFrame(() => {
    const previewCanvas = ui['page-canvas'];
    const sheet = ui.sheet.getBoundingClientRect();
    if (!previewCanvas.width || !previewCanvas.height) { hideLoupe(); return; }
    const lens = ui['capture-loupe'];
    const canvas = ui['loupe-canvas'];
    const context = canvas.getContext('2d');
    const diameter = 144;
    const crop = loupeCrop(sheet.width, sheet.height, event.clientX - sheet.left, event.clientY - sheet.top, (diameter - 2) / 3);
    if (!crop) { hideLoupe(); return; }
    const { box, target } = crop;
    const [dx, dy, dw, dh] = [target.x * canvas.width, target.y * canvas.height,
      target.width * canvas.width, target.height * canvas.height];
    const clear = () => {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    };
    clear();
    context.drawImage(previewCanvas, box.x * previewCanvas.width, box.y * previewCanvas.height,
      box.width * previewCanvas.width, box.height * previewCanvas.height, dx, dy, dw, dh);
    const gap = 22;
    lens.style.left = Math.max(4, Math.min(window.innerWidth - diameter - 4,
      event.clientX >= diameter + gap + 4 ? event.clientX - gap - diameter : event.clientX + gap)) + 'px';
    lens.style.top = Math.max(4, Math.min(window.innerHeight - diameter - 4,
      event.clientY + gap + diameter + 4 <= window.innerHeight ? event.clientY + gap : event.clientY - gap - diameter)) + 'px';
    lens.dataset.render = 'preview';
    lens.hidden = false;

    // Keep the prompt bitmap while moving; after a pause render just the
    // 2x lens-sized crop from the PDF. This never invokes OCR or reads a new file.
    const page = previewPage, revision = previewRevision;
    if (!page) return;
    loupeTimer = setTimeout(async () => {
      if (lens.hidden || busy || !ui.regions.classList.contains('editing') ||
          previewPage !== page || previewRevision !== revision) return;
      const detail = document.createElement('canvas');
      let task;
      try {
        task = renderRegionPreview(page, detail, box, Math.max(1, Math.ceil(Math.max(dw, dh))));
        loupeDetailTask = task;
        await task.promise;
        if (loupeDetailTask !== task || lens.hidden || busy || !ui.regions.classList.contains('editing') ||
            previewPage !== page || previewRevision !== revision) return;
        clear();
        context.drawImage(detail, dx, dy, dw, dh);
        lens.dataset.render = 'detail';
      } catch {
        // A superseded render or unreadable crop leaves the instant preview in place.
      } finally {
        if (loupeDetailTask === task) loupeDetailTask = undefined;
        detail.width = detail.height = 0;
      }
    }, 125);
  });
}

ui.regions.addEventListener('pointermove', event => { moveBox(event); updateLoupe(event); });
ui.regions.addEventListener('pointerleave', hideLoupe);
window.addEventListener('blur', hideLoupe);
ui.preview.addEventListener('scroll', hideLoupe, { passive: true });
ui.regions.addEventListener('pointerup', event => {
  if (!drawing || event.pointerId !== drawing.pointerId) return;
  moveBox(event);
  if (drawing.box.width >= 0.001 && drawing.box.height >= 0.001) {
    template.boxes[drawing.id] = drawing.box;
    delete template.presenceReferences[drawing.id];
    ui['setup-test'].hidden = true;
    const mapped = captureDefinitions(template).find(field => field.id === drawing.id);
    message(`Mapped ${mapped.label.toLowerCase()}.`);
  }
  drawing = undefined;
  hideLoupe();
  drawSetup();
  drawRegions();
  scheduleCheckpoint();
});
ui.regions.addEventListener('pointercancel', () => {
  hideLoupe();
  drawing = undefined;
  drawRegions();
});

function newProjectTemplate(name,size) {
  const result=newTemplate(name,size);
  for(const label of standardsPin?.fields??[]) {
    if(result.fields.length>=64 || result.fields.some(item=>canonical(item.label)===canonical(label))) continue;
    result.fields.push({id:'field-'+crypto.randomUUID(),label,colour:fieldColour(result.fields.length),format:'text',readMode:'auto'});
  }
  return result;
}
function currentTemplate(draft = false) {
  return parseTemplate({
    ...template, name: ui['template-name'].value,
    historyOrder: ui['history-order'].value, sheetFormat: ui['sheet-format'].value,
  }, { draft });
}

function updateTemplateList() {
  const examples = document.createElement('optgroup');
  examples.label = 'Size examples';
  examples.append(...Object.keys(exampleSizes).map(name => new Option(`${name} example`, `example:${name}`)));
  ui['saved-templates'].replaceChildren(
    new Option('Choose a title block layout', ''),
    new Option('New layout…', 'new:'),
    ...templates.map(item => new Option(item.name, `saved:${item.name}`)),
    examples,
  );
  ui['saved-templates'].value = templateSource;
  const list=ui['saved-layout-list'];
  list.replaceChildren(...templates.map(item=>{
    const selected=templateSource==='saved:'+item.name;
    const stored=layoutSetups.get(item.name);
    const hasPdf=selected?Boolean(setupDocument):Boolean(stored?.drawing);
    const row=button('',()=>void selectLayout('saved:'+item.name),{class:'saved-layout-row','aria-pressed':String(selected),'aria-label':'Edit layout '+item.name});
    row.disabled=busy || sharedActive();
    const role=layoutDefaultKind(item,templates);
    const heading=cell('span','','layout-card-title');
    heading.append(cell('strong',item.name));
    if(role){
      const badge=cell('span',role==='explicit'?'Default':'Default (auto)','layout-card-badge default-layout-badge');
      badge.title=role==='explicit'?'Explicitly designated default':'Automatic fallback; use Set as default to designate explicitly';
      heading.append(badge);
    }
    if(selected)heading.append(cell('span','Editing','layout-card-badge editing-layout-badge'));
    const count=Object.keys(item.boxes??{}).filter(id=>id!=='titleBlock'&&!id.startsWith('match-')).length;
    const identifier=(item.recognition??[]).map(rule=>rule.source==='filename'?'Filename: '+rule.value:'Area: '+rule.value).join(' · ');
    const size=item.sheetFormat||pdfPaperSize(item.size)||pdfSizeLabel(item.size)||'Any size';
    const meta=cell('span',[size,count+' mapped',identifier|| (role?'Fallback':'No identifier')].join(' · '),'layout-card-meta hint');
    const pdf=cell('span',hasPdf?'✓ '+(selected?setupDocument.file.name:stored.drawing.name):(stored?.example?'PDF unavailable':'No setup PDF'),hasPdf?'layout-pdf-ready layout-card-file':'hint layout-card-file');
    pdf.title=pdf.textContent;
    row.append(heading,meta,pdf);
    return row;
  }));
  list.hidden=!templates.length;
  const total=templates.length;
  ui['layout-summary'].textContent=total+' saved layout'+(total===1?'':'s')+' · '+(templateSource.startsWith('saved:')?'Editing '+template.name:'New layout — map fields and save.');
}

function loadTemplate(loaded, source = templates.includes(loaded) ? `saved:${loaded.name}` : '') {
  template = structuredClone(loaded);
  templateSource = source;
  activeField = profileTab === 'verification' ? undefined : template.fields[0]?.id ?? titleBlockField.id;
  ui['template-name'].value = loaded.name;
  drawMatchingCriteria();
  ui['history-order'].value = loaded.historyOrder;
  ui['matching-template'].textContent = `Matching phrases apply to the current layout · ${loaded.name}`;
  ui['sheet-format'].value = loaded.sheetFormat ?? '';
  ui['setup-test'].hidden = true;
  updateTemplateList();
  drawSetup();
  drawRegions();
}

function storeSettings() {
  try {
    localStorage.setItem(workspaceKey, JSON.stringify({ templates, rules, profileName, standardsProfile:standardsPin, reviewRoster: reviewRoster(), draftLayout: unmappedProfileLayout() }));
    return true;
  } catch {
    return false;
  }
}

async function layoutDraftIdentity(profile, pin) {
  if (pin) return 'published:'+pin.projectId+':'+pin.hash;
  const parsed = parseProjectProfile({...profile,type:projectType,version:1});
  return 'local:'+await digest(JSON.stringify(parsed));
}

function drawLayoutSaveState() {
  const status=ui['layout-save-status'];
  if (!status) return;
  const shared=Boolean(projectPin);
  status.dataset.state=layoutDraftState;
  status.textContent=!profileName?'Choose a project to save layouts.':layoutDraftState==='saving'?'Saving all layouts on this computer…':
    layoutDraftState==='error'?'Local save unavailable. Save the project '+(shared?'by publishing.':'file before closing.') :
    layoutDraftState==='local'?(shared?'Saved on this computer · Publish to save these layout changes centrally.':'Saved on this computer · Save project file to share or move all layouts.'):
    shared?'Layouts saved in the published project.':'Saved project file contains all saved layouts.';
  ui['save-all-layouts'].textContent=shared?'Publish project':'Save project file';
  ui['save-all-layouts'].disabled=busy||sharedActive()||!profileName||isActiveProfileArchived();
}

function saveLayoutDraft() {
  if (sharedActive()) return Promise.resolve(false);
  if (!layoutDraftKey) {layoutDraftState='error';drawLayoutSaveState();return Promise.resolve(false);}
  const key=layoutDraftKey;
  // Save the committed layout list, not another layout's unfinished draft.
  const saved={templates:structuredClone(templates),setupDrawings:layoutSetupEntries(layoutSetups,templates),
    legacySetupDrawing, selected:templateSource.startsWith('saved:')?templateSource.slice(6):''};
  layoutDraftState='saving';drawLayoutSaveState();
  const job=layoutSaveSequence.catch(()=>{}).then(async()=>{
    try {
      await writeLayoutDraft(key,saved);
      if(layoutDraftKey===key){layoutDraftState='local';drawLayoutSaveState();}
      return true;
    }catch{
      if(layoutDraftKey===key){layoutDraftState='error';drawLayoutSaveState();}
      return false;
    }
  });
  layoutSaveSequence=job;
  return job;
}

async function restoreSavedLayoutDraft(profile, pin, {restore=true}={}) {
  await layoutSaveSequence.catch(()=>{});
  layoutDraftKey=await layoutDraftIdentity(profile,pin);
  layoutDraftState='clean';
  if(!restore)return profile;
  try {
    const draft=await readLayoutDraft(layoutDraftKey);
    if(!draft||!Array.isArray(draft.templates))return profile;
    // Shared drafts are local to an exact published version. Do not adopt
    // unpublished settings in another review without the reviewer's choice.
    if(pin&&!window.confirm('This computer has saved, unpublished layouts for this project version. Restore them for editing? Cancel opens the published version.'))return profile;
    const parsed=parseProjectProfile({...profile,type:projectType,version:1,templates:draft.templates,
      setupDrawings:draft.setupDrawings,legacySetupDrawing:draft.legacySetupDrawing,
      draftLayout:undefined,setupDrawing:undefined});
    layoutDraftState='local';
    return {...profile,...parsed,selectedLayout:draft.selected};
  }catch{layoutDraftState='error';return profile;}
}

async function markLayoutsPublished(profile,pin) {
  const oldKey=layoutDraftKey;
  await layoutSaveSequence.catch(()=>{});
  layoutDraftKey=await layoutDraftIdentity(profile,pin);
  if(oldKey)await clearLayoutDraft(oldKey).catch(()=>{});
  layoutDraftState='clean';drawLayoutSaveState();
}

ui['save-all-layouts'].addEventListener('click',()=>ui[projectPin?'publish-project-profile':'save-profile'].click());

function rememberTemplate(saved, replaceName = saved.name) {
  const index = templates.findIndex(item => item.name === replaceName);
  if (index >= 0) templates[index] = saved;
  else templates.push(saved);
  updateLayoutSetup(layoutSetups,replaceName,saved.name,serialiseProfileDrawing(setupDocument,setupPage));
  loadTemplate(saved);
  storeSettings();
  return saveLayoutDraft();
}

// Add a separate layout in the same project, with a representative PDF and
// detected paper size. Field definitions can be carried over; never copy old
// capture boxes or recognition rules to a different drawing automatically.
function openAddLayout() {
  if(busy||sharedActive())return;
  const {dialog,body,footer,status,show}=createManagementDialog('Add title block layout',
    'Choose an example PDF for this layout. Map its fields, then save it alongside your existing layouts.','add-layout-dialog');
  const name=el('input');name.id='new-layout-name';name.maxLength=80;name.placeholder='e.g. A1 Mechanical';
  const pdf=el('input');pdf.id='new-layout-pdf';pdf.type='file';pdf.accept='.pdf,application/pdf';
  const reuse=el('input');reuse.type='checkbox';reuse.checked=true;
  const reuseLabel=el('label','','check');reuseLabel.append(reuse,document.createTextNode(' Reuse existing field names (blank capture areas)'));
  const start=action('Add & map fields',async()=>{
    if(busy)return;
    const label=name.value.trim(),file=pdf.files[0];
    if(!label||templates.some(item=>canonical(item.name)===canonical(label))){status.textContent='Enter a unique layout name.';name.focus();return;}
    if(!file||!/\.pdf$/i.test(file.name)){status.textContent='Choose a representative PDF for this layout.';return;}
    // Save any mapped layout draft before replacing its example drawing or
    // capture areas. Declining leaves the old layout untouched.
    try{
      if(Object.keys(template.boxes).length){
        const current=checkedDraft();
        const saved=templateSource.startsWith('saved:')?templates.find(item=>item.name===template.name):null;
        if(!saved||JSON.stringify(saved)!==JSON.stringify(current)){
          if(!window.confirm('Save the current mapped layout before adding another? Cancel keeps the current layout unchanged.'))return;
          if(canonical(current.name)===canonical(label)){status.textContent='Choose a different name from the current layout.';return;}
          await rememberTemplate(current,saved?.name??current.name);
        }
      }
      stashActiveLayoutSetup();
      const previousFields=structuredClone(template.fields??[]);
      busy=true;body.inert=true;start.disabled=true;updateControls();
      const encoded=await encodeSetupDrawing(file);
      await replaceSetupDrawing({file,data:encoded,page:1});
      const page=await setupDocument.pdf.getPage(1);
      const {width,height}=page.getViewport({scale:1});
      const draft=newProjectTemplate(label,{width,height});
      if(reuse.checked) {
        for(const old of previousFields) {
          const index=draft.fields.findIndex(item=>canonical(item.label)===canonical(old.label));
          if(index>=0) draft.fields[index]={...old};
          else if(draft.fields.length<64)draft.fields.push({...old});
        }
      }
      const size=pdfPaperSize({width,height});
      if(size&&Object.hasOwn(paperSizes,size))draft.sheetFormat=size;
      draft.historyOrder=template.historyOrder;
      loadTemplate(draft);
      busy=false;dialog.close();drawSetup();drawRegions();
      message('New layout “'+label+'” · map the fields on this PDF, then Save layout. Your other layouts remain saved.');
    }catch(error){status.textContent=error.message;}
    finally{busy=false;body.inert=false;start.disabled=false;updateControls();}
  },'primary');
  body.append(field('Layout name',name),field('Representative setup PDF',pdf),reuseLabel,
    el('p','For layouts of the same size, use Identify this layout after mapping.','hint'));
  footer.append(action('Cancel',()=>{if(!busy)dialog.close();}),start);
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!busy)dialog.close();});
  show();name.focus();
}
ui['add-layout'].addEventListener('click',openAddLayout);
ui['save-template-bottom'].addEventListener('click',()=>ui['save-template'].click());

function stashActiveLayoutSetup() {
  if(templateSource.startsWith('saved:'))
    updateLayoutSetup(layoutSetups,template.name,template.name,serialiseProfileDrawing(setupDocument,setupPage));
}
function projectLayoutSetups(layouts) {
  const map=new Map(layoutSetups);
  if(Object.keys(template.boxes).length) {
    const name=checkedDraft().name;
    const previous=templateSource.startsWith('saved:')?template.name:name;
    updateLayoutSetup(map,previous,name,serialiseProfileDrawing(setupDocument,setupPage));
  } else if(templateSource.startsWith('saved:')) {
    updateLayoutSetup(map,template.name,template.name,serialiseProfileDrawing(setupDocument,setupPage));
  }
  return layoutSetupEntries(map,layouts);
}
async function selectLayout(selection) {
  if(busy||sharedActive()){updateTemplateList();return;}
  if(selection===templateSource){updateTemplateList();return;}
  try {
    if(Object.keys(template.boxes).length){
      const draft=checkedDraft();
      const saved=templateSource.startsWith('saved:')?templates.find(item=>item.name===template.name):null;
      if(!saved||JSON.stringify(saved)!==JSON.stringify(draft)){
        if(!window.confirm('Save the current mapped layout before switching? Cancel keeps editing it.')){updateTemplateList();return;}
        await rememberTemplate(draft,saved?.name??draft.name);
      }
    }
    stashActiveLayoutSetup();
    busy=true;updateControls();
    let next,source=selection;
    if(selection==='new:'||!selection){next=newProjectTemplate();source='';}
    else if(selection.startsWith('example:')){
      const size=selection.slice(8);
      next={...newProjectTemplate(`${size} title block`,{...exampleSizes[size]}),sheetFormat:size};
    } else {next=templates.find(item=>'saved:'+item.name===selection);if(!next)return;}
    loadTemplate(next,source);
    const note=await restoreProfileDrawing(source.startsWith('saved:')?layoutSetups.get(next.name)?.drawing:undefined);
    if(note)message(note.trim());
    else if(!setupDocument)message('Choose a representative setup PDF for this layout.');
    else message('Loaded '+next.name+' and its setup PDF.');
  }catch(error){message(error.message);}
  finally{busy=false;drawSetup();updateTemplateList();scheduleCheckpoint();}
}
ui['saved-templates'].addEventListener('change',event=>void selectLayout(event.target.value));
ui['set-default-layout'].addEventListener('click',async()=>{
  if(busy||sharedActive()||!templateSource.startsWith('saved:'))return;
  try{
    const draft=checkedDraft({allowDefaultConflict:true});
    const original=templateSource.slice(6);
    if(draft.defaultLayout){
      if(!window.confirm('Clear the explicit default for “'+draft.name+'”? A unique rule-free layout may still be used automatically.'))return;
      delete draft.defaultLayout;
      await rememberTemplate(draft,original);scheduleCheckpoint();
      message('Explicit default cleared. Save the project to keep changes.');return;
    }
    if((draft.criteria??[]).some(criterion=>criterion.purpose!=='verify'))
      throw new Error('Remove legacy layout-identifying matching phrases before making this the default.');
    const others=templates.filter(item=>item.name!==original);
    const conflicts=defaultLayoutConflicts(draft,others);
    const clues=draft.recognition?.length?'Its current identifying rules will be removed. ':'';
    const replacements=conflicts.length?'This replaces the explicit default designation on '+conflicts.map(item=>'“'+item.name+'”').join(', ')+'. ':'';
    if(!window.confirm('Set “'+draft.name+'” as the default for compatible sheet sizes? '+clues+replacements+
      'Other same-size layouts need their own identifiers. The default is only used after specialists are ruled out.'))return;
    delete draft.recognition;draft.defaultLayout=true;
    for(const other of conflicts)delete other.defaultLayout;
    await rememberTemplate(parseTemplate(draft),original);
    scheduleCheckpoint();
    message('Default layout set. Identify all compatible specialists, run Project preflight and save the project.'+(results.length?' Re-extract loaded sheets to apply the new recognition.':''));
  }catch(error){message(error.message);}
});
ui['delete-template'].addEventListener('click', async () => {
  const name = templateSource.slice(6);
  if (busy || !templateSource.startsWith('saved:') || !name || !window.confirm(`Remove the saved layout “${name}” and its example PDF from this project?`)) return;
  busy=true;updateControls();
  try{
    templates = templates.filter(item => item.name !== name);
    layoutSetups.delete(name);
    loadTemplate(templates[0]??newProjectTemplate());
    await restoreProfileDrawing(layoutSetups.get(template.name)?.drawing);
    storeSettings();await saveLayoutDraft();scheduleCheckpoint();
  }finally{busy=false;drawSetup();updateTemplateList();}
});
ui['use-sheet-size'].addEventListener('click', async () => {
  const entry = activeDocument;
  const number = pageNumber;
  const editing = template;
  try {
    const page = await entry.pdf.getPage(number);
    if (editing !== template || entry !== activeDocument || number !== pageNumber) return;
    const { width, height } = page.getViewport({ scale: 1 });
    template.size = { width, height };
    drawSetup();
  } catch {
    message('Could not read the preview sheet dimensions.');
  }
});
ui['sheet-format'].addEventListener('change', () => { ui['setup-test'].hidden = true; scheduleCheckpoint(); });
ui['clear-sheet-size'].addEventListener('click', () => { template.size = null; drawSetup(); });
ui['save-template'].addEventListener('click', async () => {
  if(busy)return;
  busy=true;updateControls();
  try {
    const saved = checkedDraft();
    const persistent = await rememberTemplate(saved, templateSource.startsWith('saved:') ? template.name : saved.name);
    scheduleCheckpoint();
    message(persistent ? `Saved “${saved.name}” and all ${templates.length} layouts on this computer. ${projectPin?'Publish to update the shared project.':'Save project file to make them portable.'}` : 'Local layout save unavailable. Save or publish the project before closing.');
  } catch (error) { message(error.message); }
  finally{busy=false;drawSetup();updateControls();}
});
ui['export-template'].addEventListener('click', async () => {
  try { message((await saveJson(currentTemplate(), 'template')).message); }
  catch (error) { message(`Could not save the layout. ${error.message}`); }
});

function onFile(id, handler) {
  ui[id].addEventListener('change', async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || busy) return;
    try { await handler(file); }
    catch (error) { message(error.message); }
  });
}

async function replaceSetupDrawing(drawing) {
  const previous = setupDocument;
  if (drawing) {
    const { pdf, close } = await openPdf(drawing.file);
    setupDocument = { pdf, close, file: drawing.file, data: drawing.data };
    setupPage = Math.min(drawing.page, pdf.numPages);
  } else {
    setupDocument = undefined;
    setupPage = 1;
  }
  ui['setup-test'].hidden = true;
  zoom = 1;
  if (step === 'template') await showPage(setupDocument, setupPage);
  if (previous) await previous.close().catch(() => {});
}

async function restoreProfileDrawing(attachment) {
  try {
    await replaceSetupDrawing(readProfileDrawing(attachment));
    return '';
  } catch {
    await replaceSetupDrawing(null);
    return ' The setup PDF could not be opened. Choose it again in Step 1.';
  }
}

onFile('setup-pdf', async file => {
  if (!/\.pdf$/i.test(file.name)) throw new Error('Choose a PDF for the setup drawing.');
  busy = true;
  drawSetup();
  message(`Opening setup drawing “${file.name}”…`);
  try {
    await replaceSetupDrawing({ file, data: await encodeSetupDrawing(file), page: 1 });
    stashActiveLayoutSetup();
    if(templateSource.startsWith('saved:'))await saveLayoutDraft();
    updateTemplateList();scheduleCheckpoint();
    message('Setup drawing loaded for this layout. Save project to keep it.');
  } catch (error) {
    throw new Error(error.name === 'PasswordException' ? 'Choose an unlocked PDF for setup.' : 'This setup PDF could not be opened.');
  } finally {
    busy = false;
    drawSetup();
  }
});

ui['reuse-legacy-setup'].addEventListener('click',async()=>{
  if(busy||sharedActive()||!legacySetupDrawing)return;
  if(!window.confirm('Use the older unassigned example PDF for this layout? Confirm it matches the layout before mapping.'))return;
  busy=true;updateControls();
  try{
    const drawing=readProfileDrawing(legacySetupDrawing);
    await replaceSetupDrawing(drawing);
    legacySetupDrawing=undefined;stashActiveLayoutSetup();await saveLayoutDraft();updateTemplateList();scheduleCheckpoint();
  }catch(error){message(error.message);}
  finally{busy=false;drawSetup();}
});
ui['remove-setup-pdf'].addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  updateControls();
  try {
    await replaceSetupDrawing(null);
    if(templateSource.startsWith('saved:')){layoutSetups.delete(template.name);await saveLayoutDraft();}
    updateTemplateList();scheduleCheckpoint();
    message('Setup PDF removed from this layout only. Save the project to keep the change.');
  } finally {
    busy = false;
    refresh();
  }
});

onFile('import-template', async file => {
  const parsed = parseTemplate(JSON.parse(await file.text()));
  if (busy) return;
  const existing = templates.find(item => canonical(item.name) === canonical(parsed.name));
  if (existing && !window.confirm(`Replace saved layout “${existing.name}” with the imported version?`)) return;
  if(parsed.defaultLayout&&defaultLayoutConflicts(parsed,templates.filter(item=>item!==existing)).length)
    throw new Error('The imported default overlaps an existing default. Clear that default first, then import this layout.');
  stashActiveLayoutSetup();
  busy=true;updateControls();
  try {
    const prior=existing?layoutSetups.get(existing.name):undefined;
    await restoreProfileDrawing(prior?.drawing);
    await rememberTemplate(parsed,existing?.name??parsed.name);
    message(`Loaded “${parsed.name}”.`);
  }finally{busy=false;drawSetup();updateTemplateList();scheduleCheckpoint();}
});
function showFolderScan(text) {
  ui.progress.value = 0;
  ui.progress.removeAttribute('value');
  ui.progress.hidden = false;
  ui.progress.setAttribute('aria-label', 'Folder scan in progress');
  message(text);
}

function finishFolderPicker(discard = false) {
  if (!pendingFolderPicker) return;
  const {timer} = pendingFolderPicker;
  clearInterval(timer);
  pendingFolderPicker = undefined;
  intakeStop();
  ui.progress.hidden = true;
  if (discard) {
    // A native folder request can deliver its FileList late. Detach that input so
    // a cancelled request cannot start a surprise second batch.
    const previous = ui['pdf-folder'];
    const replacement = previous.cloneNode();
    replacement.value = '';
    previous.replaceWith(replacement);
    ui['pdf-folder'] = replacement;
    bindFolderInput(replacement);
  }
}

function openStandardFolderPicker() {
  if (busy) return;
  if (pendingFolderPicker) finishFolderPicker(true);
  const started = Date.now();
  pendingFolderPicker = {
    started, includeSubfolders:ui['include-subfolders'].checked, reconnectOnly:reconnectFromDashboard,
    timer:setInterval(() => {
      const elapsed = Math.floor((Date.now()-started)/1000);
      showFolderScan(`Waiting for the browser to hand over the folder · ${elapsed}s. No PDFs are being read by DC Wizard yet.${elapsed >= 8 ? ' If the folder confirmation has closed and this does not move, use Stop waiting for folder, then use Choose PDFs in a smaller selection' + (supportsFolderScan ? ' or Scan folder in app.' : '.') : ''}`);
    },1000),
  };
  showFolderScan('Waiting for the browser to hand over the folder. Confirm the selection in the file picker.');
  intakeStop('Stop waiting for folder');
  ui['pdf-folder'].click();
}

ui['scan-folder-in-app'].hidden = !supportsFolderScan;
if(supportsFolderScan)ui['pick-folder'].textContent='Pick folder (one-time)';
ui['pick-folder'].addEventListener('click', openStandardFolderPicker);
ui['stop-folder-scan'].addEventListener('click', () => {
  if (!activeFolderScan) return;
  ui['stop-folder-scan'].disabled = true;
  activeFolderScan.abort(new DOMException('Folder scan stopped by the user.', 'AbortError'));
});

ui['scan-folder-in-app'].addEventListener('click', async () => {
  if (busy || !supportsFolderScan) return;
  if (pendingFolderPicker) finishFolderPicker(true);
  showFolderScan('Choose a folder.');
  const includeSubfolders = ui['include-subfolders'].checked, reconnectOnly=reconnectFromDashboard;
  let files = [], scanNote = '', discovery = null, folder;
  busy = true;
  updateControls();
  try {
    folder = await window.showDirectoryPicker({ mode:'read',id:'dc-wizard-drawings' });
    const started = Date.now();
    activeFolderScan = new AbortController();
    ui['stop-folder-scan'].hidden = false;
    ui['stop-folder-scan'].disabled = false;
    let last = '';
    const scan = await scanPdfFolders(folder,{
      includeSubfolders, signal:activeFolderScan.signal,
      progress({files,active,queued,folders,failed,items}) {
        const elapsed = Math.round((Date.now()-started)/1000);
        const line = `Scanning folders · ${files} PDFs found · ${items} entries checked · ${folders} folders finished · ${active} active, ${queued} queued${failed ? ` · ${failed} skipped` : ''} · ${elapsed}s`;
        if (line !== last) { last = line; showFolderScan(line); }
      },
    });
    files = scan.files;
    discovery = {method:'in-app folder scan',elapsedMs:Date.now()-started, folders:scan.completed.size, skipped:scan.failed.size, stopped:scan.stopped};
    if (!sharedActive()&&!reconnectOnly) {
      for (const path of scan.completed) {
        // A top-level-only scan cannot clear a previous recursive interruption.
        const previous = skippedLoads.get(path) || excludedLoads.get(path)?.reason;
        if (!includeSubfolders && scan.childFolders && previous?.startsWith('Folder ')) continue;
        if (skippedLoads.get(path)?.startsWith('Folder ') || skippedLoads.get(path) === 'This folder could not be listed.') skippedLoads.delete(path);
        if (excludedLoads.get(path)?.stage === 'Folder scan') excludedLoads.delete(path);
      }
      for (const [path,reason] of scan.failed) {
        excludedLoads.delete(path);
        skippedLoads.set(path,reason);
      }
    }
    scanNote = scan.stopped ? ' Folder scan stopped early; only the PDFs found were loaded.' :
      scan.failed.size ? ` ${scan.failed.size} folder${scan.failed.size === 1 ? '' : 's'} could not be fully scanned. Try Pick folder or Choose PDFs in a folder containing the single sheets.` : '';
    if (!includeSubfolders && scan.childFolders) scanNote += ' Subfolders were not scanned.';
    if (!files.length) message('No PDFs found in the scanned folders.' + scanNote);
  } catch (error) {
    if (error.name === 'AbortError') message('Folder selection cancelled or unavailable.');
    else message('This browser could not scan the folder. Try Pick folder or Choose PDFs in the specific folder.');
  } finally {
    activeFolderScan = undefined;
    ui['stop-folder-scan'].hidden = true;
    busy = false;
    if (!files.length) {
      ui.progress.hidden = true;
      refresh();
      if (skippedLoads.size) ui['skipped-drawings'].open = true;
      if (discovery) finishTimings(createDrawingTimings('folder discovery',0,discovery),{stopped:discovery.stopped});
    }
  }
  if (files.length) void addFiles(files,scanNote,discovery,reconnectOnly,folder);
});

ui['files'].addEventListener('change', event => {
  const files = [...event.target.files];
  event.target.value = '';
  void addFiles(files);
});
function bindFolderInput(input) {
  input.addEventListener('change', () => {
    if (ui['pdf-folder'] !== input || busy) return;
    const includeSubfolders = pendingFolderPicker?.includeSubfolders ?? ui['include-subfolders'].checked;
    const reconnectOnly=pendingFolderPicker?.reconnectOnly??reconnectFromDashboard;
    const files = [...input.files].filter(file => /\.pdf$/i.test(file.name) &&
      (includeSubfolders || file.webkitRelativePath.split('/').length <= 2));
    const discovery = pendingFolderPicker ? {method:'browser folder picker',elapsedMs:Date.now()-pendingFolderPicker.started} : null;
    finishFolderPicker();
    input.value = '';
    if (files.length) void addFiles(files,includeSubfolders ? '' : ' Subfolders were not included.',discovery,reconnectOnly);
    else message(includeSubfolders ? 'No PDFs found in the selected folder.' :
      'No PDFs found at the top level. Pick a folder containing PDFs directly, or turn on Include subfolders.');
  });
  input.addEventListener('cancel', () => {
    if (ui['pdf-folder'] !== input || !pendingFolderPicker) return;
    finishFolderPicker();
    message('Folder selection cancelled.');
  });
}
bindFolderInput(ui['pdf-folder']);
for (const type of ['dragover', 'dragleave', 'drop']) {
  ui['drop-zone'].addEventListener(type, event => {
    event.preventDefault();
    ui['drop-zone'].classList.toggle('dragging', type === 'dragover' && !busy);
    if (type === 'drop') void addFiles([...event.dataTransfer.files]);
  });
}

function navigatePage(offset) {
  if(step==='sheet'){const {rows,index}=sheetPosition();const row=rows[index+offset];if(index>=0&&row)pickRow(row);return;}
  if (step === 'review') {
    const next = results.find(row => row.input === selectedRow?.input && row.number === pageNumber + offset);
    if (next) pickRow(next);
  } else if (activeDocument) {
    void showPage(activeDocument, pageNumber + offset);
  }
}

ui.prev.addEventListener('click', () => navigatePage(-1));
ui.next.addEventListener('click', () => navigatePage(1));
ui['zoom-out'].addEventListener('click', () => { fittedArea = null; zoom = Math.max(minZoom, zoom / 1.35); resizeSheet(); focusRegion(); });
ui['zoom-in'].addEventListener('click', () => { fittedArea = null; zoom = Math.min(maxZoom, zoom * 1.35); resizeSheet(); focusRegion(); });
ui['fit-sheet'].addEventListener('click', () => fitPreview());
ui['fit-title-block'].addEventListener('click', () => fitPreview(titleBlockBounds(currentBoxes())));
ui.preview.addEventListener('wheel', event => {
  if (reviewBusy() || !previewPage || ui.sheet.hidden || event.deltaY === 0) return;
  event.preventDefault();
  if (drawing || dragPan) return;
  const before = ui.sheet.getBoundingClientRect();
  const x = (event.clientX - before.left) / before.width;
  const y = (event.clientY - before.top) / before.height;
  const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 100 : event.deltaY;
  fittedArea = null;
  zoom = Math.max(minZoom, Math.min(maxZoom, zoom * Math.exp(-Math.max(-150, Math.min(150, delta)) * .003)));
  resizeSheet();
  const after = ui.sheet.getBoundingClientRect();
  ui.preview.scrollLeft += after.left + x * after.width - event.clientX;
  ui.preview.scrollTop += after.top + y * after.height - event.clientY;
}, { passive: false });

ui['pan-mode'].addEventListener('click', () => {
  panMode = !panMode;
  updateControls();
});

ui.preview.addEventListener('pointerdown', event => {
  const middle = event.button === 1;
  if (reviewBusy() || !event.isPrimary || !event.target.closest('#sheet') ||
      (!middle && (event.button !== 0 || (step === 'template' && !panMode)))) return;
  event.preventDefault();
  ui.preview.setPointerCapture(event.pointerId);
  dragPan = { id: event.pointerId, x: event.clientX + ui.preview.scrollLeft,
    y: event.clientY + ui.preview.scrollTop };
  ui.preview.classList.add('panning');
});
ui.preview.addEventListener('pointermove', event => {
  if (dragPan?.id !== event.pointerId) return;
  ui.preview.scrollLeft = dragPan.x - event.clientX;
  ui.preview.scrollTop = dragPan.y - event.clientY;
});
ui.preview.addEventListener('auxclick', event => {
  if (event.button === 1 && event.target.closest('#sheet')) event.preventDefault();
});
ui.preview.addEventListener('lostpointercapture', event => {
  if (dragPan?.id !== event.pointerId) return;
  dragPan = undefined;
  ui.preview.classList.remove('panning');
});

function checkableFields() {
  const labels = standardsPin ? standardsFields(standardsPin.rules,standardsPin.fields) : new Map(fields.map(({ id, label }) => [id, label]));
  for (const layout of [...templates, template]) {
    for (const field of layout.fields.filter(item => isCustomField(item.id))) {
      const key = ruleFieldKey(field);
      if (!labels.has(key)) labels.set(key, field.label);
    }
  }
  return labels;
}

function updateRuleControls() {
  for (const control of ui['extra-checks'].querySelectorAll('button')) {
    control.disabled = busy || (control.hasAttribute('data-check-duplicate') && checkDraft.length >= 100);
  }
  ui['add-check'].disabled = busy || checkDraft.length >= 100;
  ui['drawing-check-search'].disabled = busy || !checkDraft.length;
  ui['add-drawing-package'].disabled = busy || sharedActive() || packageDraft.length >= 50;
  ui['reclassify-drawing-packages'].disabled = busy || sharedActive() || !results.length;
  for (const control of ui['drawing-package-list'].querySelectorAll('input,select,button,textarea')) control.disabled = busy || sharedActive();
  ui['legacy-matching-settings'].hidden = !(template.criteria?.some(criterion => criterion.purpose !== 'verify'));
}

makeManageExports({
  ui, getFields: checkableFields, isBusy: () => busy, isShared: sharedActive,
  getSettings: () => columnsEdited && !sharedActive() ? { columns: columnDraft, columnsConfigured: true } : rules,
  saveSettings(settings) {
    if (busy || sharedActive()) return false;
    const next = parseRules({ ...rules, ...settings });
    validateExportHeadings(next);
    rules = next;
    columnDraft = structuredClone(rules.columns);
    columnsEdited = false;
    storeSettings();
    scheduleCheckpoint();
    message(profileName ? 'Export columns saved for this workspace. Save the project to reuse them.' :
      'Export columns saved for this workspace.');
    return true;
  },
});

const drawingCheckBuilder = makeDrawingCheckBuilder({
  ui, cell: (...args) => cell(...args), button,
  getChecks: () => checkDraft, getFields: checkableFields, getRows: () => results,getCheckContext:drawingRuleContext,
  getLayouts: () => [...templates, template], isBusy: () => busy,
  canTestSetup: () => Boolean(setupDocument),
  async readSetup(field) {
    const entry = setupDocument, number = setupPage, layout = currentTemplate();
    if (!entry || !layout.boxes[field]) throw new Error('Map this field on the setup PDF in Project setup first.');
    const batch = createBatchOcr(createOcr);
    try {
      const row = await readTimedSheet(entry, { input: { name: entry.file.name, pages: entry.pdf.numPages }, number }, [], layout, batch);
      if (row.error) throw new Error(row.error);
      return { text: valueOf(row, field), source: describeReadSource(row.values[field]) || 'Not read' };
    } finally { batch.reset(); }
  },
  changed() { drawStageStatus(); updateRuleControls(); },
  openMapping(field) {
    setStep('template');
    ui['presence-controls'].scrollIntoView({ block: 'center' });
    ui['presence-controls'].querySelector(`[data-presence="${field}"]`)?.focus();
  },
});
function recognitionReason(row) {
  if(!row.template)return row.templateWarning || row.error || 'No layout could be assigned.';
  if(row.layoutRecognition?.why==='manual')return 'This title block layout was manually assigned for this PDF page. Re-extraction keeps it within this drawing submission.';
  if(row.layoutRecognition?.why==='default')return 'Default layout selected: PDF size is compatible and all specialist recognition rules were ruled out.';
  if(row.layoutRecognition?.why==='matched'){
    const clues=row.layoutRecognition.evidence.filter(item=>item.layout===row.template.name && item.state==='match');
    return [pdfSizeLabel(row.sheetSize?.pdf),...clues.map(item=>item.source==='filename'
      ? `filename starts with “${item.expected}”`
      : `“${item.value}” in mapped area (${item.method==='ocr'?'OCR':'PDF text or SHX'})`)].filter(Boolean).join(' · ');
  }
  return row.templateWarning || `Existing layout matcher selected this layout using available sheet size and field evidence (${pdfSizeLabel(row.sheetSize?.pdf)}).`;
}

ui['edit-layout-recognition'].addEventListener('click',()=>{
  if(busy || sharedActive())return;
  try {
    const layout=currentTemplate(true), original=template, sample=setupDocument, number=setupPage;
    openLayoutRecognition({layout,layouts:templates,hasSetup:Boolean(sample),
      async loadPreview(canvas,signal) {
        const page=await sample.pdf.getPage(number);
        signal.throwIfAborted();
        return renderRegionPreview(page,canvas,wholeSheet,2000);
      },
      save(recognition){
        if(busy || sharedActive() || template!==original)return false;
        if(recognition.length){
          if(template.defaultLayout && !window.confirm('Adding specialist identifying rules clears this layout’s explicit default designation. Continue?'))return false;
          delete template.defaultLayout;
          template.recognition=recognition;
        }else delete template.recognition;
        storeSettings();
        scheduleCheckpoint();
        drawSetup();
        message('Layout recognition updated. Save the layout and profile to reuse these rules.');
        return true;
      }
    });
  } catch(error) { message(error.message); }
});

function startProfilePreflight() {
  if(busy || sharedActive())return;
  try{
    const layouts=availableTemplates(), applied=rules;
    const fieldLabels=checkableFields();
    const attached=new Map(projectLayoutSetups(layouts).map(entry=>[entry.layout,entry]));
    const savedSamples=layouts.map(layout=>{
      const entry=attached.get(layout.name);
      return {layout:layout.name,qa:'readiness',attachment:entry?.drawing,example:entry?.example,
        name:entry?.drawing?.name??entry?.example?.name??'',page:entry?.drawing?.page??entry?.example?.page??1};
    });
    openProfilePreflight({layouts,rules:applied,report:profilePreflight(layouts,applied),savedSamples,
      checkLabel:index=>{
        const check=applied.drawingChecks[index];
        return [fieldLabels.get(check.field)||check.field,checkRuleSummary(check)].filter(Boolean).join(' · ');
      },
      async withSamples(list,signal,progress,onResult=()=>{}) {
        const batch=createBatchOcr(createOcr), out=[];
        const selected=applied.drawingChecks.filter(check=>!['revisionSequence','unique','linkedDrawing'].includes(check.kind)&&!isAdvancedSetKind(check.kind)&&check.field!=='pdfFolder');
        const sampleRules={...applied,drawingChecks:selected};
        try {
          for(const [index,sample] of list.entries()){
            signal.throwIfAborted();
            progress(index+1,list.length);
            const {layout,qa,attachment}=sample;
            let file=sample.file;
            const item={name:file?.name??sample.name??'',expected:layout,layout:'',page:sample.page??1,reason:'',checked:false,ok:false,
              explicit:Boolean(layout || qa!=='layout'),findings:[],fields:[]};
            out.push(item);
            let doc;
            try {
              if(qa==='readiness'){
                if(!attachment){
                  item.readiness='missing';
                  item.reason=sample.example?'Saved example PDF unavailable. Reconnect or reattach it.':'No setup PDF saved. Attach one in Project setup.';
                  continue;
                }
                file=readProfileDrawing(attachment).file;
              }
              doc=await withDrawingDeadline(inner=>openDrawingPdf(file,{signal:inner,isolated:true}),15000,{signal});
              if(!Number.isSafeInteger(item.page)||item.page<1||item.page>doc.pdf.numPages){
                item.reason='Saved example page is unavailable. Select the correct page in Project setup.';
                if(qa==='readiness')item.readiness='unreadable';
                continue;
              }
              const row=await readTimedSheet(doc,{input:{name:file.name,pages:doc.pdf.numPages},number:item.page},layouts,null,batch,{signal});
              item.layout=row.template?.name ?? '';
              item.reason=recognitionReason(row);
              if(!row.template || row.error){
                if(qa==='readiness')item.readiness=row.error?'unreadable':'attention';
                item.findings=(row.layoutRecognition?.evidence??[]).slice(0,8).map(clue=>
                  `${clue.layout} · expected “${clue.expected}”, read “${clue.value||'unreadable'}”`);
                continue;
              }
              item.checked=true;
              if(qa==='readiness'){
                if(layout!==item.layout || row.templateWarning){
                  item.readiness='attention';
                  item.findings.push('Expected layout: '+layout);
                  continue;
                }
                item.fields=setupFieldReadiness(layouts.find(candidate=>candidate.name===layout),applied,row);
                item.readiness=item.fields.some(field=>field.state==='missing')?'attention':
                  item.fields.some(field=>field.state==='verify')?'verify':item.fields.length?'ready':'no-checks';
              }
              const states=new WeakMap();
              const findings=checkConfiguredDrawings([row],sampleRules,{states,fullScope:false})[0]??[];
              const problems=selected.map(check=>checkEvaluationBlocker(check,row,states)).filter(Boolean);
              if(qa!=='layout'){
                item.qa=!selected.length || problems.length?'Not fully checked':findings.some(issue=>issue.blocking!==false)?'Blocking check failed':
                  findings.length?'Passed with warnings':'Passed';
                item.findings=[...new Set([...problems,...findings.map(issue=>issue.text)])].slice(0,12);
              }
              item.ok=(!layout || layout===item.layout) && !row.templateWarning &&
                (qa==='layout' || (qa==='fail' ? findings.some(issue=>issue.blocking!==false) : ['Passed','Passed with warnings'].includes(item.qa)));
              if(layout && layout!==item.layout)item.findings.unshift(`Expected layout: ${layout}`);
            }catch(error){
              if(signal.aborted)throw error;
              item.reason=error.name==='TimeoutError'?'Sample PDF took too long to open.':'Could not open or check this sample PDF.';
              if(qa==='readiness')item.readiness='unreadable';
            }finally{
              if(doc)await doc.close().catch(()=>{});
              if(!signal.aborted)onResult(item,index);
            }
          }
        }finally{batch.reset();}
        return out;
      }
    });
  }catch(error){message(error.message);}
}
ui['open-profile-preflight'].addEventListener('click',startProfilePreflight);
ui['intake-profile-preflight'].addEventListener('click',startProfilePreflight);

function mapPackageArea(pkg, updated, isCurrent = () => packageDraft.includes(pkg)) {
  if (busy || sharedActive()) return;
  if (!setupDocument) throw new Error('Set up a representative PDF and select its layout in Project setup before drawing a package area.');
  const layout = currentTemplate(true).name;
  const key = packageLayoutKey(layout);
  const sample = setupDocument;
  const number = setupPage;
  const initial = pkg.regions?.find(region => packageLayoutKey(region.layout) === key)?.box;
  openPackageAreaDialog({
    packageName: pkg.name, layout, initial,
    async loadPreview(canvas, signal) {
      const page = await sample.pdf.getPage(number);
      signal.throwIfAborted();
      return renderRegionPreview(page, canvas, wholeSheet, 2000);
    },
    save(box) {
      if (busy || sharedActive() || setupDocument !== sample || !isCurrent()) return false;
      const regions = (pkg.regions ?? []).filter(region => packageLayoutKey(region.layout) !== key);
      if (regions.length >= 50) throw new Error('Use up to 50 layouts per package.');
      pkg.regions = [...regions, { layout, box }];
      pkg.area = 'custom';
      updated();
    },
  });
}

const packageControls = makePackageControls({
  container: ui['drawing-package-list'], addButton: ui['add-drawing-package'],
  getPackages: () => packageDraft, isBusy: () => busy || sharedActive(),
  getFieldAreas: () => packageAreaOptions([...templates, template]),
  onMapArea: mapPackageArea, onChange: drawStageStatus,
});
function drawChecks() {
  drawingCheckBuilder.draw();
  updateRuleControls();
}

function drawRuleForm() {
  drawingCheckBuilder.clearTestNotes();
  columnDraft = structuredClone(rules.columns);
  columnsEdited = false;
  checkDraft = structuredClone(rules.drawingChecks);
  packageDraft = structuredClone(rules.drawingPackages ?? []);
  packageControls.render();
  drawChecks();
}

function readRuleForm({ includeRestoredExportDraft = false } = {}) {
  const next = parseRules({
    drawingChecks: checkDraft, drawingPackages: packageDraft,
    columns: includeRestoredExportDraft && columnsEdited ? columnDraft : rules.columns,
    columnsConfigured: rules.columnsConfigured || (includeRestoredExportDraft && columnsEdited), referenceMapping: rules.referenceMapping,
    referenceComparisonMode: rules.referenceComparisonMode,
  });
  validateExportHeadings(next);
  return next;
}

function verifySinglePageInputs(next) {
  if (requiresSinglePage(next) && inputs.some(input => input.pages !== 1)) {
    throw new Error('Remove the multi-page PDFs in Add PDFs before applying a single-sheet profile or rule. Existing drawings and decisions were not changed.');
  }
}

function hasRuleChanges(next) {
  return JSON.stringify(next.drawingChecks) !== JSON.stringify(rules.drawingChecks) ||
    JSON.stringify(next.drawingPackages) !== JSON.stringify(rules.drawingPackages);
}

function ruleDraftStatus() {
  try { return hasRuleChanges(readRuleForm()) ? 'pending' : 'applied'; }
  catch { return 'invalid'; }
}

function drawProjectRulesButton(state = ruleDraftStatus()) {
  const control = ui['apply-project-rules'];
  control.disabled = busy || sharedActive() || !profileName || state === 'applied';
  control.textContent = state === 'applied' ? 'Rules applied' : results.length ? 'Apply rules & recheck drawings' : 'Apply project rules';
  ui['project-rule-status'].textContent = state === 'applied' ? 'No unapplied changes. Use Save project to keep the project rules.' :
    state === 'invalid' ? 'One or more rule settings need attention.' : results.length ? 'Recheck the existing extracted data without reading the PDFs again. New mapped areas may need extraction.' : 'Apply these changes before adding or extracting PDFs.';
}

function showWorkflowBlocker(reason, { focus, alternate } = {}) {
  message(reason);
  if (document.querySelector('#workflow-blocker[open]')) return;
  const { dialog, body, footer, close, show } = createManagementDialog(
    'Resolve before continuing', 'No drawing or review decision has been changed.', 'workflow-blocker');
  dialog.classList.add('workflow-blocker-dialog');
  body.append(el('p', reason, 'review'));
  const done = action('OK', () => dialog.close(), 'primary');
  footer.append(...(alternate ? [action(alternate.label, () => { dialog.close('alternate'); alternate.run(); })] : []), done);
  close.addEventListener('click', () => dialog.close());
  if (focus) dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'alternate') {
      focus.scrollIntoView({block:'nearest'});
      focus.focus();
    }
  }, {once:true});
  show();
  done.focus();
}

function showRuleBlocker(error, options) {
  if (packageControls.showValidation?.()) return;
  showWorkflowBlocker(error.message, options);
}

function ensureDrawingChecksApplied(next) {
  if (hasRuleChanges(next)) {
    throw new Error('Apply project rules in Step 2 to use the draft checks and packages.');
  }
}

ui['project-form'].addEventListener('submit', event => {
  event.preventDefault();
  try {
    if (busy || sharedActive()) return;
    const next = readRuleForm();
    if (!hasRuleChanges(next)) { drawProjectRulesButton('applied'); return; }
    verifySinglePageInputs(next);
    const automaticRules = value => (value.drawingPackages ?? []).filter(pkg => !pkg.manualOnly);
    if (results.length && JSON.stringify(automaticRules(next)) !== JSON.stringify(automaticRules(rules))) {
      packageRunNeeded = true;
      for (const row of results) { delete row.packageScanIssue; setAutomaticPackages(row,[],[]); }
    }
    rules = next;
    if (!automaticRules(rules).length) { for (const row of results) { delete row.packageScanIssue; setAutomaticPackages(row,[],[]); } packageRunNeeded = false; }
    const persistent = storeSettings();
    refresh();
    const rechecked=results.length ? ' Rules rechecked on '+results.length+' existing drawing'+(results.length===1?'':'s')+' using extracted data; no PDF extraction was rerun.' : '';
    message('Project rules applied.'+rechecked+(packageRunNeeded ? ' Use Refresh package groups to update the drawings already extracted.' :
      persistent ? ' Use Save project in Project setup to update the saved project.' : ' Save the project in Project setup or save a review backup to keep them.'));
  } catch (error) {
    showRuleBlocker(error, inputs.some(input => input.pages !== 1) && /single-sheet/u.test(error.message) ? {
      alternate: {label:'Manage connected PDFs', run() { setStep('files'); ui['open-drawing-manager'].click(); }},
    } : {focus: ui['apply-project-rules']});
  }
});

function setProfileTab(next) {
  if (next !== profileTab) {
    hideLoupe();
    profileTab = next;
    activeField = next === 'verification' ? undefined : template.fields[0]?.id ?? titleBlockField.id;
    drawRegions();
  }
  ui.workspace.dataset.profileTab = next;
  for (const tab of ['extraction', 'verification']) {
    ui[`${tab}-settings`].hidden = !profileName || tab !== next;
  }
  const verifying = next === 'verification';
  ui['setup-heading'].textContent = verifying ? 'Drawing checks' : 'Project setup';
  ui['project-setup-controls'].hidden = verifying;
  ui['manage-project'].hidden = verifying;
  ui['checks-need-profile'].hidden = !verifying || Boolean(profileName);
  ui['next-verification'].hidden = !profileName || next === 'verification';
  ui['next-files'].hidden = !profileName || next !== 'verification';
  if (next === 'verification') {
    drawReferenceStatus();
    drawChecks();
    packageControls.render();
  }
  if (step === 'template') updateStepHelp(next === 'verification' ? 'verification' : 'template');
  updateControls();
}

function rowsPending(only) {
  const existing = new Map();
  for (const row of results) {
    if (!existing.has(row.input.key)) existing.set(row.input.key, new Set());
    if (!rowAwaitingOcr(row)) existing.get(row.input.key).add(row.number);
  }
  const partial = new Map(results.filter(rowAwaitingOcr).map(row=>[progressPageKey(row.input,row.number),row]));
  return [...documents.values()].filter(entry => !only || only.has(entry.input.key)).flatMap(entry => Array.from({ length: entry.input.pages }, (_, index) =>
    partial.get(progressPageKey(entry.input,index+1)) ?? {input:entry.input,number:index+1}
  ).filter(row => !existing.get(row.input.key)?.has(row.number)));
}

function pendingSheets() {
  return [...documents.values()].reduce((count, entry) => count + entry.input.pages, 0) -
    results.filter(row => documents.has(row.input.key) && !rowAwaitingOcr(row)).length;
}

const packageEvidence = new WeakMap();

async function readSheet(entry, target, candidates, chosen, getOcr, signal, options = {}) {
  const { input, number } = target;
  const manual=resolveManualLayout(target,candidates,chosen);
  const row = { input, number, template: manual?.template ?? null, values: {}, history: null, confirmed: null,
    ...(manual?{layoutRecognition:manual.recognition,templateWarning:manual.warning}:{}) };
  let page, lease, renderScope;
  try {
    lease = await acquirePdf(entry,signal);
    page = await whileDrawingActive(signal,() => lease.pdf.getPage(number));
    signal?.throwIfAborted();
    if(!options.probe)renderScope=createSheetRenderScope(page,{enabled:Boolean(getRenderReuse()),timings:runTimings});
    const configureRegions=(layout,ids)=>renderScope?.configure(ids.map(id=>({
      box:layout.boxes[id],kind:presenceFields.some(field=>field.id===id)?'graphic':'ocr',
    })),getRenderReuse()===2?layout.boxes.titleBlock:null);
    if (options.seed) {
      const seed=options.seed;
      configureRegions(seed.template,seed.pendingOcr??[]);
      const evidence=packageEvidence.get(seed) ?? {items:[],shxItems:[]};
      Object.assign(row,await extractPage(page,evidence,seed.template,rules,getOcr,signal,{seed,priority:options.priority,renderScope}));
      row.template=seed.template;
      row.sheetSize={...seed.sheetSize};
      row.templateWarning=seed.templateWarning;
      row.layoutRecognition=seed.layoutRecognition;
      row.presence={...seed.presence};
      if(seed.pendingOcr?.includes('sheetSize')) {
        row.sheetSize.printed=await readPrintedSize(page,evidence,seed.template.boxes.sheetSize,getOcr,'ocr',signal,renderScope);
      }
      for(const {id} of presenceFields) if(seed.pendingOcr?.includes(id)){
        const read=()=>recognisePresence(page,seed.template.boxes[id],seed.template.presenceReferences[id],id==='northArrow',signal,renderScope);
        row.presence[id]=await (runTimings?runTimings.measure('graphicalRecognition',read):read());
        signal?.throwIfAborted();
      }
      return row;
    }
    const evidence = await whileDrawingActive(signal,() => runTimings?runTimings.measure('pdfTextAndAnnotations',()=>readPageEvidence(page)):readPageEvidence(page));
    if (rules.drawingPackages?.some(pkg => !pkg.manualOnly)) packageEvidence.set(row, evidence);
    signal?.throwIfAborted();
    const identification=manual?null:await recogniseLayout(candidates,{
      size:evidence.size,name:input.name,readText:box=>readLayoutLabelText(evidence,box),
      readOcr:options.probe?undefined:box=>readLayoutLabelOcr(page,box,getOcr,signal,runTimings),
    });
    if(identification?.needsOcr)requireDrawingOcr();
    if(identification?.handled)row.layoutRecognition={why:identification.why,evidence:identification.evidence};
    const eligible=identification?.eligible ?? candidates;
    const sizeCandidates=manual?(manual.template?[manual.template]:[]):identification?.handled?(identification.template?[identification.template]:[]):eligible;
    const sizes = new Map();
    const crops = new Map();
    const deferredSize=new Set();
    for (const layout of sizeCandidates) {
      signal?.throwIfAborted();
      const box = layout.boxes.sheetSize;
      if (!box) continue;
      const key = [box.x, box.y, box.width, box.height, layout.sheetSizeReadMode].join(',');
      if (!crops.has(key)) {
        try { crops.set(key, await readPrintedSize(page,evidence,box,getOcr,layout.sheetSizeReadMode,signal,renderScope)); }
        catch(error){
          // A securely identified layout can read a printed size later.
          // Legacy competing layouts may depend on this evidence: defer the
          // sheet instead of guessing which mapped fields should be used.
          const unambiguous=manual?.template || identification?.handled&&identification.template===layout ||
            sizeCandidates.length===1&&layoutSizeCompatible(layout,evidence.size);
          if(error!==deferDrawingOcr || !options.probe || !unambiguous)throw error;
          deferredSize.add(layout);crops.set(key,undefined);
        }
      }
      sizes.set(layout,crops.get(key));
    }
    signal?.throwIfAborted();
    const matched = manual ?? (identification?.handled ? identification : matchTemplate(eligible, evidence, sizes));
    row.template = matched.template ?? null;
    const reliable = [...sizes].filter(([, reading]) => reading?.confidence >= 65 && !reading.readingConflict);
    const consensus = reliable.length && new Set(reliable.map(([, reading]) => reading.code)).size === 1
      ? reliable[0] : null;
    const sizeLayout = row.template?.boxes.sheetSize ? row.template : consensus?.[0];
    row.sheetSize = { pdf: evidence.size, box: sizeLayout?.boxes.sheetSize, printed: sizes.get(sizeLayout) };
    row.templateWarning = matched.warning ?? '';
    if (row.template) {
      configureRegions(row.template,[...extractionFields(row.template).filter(field=>field.readMode!=='text').map(field=>field.id),
        'history',...presenceFields.map(field=>field.id)]);
      Object.assign(row, await extractPage(page, evidence, row.template, rules, getOcr, signal, {textFirst:options.probe,renderScope}));
      row.presence = {};
      if(deferredSize.has(row.template))row.pendingOcr.push('sheetSize');
      for (const { id } of presenceFields) {
        signal?.throwIfAborted();
        const box = row.template.boxes[id];
        if (box) {
          if(options.probe)row.pendingOcr.push(id);
          else {const read=()=>recognisePresence(page,box,row.template.presenceReferences[id],id==='northArrow',signal,renderScope);row.presence[id]=await (runTimings?runTimings.measure('graphicalRecognition',read):read());signal?.throwIfAborted();}
        }
      }
      for (const { id } of reviewFields(row.template)) {
        const prior=target.values?.[id],override=prior?.override,verified=currentManualOcrVerification(target,id);
        if(override===undefined&&!verified)continue;
        row.values[id]??={value:'',source:'Not mapped'};
        if(override!==undefined&&override!==row.values[id].value)row.values[id].override=override;
        if(verified && JSON.stringify(target.template?.boxes?.[id])===JSON.stringify(row.template.boxes?.[id]) &&
          (!row.values[id].readingConflict||JSON.stringify(prior?.readingConflict)===JSON.stringify(row.values[id].readingConflict))) {
          row.values[id].override=verified.value;
          row.values[id].manualVerification=verified;
        }
      }
    }
  } catch (error) {
    if (error === deferDrawingOcr || signal?.aborted) throw error;
    row.error = 'Could not read this sheet.';
  } finally {
    renderScope?.release();
    page?.cleanup();
    lease?.release();
  }
  return row;
}

function checkedDraft({allowDefaultConflict=false}={}) {
  const draft = currentTemplate();
  const source = templateSource.startsWith('saved:') ? template.name : '';
  if (templates.some(item => item.name !== source && canonical(item.name) === canonical(draft.name))) {
    throw new Error('Use a different name for this template. A saved layout already uses that name.');
  }
  if(draft.defaultLayout&&!allowDefaultConflict&&defaultLayoutConflicts(draft,templates.filter(item=>item.name!==source)).length)
    throw new Error('This sheet size overlaps another default layout. Clear the existing default before saving this change.');
  return draft;
}

function unmappedProfileLayout() {
  return !Object.keys(template.boxes).length ? currentTemplate(true) : undefined;
}

function availableTemplates() {
  if (!Object.keys(template.boxes).length) return templates;
  const draft = checkedDraft();
  const source = templateSource.startsWith('saved:') ? template.name : '';
  return source && templates.some(item=>item.name===source)?templates.map(item=>item.name===source?draft:item):[...templates,draft];
}

async function readTimedSheet(entry, target, candidates, chosen, batch, options = {}) {
  const { signal, probe = false, isolated = false, seed, priority, timeoutMs } = typeof options === 'boolean' ? { isolated:options } : options;
  let usedOcr = false;
  try {
    if (!entry) throw new Error('The PDF is disconnected.');
    return await withDrawingDeadline(async inner => {
      const read = source => readSheet(source, target, candidates, chosen, probe ? requireDrawingOcr : () => {
        usedOcr = true;
        return batch.get(inner);
      }, inner, {probe,seed,priority});
      if (!isolated) return read(entry);
      const source = await openDrawingPdf(entry.file, { signal:inner, isolated:true, knownHash:entry.input.hash, ranged:true });
      inner.addEventListener('abort', source.abort, { once:true });
      try { return await read(source); }
      finally {
        inner.removeEventListener('abort', source.abort);
        void source.close().catch(() => {});
      }
    },timeoutMs,{signal});
  } catch (error) {
    if (error === deferDrawingOcr) throw error;
    const timedOut = error.name === 'TimeoutError';
    if (usedOcr && (timedOut || signal?.aborted)) batch.reset();
    if (signal?.aborted) throw error;
    const manual=resolveManualLayout(target,candidates,chosen);
    return {
      input: target.input, number: target.number, template: manual?manual.template:target.template??null, confirmed:null,
      ...(manual?{layoutRecognition:manual.recognition,templateWarning:manual.warning}:{}),
      values: Object.fromEntries(Object.entries(target.values ?? {}).filter(([,value]) => value.override !== undefined)
        .map(([id,value]) => [id, {value:'',override:value.override,source:'Manual edit'}])),
      error: timedOut ? `Extraction timed out after ${(timeoutMs??60_000)/1000} seconds. Retry skipped extraction to try again.` : 'Could not read this sheet.',
      extractionTimedOut:timedOut,
    };
  }
}

async function groupDrawing(row, entry, batch, { signal, probe = false } = {}) {
  row.packageDiscoveries = [];
  delete row.packageScanIssue;
  if (row.error || !entry || !rules.drawingPackages?.some(pkg => !pkg.manualOnly)) return [];
  let usedOcr = false, trouble;
  try {
    const classification = await withDrawingDeadline(async inner => {
      const existingEvidence=packageEvidence.get(row);
      const classify=(page,evidence)=>classifyDrawingPackages(page,evidence,row.template,rules.drawingPackages,
        probe?requireDrawingOcr:()=>{usedOcr=true;return batch.get(inner);},inner,
        {resetOcr:()=>batch?.reset(),problem:value=>{trouble=value;},timings:runTimings});
      // Native classification already has the page text. Do not acquire a
      // second decoded PDF or render anything until a slow read is necessary.
      if(probe && existingEvidence)return await classify(null,existingEvidence);
      const lease=await acquirePdf(entry,inner);
      try {
        const page=await whileDrawingActive(inner,()=>lease.pdf.getPage(row.number));
        inner.throwIfAborted();
        const evidence=existingEvidence??await whileDrawingActive(inner,()=>readPageEvidence(page));
        inner.throwIfAborted();
        return await classify(page,evidence);
      } finally {lease.release();}
    }, 12_000, {signal});
    row.packageDiscoveries = classification.discoveries;
    if (trouble) row.packageScanIssue = trouble;
    return classification.names;
  } catch (error) {
    if (error === deferDrawingOcr) throw error;
    if (usedOcr) batch?.reset();
    if (signal?.aborted) throw error;
    row.packageScanIssue = error.name === 'TimeoutError' ? 'timeout' : 'read';
    return [];
  } finally { packageEvidence.delete(row); }
}

function makeSheetPipeline(candidates, chosen, {signal,timings,complete,changed,run,ocrWorkers=1,preview=()=>{},updated=()=>{}}) {
  const lanes=Array.from({length:ocrWorkers},()=>createBatchOcr(createOcr));
  const worker=(index,label)=>{
    const lane=lanes[index];
    return {reset:()=>lane.reset(), async get(inner) {
      const engine=await lane.get(inner);
      return {setParameters:(...args)=>engine.setParameters(...args),
        recognize:(...args)=>timings.measure(label,()=>engine.recognize(...args))};
    }};
  };
  const activeFieldReads=new Map();
  const read=(job,probe,lane=0,attemptSignal=signal)=>timings.measure(probe?'textExtraction':'ocrExtraction',
    ()=>readTimedSheet(job.entry,job.target,candidates,chosen,worker(lane,'fieldRecognition'),{
      probe,signal:attemptSignal,timeoutMs:retryTimeoutMs(run?.retryTimeouts ?? retryTimeouts(),probe?'text':'ocr',(job.retryPass??1)-1),seed:job.seed,priority:job.seed ? ocrFieldOrder(job.seed.template) : undefined,
      isolated:!probe&&(job.retryPass>=2||job.target.extractionTimedOut||/(?:Extraction (?:timed out|skipped) after \d+(?:\.\d+)? seconds|after 60 seconds)/.test(job.target.error??'')),
    }));
  async function classify(row,job,probe,lane=0) {
    if (!row.error&&(probe||!rowAwaitingOcr(row))&&rules.drawingPackages?.some(pkg=>!pkg.manualOnly)) {
      const names=await timings.measure(probe?'packageText':'packageOcr',
        ()=>groupDrawing(row,job.entry,worker(lane,'packageRecognition'),{signal,probe}));
      setAutomaticPackages(row,names);
    } else setAutomaticPackages(row,[]);
    return row;
  }
  async function finalizeFields(row,job) {
    if(rowAwaitingOcr(row))return {row};
    if(job.packageNativeDone)return {row};
    const followUp=()=>({row,next:{...job,seed:undefined,packageRow:row,optional:true}});
    if(job.packageNeedsOcr)return followUp();
    try { return {row:await classify(row,job,true)}; }
    catch (error) {
      if(error!==deferDrawingOcr) throw error;
      row.packageScanIssue='pending';
      setAutomaticPackages(row,[]);
      return followUp();
    }
  }
  const pipeline=createDrawingPipeline({
    signal,changed(state){if(state.textPhase==='complete')timings.textPassComplete();changed(state);},slowLimit:ocrWorkers,textFirst:true,
    complete(row) { run?.pageStates.delete(progressPageKey(row.input,row.number)); complete(row); },
    async probe(job) {
      const key=progressPageKey(job.target.input,job.target.number);
      const old=job.target;
      // A resumed update may reuse fields only when the same title-block mapping is still in use.
      if (!chosen && old.template && rowAwaitingOcr(old) && (!old.layoutRecognition?.assignment || manualLayoutAssignment(old)) && candidates.some(t=>JSON.stringify(t)===JSON.stringify(old.template))) {
        run?.pageStates.set(key,'waitingOcr');
        return {next:{...job,seed:old}};
      }
      run?.pageStates.set(key,'text');
      if (old.extractionTimedOut || /(?:Extraction (?:timed out|skipped) after \d+(?:\.\d+)? seconds|after 60 seconds)/.test(old.error??'')) {
        run?.pageStates.set(key,'waitingOcr'); return {next:job};
      }
      try {
        const row=await read(job,true);
        if (signal?.aborted || run !== progressRun) return {};
        if (row.extractionTimedOut) { run?.pageStates.set(key,'retry2'); return {next:{...job,retryPass:2}}; }
        if (rowAwaitingOcr(row)) {
          const next={...job,seed:row};
          // Native package discovery belongs to the text pass too; any image
          // fallback is deferred until the required field/graphics queue finishes.
          if(rules.drawingPackages?.some(pkg=>!pkg.manualOnly)){
            try{await classify(row,job,true);next.packageNativeDone=true;}
            catch(error){if(error!==deferDrawingOcr)throw error;row.packageScanIssue='pending';next.packageNeedsOcr=true;}
          }
          packageEvidence.delete(row);
          run?.pageStates.set(key,'waitingOcr');
          if (!rowAwaitingOcr(old) && progressiveIntake) preview(row);
          return {next};
        }
        return await finalizeFields(row,job);
      } catch (error) {
        if(error!==deferDrawingOcr) throw error;
        // Some layouts depend on an OCR-read sheet size. Don't publish fields
        // from an unverified layout merely to get an earlier provisional result.
        run?.pageStates.set(key,'waitingOcr');
        return {next:job};
      }
    },
    async recognise(job,lane) {
      if (job.packageRow) {
        const row=await classify({...job.packageRow},job,false,lane);
        if (!signal?.aborted && run === progressRun) {
          job.packageRow.packageScanIssue=row.packageScanIssue;
          setAutomaticPackages(job.packageRow,row.automaticPackages,row.packageDiscoveries);
          updated(job.packageRow);
        }
        return null;
      }
      const key=progressPageKey(job.target.input,job.target.number);
      if (!job.seed || rowAwaitingOcr(job.seed)) run?.pageStates.set(key,job.retryPass>=2?'retrying'+job.retryPass:'ocr');
      let reading;
      if(job.seed&&!rowAwaitingOcr(job.seed)) reading=job.seed;
      else {
        const controller=new AbortController();
        const abort=()=>controller.abort(signal?.reason);
        signal?.addEventListener('abort',abort,{once:true});
        if(signal?.aborted)abort();
        if(job.seed)activeFieldReads.set(job.seed,controller);
        try { reading=await read(job,false,lane,controller.signal); }
        catch(error) {
          if(signal?.aborted||!job.seed||rowAwaitingOcr(job.seed))throw error;
          reading=job.seed; // A reviewer finished the field(s) first.
        } finally {
          if(job.seed&&activeFieldReads.get(job.seed)===controller)activeFieldReads.delete(job.seed);
          signal?.removeEventListener('abort',abort);
        }
      }
      if (signal?.aborted || run !== progressRun) return null;
      if (reading.extractionTimedOut && (job.retryPass??1)<3 && (!job.seed||rowAwaitingOcr(job.seed))) {
        const retryPass=(job.retryPass??1)+1;
        run?.pageStates.set(key,'retry'+retryPass);
        return {retry:{...job,retryPass}};
      }
      if(reading.extractionTimedOut&&(job.retryPass??1)>=3) {
        const seconds=retryTimeoutMs(run?.retryTimeouts??retryTimeouts(),'ocr',2)/1000;
        reading.error='Extraction skipped after the final automatic retry ('+seconds+' seconds). Use Manual review required or Retry skipped extraction.';
      }
      let row=reading;
      if (job.seed) { mergeOcrFields(job.seed,reading); row=job.seed; }
      const result=await finalizeFields(row,job);
      return {row:result.row,followUp:result.next};
    },
  });
  if (run) {
    run.prioritize=pipeline.prioritize;
    run.manualOcrComplete=row=>{
      if (rowAwaitingOcr(row)) return;
      const key=progressPageKey(row.input,row.number);
      if (!run.pageStates.has(key)) return;
      run.pageStates.delete(key);
      run.queued?.delete(key);
      activeFieldReads.get(row)?.abort(new DOMException('Review completed manually','AbortError'));
      const needsGroups=rules.drawingPackages?.some(pkg=>!pkg.manualOnly);
      const changed=pipeline.replaceQueued(job=>job.seed===row&&!job.packageRow,job=>{
        if (!needsGroups || job.packageNativeDone) return null;
        row.packageScanIssue='pending';
        return {...job,seed:undefined,packageRow:row,optional:true};
      });
      // If the worker already owns the job it will finish normally, but merge
      // only into fields still awaiting OCR. The user needn't wait to review.
      if (changed.length) complete(row);
    };
  }
  return {
    submit:pipeline.submit,
    async finish() { try { await pipeline.finish(); } finally { for(const lane of lanes) lane.reset(); } },
  };
}

function ocrFieldOrder(template) {
  const available=new Map(reviewFields(template).map(field=>[ruleFieldKey(field),field.id]));
  const keys=rules.drawingChecks.flatMap(checkDependencies);
  if (template?.fields) for(const field of template.fields) if(field.required) keys.unshift(ruleFieldKey(field));
  return [...new Set(keys.map(key=>available.get(key)??key))];
}


function drawPackageScanIssues(visibleRows) {
  const failed = visibleRows.filter(row => row.packageScanIssue && (row.packageScanIssue !== 'pending' || !busy));
  ui['package-scan-issues'].hidden = !failed.length;
  ui['package-scan-issues-title'].textContent = failed.length + ' package scans to retry';
  const retry = ui['retry-package-scans'];
  retry.hidden = sharedActive();
  retry.disabled = busy || !failed.some(row => documents.has(row.input.key));
  const items = failed.slice(0,30).map(row => cell('li', row.input.name + ' · Page ' + row.number + ' · ' +
    (row.packageScanIssue === 'timeout' ? 'Timed out' : row.packageScanIssue === 'pending' ? 'Scan did not finish' : 'Could not read the package area') +
    (documents.has(row.input.key) ? '' : ' · Reconnect the PDF to retry')));
  if (failed.length > 30) items.push(cell('li', '+' + (failed.length - 30) + ' more'));
  ui['package-scan-issues-list'].replaceChildren(...items);
}
ui['retry-package-scans'].addEventListener('click', () => void refreshPackageGroups(true));
ui['reclassify-drawing-packages'].addEventListener('click', () => void refreshPackageGroups());
async function refreshPackageGroups(retryOnly = false) {
  if (sharedActive() || busy) return;
  try { ensureDrawingChecksApplied(readRuleForm()); }
  catch (error) { showRuleBlocker(error, {focus:ui['apply-project-rules']}); return; }
  const connected = results.filter(row => documents.has(row.input.key) && !row.error && (!retryOnly || row.packageScanIssue));
  if (!connected.length && rules.drawingPackages?.length) { message('Reconnect PDFs to refresh package groups.'); return; }
  const batch = createBatchOcr(createOcr);
  busy = true;
  refresh();
  try {
    beginDrawingProgress('Package grouping', connected.length || 1);
    if (!rules.drawingPackages?.length) {
      for (const row of results) { delete row.packageScanIssue; setAutomaticPackages(row,[],[]); }
    } else {
      for (const [index, row] of connected.entries()) {
        message(`Grouping ${index + 1} of ${connected.length} · ${row.input.name}`);
        setAutomaticPackages(row,await groupDrawing(row, documents.get(row.input.key), batch));
        ui.progress.value = index + 1;
      }
      if (!retryOnly && packageRunNeeded) for (const row of results) if (!documents.has(row.input.key)) setAutomaticPackages(row,[],[]);
    }
    const disconnected = rules.drawingPackages?.length ? results.filter(row => !row.error && !documents.has(row.input.key)).length : 0;
    if (!retryOnly) packageRunNeeded = Boolean(disconnected);
    message(`Package groups refreshed. Review decisions unchanged.${disconnected ? ` Reconnect ${disconnected} sheets to classify them.` : ''}`);
  } finally { batch.reset(); busy = false; ui.progress.hidden = true; refresh(); }
}

async function runExtraction(queue, candidates, chosen) {
  if (busy || !queue.length || sharedActive()) return;
  queue=uniqueExtractionQueue(queue);
  busy = true;
  const ocrWorkers = getOcrWorkers(), textWorkers=getTextWorkers(), previews = new Set();
  const run = progressRun = newProgressRun({kind:'extract',extract:true,ocrWorkers,queued:new Set(queue.map(row=>progressPageKey(row.input,row.number)))});
  const existing = new Map(results.map((row,index) => [row,index]));
  // Old rows remain in memory for their manual readings and recovery, but
  // must not appear as current review results while replacement is pending.
  const replacing=queue.some(row=>existing.has(row)&&(!rowAwaitingOcr(row)||chosen));
  const reextracting=replacing?new Set(queue.filter(row=>existing.has(row))):undefined;
  const control=new AbortController(),signal=control.signal;
  progressiveIntake={pending:new Set(),extracted:0,reextracting};
  activePdfIntake=control;
  intakeStop(replacing?'Stop re-extraction':'Stop drawing extraction');
  if(replacing){
    for(const row of reextracting)bulkSelection.delete(row);
    if(reextracting.has(selectedRow))selectedRow=undefined;
    currentCheck=undefined;quick=false;
    if(reviewControls.mode==='quick'){reviewControls.resetSession();reviewControls.setMode('drawings');}
    reviewControls.resetPages();
    // A previously opened sheet may contain stale data.
    if(step==='sheet'||step==='review')setStep('review');
  }
  const timings = runTimings = createDrawingTimings('extract connected PDFs',queue.length);
  timings.review(() => refresh());
  beginDrawingProgress('Extraction progress', queue.length);
  let processed = 0, skipped = 0, cursor = 0, issue, publishTimer, unpublished = 0;
  const packageProblems = new Set();
  let lastStatus = -Infinity, previewShown = false;
  function publish() {
    clearTimeout(publishTimer);
    publishTimer = undefined;
    if (!unpublished) return;
    unpublished = 0;
    timings.review(() => refresh(false,true));
    if (progressiveIntake.extracted || previews.size) timings.firstShown();
  }
  const pipeline = makeSheetPipeline(candidates,chosen,{signal,timings,run,ocrWorkers,
    preview(row) {
      const target=jobs.get(row.input.key)?.get(row.number);
      if (reextracting?.has(target)|| existing.has(row) || previews.has(row)) return;
      previews.add(row); results.push(row);
      unpublished++;
      if (!previewShown || unpublished >= reviewPublishThreshold(queue.length)) { previewShown=true; publish(); }
      else publishTimer ??= setTimeout(publish,850);
    },
    changed({text,ocrActive,ocrWaiting,textPhase,retryWaiting,retryActive}) {
      const phaseChanged=run.lanes?.textPhase!==textPhase;
      Object.assign(run,{extracted:processed-skipped,extractFailures:skipped,lanes:{text,ocrActive,ocrWaiting,textPhase,retryWaiting,retryActive}});
      drawDrawingProgress(phaseChanged);
      const now = performance.now();
      if (!phaseChanged && now - lastStatus < 120) return;
      lastStatus = now;
      message((textPhase==='complete'?'Text pass complete · OCR / graphics':'Extracting PDF text first')+' · ' + processed + '/' + queue.length + ' completed · Text ' + text + ' active · OCR / graphics ' + ocrActive + ' active / ' + ocrWaiting + ' waiting · Retries ' + retryActive + ' active / ' + retryWaiting + ' queued');
    },
    updated(row) {
      if (!row.packageScanIssue) packageProblems.delete(row);
      unpublished++;
      publishTimer ??=setTimeout(publish,850);
    },
    complete(row) {
      const target = jobs.get(row.input.key)?.get(row.number);
      run.queued.delete(progressPageKey(row.input,row.number));
      if (row.error || row.ocrError) skipped++;
      else {
        timings.firstReady();
        progressiveIntake.extracted++;
      }
      if (row.packageScanIssue) packageProblems.add(row);
      if (existing.has(target)) {
        results[existing.get(target)] = row;
        reextracting?.delete(target);
        if (bulkSelection.delete(target)) bulkSelection.add(row);
        if (selectedRow === target) selectedRow = row;
      } else if (!previews.delete(row)) results.push(row);
      ui.progress.value = ++processed;
      unpublished++;
      if ((!row.error && !rowAwaitingOcr(row) && progressiveIntake.extracted === 1) || unpublished >= reviewPublishThreshold(queue.length)) publish();
      else publishTimer ??= setTimeout(publish,850);
    },
  });
  const jobs = new Map();
  for (const target of queue) {
    if (!jobs.has(target.input.key)) jobs.set(target.input.key,new Map());
    jobs.get(target.input.key).set(target.number,target);
  }
  async function textWorker() {
    while (cursor < queue.length && !signal?.aborted) {
      const target = queue[cursor++];
      await pipeline.submit({entry:documents.get(target.input.key),target});
    }
  }
  try {
    const outcomes = await Promise.allSettled(Array.from({length:textWorkers},()=>textWorker()));
    issue = outcomes.find(result => result.status === 'rejected')?.reason;
    await pipeline.finish();
  } catch (error) { issue ??= error; }
  finally {
    clearTimeout(publishTimer);
    // A cancelled or interrupted re-extraction must not resurrect old QA
    // decisions or silently show old readings as newly checked.
    if(reextracting?.size)for(const stale of reextracting){
      results[existing.get(stale)]=interruptedReExtraction(stale);
      bulkSelection.delete(stale);
    }
    progressiveIntake=undefined;activePdfIntake=undefined;intakeStop();
    progressRun = undefined;
    busy = false;
    ui.progress.hidden = true;
    timings.review(() => refresh());
    if (step !== 'sheet' && step !== 'review' && !(step==='files'&&run.keepFiles)) setStep('review');
    else if (selectedRow && step === 'sheet') pickRow(selectedRow);
    if (processed > skipped) timings.firstShown();
    finishTimings(timings,{textWorkers,pdfParsers:getPdfParsers(),renderReuse:Boolean(getRenderReuse()),renderReuseMode:getRenderReuse()===2?'titleblock-trial':getRenderReuse()?'nearby':'separate',cacheMb:getCacheMb(),ocrWorkers,retryTimeouts:run.retryTimeouts,processed,extractionSkipped:skipped,packageScansSkipped:packageProblems.size,stopped:Boolean(signal?.aborted),interrupted:Boolean(issue)});
    if (skipped) ui['skipped-drawings'].open = true;
    message((processed-skipped) + ' sheets extracted · ' + skipped + ' skipped · ' + results.filter(isFlagged).length + ' need review.' +
      (signal?.aborted ? ' Stopped with ' + (queue.length-processed) + ' sheets still to extract.' : '') +
      (issue ? ' Extraction was interrupted: ' + issue.message : ''));
  }
}

function showExtractionBlocker(error) {
  const layout = /layout|template|title block/iu.test(error.message) && !/rule changes|apply project rules|package/iu.test(error.message);
  showWorkflowBlocker(error.message, { alternate: {
    label: layout ? 'Go to Project setup' : 'Go to Drawing checks',
    run() {
      if (drawingManager?.dialog.open) drawingManager.dialog.close();
      setStep(layout ? 'template' : 'verification');
      if (!layout && !packageControls.showValidation?.()) ui['apply-project-rules'].focus();
    },
  } });
}

ui.scan.addEventListener('click', () => {
  try {
    ensureDrawingChecksApplied(readRuleForm());
    void runExtraction(rowsPending(), availableTemplates());
  } catch (error) { showExtractionBlocker(error); }
});
ui.rescan.addEventListener('click', () => {
  try {
    ensureDrawingChecksApplied(readRuleForm());
    const candidates = availableTemplates();
    if (!window.confirm('Re-extract loaded sheets? Manual field edits are kept. Review decisions for those sheets are reset.')) return;
    void runExtraction([...results.filter(row => documents.has(row.input.key)), ...rowsPending()], candidates);
  } catch (error) { showExtractionBlocker(error); }
});
ui['test-template'].addEventListener('click', async () => {
  const batch = createBatchOcr(createOcr);
  try {
    const layout = currentTemplate();
    busy = true;
    refresh();
    message('Reading the setup drawing…');
    const row = await readTimedSheet(setupDocument, {
      input: { name: setupDocument.file.name }, number: setupPage,
    }, [], layout, batch);
    const panel = ui['setup-test'];
    const list = cell('dl');
    for (const { id, label } of reviewFields(layout).filter(field => layout.boxes[field.id])) {
      const result = row.values[id];
      list.append(cell('dt', label), cell('dd', result ? `${result.value || 'Blank'} · ${describeReadSource(result)}` : 'Could not read'));
    }
    for (const { id, label } of presenceFields.filter(field => layout.boxes[field.id])) {
      list.append(cell('dt', label), cell('dd', presenceLabel(row.presence?.[id] ?? { status: 'untested' })));
    }
    for (const result of row.matchingText ?? []) {
      const label = { found: 'Found', missing: 'Missing', unread: 'Could not read' }[result.status];
      list.append(cell('dt', layout.criteria[result.index].text), cell('dd', label));
    }
    panel.replaceChildren(cell('h3', 'Setup test results'), list,
      cell('p', sheetSizeSummary(row) || row.error || '', 'hint'));
    panel.hidden = false;
    message(row.error || 'Setup drawing tested. Review the values shown before extracting your drawing set.');
  } catch (error) { message(error.message); }
  finally {
    batch.reset();
    busy = false;
    refresh();
  }
});

function sheetSizeSummary(row) {
  if (!row.sheetSize) return '';
  const { printed, pdf, box } = row.sheetSize;
  return [
    printed ? `Printed ${printed.code} · ${describeReadSource(fieldReading(row, 'sheetSize'))}` : box ? 'Printed size unread' : '',
    `PDF ${pdfSizeLabel(pdf)}`,
  ].filter(Boolean).join(' · ');
}

const isFlagged = row => openIssues(row).length > 0;
const cell = (tag, label, className) => {
  const item = document.createElement(tag);
  item.textContent = label ?? '';
  if (className) item.className = className;
  return item;
};

function sheetQueueRows(){
  const index=new Map(results.filter(sharedViewScope).map(row=>[sharedSheetKey(row),row]));
  return sheetReviewQueue.map(key=>index.get(key)).filter(Boolean);
}
function chooseSheetQueue(){
  const filtered=filteredDrawings();
  const rows=selectedRow&&filtered.includes(selectedRow)?filtered:results.filter(sharedViewScope).sort((a,b)=>compareReviewText(valueOf(a,'number'),valueOf(b,'number'))||compareReviewText(a.input.name,b.input.name)||a.number-b.number);
  sheetReviewQueue=rows.map(sharedSheetKey);
}
function sheetPosition(){
  const rows=sheetQueueRows();return {rows,index:rows.indexOf(selectedRow)};
}
function drawSheetNavigation(){
  const sheetMode=step==='sheet';
  ui['close-inspector'].hidden=!sheetMode;
  ui.prev.textContent=sheetMode?'‹ Previous sheet':'‹';
  ui.next.textContent=sheetMode?'Next sheet ›':'›';
  ui.prev.setAttribute('aria-label',sheetMode?'Previous sheet':'Previous page');
  ui.next.setAttribute('aria-label',sheetMode?'Next sheet':'Next page');
  if(sheetMode){
    const {rows,index}=sheetPosition();
    ui['page-number'].textContent=index>=0?`${index+1} of ${rows.length} sheets`:'No sheet selected';
    ui.prev.disabled=reviewBusy()||index<=0;
    ui.next.disabled=reviewBusy()||index<0||index>=rows.length-1;
  }
}
function setStep(next) {
  if (progressiveIntake && !['files', 'review', 'sheet'].includes(next)) return;
  if (!busy && (next === 'compare' || (step === 'template' && profileTab === 'verification' && next !== 'verification'))) {
    applyReferenceDraft();
  }
  const current = next;
  if(next==='sheet'&&step!=='sheet'){
    sheetReturnMode=reviewControls.mode;
    reviewControls.pauseForSheet();
    chooseSheetQueue();
  }else if(step==='review'&&next!=='review'&&reviewControls.mode==='quick'){
    reviewControls.pauseForSheet();
  }
  if (next === 'verification') next = 'template';
  step = next;
  if (next === 'template') setProfileTab(current === 'verification' ? 'verification' : 'extraction');
  else updateStepHelp(next);
  ui.workspace.dataset.step = next;
  paintSubmissionDetails();
  delete ui.workspace.dataset.filesPdf;
  ui['intake-close-pdf'].hidden=true;
  ui['intake-dashboard'].hidden=next!=='files';
  setupPanel.hidden = ['review', 'sheet', 'compare'].includes(next);
  ui['files-panel'].hidden = next !== 'files';
  ui['template-panel'].hidden = next !== 'template';
  resultsPanel.hidden = next !== 'review';
  const reviewing=['review','sheet'].includes(next);
  ui['review-workspace-header'].hidden=!reviewing;
  ui['review-workspace-tabs'].hidden=!reviewing;
  if(!reviewing)ui['selected-checks'].hidden=true;
  ui['compare-panel'].hidden = next !== 'compare';
  ui.inspector.hidden = next !== 'sheet';
  ui['preview-title'].textContent = ['review', 'sheet', 'compare'].includes(next) ? 'PDF evidence' : 'Sheet preview';
  for (const id of ['files', 'template', 'verification', 'review', 'compare']) {
    if (current === id || (next === 'sheet' && id === 'review')) ui[`step-${id}`].setAttribute('aria-current', 'step');
    else ui[`step-${id}`].removeAttribute('aria-current');
  }
  if (['review', 'sheet', 'compare'].includes(next)) {
    const row=selectedRow&&sharedViewScope(selectedRow)?selectedRow:results.find(sharedViewScope);
    if(row)pickRow(row);
    else{selectedRow=undefined;void showPage(undefined,1);}
  } else if (next === 'template') {
    void showPage(setupDocument, setupPage);
  } else {
    // A sheet preview is opt-in from the drawing progress list or manager.
    void showPage(undefined,1);
  }
  refresh();
  if (['review','sheet'].includes(step)) sharedReview?.render();
}

function pickRow(row, field) {
  if(!reviewAvailable(row))return;
  if(currentCheck&&currentCheck.row!==row)resetQuickCheck();
  selectedRow = row;
  if(step==='sheet'&&!sheetReviewQueue.includes(sharedSheetKey(row)))chooseSheetQueue();
  const entry = documents.get(row.input.key);
  if (selectedResult?.row === row && entry === activeDocument && !ui.sheet.hidden) {
    selectedResult = { row, field };
    drawRegions();
    const area = field && currentBoxes()?.[field];
    fitPreview(area || wholeSheet);
  } else {
    zoom = 1;
    void showPage(entry, row.number, { row, field });
  }
  drawRegister();
  if (step === 'sheet') {drawInspector();drawCheckReview();}
  updateControls();
}

function goToFiles() {
  if(progressiveIntake){
    if(step!=='files')progressRun.keepFiles=true;
    setStep('files');return;
  }
  if(busy)return;
  try {
    if (step === 'template') {
      const next = readRuleForm();
      ensureDrawingChecksApplied(next);
      if (referenceDraftPending && !applyReferenceDraft()) {
        setStep('verification');
        ui['reference-section'].open = true;
        showWorkflowBlocker(referenceDraftError, { focus:ui['reference-sheet'], alternate: {
          label:'Discard register edits and continue',
          run() { closeReferenceEditor(); drawReferenceStatus(); setStep('files'); },
        } });
        return;
      }
      rules = { ...next, referenceMapping: rules.referenceMapping };
      storeSettings();
    }
    setStep('files');
  } catch (error) {
    setStep('verification');
    showRuleBlocker(error, {focus:ui['apply-project-rules']});
  }
}
ui['step-files'].addEventListener('click', goToFiles);
ui['next-files'].addEventListener('click', goToFiles);
ui['checks-open-setup'].addEventListener('click', () => setStep('template'));
ui['next-verification'].addEventListener('click', () => setStep('verification'));
ui['next-compare'].addEventListener('click', () => { previousSubmissionCompare.selectReference();setStep('compare'); });
for (const id of ['template', 'verification', 'review', 'compare']) ui[`step-${id}`].addEventListener('click', () => setStep(id));
function navigateReview(view){
  if(reviewBusy())return;
  if(view==='sheet'){
    if(step!=='sheet'&&results.some(sharedViewScope))setStep('sheet');
    return;
  }
  if(step==='sheet')setStep('review');
  if(step!=='review')return;
  if(reviewControls.mode!==view&&reviewControls.mode!=='quick')resetQuickCheck();
  reviewControls.setMode(view);
  sharedReview?.renderTeam();
}
ui['close-inspector'].addEventListener('click', () => navigateReview(sheetReturnMode));

function filteredDrawings() {
  const prefs = reviewControls.drawingFilterState();
  const rows = results.filter(row => {
    if (filter === 'flagged' && !isFlagged(row) || filter === 'reviewed' && !row.confirmed) return false;
    const meta = prefs.meta.get(row);
    if (!meta || !matchesReviewFacets(meta, prefs)) return false;
    if (!matchesReviewKinds(prefs.kinds, meta.severities)) return false;
    return matchesReviewSearch(prefs.query, [meta.search, ...row.issues.map(issue => issue.text)].join(' '));
  });
  return rows.sort((a, b) => (prefs.drawingGroup ? compareReviewText(reviewDrawingGroup(prefs.meta.get(a), prefs.drawingGroup, prefs.package), reviewDrawingGroup(prefs.meta.get(b), prefs.drawingGroup, prefs.package)) : 0) || (prefs.sort === 'issues' ?
    openIssues(b).length - openIssues(a).length : compareReviewText(valueOf(a, prefs.sort), valueOf(b, prefs.sort))) ||
    compareReviewText(valueOf(a, 'number'), valueOf(b, 'number')) || compareReviewText(a.input.name, b.input.name) || a.number - b.number);
}

// Keep expanded details independent of PDF selection and bulk review checks.
let expandedDrawing;
let inlineEvidence;
const reviewStatusGlyph={blocking:'×',warning:'!',pending:'◷',pass:'✓',skipped:'×',neutral:'–'};
function reviewBadge(target,kind,label) {
  target.dataset.kind=kind;
  target.textContent=`${reviewStatusGlyph[kind]} ${label}`;
  return target;
}
function drawingQaStatus(row) {
  const status=drawingReviewStatus(row,rules.drawingChecks);
  const state=progressRun?.pageStates.get(progressPageKey(row.input,row.number));
  if(status.kind==='pending' && /^retry(?:ing)?[23]$/.test(state??''))return {...status,label:'Retry '+state.slice(-1)+' of 3 '+(state.startsWith('retrying')?'running':'queued')};
  return status;
}
function decorateFieldStatus(element,row,id){
  const status=fieldReviewStatus(row,id,rules.drawingChecks);
  element.dataset.fieldQa=status.kind;
  element.title=[element.title,status.label].filter(Boolean).join(' · ');
  element.setAttribute('data-field-qa-label',status.label);
  return status;
}
function inspectorQaBadge(element,row,id){
  const status=fieldReviewStatus(row,id,rules.drawingChecks);
  const issues=fieldReviewIssues(row,id,rules.drawingChecks);
  const interactive=issues.length>0||canVerifyWaitingOcr(row,id,true);
  element.disabled=!interactive||reviewBusy()||!sharedWriteAllowed(row)||!documents.has(row.input.key);
  element.title=issues.length?'Review this field’s findings and recorded decisions.':interactive?'Verify the value against the mapped PDF area.':'No check action is available for this field.';
  element.setAttribute('aria-label',verificationFieldLabel(row,id)+': '+status.label+(element.disabled?'':' · open'));
  return reviewBadge(element,status.kind,status.label);
}
function inspectionBadge(row,id){
  return inspectorQaBadge(button('',()=>{
    const issues=fieldReviewIssues(row,id,rules.drawingChecks);
    const issue=issues.find(item=>openIssues(row).includes(item))??issues[0];
    if(issue)openCheck(row,issue);
    else if(canVerifyWaitingOcr(row,id,true))openManualOcrVerification(row,id,true);
  },{class:'review-badge inspector-review-action'}),row,id);
}
function reviewEvidencePreview(row,issue) {
  const entry=documents.get(row.input.key);
  const box=issue.field==='sheetSize'?row.sheetSize?.box:row.template?.boxes?.[issue.field];
  const panel=cell('div','','review-inline-evidence');
  panel.append(cell('strong','PDF evidence'));
  if (!entry || !box || issue.field==='filename' || row.error) {
    panel.append(cell('p',entry?'No mapped PDF crop for this check.':'Reconnect the PDF to see the crop.','hint'));
    return panel;
  }
  const label=cell('p','Loading crop…','hint');
  panel.append(label);
  const key=JSON.stringify([row.input.key,row.number,box]);
  if (inlineEvidence?.key!==key || inlineEvidence.entry!==entry) {
    const pending=captureQaEvidence(row,box,signal=>acquirePdf(entry,signal)).catch(()=>null);
    inlineEvidence={key,entry,pending};
  }
  void inlineEvidence.pending.then(jpeg=>{
    if (!panel.isConnected) return;
    if (!jpeg) { label.textContent='The crop could not be rendered. Open the drawing to check the evidence.'; return; }
    const img=document.createElement('img');img.alt='Crop of the mapped drawing check field';img.src=jpeg;
    label.replaceWith(img);
  });
  return panel;
}
function recognitionEvidencePanel(row) {
  if(!row.layoutRecognition)return null;
  const section=cell('section','','recognition-evidence');
  section.append(cell('h4','Layout recognition'));
  section.append(cell('p',recognitionReason(row),'hint'));
  const entry=documents.get(row.input.key);
  const items=row.layoutRecognition.evidence.slice(0,row.template?4:8);
  for(const item of items) {
    const card=cell('div','','recognition-evidence-line');
    const resultLabel=item.state==='match'?'Matched':item.state==='unreadable'?'Unreadable':'Different';
    card.append(cell('strong',item.layout+' · '+resultLabel),cell('p',`Expected: ${item.expected} · Read: ${item.value||'No reliable reading'}`,'hint'));
    if(item.box && entry) {
      const open=button('Show recognition crop',async()=>{
        open.disabled=true;
        const jpeg=await captureQaEvidence(row,item.box,signal=>acquirePdf(entry,signal)).catch(()=>null);
        if(!card.isConnected)return;
        if(!jpeg){open.replaceWith(cell('p','Crop unavailable. Open the source PDF to inspect the label.','hint'));return;}
        const im=document.createElement('img');im.src=jpeg;im.alt=`Recognition crop for ${item.layout}`;
        open.replaceWith(im);
      },{class:'selection-action'});
      card.append(open);
    }
    section.append(card);
  }
  return section;
}

function drawingDetailRow(row, span, detailId) {
  const mark = cell('tr', '', 'drawing-detail-row');
  mark.id = detailId;
  const detail = cell('td', '', 'drawing-detail-cell');
  detail.colSpan = span;
  const heading = cell('h3', `Details · ${valueOf(row, 'number') || 'Unidentified sheet'}`);
  const fields = cell('dl', '', 'drawing-detail-fields');
  const add = (label, value, field) => {
    const item = cell('div');
    const valueCell = cell('dd', value || '—');
    if (field){decorateFieldStatus(valueCell,row,field);appendFieldEvidence(valueCell, row, field);}
    item.append(cell('dt', label), valueCell);
    fields.append(item);
  };
  add('Source PDF', row.input.path || row.input.name);
  if (row.packageDiscoveries?.length) add('Discovered packages', row.packageDiscoveries.map(({label, source}) => `${label} · ${source}`).join(' | '));
  add('Page', String(row.number));
  add('Title block layout', row.template?.name ?? 'Unassigned');
  if (row.packages?.length) add('Drawing packages', row.packages.join(', '));
  for (const field of reviewFields(row.template)) add(field.label,
    field.id === 'history' && row.history ? [row.history.revision, row.history.date, row.history.description].filter(Boolean).join(' · ') :
      valueOf(row, field.id), field.id);
  add('Printed size', row.sheetSize?.printed?.code, 'sheetSize');
  add('PDF size', pdfSizeLabel(row.sheetSize?.pdf),'pdfSize');
  for(const {id,label} of presenceFields)if(row.template?.boxes[id])add(label,row.pendingOcr?.includes(id)?'Waiting for graphical check':presenceLabel(row.presence?.[id]),id);
  const checks = cell('section', '', 'drawing-detail-checks');
  const first=blockingIssues(row)[0] ?? openIssues(row)[0];
  if (first && !row.error) {
    const evidence=checkEvidence(row,first);
    const emphasis=cell('section','','review-finding');
    emphasis.dataset.kind=blockingIssues(row).includes(first)?'blocking':'warning';
    const info=cell('div');
    info.append(cell('h4',first.group || 'Drawing check'),cell('p',first.text,'hint'));
    const values=cell('dl','','review-finding-values');
    for (const [label,value] of [['Expected',evidence.expected || first.expected],['Recorded on drawing',evidence.value]]) {
      const term=cell('div');term.append(cell('dt',label),cell('dd',value || '—'));values.append(term);
    }
    info.append(values);
    const openDrawing=button('Open check evidence',()=>openCheck(row,first),{class:'selection-action'});
    openDrawing.disabled=reviewBusy() || !documents.has(row.input.key);
    info.append(openDrawing);
    emphasis.append(info,reviewEvidencePreview(row,first));
    detail.append(emphasis);
  }
  checks.append(cell('h4', 'Checks'));
  if (row.pendingOcr?.includes('history') || uncertainReading(row,'history') || currentManualOcrVerification(row,'history')) add('Revision history',row.history?.revision,'history');
  if (!row.issues.length) checks.append(cell('p', row.confirmed ? 'Drawing reviewed' : 'No flagged checks.', 'hint'));
  else {
    const list = cell('ul');
    for (const issue of row.issues) {
      const item = cell('li');
      const decision = decisionFor(row, issue);
      const evidence = checkEvidence(row, issue);
      const caption = (decision ? `${decisionLabels[decision.outcome]} · ` : '') +
        issue.text + (evidence.confidence ? ` · ${evidence.confidence}` : '');
      if (decision?.outcome === 'approve' || decision?.outcome === 'ignore')
        item.append(cell('span', caption));
      else {
        const check = button(caption, () => openCheck(row, issue), { class: 'value-link' });
        check.disabled = reviewBusy(); item.append(check);
      }
      list.append(item);
    }
    checks.append(list);
  }
  const identification=recognitionEvidencePanel(row);
  detail.append(heading, ...(identification?[identification]:[]), fields, checks);
  mark.append(detail);
  return mark;
}

ui['review-package-lookalikes'].addEventListener('click', () => {
  const lookalikes = packageLookalikes(results.filter(sharedScope));
  if (!lookalikes.length) return;
  const { dialog, body, footer, close, show } = createManagementDialog(
    'Possible package lookalikes',
    'These distinct labels look similar and at least one was read by OCR. They are kept separate and do not affect drawing checks.',
    'package-lookalikes-dialog');
  body.append(el('p','Open an example to verify the PDF. If needed, correct the source label and re-extract, or add a manual package in Manage drawings. Manual tags do not replace automatic matches.','hint'));
  for (const { rule, labels } of lookalikes.slice(0,50)) {
    const category = el('section', '', 'section-card');
    category.append(el('h3',rule));
    for (const { label, count, examples } of labels.slice(0,20)) {
      const line = el('div', '', 'management-summary');
      line.append(el('strong',label), el('span',`${count} sheet${count === 1 ? '' : 's'}`,'hint'));
      for (const { row, source } of examples) {
        const name = valueOf(row, 'number') || row.input.name;
        line.append(action(`View ${name} · ${source}`, () => {
          dialog.close();
          selectedRow = row;
          setStep('sheet');
        }, 'value-link'));
      }
      category.append(line);
    }
    if (labels.length > 20) category.append(el('p',`${labels.length - 20} further labels; use the package filter in Review to see them.`,'hint'));
    body.append(category);
  }
  if (lookalikes.length > 50) body.append(el('p',`Showing 50 of ${lookalikes.length} similar-label groups.`,'hint'));
  close.addEventListener('click', () => dialog.close());
  footer.append(action('Done', () => dialog.close(),'primary'));
  show();
});

ui['show-unassigned-layouts'].addEventListener('click',()=>{
  if(reviewBusy()||sharedActive())return;
  reviewControls.setMode('drawings');
  ui['review-clear'].click();
  const select=ui['review-template'];
  if([...select.options].some(option=>option.value==='Unassigned')){
    select.value='Unassigned';select.dispatchEvent(new Event('change',{bubbles:true}));
  }
});
function drawRegister() {
  if (!['review','sheet'].includes(step)) return;
  const scope=ui['review-personal-scope'];
  scope.hidden=!sharedActive()||!sharedReview.onlyMine;
  if(!scope.hidden){
    const count=results.filter(sharedViewScope).length,total=results.length;
    ui['review-personal-scope-label'].textContent=`Review filter: My assigned drawings · ${count.toLocaleString('en-GB')} of ${total.toLocaleString('en-GB')}`+
      (step==='review'&&reviewControls.mode==='team'?' · Team view shows everyone':'');
    ui['review-show-all-scope'].disabled=reviewBusy();
  }
  paintReviewerIdentity();
  reviewControls.updateNavigation();
  const visibleRows = results.filter(sharedViewScope);
  const disconnectedCount = sharedActive() && (!sharedReview.canManage || sharedReview.onlyMine)
    ? new Set(visibleRows.filter(row => !documents.has(row.input.key)).map(row => row.input.key)).size
    : inputs.filter(input => !documents.has(input.key)).length;
  ui['results-summary'].textContent = sharedActive() && !sharedReview.actor ? 'Choose your name to review the drawing set.' :
    `${visibleRows.length} sheets${sharedActive()&&sharedReview.onlyMine?' of '+results.length+' · My assigned drawings':''} · ${visibleRows.filter(isFlagged).length} with open checks` +
    (disconnectedCount ? ` · ${disconnectedCount} PDFs to reconnect` : '');
  if(step==='sheet'){ui['selected-checks'].hidden=true;return;}
  reviewControls.render();
  if(reviewControls.mode==='team'){ui['selected-checks'].hidden=true;return;}
  drawSelectedDrawing();
  ui['review-package-label'].hidden = !rules.drawingPackages?.length && !results.some(row => row.packages?.length);
  ui['package-grouping-status'].hidden = !packageRunNeeded;
  const unmatched=visibleRows.filter(row=>!row.template&&!row.error).length;
  ui['review-layout-attention'].hidden=sharedActive()||!unmatched;
  ui['review-layout-attention-title'].textContent=unmatched+' drawing'+(unmatched===1?' needs':'s need')+' a title block layout';
  ui['show-unassigned-layouts'].disabled=reviewBusy();
  drawPackageScanIssues(visibleRows);
  const advisory = ui['review-package-lookalikes'];
  const lookalikes = progressRun ? [] : packageLookalikes(visibleRows);
  advisory.hidden = !lookalikes.length;
  if (lookalikes.length) advisory.textContent = `Review possible package lookalikes (${lookalikes.length})`;
  const readiness=currentReadiness();
  drawReadiness(readiness);
  drawReviewSignoff(results.filter(row=>sharedScope(row)&&reviewAvailable(row)),readiness);
  if (reviewControls.mode !== 'drawings') return;
  const allMatching = filteredDrawings();
  reviewControls.showDrawingFilterResults?.(allMatching.length, visibleRows.length);
  const activeRows = reviewControls.drawingSlice(allMatching);
  ui['review-drawing-export'].disabled = busy || !allMatching.length || (sharedActive() && !sharedReview.actor);
  const flagged = visibleRows.filter(isFlagged).length;
  const reviewed = visibleRows.filter(row => row.confirmed).length;
  for (const [id, text] of [['all', `All ${visibleRows.length}`], ['flagged', `Needs review ${flagged}`], ['reviewed', `Acknowledged ${reviewed}`]]) {
    const control = ui[`filter-${id}`];
    control.textContent = text;
    control.setAttribute('aria-pressed', String(filter === id));
    control.disabled = reviewBusy();
  }
  ui['results-table'].hidden = !activeRows.length;
  ui['register-empty'].textContent = (!visibleRows.length&&progressiveIntake?.reextracting?'Waiting for the first refreshed drawings. Previous results stay hidden until re-extraction completes.':null) ?? reviewControls.drawingEmptyMessage?.(visibleRows.length) ?? (visibleRows.length ? 'No drawings match the selected filters.' : 'Add PDFs and extract drawing data to start the register.');
  ui['register-empty'].hidden = !!activeRows.length || !ui['register-empty'].textContent;
  const presenceColumns = presenceFields.filter(({ id }) => results.some(row => row.template?.boxes?.[id]));
  const extraFields = [...new Map(results.flatMap(row => reviewFields(row.template)
    .filter(field => isCustomField(field.id)).map(field => [canonical(field.label), field.label]))).values()];
  const hasHistory = results.some(row => row.history);
  const hasMatching = results.some(row => row.matchingText?.length);
  const hasPackages = rules.drawingPackages?.length || results.some(row => row.packages?.length);
  const headers = ['Select', 'Drawing number', 'Title', 'Checks', ...(sharedActive()?['Assigned to']:[]), 'Rev.', 'Status', 'Filename', 'Template', 'Printed size', 'PDF size', ...(hasPackages ? ['Packages'] : []),
    ...extraFields, ...(hasHistory ? ['Revision history'] : []), ...(hasMatching ? ['Matching text'] : []),
    ...presenceColumns.map(({ label }) => label), ...(previousPack ? ['Change'] : [])];
  const displayHeading = name => name === 'Template' ? 'Title block layout' : name === 'Packages' ? 'Drawing packages' : name === 'Checks' ? 'QA result' : name;
  const extraStart = 10 + (hasPackages ? 1 : 0) + (sharedActive()?1:0);
  const columns = headers.map((label, index) => {
    const custom = index >= extraStart && index < extraStart + extraFields.length;
    return { key: custom ? `custom:${canonical(label)}` : `standard:${label}`,
      label: displayHeading(label), legacy: label, fixed: index < 2 };
  });
  const visibleColumns = reviewControls.columnLayout(columns);
  ui['result-headers'].replaceChildren(...visibleColumns.map(({ label, key }) => {
    const header = cell('th', label); header.scope = 'col'; header.dataset.column = key; return header;
  }));
  const prefs = reviewControls.drawingFilterState();
  let lastGroup;
  ui['result-rows'].replaceChildren(...activeRows.flatMap((row, index) => {
    const tr = document.createElement('tr');
    tr.className = row === selectedRow ? 'drawing-summary result-selected' : 'drawing-summary';
    if(rowRejected(row))tr.classList.add('qa-rejected');
    const expanded = row === expandedDrawing;
    const detailId = `drawing-details-${index}`;
    const link = button(valueOf(row, 'number') || 'Unidentified sheet', () => pickRow(row, 'number'),
      { 'aria-pressed': String(row === selectedRow), class: 'sheet-link' });
    link.disabled = reviewBusy();
    link.title = valueOf(row, 'number') || 'Unidentified sheet';
    decorateFieldStatus(link,row,'number');
    const reference = cell('td', '', 'drawing-number-cell');
    const disclosure = button(expanded ? '▾' : '▸', () => {
      expandedDrawing = expanded ? undefined : row;
      drawRegister();
      ui['result-rows'].querySelector(`[data-drawing-expand="${index}"]`)?.focus({ preventScroll: true });
    }, { class:'drawing-expand', 'data-drawing-expand':String(index), 'aria-expanded':String(expanded),
      'aria-label':`${expanded ? 'Hide' : 'Show'} details for ${link.textContent}, page ${row.number}`,
      ...(expanded ? { 'aria-controls':detailId } : {}) });
    disclosure.disabled = reviewBusy();
    const numberLine = cell('div', '', 'drawing-number-line');
    numberLine.append(disclosure, link);
    reference.append(numberLine);
    const selection = document.createElement('input');
    selection.type = 'checkbox';
    selection.setAttribute('aria-label', `Select ${valueOf(row, 'number') || row.input.name} page ${row.number}`);
    selection.disabled = reviewBusy();
    selection.checked = bulkSelection.has(row);
    selection.addEventListener('change', () => {
      if (selection.checked) bulkSelection.add(row);
      else bulkSelection.delete(row);
      drawBulkControls(activeRows, allMatching);
    });
    const selectCell = cell('td', '', 'select-cell');
    selectCell.append(selection);
    const state=prefs.meta.get(row)?.qa ?? drawingQaStatus(row);
    const reviewCell=cell('td','','checks-cell');
    reviewCell.append(reviewBadge(cell('span','','review-badge'),state.kind,state.label));
    if (state.pending && state.kind!=='pending') reviewCell.append(reviewBadge(cell('span','','review-badge'), 'pending','OCR pending'));
    if (state.finding) reviewCell.append(cell('span',state.finding,'review-finding-summary'));
    tr.append(selectCell, reference, registerValue(row, 'title'), reviewCell, ...(sharedActive()?[cell('td',sharedReview.assignmentName(row),'assigned-reviewer-cell')]:[]), registerValue(row, 'revision'), registerValue(row, 'status'),
      registerValue(row, 'filename', row.input.name), registerValue(row, 'titleBlock', row.template?.name ?? 'Unassigned'),
      registerValue(row, 'sheetSize', row.sheetSize?.printed?.code ?? (row.sheetSize?.box ? 'Unread' : '')),
      registerValue(row, 'pdfSize', pdfSizeLabel(row.sheetSize?.pdf)));
    if (hasPackages) tr.append(cell('td', row.packages?.join(', ') || 'Unpackaged'));
    for (const label of extraFields) {
      const field = row.template?.fields.find(item => isCustomField(item.id) && canonical(item.label) === canonical(label));
      tr.append(field ? registerValue(row, field.id) : cell('td'));
    }
    if (hasHistory) tr.append(registerValue(row, 'history', row.history ?
      [row.history.revision, row.history.date, row.history.description].filter(Boolean).join(' · ') : ''));
    if (hasMatching) {
      const outcomes = row.matchingText ?? [];
      const target = outcomes.find(result => result.status !== 'found') ?? outcomes[0];
      const entry = cell('td');
      if (target) {
        const details = button(`${outcomes.filter(result => result.status === 'found').length}/${outcomes.length} phrases found`, () => {
          selectedRow = row;
          setStep('sheet');
          if (target.field) pickRow(row, target.field);
        }, { class: 'value-link' });
        details.disabled = reviewBusy();
        entry.append(details);
      }
      tr.append(entry);
    }
    for (const { id } of presenceColumns) tr.append(registerValue(row, id, row.template?.boxes?.[id] ?
      (row.pendingOcr?.includes(id)?'Waiting for graphical check':presenceLabel(row.presence?.[id] ?? { status: 'untested' })) : ''));
    if (previousPack) tr.append(registerValue(row, 'titleBlock', row.comparison));
    const cells = [...tr.cells];
    tr.replaceChildren(...visibleColumns.map(column => cells[column.index]));
    const rendering = expanded ? [tr, drawingDetailRow(row, visibleColumns.length, detailId)] : [tr];
    const group = prefs.drawingGroup ? reviewDrawingGroup(prefs.meta.get(row), prefs.drawingGroup, prefs.package) || 'Not specified' : null;
    if (group && group !== lastGroup) {
      lastGroup = group;
      const groupRow = cell('tr', '', 'review-drawing-group');
      const heading = cell('th', group);
      heading.colSpan = visibleColumns.length;
      groupRow.append(heading);
      return [groupRow, ...rendering];
    }
    return rendering;
  }));
  drawBulkControls(activeRows, allMatching);
  ui['clear-previous-pdfs'].hidden = !previousPack && !previousInputs.length;
  const priorStatus = ui['prior-pack-status'];
  priorStatus.hidden = !previousPack;
  if (previousPack) {
    const disconnected = previousInputs.filter(input => !previousDocuments.has(input.key)).length;
    priorStatus.textContent = `Previous PDFs · ${previousPack.matches.size} identified sheets` +
      (previousPack.unread ? ` · ${previousPack.unread} could not be identified` : '') +
      (previousPack.ambiguous.size ? ` · ${previousPack.ambiguous.size} ambiguous drawing numbers` : '') +
      (disconnected ? ` · ${disconnected} PDFs to reconnect for the visual comparison` : '');
  }
}

function drawSelectedDrawing(){
  const checks=ui['selected-checks'];
  checks.hidden=step!=='review'||reviewControls.mode!=='drawings'||!selectedRow||!sharedViewScope(selectedRow)||!!currentCheck;
  if(checks.hidden)return;
  const row=selectedRow,qa=drawingQaStatus(row);
  checks.classList.remove('check-warning');
  const heading=cell('div','','selected-drawing-heading');
  heading.append(cell('strong',valueOf(row,'number')||row.input.name),reviewBadge(cell('span','','review-badge'),qa.kind,qa.label));
  const actions=cell('div','','actions');
  const open=button(needsManualReview(row)?'Verify skipped drawing':'Open sheet review',()=>needsManualReview(row)?openSkippedManualQueue(row):setStep('sheet'),{class:'primary'});
  open.disabled=reviewBusy();
  actions.append(open);
  const compare=comparisonButton(row);
  if(compare)actions.append(compare);
  const fields=cell('div','','selected-drawing-fields');
  for(const {id,label,colour} of row.template?.fields??[]){
    if(!row.template.boxes[id])continue;
    const qa=fieldReviewStatus(row,id,rules.drawingChecks);
    const source=button(label+' · '+(valueOf(row,id)||'Unread'),()=>pickRow(row,id),{class:'selected-drawing-field'});
    source.prepend(swatch(colour));
    source.append(reviewBadge(cell('span','','review-badge'),qa.kind,qa.label));
    source.disabled=reviewBusy()||!documents.has(row.input.key);
    fields.append(source);
  }
  const details=cell('details','','selected-drawing-details');
  const expanded=checks.querySelector('details')?.open;
  details.open=!!expanded;
  details.append(cell('summary','Mapped fields & status'),fields);
  checks.replaceChildren(heading,cell('p',valueOf(row,'title')||row.input.name,'hint'),actions,...(fields.childElementCount?[details]:[]));
}

for (const id of ['all', 'flagged', 'reviewed']) ui[`filter-${id}`].addEventListener('click', () => {
  filter = id;
  reviewControls.resetPages();
  drawRegister();
});

ui['review-drawing-export'].addEventListener('click', async () => {
  if (busy) return;
  try { await exportRegister('csv', filteredDrawings(), rules, missing, exportCoverage(scopedExportCoverage()),
    sharedActive() ? 'draft-filtered-drawing-register' : 'filtered-drawing-register'); }
  catch (error) { message(`Could not export the filtered register. ${error.message}`); }
});

function fillInspectionChecks(container, row) {
  const expanded = new Map([...container.querySelectorAll('[data-inspection-group]')].map(group=>[group.dataset.inspectionGroup,group.open]));
  container.replaceChildren();
  if(needsManualReview(row)){const manual=button('Verify skipped drawing',()=>openSkippedManualQueue(row),{class:'primary'});manual.disabled=busy||sharedActive()||!documents.has(row.input.key);container.append(manual);}
  if (rowAwaitingOcr(row)) container.append(cell('p', row.ocrError || `${pendingReadingLabel(row)} on ${row.pendingOcr.length} field(s). Other checks are available below.`, 'hint'));
  if (row.confirmed) container.append(cell('p', `Reviewed · ${new Date(row.confirmed.at).toLocaleString('en-GB')}`, 'hint'));
  const groups = {open:[], rejected:[], accepted:[]};
  for (const issue of row.issues??[]) {
    const decision=decisionFor(row,issue);
    const group=decision?.outcome==='reject'?'rejected':['approve','ignore'].includes(decision?.outcome)?'accepted':'open';
    groups[group].push({issue,decision});
  }
  const headings = {
    open:['!','To review','Review each open finding.'],
    rejected:['×','Rejected','Closed checks · drawing requires correction. Select a finding to see its evidence or change the decision.'],
    accepted:['✓','Accepted exceptions','Recorded decisions; expand to view the original findings.'],
  };
  for (const key of ['open','rejected','accepted']) {
    const findings=groups[key];
    if(!findings.length)continue;
    const [glyph,label,help]=headings[key];
    const section=cell('details','','inspection-check-group');
    section.dataset.inspectionGroup=key;
    section.open=expanded.get(key)??key!=='accepted';
    const summary=cell('summary');
    summary.append(cell('strong',glyph+' '+label),cell('span',String(findings.length),'inspection-group-count'));
    section.append(summary,cell('p',help,'inspection-group-help'));
    const list=cell('ul','','inspection-checks');
    for (const {issue,decision} of findings) {
      const item=cell('li');
      const kind=key==='rejected'?'rejected':key==='accepted'?'accepted':issue.blocking===false?'warning':'blocking';
      item.dataset.decision=key==='rejected'?'reject':key==='accepted'?'accepted':decision?.outcome??'open';
      item.dataset.findingKind=kind;
      const control=button('',()=>openCheck(row,issue));
      control.disabled=reviewBusy()||!sharedWriteAllowed(row)||!documents.has(row.input.key);
      const heading=cell('span','','inspection-finding-heading');
      const label=issue.group|| (issue.field?verificationFieldLabel(row,issue.field):'Drawing check');
      heading.append(cell('strong',label),cell('span',key==='open'?(decision?.outcome==='return'?'Returned':kind==='blocking'?'Blocking':'Warning'):'›','inspection-finding-status'));
      control.append(heading,cell('span',issue.text,'inspection-finding-description'));
      if(decision?.reason)control.append(cell('span','Note: '+decision.reason,'inspection-finding-note'));
      if(decision?.actor)control.append(cell('span',decision.actor,'inspection-finding-actor'));
      item.append(control);
      list.append(item);
    }
    section.append(list);
    container.append(section);
  }
}

function showEvidence(row, id) {
  if (!documents.has(row.input.key)) return;
  if (selectedResult?.row === row && !ui.sheet.hidden) {
    selectedResult = { row, field: id };
    drawRegions();
    fitPreview(currentBoxes()?.[id]);
  } else {
    void showPage(documents.get(row.input.key), row.number, { row, field: id });
  }
}

function drawInspector() {
  const row = selectedRow;
  if (!row) return;
  const identityAttention=submissionIdentityFindings(results).find(item=>item.row===row);
  ui['inspection-title'].textContent='Sheet review';
  const qa=drawingQaStatus(row);reviewBadge(ui['inspection-qa'],qa.kind,qa.label);
  const body = ui['inspection-body'];
  const checks = cell('div');
  const actions = cell('div', '', 'actions inspection-actions');
  const confirm = button(row.confirmed ? 'Reopen review' : 'Mark drawing reviewed', async () => {
    if (!sharedWriteAllowed(row) || rowAwaitingOcr(row) || (!row.confirmed && (!documents.has(row.input.key)||!row.template||row.error||openIssues(row).length))) return;
    if (sharedActive()) {
      if (!documents.has(row.input.key) || (!row.confirmed && openIssues(row).length)) return;
      await sharedReview.write(sharedConfirmation(row, !row.confirmed));
    } else {if(!requireReviewer())return;row.confirmed = row.confirmed ? null : { at: new Date().toISOString(), issueKey: row.issueKey, actor:selectedReviewer() };}
    refresh();
  }, { class: 'primary', 'data-help': 'Optional sheet acknowledgement, not required for completion. This does not approve individual issues.' });
  const next = button('Next flagged', () => {
    const {rows,index}=sheetPosition();
    const flagged=[...rows.slice(index+1),...rows.slice(0,index)].find(candidate=>isFlagged(candidate));
    if (flagged) pickRow(flagged);
  });
  confirm.disabled = reviewBusy() || rowAwaitingOcr(row) || !sharedWriteAllowed(row) ||
    (!row.confirmed && (!documents.has(row.input.key) || !row.template || row.error || !!openIssues(row).length));
  const rejectedNotice=cell('p','× Correction required before this drawing can pass.','inspection-rejected-notice');
  actions.append(confirm, next);
  function updateInspectorChecks() {
    fillInspectionChecks(checks, row);
    const drawingStatus=drawingQaStatus(row);reviewBadge(ui['inspection-qa'],drawingStatus.kind,drawingStatus.label);
    for(const section of body.querySelectorAll('[data-inspection-field]')){const id=section.dataset.inspectionField;const qa=fieldReviewStatus(row,id,rules.drawingChecks);section.dataset.fieldQa=qa.kind;const control=section.querySelector('input');if(control)control.dataset.fieldQa=qa.kind;const badge=section.querySelector('.review-badge');if(badge)inspectorQaBadge(badge,row,id);}
    next.disabled=reviewBusy()||!sheetQueueRows().some(candidate=>candidate!==row&&isFlagged(candidate));
    confirm.textContent = row.confirmed ? 'Reopen review' : 'Mark drawing reviewed';
    rejectedNotice.hidden=!rowRejected(row);
    confirm.hidden=rowRejected(row)&&!row.confirmed;
    confirm.disabled=reviewBusy()||rowAwaitingOcr(row)||!sharedWriteAllowed(row)||
      (!row.confirmed&&(!documents.has(row.input.key)||!row.template||row.error||!!openIssues(row).length));
  }
  updateInspectorChecks();
  const selectorLabel = cell('label', 'Title block layout', 'stack');
  const selector = document.createElement('select');
  let candidates;
  try { candidates = [...availableTemplates()]; } catch { candidates = [...templates]; }
  if (row.template && !candidates.some(item => item.name === row.template.name)) candidates.push(row.template);
  selector.replaceChildren(new Option('Choose a title block layout', ''), ...candidates.map(item => new Option(item.name, item.name)));
  selector.value = row.template?.name ?? '';
  const extract = button('Re-extract this sheet', () => {
    const chosen = candidates.find(item => item.name === selector.value);
    if (chosen && documents.has(row.input.key)) void runExtraction([row], [], chosen);
  }, { class: 'selection-action' });
  selector.disabled = busy;
  const updateExtract = () => { extract.disabled = busy || sharedActive() || !selector.value || !documents.has(row.input.key); };
  selector.addEventListener('change', updateExtract);
  updateExtract();
  selectorLabel.append(selector);
  const setup=cell('details','','inspection-layout');
  const assignment=manualLayoutAssignment(row);
  setup.open=!row.template||!!row.templateWarning||!!assignment;
  setup.append(cell('summary','Title block layout · '+(row.template?.name??'Unassigned')+(assignment?' · Manual choice':'')),selectorLabel,extract);
  if(assignment){
    const automatic=button('Use automatic layout recognition',()=>{
      if(busy||sharedActive()||!documents.has(row.input.key))return;
      try{void runExtraction([row],availableTemplates(),AUTOMATIC_LAYOUT);}
      catch(error){message(error.message);}
    },{class:'selection-action'});
    automatic.disabled=busy||sharedActive()||!documents.has(row.input.key);
    setup.append(cell('p','Remembered for this PDF page: '+assignment.name+'. Choose another layout to change it, or return to automatic recognition.','hint'),automatic);
  }
  const elements=[cell('p',(valueOf(row,'number')||row.input.name)+' · Page '+row.number+' of '+row.input.pages,'inspection-drawing-id'),actions,rejectedNotice,checks,setup];
  if (sharedActive()) elements.push(cell('p', 'Use the issue evidence panel for corrections so they sync with the team.', 'hint'));
  if (row.sheetSize) {
    const sizeReview=cell('div','','actions');sizeReview.append(cell('p',sheetSizeSummary(row),'hint'),inspectionBadge(row,'sheetSize'));elements.push(sizeReview);
    const verifySize=waitingOcrAction(row,'sheetSize',true);if(verifySize)elements.push(verifySize);
  }
  const comparison = comparisonButton(row);
  if (comparison) elements.push(comparison);
  if (row.comparison) {
    const previous = row.previous && fields.filter(({ id }) => id !== 'number' && row.previous[id] !== undefined)
      .map(({ label, id }) => `${label}: ${row.previous[id] || 'blank'}`).join(' · ');
    elements.push(cell('p', [`Previous issue · ${row.comparison}`, previous].filter(Boolean).join(' · '), 'hint'));
  }
  const connected = documents.has(row.input.key);
  if (!connected) elements.push(cell('p', 'Reconnect the original PDF from Add PDFs to see the evidence.', 'hint'));
  for (const { id, label, colour } of reviewFields(row.template)) {
    const section = cell('div', '', 'inspection-field');
    section.dataset.inspectionField=id;
    const input = document.createElement('input');
    input.value = valueOf(row, id);
    input.maxLength = 4000;
    input.disabled = reviewBusy() || sharedActive();
    const caption = cell('label');
    const fieldHeading=cell('span','','inspection-field-heading');
    const fieldLabel = cell('span', label);
    if (colour) fieldLabel.prepend(swatch(colour));
    const fieldBadge=inspectionBadge(row,id);
    fieldHeading.append(fieldLabel,fieldBadge);caption.append(input);
    input.setAttribute('aria-label',label);
    const updateStatus=()=>{const qa=fieldReviewStatus(row,id,rules.drawingChecks);section.dataset.fieldQa=qa.kind;input.dataset.fieldQa=qa.kind;inspectorQaBadge(fieldBadge,row,id);};
    updateStatus();
    const source = button('', () => showEvidence(row, id), { class: 'source' });
    source.disabled = reviewBusy() || !connected || !row.template?.boxes?.[id];
    const original = cell('p', '', 'hint');
    const fieldState=fieldReviewStatus(row,id,rules.drawingChecks);
    const identityNeedsCheck=id==='number'&&identityAttention;
    const manual=(fieldState.kind!=='pass'||fieldReviewIssues(row,id,rules.drawingChecks).length||identityNeedsCheck)?waitingOcrAction(row,id,true):null;
    const verified=currentManualOcrVerification(row,id);
    const verificationNote=verified ? cell('p',`Manually verified by ${verified.actor} · ${new Date(verified.at).toLocaleString('en-GB')}`,'hint') : null;
    const suggestion = button('', () => applyEdit(suggested));
    suggestion.disabled = reviewBusy() || sharedActive();
    let suggested;
    function updateEvidence() {
      const value = row.values[id];
      source.textContent = describeReadSource(fieldReading(row, id)) || 'Not mapped';
      original.hidden = value?.override === undefined;
      original.textContent = `Extracted value: ${value?.value || 'blank'} · ${describeReadSource(value)}`;
      suggested = value?.review && value.override === undefined && !uncertainReading(row,id) ? ocrSuggestion(value.value, id, rules) : '';
      suggestion.hidden = !suggested;
      suggestion.textContent = suggested ? `Use suggested ${suggested}` : '';
    }
    function applyEdit(text) {
      if (sharedActive()) return;
      row.values[id] ??= { value: '', source: 'Not mapped' };
      const value = row.values[id];
      const override = text === value.value ? undefined : text;
      if (override === value.override) return;
      value.override = override;
      row.confirmed = null;
      input.value = text;
      refresh(false);
      updateEvidence();
      updateInspectorChecks();updateStatus();
    }
    input.addEventListener('input', () => applyEdit(input.value));
    updateEvidence();
    section.append(fieldHeading, caption, source, original, suggestion);
    if(identityNeedsCheck)section.append(cell('p','The Issue Register needs one unique real number for each drawing. Verify the printed number; if the PDF is wrong, upload a corrected copy.','hint'));
    if (manual) section.append(manual);
    if (verificationNote) section.append(verificationNote);
    elements.push(section);
  }
  if (row.history || row.template?.boxes?.history) {
    const section = cell('div', '', 'inspection-field');
    const history = row.history??{};
    section.dataset.inspectionField='history';section.dataset.fieldQa=fieldReviewStatus(row,'history',rules.drawingChecks).kind;
    const head=cell('div','','inspection-field-heading');head.append(cell('strong','Latest revision history row'),inspectionBadge(row,'history'));
    section.append(head,
      cell('p', [history.revision, history.date, history.description].filter(Boolean).join(' · ') || 'No row read', 'hint'));
    const source = button(describeReadSource(history), () => showEvidence(row, 'history'), { class: 'source' });
    source.disabled = reviewBusy() || !connected;
    section.append(source);
    const verifyHistory=waitingOcrAction(row,'history',true);if(verifyHistory)section.append(verifyHistory);
    elements.push(section);
  }
  for (const { id, label } of presenceFields) {
    if (!row.template?.boxes?.[id]) continue;
    const review = button(`${label} · ${row.pendingOcr?.includes(id)?'Waiting for graphical check':presenceLabel(row.presence?.[id] ?? { status: 'untested' })}`,
      () => pickRow(row, id), { class: 'value-link' });
    review.disabled = reviewBusy() || !connected;
    const section=cell('div','','inspection-field inspection-graphic');section.dataset.inspectionField=id;section.dataset.fieldQa=fieldReviewStatus(row,id,rules.drawingChecks).kind;
    section.append(review,inspectionBadge(row,id));elements.push(section);
  }
  if (row.matchingText?.length) {
    const section = cell('section', '', 'inspection-field');
    section.append(cell('h2', 'Matching text'));
    for (const result of row.matchingText) {
      const phrase = row.template?.criteria?.[result.index]?.text;
      const label = { found: 'Found', missing: 'Missing', unread: 'Could not read' }[result.status];
      const link = button([`${label} · ${phrase}`, result.source].filter(Boolean).join(' · '),
        () => pickRow(row, result.field || undefined), { class: 'value-link' });
      link.disabled = reviewBusy() || !connected;
      section.append(link);
    }
    elements.push(section);
  }
  body.replaceChildren(...elements);
}

function drawStageStatus() {
  const hasLayout = [...templates, template].some(layout => Object.keys(layout.boxes ?? {}).some(key => key !== 'titleBlock'));
  let verification = ['Set up a project', 'todo'];
  const ruleStatus = profileName ? ruleDraftStatus() : 'applied';
  drawProjectRulesButton(ruleStatus);
  if (profileName) {
    verification = ruleStatus === 'invalid' ? ['Check rule settings', 'todo'] :
      ruleStatus === 'pending' ? ['Apply rule changes', 'todo'] :
      referenceDraftPending ? ['Confirm register mapping', 'todo'] :
      rules.drawingChecks.length ? ['Rules ready', 'ready'] : ['No checks configured', 'todo'];
  }
  const pages = inputs.reduce((total, input) => total + input.pages, 0);
  const review = results.filter(isFlagged).length;
  const failed = results.filter(row => row.error).length;
  const extracted = results.filter(row=>!row.error && !rowAwaitingOcr(row)).length;
  const skipped = skippedLoads.size + failed;
  const stages = {
    template: !profileName ? ['Choose a project', 'todo'] : hasLayout ? ['Layout ready', 'ready'] : ['Map a layout', 'todo'],
    verification,
    files: progressiveIntake ? [progressiveIntake.reextracting?'Re-extracting drawings':'Processing drawing batches', 'todo'] : skipped ? [`${extracted}/${pages} extracted · ${skipped} skipped`, 'todo'] :
      !pages ? ['Choose PDFs', 'todo'] : extracted < pages ? [`${extracted}/${pages} extracted`, 'todo'] : [`${pages} extracted`, 'ready'],
    review: progressiveIntake ? [results.some(reviewAvailable) ? `${results.filter(reviewAvailable).length} sheets available · more processing` : 'Awaiting first batch', 'todo'] : sharedActive() ? [!sharedReview.actor ? 'Choose your review name' : 'Shared review', 'todo'] : !results.length ? ['Awaiting extraction', 'todo'] : skipped ? [`${skipped} unresolved skips`, 'todo'] : review ? [`${review} sheets with open checks`, 'todo'] : ['No open drawing checks', 'ready'],
    compare: referenceDraftPending ? ['Confirm register mapping', 'todo'] :
      !baseline ? ['Choose a reference', 'todo'] : !results.length ? ['Reference ready', 'todo'] :
      skipped || results.length < pages ? ['Comparison provisional', 'todo'] : ['Comparison available', 'ready'],
  };
  for (const [id, [label, state]] of Object.entries(stages)) {
    const status = ui[`stage-status-${id}`];
    status.textContent = label;
    status.dataset.state = state;
  }
}

ui['project-form'].addEventListener('input', drawStageStatus);
ui['project-form'].addEventListener('change', drawStageStatus);
ui['project-form'].addEventListener('click', () => queueMicrotask(drawStageStatus));

function refresh(inspect = true, background = false) {
  comparisonCache=undefined;
  reviewControls.invalidate();
  missing = checkRegister(results.filter(reviewAvailable), rules, previousPack?.baseline, previousPack,{fullScope:fullRuleScope(),inputs});
  drawSkippedDrawings();
  drawSetup(background);
  drawRegister();
  if (inspect && step === 'sheet') drawInspector();
  drawCheckReview(background);
  if (step === 'compare') drawComparisonResults();
  scheduleCheckpoint();
}

function comparisonResults() {
  const coverage = currentCoverage();
  return comparisonCache ??= { coverage, ...compareAgainstReference(results, baseline, coverage.pending, comparisonMapping, excludedReferenceNumbers, coverage.incomplete) };
}

function comparisonMappingKey(mapping) {
  if (!mapping) return '';
  const {columns,...rest}=mapping;
  return JSON.stringify([rest,Object.entries(columns).sort(([a],[b])=>a.localeCompare(b))]);
}

function currentRegisterComparison({rows,details=false,globalScope=true}={}) {
  const required=rules.referenceComparisonMode==='required';
  const configured=Boolean(rules.referenceMapping || baseline || referenceInput);
  const wrongMapping=required && comparisonViewed && (!rules.referenceMapping ||
    comparisonMappingKey(rules.referenceMapping)!==comparisonMappingKey(comparisonMapping));
  const refreshing=Boolean(progressiveIntake?.reextracting);
  return summariseSubmissionComparison({required,configured,seen:comparisonViewed&&!refreshing,
    stale:referenceOutdated || wrongMapping || (comparisonViewed && referenceDraftPending),
    comparison:!refreshing && comparisonViewed && baseline?.length && results.length ? comparisonResults() : null,
    rows:rows??results,details,globalScope,source:comparisonSource,readAt:referenceRead?.at});
}

function drawComparisonResults() {
  if(previousSubmissionCompare?.draw())return;
  const ready = baseline !== null && !referenceDraftPending;
  ui['comparison-reference-picker'].hidden = referenceDraftPending;
  const pickerLabel = ready ? 'Replace reference register' : 'Choose reference register';
  ui['comparison-reference-label'].textContent = pickerLabel;
  ui['previous-register'].setAttribute('aria-label', pickerLabel);
  ui['review-reference-mapping'].hidden = !(referenceDraftPending || (ready && profileName));
  ui['clear-baseline'].hidden = !ready;
  if(ready) drawReferenceStatusMetrics(ui['compare-source'],{
    heading:`Reference register: ${comparisonSource || 'Saved register'}`,detail:referenceRead?'Read '+new Date(referenceRead.at).toLocaleString('en-GB'):'',
    rows:baseline,stats:referenceStats,
  });
  else ui['compare-source'].textContent=referenceDraftPending?`${referenceName} · Mapping needs attention`:'Load the register for this drawing set.';
  if (!ready) {
    comparisonSelected = '';
    comparisonFieldsMode = '';
    setComparePdfOpen(false);
  }
  const mapping = ready ? comparisonMapping : null;
  ui['compare-mapping'].textContent = mapping ?
    `Worksheet: ${mapping.sheet} · Drawing number: ${columnLetter(mapping.columns.number.index)} (${mapping.columns.number.heading}) · Rows ${mapping.first}–${mapping.last ?? 'end'}` : '';
  if (mapping?.scope) ui['compare-mapping'].textContent += ` · Scope: ${mapping.scope.heading} = ${mapping.scope.values.join(', ')}`;
  ui['compare-mapping'].hidden = !mapping;
  const { drawings, coverage, unidentified } = ready ? comparisonResults() : { drawings: [], unidentified: 0 };
  if (ready && results.length) comparisonViewed = true;
  const comparePolicy=currentRegisterComparison();
  ui['compare-policy-status'].textContent=comparePolicy.label+(comparePolicy.mode==='optional'?' · Does not block completion':'');
  comparisonDrawings = drawings;
  const paired = drawings.filter(isPairedComparison).length;
  const submission = drawings.filter(item => item.row).length;
  const diagnostic = ui['compare-match-diagnostics'];
  const showDiagnostic = Boolean(ready && results.length && !paired);
  if (showDiagnostic && diagnostic.hidden) diagnostic.open = true;
  if (!showDiagnostic) diagnostic.open = false;
  diagnostic.hidden = !showDiagnostic;
  if (showDiagnostic) {
    const samples = (title, entries) => {
      const section = cell('div');
      const list = cell('ul');
      const seen = new Set();
      for (const { number, sourceRow } of entries) {
        const key = drawingNumberKey(number);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const item = cell('li');
        item.append(cell('code', number), document.createTextNode((sourceRow ? ' · Register row ' + sourceRow : '') +
          (key !== number ? ' · Compared as ' + key : '')));
        list.append(item);
        if (seen.size === 4) break;
      }
      section.append(cell('strong', title), seen.size ? list : cell('p', 'No non-blank drawing numbers read.', 'hint'));
      return section;
    };
    const samplePair = cell('div', '', 'comparison-value-pair');
    samplePair.append(samples('Extracted from the drawing set', drawings.filter(item => item.row)),
      samples('Read from the mapped register column', baseline));
    ui['compare-match-samples'].replaceChildren(
      cell('p', 'Compare starts with the drawing number. Check one PDF number against the workbook and confirm the mapped column contains the whole number, not just the sheet sequence. Also check worksheet, rows and scope.', 'hint'),
      samplePair);
  }
  ui['compare-summary'].textContent = referenceDraftPending ?
    referenceDraftError || 'Review the worksheet, row range and column mapping in Step 2.' :
    !ready ? 'Choose a reference register for this drawing set.' :
    !results.length ? 'Reference loaded. Extract the drawing set to start checking matches.' :
    !paired ? '0 of ' + submission + ' submitted drawings paired by drawing number. Other mapped fields have not been compared.' :
    paired + ' of ' + submission + ' submitted drawings paired by drawing number. Choose Paired to see them; Field differences shows only paired drawings with a mapped-field discrepancy.';
  ui['compare-summary'].hidden = !ui['compare-summary'].textContent;
  ui['compare-note'].textContent = coverage && (coverage.incomplete || unidentified) ?
    `${coverage.pending} pages awaiting extraction · ${coverage.failed} unresolved skips · ${unidentified} unidentified sheets. Unmatched reference drawings are provisional.` : '';
  if (ready && results.length) ui['compare-note'].textContent = [
    'Compare pairs each PDF sheet with a unique register row by drawing number first. Only then does it compare the other mapped fields. Similar numbers are suggestions only. Register matches do not determine drawing set readiness.',
    sharedActive() && 'Shared comparison exports are draft copies.',
    ui['compare-note'].textContent,
  ].filter(Boolean).join(' ');
  ui['compare-note'].hidden = !ui['compare-note'].textContent;
  const shared = sharedActive();
  ui['export-comparison'].textContent = shared ? 'Export draft comparison CSV (raw)' : 'Export comparison CSV (raw)';
  ui['export-comparison-excel'].textContent = shared ? 'Export draft comparison Excel' : 'Export comparison Excel';
  ui['export-comparison'].disabled = ui['export-comparison-excel'].disabled = busy || !ready ||
    (shared && !sharedReview.actor) || (!drawings.length && !coverage?.items.length);
  drawComparisonGrid();
  drawComparisonReview();
}

function isPairedComparison(item) { return item.kind === 'complete' || item.kind === 'partial'; }
function drawComparisonGrid() {
  const searched = searchComparison(comparisonDrawings, ui['compare-search'].value);
  const counts = new Map([['all', searched.filter(item => item.row).length], ['paired', searched.filter(isPairedComparison).length]]);
  for (const { kind } of searched) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  ui['compare-workbench'].hidden = ui['compare-search-controls'].hidden = ui['compare-filters'].hidden = !comparisonDrawings.length;
  for (const filter of ui['compare-filters'].querySelectorAll('button')) {
    const kind = filter.dataset.filter;
    filter.querySelector('span').textContent = counts.get(kind) ?? 0;
    filter.setAttribute('aria-pressed', String(kind === comparisonFilter));
    filter.disabled = busy;
  }
  const visible = comparisonFilter === 'all' ? searched.filter(item => item.row) :
    comparisonFilter === 'paired' ? searched.filter(isPairedComparison) :
    searched.filter(({ kind }) => kind === comparisonFilter);
  ui['compare-reset-view'].hidden = comparisonFilter === 'all' && !ui['compare-search'].value;
  comparisonPage = Math.max(0, Math.min(comparisonPage, Math.ceil(visible.length / comparisonPageSize) - 1));
  const start = comparisonPage * comparisonPageSize;
  const end = Math.min(start + comparisonPageSize, visible.length);
  ui['comparison-results'].hidden = !visible.length;
  ui['compare-pagination'].hidden = !comparisonDrawings.length;
  ui['compare-view-count'].textContent = visible.length ? `${start + 1}–${end} of ${visible.length} results` : comparisonFilter === 'paired' && !counts.get('paired') && !ui['compare-search'].value ?
    'No submitted drawings paired by drawing number.' : 'No drawings match this search and filter.';
  ui['compare-page-prev'].disabled = busy || start === 0;
  ui['compare-page-next'].disabled = busy || end === visible.length;
  const page = visible.slice(start, end);
  const selected = page.find(item => comparisonItemKey(item) === comparisonSelected) ?? page[0];
  if (comparisonSelected !== comparisonItemKey(selected)) comparisonFieldsMode = '';
  comparisonSelected = comparisonItemKey(selected);
  ui['comparison-rows'].replaceChildren(...page.map(drawComparisonRow));
  drawComparisonInspector(selected);
}

function comparisonItemKey(item) {
  if (!item) return '';
  return item.row ? JSON.stringify(['pdf', item.row.input.key, item.row.number]) :
    JSON.stringify(['register', item.reference?.sourceRow, item.number]);
}

function comparisonBadge(label, group) {
  const badge = cell('span', label, 'comparison-badge');
  badge.dataset.outcome = group;
  return badge;
}

function drawComparisonRow(item) {
  const { kind, row, reference, number, checks, matched, detail } = item;
  const tr = cell('tr');
  const key = comparisonItemKey(item);
  tr.dataset.kind = kind;
  tr.dataset.comparisonKey = key;
  const drawing = cell('td');
  const name = number || 'Unidentified sheet';
  const title = (row && valueOf(row, 'title')) || row?.input.name || reference?.title || '';
  const select = button(name, () => {
    if (comparisonSelected !== key) comparisonFieldsMode = '';
    comparisonSelected = key;
    ui['compare-difference'].hidden = true;
    selectComparisonRow(item);
    if (window.matchMedia('(max-width: 850px)').matches) {
      ui['compare-inspector'].querySelector('h3')?.focus();
      ui['compare-inspector'].scrollIntoView({ block: 'nearest' });
    }
  }, { class:'value-link' });
  select.setAttribute('aria-controls', 'compare-inspector');
  select.setAttribute('aria-pressed', String(key === comparisonSelected));
  tr.classList.toggle('result-selected', key === comparisonSelected);
  drawing.append(select);
  if (title) drawing.append(cell('p', title, 'hint comparison-row-title'));

  const match = cell('td');
  const paired = isPairedComparison(item);
  const outcome = drawingOutcomes[kind];
  match.append(comparisonBadge(paired ? 'Paired' : kind === 'pdfOnly' ? 'No match' : outcome.label, paired ? 'matches' : outcome.group));
  if (kind === 'review' && detail) match.append(cell('p', detail, 'hint'));

  const fieldsCell = cell('td');
  const differences = checks.length - matched;
  const label = !paired ? 'Not compared' : !checks.length ? 'No mapped fields' :
    differences ? differences + (differences === 1 ? ' differs' : ' differ') : 'All match';
  fieldsCell.append(comparisonBadge(label, !paired || !checks.length ? 'review' : differences ? 'inconsistent' : 'matches'));
  tr.append(drawing, match, fieldsCell);
  tr.addEventListener('click', e => { if (!e.target.closest('button')) select.click(); });
  return tr;
}

function selectComparisonRow(item) {
  for (const tr of ui['comparison-rows'].rows) {
    const control = tr.querySelector('button[aria-controls=compare-inspector]');
    const selected = tr.dataset.comparisonKey === comparisonSelected;
    if (control) {
      control.setAttribute('aria-pressed', String(selected));
      tr.classList.toggle('result-selected', selected);
    }
  }
  drawComparisonInspector(item);
}

function setComparePdfOpen(open, trigger) {
  ui.workspace.dataset.comparePdf = String(open);
  ui['compare-close-pdf'].hidden = !open;
  comparePdfTrigger = open ? trigger : undefined;
}

function openComparisonPdf(row, field, trigger) {
  if (!documents.has(row.input.key)) return;
  setComparePdfOpen(true, trigger);
  pickRow(row, field);
  ui['drawing-pdf-viewer'].scrollIntoView({ block: 'start' });
  ui['compare-close-pdf'].focus({ preventScroll: true });
}

ui['compare-close-pdf'].addEventListener('click', () => {
  const previous = comparePdfTrigger;
  setComparePdfOpen(false);
  (previous?.isConnected ? previous : ui['compare-inspector'].querySelector('h3'))?.focus();
  (previous?.closest('#previous-submission-details') || ui['compare-inspector']).scrollIntoView({ block: 'nearest' });
});

function drawComparisonInspector(item) {
  const panel = ui['compare-inspector'];
  const heading = cell('h3', item ? item.number || 'Unidentified sheet' : 'Selected drawing');
  heading.tabIndex = -1;
  if (!item) {
    panel.replaceChildren(heading, cell('p', 'No drawing to inspect in this view.', 'hint'));
    return;
  }
  const { row, reference, checks, candidates, kind, detail } = item;
  const paired = isPairedComparison(item);
  const differences = checks.filter(check => check.kind !== 'match');
  const modes = cell('div', '', 'actions comparison-field-modes');
  const details = cell('div', '', 'comparison-inspector-fields');
  const status = paired ? 'Paired by drawing number' : kind === 'pdfOnly' ? 'No matching drawing number' : drawingOutcomes[kind].label;
  panel.replaceChildren(cell('p', [status, reference?.sourceRow && `Register row ${reference.sourceRow}`].filter(Boolean).join(' · '), 'comparison-inspector-status'), heading);
  if (row) {
    const actions = cell('div', '', 'actions comparison-inspector-actions');
    const view = button('View PDF', () => openComparisonPdf(row, 'number', view), { 'aria-controls':'drawing-pdf-viewer' });
    view.disabled = busy || !documents.has(row.input.key);
    actions.append(view);
    if (view.disabled && !busy) actions.append(cell('span', 'Reconnect the PDF to view it.', 'hint'));
    panel.append(cell('p', `${row.input.name} · Page ${row.number}`, 'hint'), actions);
  }
  if (detail && !paired) panel.append(cell('p', detail, 'hint'));
  if (candidates.length) {
    panel.append(cell('p', 'Similar register numbers · suggestions only, not matched', 'hint'));
    const suggestions = cell('ul', '', 'comparison-suggestions');
    for (const candidate of candidates) {
      const suggestion = cell('li', [candidate.number, candidate.sourceRow && `row ${candidate.sourceRow}`, candidate.title].filter(Boolean).join(' · '));
      suggestion.append(cell('p', explainDrawingDifference(item.number, candidate.number), 'hint'));
      suggestions.append(suggestion);
    }
    panel.append(suggestions);
  }
  if (!paired) panel.append(cell('p', 'Mapped fields have not been compared. Any values shown below are for investigation only.', 'hint comparison-unpaired-note'));
  if (!checks.length) {
    if (paired) panel.append(cell('p', 'No fields other than drawing number have been mapped.', 'hint'));
    return;
  }
  if (!comparisonFieldsMode) comparisonFieldsMode = paired && differences.length ? 'differences' : 'all';
  const paint = () => {
    modes.querySelectorAll('button').forEach(control => control.setAttribute('aria-pressed', String(control.dataset.mode === comparisonFieldsMode)));
    const shown = paired && comparisonFieldsMode === 'differences' ? differences : checks;
    if (!shown.length) {
      details.replaceChildren(cell('p', 'No mapped field differences.', 'hint'));
      return;
    }
    const table = cell('table', '', 'comparison-field-table');
    table.setAttribute('aria-label', 'Register and PDF field values');
    const headers = cell('tr');
    for (const label of ['Field', 'Reference register', 'Extracted from PDF']) {
      const th = cell('th', label); th.scope = 'col'; headers.append(th);
    }
    table.createTHead().append(headers);
    const body = table.createTBody();
    for (const check of shown) body.append(drawComparisonField(item, check));
    details.replaceChildren(table);
  };
  if (paired) {
    for (const [mode, label] of [['differences', `Differences only (${differences.length})`], ['all', 'All fields']]) {
      const control = button(label, () => { comparisonFieldsMode = mode; paint(); });
      control.dataset.mode = mode;
      modes.append(control);
    }
    panel.append(modes);
  }
  panel.append(details);
  paint();
}

function drawComparisonField(item, check) {
  const values = comparisonFieldDisplay(item, check);
  const status = fieldOutcomes[check.kind];
  const field = cell('tr', '', 'comparison-field');
  field.dataset.field = check.id;
  field.dataset.outcome = status.group;
  const heading = cell('th', '', 'comparison-field-heading');
  heading.scope = 'row';
  heading.append(cell('strong', check.label), comparisonBadge(status.label, status.group));
  const reference = cell('td', values.reference || values.referenceMissing, 'comparison-reference-value');
  const pdf = cell('td', '', 'comparison-pdf-value');
  const displayed = values.pdf || values.pdfMissing;
  if (item.row && check.evidenceField && !item.row.error && documents.has(item.row.input.key)) {
    const inspect = button(displayed, () => openComparisonPdf(item.row, check.evidenceField, inspect), { class: 'value-link' });
    inspect.disabled = busy;
    pdf.append(inspect);
  } else pdf.append(cell('span', displayed, values.pdf ? '' : 'hint'));
  if (values.corrected) {
    const reviewed = cell('p', '', 'comparison-reviewed-value');
    reviewed.append(cell('strong', 'Compared using correction: '), document.createTextNode(values.reviewed || 'Cleared to blank'));
    pdf.append(reviewed);
  }
  field.append(heading, reference, pdf);
  return field;
}

ui['review-reference-mapping'].addEventListener('click', () => {
  setStep('verification');
  ui['reference-section'].open = true;
  ui['reference-section'].scrollIntoView({ block: 'start' });
});

function resetComparisonPage() {
  ui['compare-difference'].hidden = true;
  comparisonPage = 0;
  ui['compare-list-scroll'].scrollTop = 0;
  drawComparisonGrid();
}

ui['compare-search'].addEventListener('input', resetComparisonPage);
ui['clear-compare-search'].addEventListener('click', () => {
  ui['compare-search'].value = '';
  resetComparisonPage();
  ui['compare-search'].focus();
});
ui['compare-reset-view'].addEventListener('click', () => {
  comparisonFilter = 'all';
  ui['compare-search'].value = '';
  resetComparisonPage();
  ui['compare-search'].focus();
});
for (const filter of ui['compare-filters'].querySelectorAll('button')) {
  filter.addEventListener('click', () => {
    comparisonFilter = filter.dataset.filter;
    resetComparisonPage();
  });
}
for (const [id, offset] of [['compare-page-prev', -1], ['compare-page-next', 1]]) {
  ui[id].addEventListener('click', () => {
    ui['compare-difference'].hidden = true;
    comparisonPage += offset;
    ui['compare-list-scroll'].scrollTop = 0;
    drawComparisonGrid();
    ui['compare-search-controls'].scrollIntoView({ block: 'nearest' });
  });
}

function comparisonExceptions() {
  return comparisonDrawings.flatMap(item => item.kind === 'partial' ?
    item.checks.filter(check => check.kind !== 'match').map(check => ({ item, check })) : []);
}

function drawComparisonReview(advance = false) {
  const queue = comparisonExceptions();
  const next = ui['compare-next-difference'];
  next.disabled = reviewBusy() || !queue.length;
  if (advance && queue.length) comparisonReviewIndex = (comparisonReviewIndex + 1) % queue.length;
  const exception = queue[comparisonReviewIndex];
  const panel = ui['compare-difference'];
  panel.hidden = !exception || !advance;
  next.textContent = queue.length ? `Next difference (${queue.length})` : 'Next difference';
  if (!exception || !advance) return;
  const { item, check } = exception;
  const key = comparisonItemKey(item);
  const matchesCurrentView = searchComparison(comparisonDrawings, ui['compare-search'].value).filter(candidate =>
    (comparisonFilter === 'all' && candidate.row) || (comparisonFilter === 'paired' && isPairedComparison(candidate)) ||
    candidate.kind === comparisonFilter);
  let index = matchesCurrentView.findIndex(candidate => comparisonItemKey(candidate) === key);
  if (index < 0) {
    comparisonFilter = 'partial';
    ui['compare-search'].value = '';
    index = comparisonDrawings.filter(candidate => candidate.kind === 'partial').findIndex(candidate => comparisonItemKey(candidate) === key);
  }
  comparisonPage = Math.floor(index / comparisonPageSize);
  comparisonSelected = key;
  comparisonFieldsMode = 'differences';
  drawComparisonGrid();
  panel.textContent = `Difference ${comparisonReviewIndex + 1} of ${queue.length} · ${item.number} · ${check.label}`;
  ui['comparison-rows'].querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  const field = [...ui['compare-inspector'].querySelectorAll('[data-field]')].find(value => value.dataset.field === check.id);
  if (field) { field.tabIndex = -1; field.focus({ preventScroll: true }); field.scrollIntoView({ block: 'nearest' }); }

}

ui['compare-next-difference'].addEventListener('click', () => drawComparisonReview(true));

const comparisonHeaders = ['Drawing number', 'Result', 'Field', 'Expected', 'Extracted', 'Source PDF', 'Page', 'Details', 'Drawing result', 'Reference row'];
function comparisonExportRow(item, check) {
  return [item.number, fieldOutcomes[check.kind].label, check.label, check.expected, check.extracted,
    item.row?.input.name ?? '', item.row?.number ?? '', item.detail, drawingOutcomes[item.kind].label, item.reference?.sourceRow ?? ''];
}

function comparisonExportData() {
  const { drawings, coverage, unidentified } = comparisonResults();
  return { drawings: sharedActive() && (!sharedReview.canManage || sharedReview.onlyMine) ? drawings.filter(item => item.row && sharedViewScope(item.row)) : drawings,
    coverage: exportCoverage({ ...scopedExportCoverage(coverage), unidentified }) };
}
const comparisonExportName = () => sharedActive() ? 'draft-drawing-register-comparison' : 'drawing-register-comparison';

ui['export-comparison'].addEventListener('click', () => {
  if (busy || (sharedActive() && !sharedReview.actor)) return;
  const { drawings, coverage } = comparisonExportData();
  const rows = drawings.flatMap(item => item.checks.map(check => comparisonExportRow(item, check)));
  download(`${comparisonExportName()}.csv`, toCsv(addCoverageColumns([comparisonHeaders, ...rows], coverage)), 'text/csv;charset=utf-8');
});
ui['export-comparison-excel'].addEventListener('click', async () => {
  if (busy || (sharedActive() && !sharedReview.actor)) return;
  busy = true;
  ui['export-comparison-excel'].disabled = true;
  try {
    const { drawings, coverage } = comparisonExportData();
    await downloadComparisonWorkbook(createReferenceComparisonWorkbook(drawings, coverage, {
      source: comparisonSource, worksheet:comparisonMapping?.sheet, headerRow:comparisonMapping?.header,
      firstRow:comparisonMapping?.first, lastRow:comparisonMapping?.last, readAt:referenceRead?.at,
      registerScopeHeading:comparisonMapping?.scope?.heading, registerScopeValues:comparisonMapping?.scope?.values,
      fullScope:!sharedActive()||(sharedReview.canManage&&!sharedReview.onlyMine),
    }), comparisonExportName());
  } catch (error) {
    message(`Could not export the comparison. ${error.message}`);
  } finally {
    busy = false;
    refresh();
  }
});

function showReferenceReady(heading,detail='') {
  message(heading);
  drawReferenceStatusMetrics(ui.status,{heading,detail,rows:baseline,stats:referenceStats});
}

function setComparisonReference(book, mapping, name) {
  const { rows, stats, excluded } = readMappedReference(book, mapping);
  if (!rows.length) throw new Error('No drawing numbers were found in the selected rows and scope.');
  baseline = rows;
  comparisonViewed = referenceOutdated = false;
  comparisonCache=undefined;
  referenceStats = stats;
  excludedReferenceNumbers = excluded;
  comparisonMapping = mapping;
  comparisonSource = name;
  referenceRead = {name,at:new Date().toISOString(),web:Boolean(referenceInput?.web)};
  comparisonReviewIndex = -1;
}

function drawReferenceStatus() {
  const mapping = rules.referenceMapping;
  ui['reference-comparison-mode'].value=rules.referenceComparisonMode ?? 'optional';
  if(baseline&&!referenceDraftPending) drawReferenceStatusMetrics(ui['reference-status'],{
    heading:`${comparisonSource || 'Saved reference register'} · Ready for Step 5`,
    detail:referenceRead?'Read '+new Date(referenceRead.at).toLocaleString('en-GB'):'',
    rows:baseline,stats:referenceStats,
  });
  else ui['reference-status'].textContent = referenceDraftPending ?
    `${referenceName} · ${referenceDraftError || 'Check the preview. DC Wizard will use this mapping when you continue.'}` :
    mapping?.sourceFile ? `Mapped file: ${mapping.sourceFile} · Choose or reconnect a workbook to use the mapping.` :
    mapping ? 'Choose a workbook to use the saved mapping. The original file name was not recorded.' :
    'Choose a register to map the worksheet, headers and rows used for comparison.';
  drawSavedReferenceMapping(ui['reference-status'], mapping, checkableFields());
}

function referenceSelection() {
  const end = ui['reference-last'].valueAsNumber;
  const labels = checkableFields();
  const columns = Object.fromEntries([...referenceColumns].flatMap(([id, select]) => {
    const option = select.selectedOptions[0];
    return select.value ? [[id, { index: Number(select.value), heading: option.dataset.heading,
      label: labels.get(id) || select.dataset.fieldLabel, mode: referenceModes.get(id)?.value }]] : [];
  }));
  const scopeColumn = ui['reference-scope-column'];
  const scope = scopeColumn.value ? { index: Number(scopeColumn.value), heading: scopeColumn.selectedOptions[0].dataset.heading,
    values: ui['reference-scope-values'].value.split(',') } : null;
  return parseReferenceMapping({ sheet: ui['reference-sheet'].value, header: ui['reference-header'].valueAsNumber,
    first: ui['reference-first'].valueAsNumber, last: Number.isNaN(end) ? null : end, columns, scope, sourceFile:referenceName });
}

function drawReferencePreview() {
  const preview = ui['reference-preview'];
  try {
    const mapping = referenceSelection();
    const { rows, stats } = readMappedReference(referenceBook, mapping);
    const labels = checkableFields();
    const mapped = Object.entries(mapping.columns).map(([id, column]) => ({ id, label: labels.get(id) || column.label }));
    const summary = cell('p', '', 'hint');
    drawReferenceStatusMetrics(summary,{rows,stats});
    const table = cell('table');
    const head = cell('tr');
    head.append(cell('th', 'Row'), ...mapped.map(field => cell('th', field.label)));
    const thead = cell('thead');
    thead.append(head);
    const body = cell('tbody');
    for (const row of rows.slice(0, 5)) {
      const tr = cell('tr');
      tr.append(cell('td', row.sourceRow), ...mapped.map(({ id }) => cell('td', row[id] || '—')));
      body.append(tr);
    }
    table.append(thead, body);
    preview.replaceChildren(summary, ...(rows.length ? [cell('p', 'First selected rows', 'hint'), table] :
      [cell('p', 'No numbered drawings in the selected rows and scope.', 'review')]));
    referenceSelectionReady = rows.length > 0;
    ui['apply-reference'].disabled = busy || !referenceDraftPending || !referenceSelectionReady;
  } catch (error) {
    referenceSelectionReady = false;
    preview.replaceChildren(cell('p', error.message, 'review'));
    ui['apply-reference'].disabled = true;
  }
}

function drawReferenceColumns(mapping) {
  const sheet = referenceBook.sheets.find(item => item.name === ui['reference-sheet'].value);
  const header = ui['reference-header'].valueAsNumber;
  const headings = header > 0 && header <= 1048576 ? sheet.headings(header) : [];
  const suggested = mapping?.columns ?? suggestedReferenceColumns(sheet, header > 0 && header <= 1048576 ? header : 1,
    referenceBook.headings.length ? referenceBook.headings : rules.columns);
  const labels = checkableFields();
  for (const [id, column] of Object.entries(mapping?.columns ?? {})) {
    if (!labels.has(id)) labels.set(id, column.label || id.slice(7));
  }
  referenceModes = new Map();
  referenceColumns = new Map([...labels].map(([id, label]) => {
    const select = document.createElement('select');
    select.setAttribute('aria-label', `Reference column for ${label}`);
    select.dataset.fieldLabel = label;
    select.append(new Option(id === 'number' ? 'Choose a column' : 'Skip this field', ''));
    for (const [index, name] of headings) {
      const option = new Option(`${columnLetter(index)} · ${name}`, String(index));
      option.dataset.heading = name;
      select.append(option);
    }
    const saved = suggested[id];
    if (saved && headings.some(([index, heading]) => saved.index === index && canonical(saved.heading) === canonical(heading))) {
      select.value = String(saved.index);
    }
    select.addEventListener('change', () => {
      markReferenceDraft();
      drawReferencePreview();
    });
    if (id !== 'number') {
      const mode = document.createElement('select');
      mode.setAttribute('aria-label', `Comparison mode for ${label}`);
      mode.append(...Object.entries(comparisonModes).map(([value, name]) => new Option(name, value)));
      mode.value = saved?.mode ?? 'normalised';
      mode.addEventListener('change', markReferenceDraft);
      referenceModes.set(id, mode);
    }
    return [id, select];
  }));
  ui['reference-columns'].replaceChildren(...[...labels].map(([id, label]) => {
    const item = cell('label', label, 'stack');
    item.append(referenceColumns.get(id));
    const row = cell('div', '', 'reference-field');
    row.append(item);
    if (referenceModes.has(id)) {
      const mode = cell('label', 'Comparison mode', 'stack');
      mode.append(referenceModes.get(id));
      row.append(mode);
    }
    return row;
  }));
  const scopeColumn = ui['reference-scope-column'];
  scopeColumn.replaceChildren(new Option('All selected rows', ''), ...headings.map(([index, name]) => {
    const option = new Option(`${columnLetter(index)} · ${name}`, String(index));
    option.dataset.heading = name;
    return option;
  }));
  scopeColumn.value = mapping?.scope ? String(mapping.scope.index) : '';
  ui['reference-scope-values'].value = mapping?.scope?.values.join(', ') ?? '';
  drawReferencePreview();
}

function markReferenceDraft() {
  referenceDraftPending = true;
  referenceDraftError = '';
  drawReferenceStatus();
}

function closeReferenceEditor() {
  referenceBook = undefined;
  referenceName = '';
  referenceSelectionReady = false;
  referenceDraftPending = false;
  referenceDraftError = '';
  ui['reference-editor'].hidden = true;
  ui['reference-preview'].replaceChildren();
  referenceColumns.clear();
}

function editReferenceBook(book, name, saved = rules.referenceMapping) {
  referenceBook = book;
  referenceName = name;
  markReferenceDraft();
  const sheet = book.sheets.find(item => item.name === saved?.sheet) ?? book.sheets.find(item => item.name === 'Register') ?? book.sheets[0];
  const mapping = sheet.name === saved?.sheet ? saved : null;
  ui['reference-sheet'].replaceChildren(...book.sheets.map(item => new Option(item.name, item.name)));
  ui['reference-sheet'].value = sheet.name;
  ui['reference-header'].value = mapping?.header ?? 1;
  ui['reference-first'].value = mapping?.first ?? 2;
  ui['reference-last'].value = mapping?.last ?? '';
  ui['reference-editor'].hidden = false;
  ui['reference-section'].open = true;
  drawReferenceColumns(mapping);
}

async function loadReferenceForSetup(file, source) {
  busy = true;
  updateControls();
  try {
    const book = await openReferenceRegister(file);
    referenceInput = source ?? {};
    editReferenceBook(book, file.name);
    if (step === 'template' && profileTab === 'verification') {
      message(`Loaded “${file.name}”. Check the row range and column mapping.`);
    } else if (!applyReferenceDraft()) {
      message(`Check the reference mapping in Step 2. ${referenceDraftError}`);
    }
  } finally {
    busy = false;
    refresh();
  }
}
onFile('reference-file', loadReferenceForSetup);
for (const id of ['reference-sheet', 'reference-header']) ui[id].addEventListener('change', () => {
  const header = ui['reference-header'].valueAsNumber;
  if (header >= ui['reference-first'].valueAsNumber) ui['reference-first'].value = header + 1;
  markReferenceDraft();
  drawReferenceColumns();
});
for (const id of ['reference-first', 'reference-last', 'reference-scope-column', 'reference-scope-values']) ui[id].addEventListener('change', () => {
  markReferenceDraft();
  drawReferencePreview();
});

function applyReferenceDraft() {
  if (!referenceDraftPending) return true;
  try {
    const mapping = referenceSelection();
    setComparisonReference(referenceBook, mapping, referenceName);
    rules.referenceMapping = mapping;
    referenceDraftPending = false;
    referenceDraftError = '';
    storeSettings();
  } catch (error) {
    referenceDraftError = error.message;
  }
  drawReferenceStatus();
  return !referenceDraftPending;
}

ui['apply-reference'].addEventListener('click', () => {
  const ready = applyReferenceDraft();
  refresh();
  if(ready)showReferenceReady('Reference ready for Step 5',`From “${referenceName}”. Save project to reuse the mapping.`);
  else message(referenceDraftError);
});
ui['reference-comparison-mode'].addEventListener('change',event=>{
  if (sharedActive()) return;
  rules.referenceComparisonMode=event.target.value==='required'?'required':'optional';
  storeSettings();
  refresh();
  message('Register comparison setting changed. Save or publish the profile to keep it.');
});
ui['clear-reference-mapping'].addEventListener('click', () => {
  rules.referenceMapping = null;
  storeSettings();
  drawReferenceStatus();
  refresh();
  message('Saved mapping cleared. Your current comparison stays open.');
});

async function loadReferenceForComparison(file, source) {
  busy = true;
  refresh();
  try {
    const book = await openReferenceRegister(file);
    try {
      referenceInput = source ?? {};
      const mapping = referenceMappingForBook(book, rules);
      setComparisonReference(book, mapping, file.name);
      if (profileName) {
        editReferenceBook(book, file.name, mapping);
        referenceDraftPending = false;
        drawReferenceStatus();
      } else {
        closeReferenceEditor();
      }
      showReferenceReady('Comparison ready');
    } catch (error) {
      if (profileName) {
        setStep('verification');
        editReferenceBook(book, file.name);
        referenceDraftError = error.message;
        drawReferenceStatus();
      }
      message(error.message);
    }
  } finally {
    busy = false;
    if (referenceBook) drawReferencePreview();
    refresh();
  }
}
onFile('previous-register', loadReferenceForComparison);
for (const [id, target] of [['reference-link-setup', 'setup'], ['reference-link-compare', 'compare']]) {
  ui[id].addEventListener('click', () => {
    registerLinkStep = target;
    ui['register-link-status'].textContent = '';
    if (!ui['register-address'].value && referenceInput?.web) {
      ui['register-address'].value=referenceInput.web;
      ui['register-link-format'].value=referenceInput.format || '';
    }
    ui['register-link-dialog'].showModal();
    ui['register-address'].focus();
  });
}

ui['close-register-link'].addEventListener('click', () => ui['register-link-dialog'].close());
ui['register-link-dialog'].addEventListener('cancel', event => { if (busy) event.preventDefault(); });
ui['choose-path-register'].addEventListener('click', () => {
  if (busy) return;
  const id = registerLinkStep === 'setup' ? 'reference-file' : 'previous-register';
  ui['register-link-dialog'].close();
  ui[id].click();
});
ui['open-register-link'].addEventListener('click', () => {
  if (busy) return;
  try {
    const address = referenceAddress(ui['register-address'].value);
    if (address.kind === 'file') throw new Error('Copy the path, select Choose file and paste it into the file picker.');
    window.open(address.value, '_blank', 'noopener,noreferrer');
  } catch (error) { ui['register-link-status'].textContent = error.message; }
});
ui['register-link-form'].addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const status = ui['register-link-status'];
  const controls = [...event.target.querySelectorAll('input, select, button')];
  try {
    const address = referenceAddress(ui['register-address'].value);
    if (address.kind === 'file') throw new Error('Copy the path, select Choose file and paste it into the file picker.');
    busy = true;
    controls.forEach(control => { control.disabled = true; });
    status.textContent = 'Downloading the reference register…';
    const file = await fetchReferenceFile(address.value, ui['register-link-format'].value);
    const loader = registerLinkStep === 'setup' ? loadReferenceForSetup : loadReferenceForComparison;
    await loader(file,{web:address.value,format:ui['register-link-format'].value});
    ui['register-link-dialog'].close();
    ui['register-address'].value = '';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    busy = false;
    controls.forEach(control => { control.disabled = false; });
    updateControls();
  }
});

ui['clear-baseline'].addEventListener('click', () => {
  baseline = null;
  comparisonViewed = referenceOutdated = false;
  comparisonMapping = null;
  referenceStats = null;
  excludedReferenceNumbers = [];
  comparisonReviewIndex = -1;
  comparisonSource = '';
  referenceRead = referenceInput = undefined;
  closeReferenceEditor();
  drawReferenceStatus();
  refresh();
  message('Reference comparison cleared.');
});

function scopedExportCoverage(coverage = currentCoverage(), globalScope = !sharedActive() || sharedReview.canManage && !sharedReview.onlyMine) {
  if (globalScope) return coverage;
  const visible = new Set(results.filter(sharedViewScope).map(row => JSON.stringify([row.input.path || row.input.name, row.number])));
  return { ...coverage, items: coverage.items.filter(item =>
    item.stage === 'Extraction' && visible.has(JSON.stringify([item.file, item.page]))) };
}

ui['export-csv'].addEventListener('click', async () => {
  if (busy || (sharedActive() && !sharedReview.actor)) return;
  busy = true;
  refresh();
  try {
    const scopedRows = results.filter(sharedViewScope);
    await exportRegister('csv', scopedRows, rules, sharedActive() && (!sharedReview.canManage || sharedReview.onlyMine) ? [] : missing,
      exportCoverage(scopedExportCoverage()), sharedActive() ? 'draft-drawing-register' : 'drawing-register');
  }
  catch (error) { message('Could not export the register data. '+error.message); }
  finally { busy = false; refresh(); }
});

async function downloadQaSnapshot(final = false, save, completion, duringProcessing = false, exportOptions = {}) {
  const globalScope=final||!sharedActive()||sharedReview.canManage&&!sharedReview.onlyMine;
  const rows=results.filter(row=>reviewAvailable(row)&&(globalScope?sharedScope(row):sharedViewScope(row)));
  const visibleKeys = new Set(rows.map(sharedSheetKey));
  const audit = sharedActive() ? sharedReview.state.events.filter(event => event.sheetKey ? visibleKeys.has(event.sheetKey) : globalScope) : [];
  if(sharedActive()&&globalScope&&sharedReview.state.projectLink){
    const link=sharedReview.state.projectLink;
    audit.push({kind:'Shared project linked',actor:link.actorName,at:link.at,reason:link.projectPin.name+' · setup v'+link.projectPin.version});
  }
  for(const record of replacementHistory)if(globalScope){
    const old=record.previous??{};
    audit.push({kind:record.applied===false?'Correction candidate not applied':'Corrected drawing uploaded',actor:record.actorName,at:record.at,reason:(old.input?.name??'Previous PDF')+' → '+record.input?.name+' · '+(old.number??'')+' · '+(record.note??'')});
    for(const finding of old.findings??[])audit.push({kind:'Previous drawing finding',actor:record.actorName,at:record.at,reason:(old.input?.name??'')+' · '+finding.message+' · '+(finding.decision?.outcome??'Unresolved')+(finding.decision?.actor?' by '+finding.decision.actor:'')});
  }
  const coverage = exportCoverage(scopedExportCoverage(currentCoverage(),globalScope),final);
  if (completion) coverage.sharedExport = { ...coverage.sharedExport,
    final:true, submission:true, mode:sharedActive()?'shared':'solo', status:completion.approvedCount?'QA complete · approved exceptions recorded · not proof of issue':completion.exceptionCount?'QA complete · recorded exceptions · not proof of issue':'QA complete · not proof of issue', pack:completion.id, actor:completion.actor };
  const expectedMissing = globalScope ? currentReadiness().missingPdfs : [];
  if (!duringProcessing) message('Preparing QA report…');
  const result = await exportQaReport({
    rows, rules, coverage, expectedMissing, expectedCount:globalScope?expected.length:null, priorMissing:globalScope ? missing : [],
    profile:profileName, submission:completion?.submissionDetails??submissionDetails, standards:standardsPin?{name:standardsPin.name,revision:standardsPin.revision,overrides:hasProjectOverrides(rules,standardsPin)}:null, exportedAt:new Date().toISOString(),
    getEvidence:checkEvidence, audit, auditKey:sharedSheetKey,
    comparison:currentRegisterComparison({rows,details:true,globalScope}),
  }, {
    getPdf:row=>documents.get(row.input.key), acquirePdf,
    progress(done,total){
      exportOptions.progress?.(done,total);
      if(!duringProcessing && total && (done===0 || done===total || done%10===0)) {
        ui.progress.hidden = false;
        ui.progress.setAttribute('aria-label','Report evidence progress');
        ui.progress.max=total;ui.progress.value=done;
        message('Preparing QA report · '+done+' of '+total+' PDF crops checked…');
      }
    },
    save, evidenceMode:exportOptions.evidenceMode??'all', filename:exportOptions.filename??(final ? 'final-drawing-qa-report' : sharedActive() ? 'draft-drawing-qa-report' : 'drawing-qa-report'),
  });
  if (!save) message((final ? 'Final QA report exported from the verified shared snapshot' : 'QA report downloaded')+
    ' · '+result.drawings+' drawings · '+result.images+' PDF crops.'+
    (result.omitted?' Some crops were unavailable or omitted; reasons are in the report.':''));
  return result;
}

ui['export-qa-report'].addEventListener('click', () => {
  if (reviewBusy() || draftQaExporting || verifyingFinal || (sharedActive() && !sharedReview.actor)) return;
  const {dialog,body,footer,status,show}=createManagementDialog('Export draft QA report',
    'Every drawing and finding is included. Choose how much screenshot evidence to capture, then save the HTML or prepare an email.','qa-export-dialog');
  const evidence=el('select');
  evidence.id='qa-export-evidence';
  evidence.append(new Option('Unresolved failures only (recommended / faster)','failures'),new Option('All findings (slower)','all'),new Option('No screenshots (fastest)','none'));
  const filename=el('input');filename.id='qa-export-filename';filename.maxLength=100;
  filename.value=sharedActive()?'draft-drawing-qa-report':'drawing-qa-report';
  const emailSection=el('details','','section-card');
  const recipient=el('input');recipient.id='qa-email-to';recipient.placeholder='Optional recipient email';recipient.type='email';recipient.maxLength=250;
  const subject=el('input');subject.id='qa-email-subject';subject.value='Drawing QA report · '+(profileName||'Drawing submission')+(submissionDetails?' · '+submissionDetails.reference:'');subject.maxLength=180;
  const bodyText=el('textarea');bodyText.id='qa-email-body';bodyText.rows=4;bodyText.value='Please find attached the drawing QA report. Use the drawing register and Failed filter to review the outstanding drawing checks.';
  bodyText.maxLength=1500;
  emailSection.append(el('summary','Email draft (optional)'),field('To',recipient),field('Subject',subject),field('Message',bodyText),
    el('p','DC Wizard saves the report and prepares an unsent .eml draft with the HTML attached. Open it in your mail application and check the details before sending. Nothing is sent automatically.','hint'));
  body.append(field('Report filename',filename),field('Screenshot evidence',evidence),el('p','The screenshot setting only changes the included images, not QA outcomes, coverage or audit history.','hint'),emailSection);
  const progress=el('progress');progress.hidden=true;progress.setAttribute('aria-label','Report evidence progress');body.append(progress);
  let working=false;
  function cleanFilename(){return filename.value.trim().replace(/\.html$/i,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,100);}
  const cancel=action('Cancel',()=>dialog.close());cancel.id='qa-export-cancel';
  const saveButton=action('Save QA report',()=>void start(false),'primary');saveButton.id='qa-export-save';
  const emailButton=action('Save & prepare email',()=>void start(true));emailButton.id='qa-export-email';
  const controls=[evidence,filename,recipient,subject,bodyText,saveButton,emailButton,cancel];
  function setWorking(value){working=value;controls.forEach(control=>control.disabled=value);}
  async function start(email){
    if(working||draftQaExporting||verifyingFinal||reviewBusy())return;
    const name=cleanFilename();
    if(!name){status.textContent='Enter a report filename.';filename.focus();return;}
    if(email&&recipient.value&&!recipient.checkValidity()){emailSection.open=true;status.textContent='Enter a valid email address or leave it blank.';recipient.focus();return;}
    const duringProcessing=Boolean(progressiveIntake);
    setWorking(true);draftQaExporting=true;if(!duringProcessing)busy=true;updateExportControls();
    status.textContent='Preparing QA report…';
    try {
      let reportHtml;
      const saveReport=email?html=>{reportHtml=html;download(name+'.html',html,'text/html;charset=utf-8');}:undefined;
      const result=await downloadQaSnapshot(false,saveReport,undefined,duringProcessing,{evidenceMode:evidence.value,filename:name,
        progress(done,total){progress.hidden=!total;progress.max=Math.max(total,1);progress.value=done;status.textContent=total?'Preparing evidence · '+done+' of '+total+' crops':'Preparing report…';}});
      if(email){
        const draft={to:recipient.value.trim(),subject:subject.value,body:bodyText.value,filename:name+'.html',html:reportHtml};
        const draftButton=action('Download email draft (.eml)',()=>{
          try{download(name+'.eml',makeQaEmailDraft(draft),'message/rfc822');status.textContent='Email draft downloaded with the QA report attached. Open it in your mail application.';}
          catch(error){status.textContent=error.message;}
        },'primary');
        draftButton.id='qa-export-email-file';
        const fallback=el('a','Open email without attachment (fallback)','manual-pdf-link');
        fallback.id='qa-export-mail-draft';fallback.href=qaMailto({...draft,body:draft.body+'\n\nAttach the downloaded file: '+draft.filename});
        body.replaceChildren(el('p','✓ Report saved · '+result.drawings+' drawings · '+result.images+' screenshots.'),
          el('p','To: '+(draft.to||'Not specified')),el('p','Subject: '+draft.subject),
          el('p','Attachment: '+draft.filename),draftButton,
          el('p','Open the downloaded .eml in your mail application. If it cannot open editable drafts, use the fallback and attach the HTML manually. No email has been sent.','hint'),fallback);
        footer.replaceChildren(action('Close',()=>dialog.close()));
        status.textContent='Ready to prepare email.';
      }else dialog.close();
    } catch(error){status.textContent='Could not export the QA report. '+error.message;}
    finally{
      draftQaExporting=false;if(!duringProcessing){busy=false;ui.progress.hidden=true;refresh();}else updateExportControls();
      setWorking(false);
    }
  }
  dialog.addEventListener('cancel',event=>{if(working)event.preventDefault();else{event.preventDefault();dialog.close();}});
  footer.append(cancel,emailButton,saveButton);show();
});

ui['export-final-register'].addEventListener('click', async () => {
  if (busy || draftQaExporting || verifyingFinal || finalRegisterBlocker()) return;
  verifyingFinal = true;
  updateExportControls();
  try {
    if (!await sharedReview.sync({ force:true })) {
      message('Final QA report not exported. Wait for shared sync or reconnect and try again.');
      return;
    }
    const blocker = finalRegisterBlocker();
    if (blocker) { message('Final QA report not exported. '+blocker); return; }
    busy = true;
    updateControls();
    await downloadQaSnapshot(true);
  } catch (error) { message('Could not export the final QA report. '+error.message); }
  finally { verifyingFinal = false; busy = false; ui.progress.hidden = true; refresh(); updateControls(); }
});

function snapshot({ local = false } = {}) {
  let layouts = templates;
  if (!local) try { layouts = availableTemplates(); } catch { /* Saved layouts remain usable while the draft is being edited. */ }
  const session = saveSession({ inputs, rows:results.map(row=>reviewAvailable(row)?row:interruptedReExtraction(row)), rules, templates: layouts, baseline, expected });
  session.profileName = profileName;
  session.reviewOriginId=reviewOriginId;
  if(submissionDetails)session.submissionDetails=submissionDetails;
  session.replacementHistory=replacementHistory;
  session.standardsProfile = standardsPin;
  session.projectPin = projectPin;
  session.referenceRead = referenceRead;
  session.referenceLink = safeReferenceLink() ?? undefined;
  session.reviewRoster = sharedActive() ? {members:sharedReview.state.team.filter(member => member.active)} : reviewRoster();
  session.packageGroupingStale = packageRunNeeded;
  session.comparisonSource = comparisonSource;
  session.comparisonViewed = comparisonViewed;
  session.referenceOutdated = referenceOutdated;
  const checkpointsSkipped = new Map(skippedLoads);
  for (const file of progressiveIntake?.pending ?? []) {
    const label = sourceLabel(file);
    if (!checkpointsSkipped.has(label) && !excludedLoads.has(label))
      checkpointsSkipped.set(label,'Loading was interrupted before this PDF was checked. Select it again to retry.');
  }
  session.skippedLoads = [...checkpointsSkipped];
  session.excludedLoads = [...excludedLoads];
  session.comparisonMapping = comparisonMapping;
  session.referenceStats = referenceStats;
  session.excludedReferenceNumbers = excludedReferenceNumbers;
  session.separateReference = true;
  if (local) {
    session.localDraft = {
      template: currentTemplate(true), templateSource, rules: readRuleForm({ includeRestoredExportDraft: true }),
      setupDrawing: serialiseProfileDrawing(setupDocument, setupPage) ?? null,
      setupDrawings: projectLayoutSetups(layouts),legacySetupDrawing,
    };
  }
  if (previousPack) {
    session.previousPdfPack = {
      ...saveSession({ inputs: previousInputs, rows: previousRows, rules, templates: layouts, baseline: null }),
      failures: previousReadFailures,
    };
  }
  return session;
}

function hasLocalWorkspace() {
  const roster = reviewRoster();
  return Boolean(submissionDetails || inputs.length || results.length || documents.size || skippedLoads.size || excludedLoads.size ||
    expected.length || previousInputs.length || baseline !== null || referenceDraftPending ||
    setupDocument || templates.length || profileName || roster.members.length ||
    columnsEdited || checkDraft.length || packageDraft.length ||
    ui['template-name'].value !== newTemplate().name || JSON.stringify(template) !== JSON.stringify(newTemplate()));
}

function localSessionForSave() {
  if (referenceDraftPending) throw new Error('Apply or cancel the pending reference-register mapping in Step 2 before saving.');
  return snapshot({ local: !sharedActive() });
}

async function saveLocalWorkspace() {
  const data = localSessionForSave();
  const result = await saveJson({ ...data, name: 'drawing-review' }, 'backup');
  if (result.cancelled) return false;
  if (!result.handle) throw new Error('A backup download was started. Verify the file saved, then choose Switch without saving, or cancel to keep working.');
  return true;
}

ui['open-review-recovery'].addEventListener('click', () => ui['review-recovery-dialog'].showModal());
ui['save-session'].addEventListener('click', () => {
  if (ui['review-recovery-dialog'].open) ui['review-recovery-dialog'].close();
  try {
    download(sharedActive() ? 'draft-shared-review-backup.json' : 'drawing-review-backup.json',
      JSON.stringify(localSessionForSave(), null, 2), 'application/json');
    message('Review backup download started. Keep the original PDFs to reconnect them later.');
  } catch (error) { message(error.message); }
});

async function restoreWorkspace(data) {
  checkpointVersion++; lastCheckpointAt=0; checkpointPending=false; checkpointError='';
  clearTimeout(checkpointTimer);
  layoutDraftKey=undefined;layoutDraftState='clean';
  localReviewer.reset();
  const saved = parseSession(data);
  submissionDetails=saved.submissionDetails;
  reviewOriginId=/^[0-9a-f-]{36}$/i.test(data.reviewOriginId??'')?data.reviewOriginId:crypto.randomUUID();
  const restoredStandards=data.standardsProfile ? parseStandardsProfile(data.standardsProfile) : null;
  const local = switchingWorkspace ? null : data.localDraft;
  const draftTemplate = local?.template ? parseTemplate(local.template, { draft: true }) : null;
  const draftRules = local?.rules ? parseRules(local.rules) : null;
  reviewControls.resetSession();
  const previous = data.previousPdfPack ? parseSession(data.previousPdfPack) : null;
  const loaded = [...documents.values()];
  closeComparison();
  clearPreviousPack();
  previousSubmissionCompare.reset();
  documents.clear();
  byteCache.clear();
  await diskStage.clear();
  resetPdfParsers();
  bulkSelection.clear();
  currentCheck = undefined;
  quick = false;
  inputs = saved.inputs;
  skippedLoads = new Map((Array.isArray(data.skippedLoads) ? data.skippedLoads : [])
    .filter(item => Array.isArray(item) && typeof item[0] === 'string' && typeof item[1] === 'string')
    .map(([name, reason]) => [name.slice(0, 2048), reason.slice(0, 500)]));
  excludedLoads = new Map((Array.isArray(data.excludedLoads) ? data.excludedLoads : [])
    .filter(item => Array.isArray(item) && typeof item[0] === 'string' && !skippedLoads.has(item[0]) &&
      ['PDF load', 'Folder scan'].includes(item[1]?.stage) && typeof item[1]?.reason === 'string' &&
      typeof item[1]?.note === 'string' && item[1].note.trim())
    .map(([file, { stage, reason, note }]) => [file.slice(0, 2048), { stage, reason: reason.slice(0, 500), note: note.slice(0, 500) }]));
  results = saved.rows;
  replacementHistory=Array.isArray(data.replacementHistory)?data.replacementHistory:[];
  packageRunNeeded = data.packageGroupingStale === true;
  templates = saved.templates;
  rules = saved.rules;
  closeReferenceEditor();
  expected = saved.expected;
  const profile = profiles.find(item => item.name === data.profileName);
  if(local?.setupDrawings || switchingWorkspace || profileName!==data.profileName){
    layoutSetups=layoutSetupMap(local?.setupDrawings??profile?.setupDrawings,templates);
    legacySetupDrawing=local?.legacySetupDrawing??profile?.legacySetupDrawing;
  }

  const nextPin = parseProjectPin(data.projectPin);
  if (projectPin?.projectId !== nextPin?.projectId) resetProjectConnection();
  projectPin = nextPin;
  if (publication?.hash !== projectPin?.hash) publication = undefined;
  setProfileName(data.profileName);
  standardsPin = restoredStandards;
  enterWorkspace();
  setReviewRoster(data.reviewRoster);
  if (!switchingWorkspace && !sharedActive()) {
    try { await adoptProfilePeople(data.reviewRoster); } catch { /* Keep portable profile roles. */ }
  }
  baseline = previous && !data.separateReference ? null : saved.baseline;
  comparisonViewed = Boolean(baseline && data.comparisonViewed===true);
  referenceOutdated = Boolean(baseline && data.referenceOutdated===true);
  comparisonMapping = baseline ? saved.comparisonMapping : null;
  const statKeys = ['scanned', 'blank', 'excluded'];
  referenceStats = baseline && statKeys.every(key => Number.isSafeInteger(data.referenceStats?.[key]) && data.referenceStats[key] >= 0) ?
    Object.fromEntries(statKeys.map(key => [key, data.referenceStats[key]])) : null;
  excludedReferenceNumbers = baseline && Array.isArray(data.excludedReferenceNumbers) ?
    data.excludedReferenceNumbers.filter(value => typeof value === 'string') : [];
  comparisonReviewIndex = -1;
  comparisonSource = baseline && typeof data.comparisonSource === 'string' ? data.comparisonSource.slice(0, 255) : '';
  referenceRead = baseline && data.referenceRead && Number.isFinite(Date.parse(data.referenceRead.at)) ?
    {name:comparisonSource,at:data.referenceRead.at} : undefined;
  referenceInput = undefined;
  if (data.referenceLink?.address) {
    try {
      const link=new URL(data.referenceLink.address);
      if(link.protocol==='https:'&&!link.username&&!link.password&&!link.search&&!link.hash)
        referenceInput={web:link.href,format:['xlsx','csv'].includes(data.referenceLink.format)?data.referenceLink.format:''};
    } catch { /* Re-select a local or network file if the saved link is invalid. */ }
  }
  ui['register-address'].value=referenceInput?.web??'';
  ui['register-link-format'].value=referenceInput?.format??'';
  drawReferenceStatus();
  if (previous) {
    previousRows = previous.rows;
    previousInputs = previous.inputs;
    previousReadFailures = Number.isSafeInteger(data.previousPdfPack.failures)
      ? Math.max(0, data.previousPdfPack.failures) : 0;
    previousPack = indexPreviousPack(previousRows, previousReadFailures);
  }
  selectedRow = undefined;
  activeDocument = undefined;
  pageNumber = 1;
  filter = 'all';
  const restoredSource = templates.some(item => `saved:${item.name}` === local?.templateSource)
    ? local.templateSource : '';
  if (draftTemplate) loadTemplate(draftTemplate, restoredSource);
  else loadTemplate(templates[0] ?? newTemplate());
  const backupAttachment=local && Object.hasOwn(local,'setupDrawing') ? local.setupDrawing :
    layoutSetups.get(template.name)?.drawing ?? (templates.length<=1?profile?.setupDrawing:undefined);
  await restoreProfileDrawing(backupAttachment);
  stashActiveLayoutSetup();updateTemplateList();
  drawRuleForm();
  if (draftRules) {
    checkDraft = structuredClone(draftRules.drawingChecks);
    packageDraft = structuredClone(draftRules.drawingPackages);
    columnDraft = structuredClone(draftRules.columns);
    columnsEdited = JSON.stringify(draftRules.columns) !== JSON.stringify(rules.columns) ||
      draftRules.columnsConfigured !== rules.columnsConfigured;
    packageControls.render();
    drawChecks();
  }
  missing = checkRegister(results, rules, previousPack?.baseline, previousPack,{fullScope:fullRuleScope(),inputs});
  setStep(results.length ? 'review' : draftTemplate && !inputs.length ? 'template' : 'files');
  message('Review restored. Reconnect the original PDFs to see the drawing evidence.');
  await Promise.allSettled(loaded.map(entry => entry.close()));
}

onFile('open-session', async file => {
  if (ui['review-recovery-dialog'].open) ui['review-recovery-dialog'].close();
  const data = JSON.parse(await file.text());
  if (busy || ((inputs.length || results.length) && !window.confirm('Replace the open workspace with this review backup?'))) return;
  if (sharedActive()) { message('Leave shared review before opening a review backup.'); return; }
  await restoreWorkspace(data);
  reviewOriginId=crypto.randomUUID();
  checkpoint = undefined;
  ui.recovery.hidden = true;
  scheduleCheckpoint();
});

function currentReadiness() {
  const status = issueReadiness(inputs, results.filter(reviewAvailable), documents, expected, skippedLoads, excludedLoads);
  return progressiveIntake ? { ...status, ready:false, coverage:loadingCoverage(status.coverage,true) } : status;
}

function drawReviewSignoff(visibleRows,status) {
  const soloOrReviewer=!sharedActive() || sharedReview.canManage;
  const blocked=soloOrReviewer ? status.blocked : visibleRows.filter(row=>blockingIssues(row).length).length;
  const pending=soloOrReviewer ? status.pending : visibleRows.filter(rowAwaitingOcr).length;
  const hasRows=Boolean(visibleRows.length);
  const incomplete=(soloOrReviewer ? status.coverage.incomplete || status.unassigned : visibleRows.some(row=>row.error || !row.template)) ||
    visibleRows.some(row=>rules.drawingChecks.some((check,index)=>check.kind!=='revisionSequence' && reviewCheckBlocker(check,row,index)));
  const accepted=visibleRows.some(row=>row.issues?.length && drawingQaStatus(row).kind==='pass');
  const warning=visibleRows.filter(row=>openIssues(row).some(issue=>issue.blocking===false)).length;
  const kind=blocked?'blocking':pending || progressRun?'pending':!hasRows || incomplete || !rules.drawingChecks.length?'neutral':warning?'warning':'pass';
  const label=blocked?`${blocked} blocking`:pending?`${pending} awaiting extraction`:progressRun?'Processing':
    !rules.drawingChecks.length?'No drawing checks configured':!hasRows || incomplete?'Not complete':warning?`${warning} with open warnings`:accepted?'Passed · approved exceptions':'No blocking checks';
  reviewBadge(ui['review-drawing-check-status'],kind,label);
  const compare=currentRegisterComparison({rows:visibleRows,globalScope:soloOrReviewer});
  const compareKind={matched:'pass',differences:compare.mode==='required'?'blocking':'warning',pending:'pending',stale:'warning'}[compare.status]??'neutral';
  reviewBadge(ui['review-register-check-status'],compareKind,compare.label+(compare.mode==='optional'?' · Does not block completion':''));
  const title=ui['review-signoff-title'], reason=ui['review-signoff-reason'];
  ui['complete-submission'].hidden=!soloOrReviewer;
  ui['link-review-project'].hidden=!(sharedActive()&&sharedReview.canManage&&!projectPin);
  ui['link-review-project'].disabled=busy||Boolean(sharedReview?.working||sharedReview?.state?.projectLinkConflict);
  const busyLabel='Drawing batches are still processing. Review available rows while you wait.';
  if (!soloOrReviewer) {
    title.textContent='Draft review';
    reason.textContent='Choose your reviewer name to complete the submission.';
  } else if (!projectPin && sharedActive()) {
    title.textContent='Draft only';
    reason.textContent=progressRun?busyLabel:(sharedReview.state.projectLinkConflict?'Conflicting project links need resolving before completion.':'Link this existing shared review to a published project folder to record completion centrally. No re-extraction is needed.');
  } else {
    const knownBlocker=progressRun?busyLabel:blocked?`Resolve ${blocked} drawing(s) with blocking checks.`:
      pending?`Finish extracting ${pending} drawing(s).`:'';
    const outstanding=knownBlocker || completionReasons(status,compare)[0];
    title.textContent=outstanding?'Submission not ready':projectPin?'Ready to complete submission':'Ready to link and complete';
    reason.textContent=outstanding || (projectPin?'Complete submission records the final reviewer sign-off; passed drawings need no separate review acknowledgement.':'Complete submission lets you choose a project folder and save the final QA. Your review stays solo; no PDF re-extraction or sharing is required.');
  }
  // Opening the readiness dialogue is safe even when saving the submission is blocked.
  const control=ui['complete-submission'];
  control.title=reason.textContent;
}
function drawReadiness(status = currentReadiness()) {
  const box = ui['issue-readiness'];
  const shared = sharedActive();
  const title = ui['readiness-title'];
  const contents = ui['readiness-list'];
  if (shared && !sharedReview.canManage) {
    title.textContent = 'Shared review · choose your name';
    box.classList.remove('ready');
    contents.replaceChildren(cell('p', sharedReview.lastError ?
      'Shared folder unavailable. Refresh before recording decisions.' :
      'Every active reviewer can verify drawing set readiness and export the final QA report.', 'hint'));
    return;
  }
  const blocker = shared ? finalRegisterBlocker(status) : '';
  title.textContent = shared ? (blocker ? 'Shared drawing set readiness · outstanding' : 'Shared drawing set readiness · eligible for final export') :
    !inputs.length ? 'Drawing set readiness · add PDFs' : status.ready ?
      expected.length ? 'Drawing set readiness · ready' : 'Drawing set readiness · ready for loaded PDFs' : 'Drawing set readiness · outstanding';
  box.classList.toggle('ready', !shared && status.ready);
  const checks = [];
  if (blocker) checks.push(blocker);
  if (progressiveIntake) checks.push('Drawing batches in progress. Completeness will be checked once they finish.');
  if (status.missingPdfs.length) checks.push(`Missing expected PDFs · ${status.missingPdfs.join(', ')}`);
  if (status.disconnected) checks.push(`PDFs to reconnect · ${status.disconnected}`);
  if (status.coverage.failed) checks.push(`Unresolved skips · ${status.coverage.failed} (see Skipped drawings)`);
  if (excludedLoads.size) checks.push(`Explicit exclusions · ${excludedLoads.size} (included in exports)`);
  if (status.pending) checks.push(`Sheets awaiting extraction · ${status.pending}`);
  if (status.unassigned) checks.push(`Sheets with no confirmed layout match · ${status.unassigned}`);
  if (status.blocked) checks.push(`Sheets with blocking checks · ${status.blocked}`);
  if (status.warnings) checks.push(`Sheets with unresolved warnings · ${status.warnings}`);
  const list = cell('ul');
  list.append(...checks.map(check => cell('li', check)));
  list.hidden = !checks.length;
  const note = !expected.length ? 'No expected PDF list provided (optional). QA covers the loaded drawing set; completeness against an independent list has not been checked.' :
    `Expected PDFs matched · ${expected.length - status.missingPdfs.length} / ${expected.length}`;
  contents.replaceChildren(cell('p', note, 'hint'), list);
  if(status.unreviewed&&!busy&&(!shared||sharedReview.canManage)){
    const eligible=results.filter(row=>!row.confirmed&&!rowAwaitingOcr(row)&&!openIssues(row).length&&
      row.template&&documents.has(row.input.key)&&sharedWriteAllowed(row)&&drawingQaStatus(row).kind==='pass');
    if(eligible.length){
      const optional=cell('details');
      optional.append(cell('summary','Optional sheet-by-sheet acknowledgement'),cell('p','Automatically passed checks and recorded exceptions are ready without this action. Use it only to record an additional explicit sheet review.','hint'),button('Mark '+eligible.length.toLocaleString('en-GB')+' eligible drawing(s) reviewed',async()=>{
      if(busy||sharedReview?.working)return;
      const current=eligible.filter(row=>results.includes(row)&&!row.confirmed&&!rowAwaitingOcr(row)&&
        !openIssues(row).length&&row.template&&documents.has(row.input.key)&&sharedWriteAllowed(row)&&drawingQaStatus(row).kind==='pass');
      if(current.length!==eligible.length){message('The drawing set changed. Review the latest readiness list before confirming.');return;}
      if(!window.confirm('Confirm that you have reviewed and are satisfied with all '+current.length+' eligible drawings across the full drawing set? This records your name; unresolved or unverified required checks are not approved.'))return;
      if(shared){if(!await sharedReview.writeMany(current.map(row=>sharedConfirmation(row,true))))return;}
      else{
        if(!requireReviewer())return;
        const at=new Date().toISOString();
        for(const row of current)row.confirmed={at,issueKey:row.issueKey,actor:selectedReviewer()};
      }
      refresh();message(current.length+' eligible drawing(s) marked reviewed.');
    },{class:'selection-action'}));
      contents.append(optional);
    }
  }
  if (shared) {
    contents.append(cell('p', 'Final export verifies the current shared snapshot. Names are self-declared; follow your usual issue authorisation process.', 'hint'));
  } else {
    const checklist = button(expected.length ? 'Edit expected drawings' : 'Set expected drawings', openExpected);
    checklist.disabled = busy;
    contents.append(checklist);
  }
}

function openExpected() {
  if (busy) return;
  return openListDialog({
    id:'expected-drawings-dialog', title:'Expected drawings', item:'Filename', columns:['Expected PDF filename'],
    description:sharedActive() ? 'The optional checklist is locked for this published drawing set.' : 'Optional. Use exact PDF filenames to flag missing drawings, or leave empty to review the loaded set only.',
    initial:expected, key:canonical, readOnly:sharedActive(), csv:true,
    validate:name => {
      try {
        if (/[\x00-\x1f\x7f]/.test(name)) throw new Error();
        expectedPdfNames(name);
        return '';
      } catch { return 'Use a PDF filename without a folder path.'; }
    },
    saveLabel:'Save expected list',
    onSave(rows) {
      if (sharedActive() || busy) return false;
      expected = rows;
      refresh();
      message(expected.length ? `${expected.length} expected PDFs saved.` : 'Expected PDF list cleared.');
    },
  });
}
ui['open-expected-pdfs'].addEventListener('click', openExpected);

function drawBulkControls(activeRows, allMatching) {
  reviewControls.updateDrawingQuick(quickDrawingEntries(allMatching));
  ui['select-filtered-drawings'].disabled = reviewBusy() || !allMatching.some(row => !bulkSelection.has(row));
  const selected = ui['bulk-template'].value;
  let layouts = templates;
  try { layouts = availableTemplates(); } catch { /* Use the saved layouts while editing an incomplete draft. */ }
  ui['bulk-template'].replaceChildren(new Option('Choose a title block layout', ''),
    ...layouts.map(layout => new Option(layout.name, layout.name)));
  ui['bulk-template'].value = layouts.some(layout => layout.name === selected) ? selected : '';
  ui['bulk-count'].textContent = `${bulkSelection.size} selected`;
  ui['select-visible'].disabled = reviewBusy() || !activeRows.length || activeRows.every(row => bulkSelection.has(row));
  ui['clear-selection'].disabled = reviewBusy() || !bulkSelection.size;
  ui['bulk-template'].disabled = busy || !bulkSelection.size;
  updateBulkActions();
}

function updateBulkActions() {
  ui['bulk-extract'].disabled = busy || sharedActive() || !bulkSelection.size || !ui['bulk-template'].value ||
    [...bulkSelection].some(row => !documents.has(row.input.key));
  ui['bulk-confirm'].disabled = reviewBusy() || ![...bulkSelection].some(row => !openIssues(row).length && !row.confirmed &&
    row.template && documents.has(row.input.key) && sharedWriteAllowed(row));
}

ui['bulk-template'].addEventListener('change', updateBulkActions);
ui['select-visible'].addEventListener('click', () => {
  for (const row of reviewControls.drawingSlice(filteredDrawings())) bulkSelection.add(row);
  drawRegister();
});
ui['select-filtered-drawings'].addEventListener('click', () => {
  for (const row of filteredDrawings()) bulkSelection.add(row);
  drawRegister();
});
ui['clear-selection'].addEventListener('click', () => { bulkSelection.clear(); drawRegister(); });
ui['bulk-extract'].addEventListener('click', () => {
  try {
    const chosen = availableTemplates().find(item => item.name === ui['bulk-template'].value);
    if (chosen) void runExtraction(results.filter(row => bulkSelection.has(row)), [], chosen);
  } catch (error) { message(error.message); }
});
ui['bulk-confirm'].addEventListener('click', async () => {
  const clean = [...bulkSelection].filter(row => !rowAwaitingOcr(row) && !openIssues(row).length && !row.confirmed &&
    row.template && documents.has(row.input.key) && sharedWriteAllowed(row));
  if (sharedActive()) {
    if (clean.length && await sharedReview.writeMany(clean.map(row => sharedConfirmation(row, true))))
      message(`${clean.length} drawings marked reviewed in shared review.`);
    return;
  }
  if(!requireReviewer())return;
  const at = new Date().toISOString();
  for (const row of clean) row.confirmed = { at, issueKey: row.issueKey, actor:selectedReviewer() };
  refresh();
  message(`${clean.length} drawings marked reviewed. ${bulkSelection.size - clean.length} selected sheets left as they were.`);
});

function setProfileName(value) {
  const name = typeof value === 'string' ? value.trim().slice(0, 80) : '';
  if (profileName !== name) {profileHandle = undefined;localReviewer.reset();}
  profileName = name;
}

function parseProjectProfile(data) {
  if (!['hdr-doc-control-profile',projectType].includes(data?.type) || data.version !== 1 || typeof data.name !== 'string' ||
      !data.name.trim() || !Array.isArray(data.templates)) {
    throw new Error('Choose an exported DC Wizard project JSON (or an earlier project profile). Standards-only JSON is opened in Manage profiles.');
  }
  const layouts = data.templates.map(parseTemplate);
  if (new Set(layouts.map(layout => canonical(layout.name))).size !== layouts.length) {
    throw new Error('The profile contains templates with duplicate names.');
  }
  const draftLayout = data.draftLayout == null ? undefined : parseTemplate(data.draftLayout, {draft:true});
  if (draftLayout && Object.keys(draftLayout.boxes).length) throw new Error('Put mapped layouts in the profile’s saved layout list.');
  const importedRules = parseRules(data.rules, layouts);
  validateExportHeadings(importedRules);
  return {name:data.name.trim().slice(0,80),templates:layouts,draftLayout,rules:importedRules,setupDrawing:data.setupDrawing,setupDrawings:layoutSetupEntries(layoutSetupMap(data.setupDrawings,layouts),layouts),legacySetupDrawing:data.legacySetupDrawing,reviewRoster:data.reviewRoster, referenceLink:parseProjectReferenceLink(data.referenceLink), standardsProfile:data.standardsProfile ? parseStandardsProfile(data.standardsProfile) : null};
}
onFile('import-profile', async file => {
  const data = JSON.parse(await file.text());
  const profile = parseProjectProfile(data);
  if (busy || sharedActive() || !window.confirm(`Open project “${data.name}”? Save a review backup first if you need the current drawing set.`)) return;
  await clearDrawingSet();
  if (await applyProfile(profile)) {
    try { await rememberProfile(profile); }
    catch { message('Project opened. Browser storage was unavailable. Keep the exported JSON.'); return; }
    message(`Project “${profileName}” opened.${setupDrawingNotice}`);
  }
});

function hasReviewCheckpoint() {
  return Boolean(submissionDetails || progressiveIntake || inputs.length || results.length || expected.length ||
    previousInputs.length || skippedLoads.size || excludedLoads.size);
}
function paintReviewSave() {
  const shared = sharedActive(), visible = !projectStartup() && (shared || hasReviewCheckpoint());
  const controls = ui['review-save-controls'], label = ui['review-save-status'];
  controls.hidden = !visible;
  ui['save-review-now'].disabled = manualReviewSaving || switchingWorkspace ||
    (busy && !progressiveIntake) || (shared && sharedReview.working);
  if (!visible) return;
  let kind = 'pending', value = '';
  const clock = at => new Date(at).toLocaleTimeString('en-GB');
  if (manualReviewSaving) value = 'Saving / checking…';
  else if (shared) {
    const unresolved = (sharedReview.state?.conflicts?.length || 0) + (sharedReview.state?.held?.length || 0);
    if (sharedReview.lastError) {kind='error';value='Shared save/sync problem';}
    else if (sharedReview.working) value='Checking shared folder…';
    else if (unresolved) {kind='error';value='Shared folder checked · sync conflicts remain';}
    else if (sharedReview.isSynced) {kind='ok';value='Shared folder checked '+clock(sharedReview.state.lastSyncedAt);}
    else value='Decisions save to the shared folder';
  } else if (checkpointError) {kind='error';value=checkpointError;}
  else if (checkpoint) value='Earlier review saved · click to replace';
  else if (!checkpointAvailable) value='Browser storage not ready';
  else if (checkpointPending) value='Autosave pending…';
  else if (lastCheckpointAt) {kind='ok';value='Saved on this device '+clock(lastCheckpointAt);}
  else value='Waiting for autosave';
  label.dataset.saveState = kind;
  if (label.textContent !== value) label.textContent = value;
}
function scheduleCheckpoint() {
  clearTimeout(checkpointTimer);
  if (projectStartup() || !checkpointAvailable || checkpoint || switchingWorkspace || sharedActive()) {paintReviewSave();return;}
  checkpointGeneration++;
  checkpointPending = hasReviewCheckpoint();
  paintReviewSave();
  checkpointTimer = setTimeout(() => void persistCheckpoint(), 400);
}

async function persistCheckpoint() {
  if (projectStartup() || !checkpointAvailable || checkpoint || switchingWorkspace || sharedActive()) return false;
  const version = checkpointVersion, generation = checkpointGeneration;
  const hasReview = hasReviewCheckpoint();
  try {
    if (hasReview) await writeCheckpoint(snapshot());
    else await clearCheckpoint();
    if (version === checkpointVersion && generation === checkpointGeneration) {
      lastCheckpointAt = hasReview ? Date.now() : 0;
      checkpointPending = false;
      checkpointError = '';
      checkpointWarning = false;
      paintReviewSave();
    }
    return hasReview && version === checkpointVersion;
  } catch {
    if (version === checkpointVersion && generation === checkpointGeneration) {
      checkpointPending = false;
      checkpointError = 'Not saved · use Recovery options';
      paintReviewSave();
      if (!checkpointWarning) {
        checkpointWarning = true;
        message('Automatic checkpoint unavailable. Use Save review backup to keep this review.');
      }
    }
    return false;
  }
}

ui['save-review-now'].addEventListener('click', async () => {
  if (manualReviewSaving || switchingWorkspace || (busy && !progressiveIntake)) return;
  manualReviewSaving = true;
  paintReviewSave();
  try {
    if (sharedActive()) {
      const priorProblem = sharedReview.lastError;
      if (!await sharedReview.sync({force:true})) {
        message('Shared review could not be verified. Wait for sync or reconnect and try again.');
        return;
      }
      const unresolved = (sharedReview.state?.conflicts?.length || 0) + (sharedReview.state?.held?.length || 0);
      message(unresolved ? 'Shared review checked. Resolve outstanding sync conflicts in Team & assignments.' :
        priorProblem ? 'Shared folder checked. Confirm the previous failed action before closing.' :
        'Shared review checked successfully. Recorded decisions are saved in the shared folder.');
    } else {
      if (!hasReviewCheckpoint()) return;
      if (!checkpointAvailable) {
        message('Browser storage is unavailable. Use Recovery options → Save review backup.');
        return;
      }
      if (checkpoint && !window.confirm('Replace the previously saved local review with this review?')) return;
      clearTimeout(checkpointTimer);
      if (checkpoint) {
        // Preserve the previous checkpoint until the replacement transaction succeeds.
        await writeCheckpoint(snapshot());
        checkpoint = undefined;
        ui.recovery.hidden = true;
        updateProjectControls();
        lastCheckpointAt = Date.now(); checkpointPending = false; checkpointError = '';
        if (progressiveIntake) scheduleCheckpoint();
        message('Review saved on this device. Resume last review from the welcome page.');
      } else if (await persistCheckpoint()) {
        message('Review saved on this device. Resume last review from the welcome page.');
      } else message('Review could not be saved. Use Recovery options → Save review backup.');
    }
  } catch {
    checkpointError = 'Not saved · use Recovery options';
    message('Review could not be saved. Use Recovery options → Save review backup.');
  } finally {
    manualReviewSaving = false;
    paintReviewSave();
  }
});

ui['restore-checkpoint'].addEventListener('click', async () => {
  const authoritative=sharedResumeTarget(checkpoint,recentSharedWorkspaces);
  if(authoritative){await sharedReview.open(authoritative);return;}
  if (!checkpoint || ((inputs.length || results.length) && !window.confirm('Replace the open workspace with the saved checkpoint?'))) return;
  try {
    await restoreWorkspace(checkpoint);
    checkpoint = undefined;
    ui.recovery.hidden = true;
    scheduleCheckpoint();
  } catch (error) { message(error.message); }
});

ui['clear-checkpoint'].addEventListener('click', async () => {
  if (!window.confirm('Discard the saved checkpoint?')) return;
  try {
    await clearCheckpoint();
    checkpointVersion++;
    checkpoint = undefined;
    ui.recovery.hidden = true;
    scheduleCheckpoint();
  } catch (error) { message(error.message); }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void persistCheckpoint();
});

function clearPreviousPack() {
  closeComparison();
  for (const entry of previousDocuments.values()) void entry.close().catch(() => {});
  previousDocuments.clear();
  previousRows = [];
  previousInputs = [];
  previousPack = undefined;
  previousReadFailures = 0;
}

ui['clear-previous-pdfs'].addEventListener('click', () => {
  clearPreviousPack();
  refresh();
  message('Previous PDF comparison cleared.');
});

ui['previous-pdfs'].addEventListener('change', async event => {
  const files = [...event.target.files];
  event.target.value = '';
  if (busy || !files.length) return;
  let candidates;
  const reconnecting = previousInputs.length > 0;
  try {
    candidates = reconnecting ? [] : availableTemplates();
    if (!reconnecting && !candidates.length) throw new Error('Set up a template before comparing previous PDFs.');
  } catch (error) { message(error.message); return; }
  busy = true;
  refresh();
  const batch = createBatchOcr(createOcr);
  let isolated = false;
  const failures = [];
  try {
    for (const file of files) {
      message(`${reconnecting ? 'Reconnecting' : 'Reading previous PDF'} · ${file.name}`);
      let entry;
      try {
        const { pdf, hash, close } = await withDrawingDeadline(signal => openPdf(file, { signal }));
        const matching = previousInputs.filter(input => input.hash === hash && input.pages === pdf.numPages);
        const saved = matching.find(input => input.name === file.name) ?? (matching.length === 1 ? matching[0] : null);
        if ((reconnecting && !saved) || (saved && previousDocuments.has(saved.key))) {
          void close().catch(() => {});
          if (!saved) failures.push(file.name);
          continue;
        }
        const input = saved ?? { key: JSON.stringify([hash, file.name]), name: file.name, hash, pages: pdf.numPages };
        entry = pdfCache.register(input,file,{pdf,close});
        if (!saved) previousInputs.push(input);
        previousDocuments.set(input.key, entry);
        await pdfCache.trim();
      } catch (error) {
        failures.push(error.name === 'TimeoutError' ? `${file.name} (load timed out)` : file.name);
        if (!reconnecting) previousReadFailures++;
      }
      if (!entry || reconnecting) continue;
      for (let number = 1; number <= entry.input.pages; number++) {
        const row = await readTimedSheet(entry, { input: entry.input, number }, candidates, null, batch, isolated);
        isolated ||= row.extractionTimedOut === true;
        if (row.error) failures.push(`${file.name} page ${number} (${row.extractionTimedOut ? 'extraction timed out' : 'unreadable'})`);
        previousRows.push(row);
      }
    }
    previousPack = indexPreviousPack(previousRows, previousReadFailures);
    message(`${previousPack.matches.size} previous drawing numbers matched to their PDFs.` +
      (failures.length ? ` Could not use ${failures.join(', ')}.` : ''));
  } finally {
    batch.reset();
    busy = false;
    refresh();
  }
});

function comparisonButton(row) {
  const previous = previousPack?.matches.get(canonical(valueOf(row, 'number')));
  if (!previous) return null;
  const connected = previousDocuments.has(previous.input.key) && documents.has(row.input.key);
  const control = button(connected ? 'Compare title blocks' : 'Reconnect PDFs to compare title blocks',
    () => void openComparison(previous, row));
  control.disabled = !connected || busy;
  return control;
}

function closeComparison() {
  comparisonRevision++;
  if (ui['pdf-comparison'].open) ui['pdf-comparison'].close();
  ui['comparison-pair'].replaceChildren();
}
ui['close-comparison'].addEventListener('click', closeComparison);
ui['pdf-comparison'].addEventListener('cancel', event => { event.preventDefault(); closeComparison(); });

async function openComparison(previous, row) {
  closeComparison();
  const revision = comparisonRevision;
  ui['comparison-title'].textContent = `Compare title blocks · ${valueOf(row, 'number')}`;
  ui['pdf-comparison'].showModal();
  const sides = [
    { label: 'Previous issue', row: previous, entry: previousDocuments.get(previous.input.key) },
    { label: 'Current issue', row, entry: documents.get(row.input.key) },
  ];
  await Promise.all(sides.map(async side => {
    const panel = cell('section');
    const note = cell('p', 'Rendering title block…', 'hint');
    panel.append(cell('h2', side.label), cell('p', `${side.row.input.name} · Page ${side.row.number}`, 'hint'), note);
    const box = titleBlockBounds(side.row.template?.boxes);
    ui['comparison-pair'].append(panel);
    if (!side.entry || !box) { note.textContent = 'No title-block capture is available for this sheet.'; return; }
    const canvas = document.createElement('canvas');
    let lease;
    try {
      lease = await acquirePdf(side.entry);
      const page = await lease.pdf.getPage(side.row.number);
      await renderRegionPreview(page, canvas, box).promise;
      if (revision === comparisonRevision) note.replaceWith(canvas);
    } catch {
      if (revision === comparisonRevision) note.textContent = 'The title block could not be rendered.';
    } finally {
      lease?.release();
      if (!canvas.isConnected) canvas.width = canvas.height = 0;
    }
  }));
}
function swatch(colour) {
  const mark = cell('span', '', 'capture-swatch');
  mark.style.setProperty('--capture-colour', colour ?? titleBlockField.colour);
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}

function activateCapture(id) {
  activeField = id;
  panMode = false;
  drawSetup();
  drawRegions();
}

function fieldPurpose(field) {
  return mappedFieldPurpose(field,rules);
}
function captureControls(field) {
  const row = cell('div', '', 'field');
  const { id, label, colour } = field;
  const select = button(template.boxes[id] ? `${label} ✓` : label, () => activateCapture(id),
    { 'aria-pressed': String(id === activeField), class: 'capture-select selection-action',
      ...(id === sheetSizeField.id ? { id: 'map-sheet-size' } : {}) });
  const title=cell('span',select.textContent,'capture-label');
  const purpose=fieldPurpose(field);
  const tags=cell('span','','capture-tags');
  tags.append(cell('small',purpose,'capture-purpose'+(purpose==='QA check'?' qa':'')),
    cell('small',readModes[field.readMode ?? 'auto'],'capture-mode'));
  const stack=cell('span','','capture-stack');stack.append(title,tags);
  select.replaceChildren(swatch(colour),stack);
  const edit = button('Edit', () => openCaptureEditor(field), { 'aria-label': `Edit ${label}` });
  const clear = button('×', () => clearCapture(id), { 'aria-label': `Clear ${label} capture box`, class: 'destructive-action' });
  select.disabled = edit.disabled = busy;
  clear.disabled = busy || !template.boxes[id];
  row.append(select, edit, clear);
  return row;
}

function clearCapture(id) {
  delete template.boxes[id];
  delete template.presenceReferences[id];
  drawing = undefined;
  drawSetup();
  drawRegions();
  scheduleCheckpoint();
}

ui['set-title-block'].addEventListener('click', () => {
  activateCapture(titleBlockField.id);
  message('Drag around the full title block on the drawing.');
});
ui['clear-title-block'].addEventListener('click', () => clearCapture(titleBlockField.id));

function openCaptureEditor(field) {
  editCapture = field;
  const available = captureFields.filter(candidate => !template.fields.some(item => item.id === candidate.id));
  const declared=(standardsPin?.fields??[]).filter(label=>!template.fields.some(item=>canonical(item.label)===canonical(label)));
  const kind = ui['capture-kind'];
  kind.replaceChildren(new Option('Custom text field', 'custom'),
    ...available.map(item => new Option(item.label, item.id)),
    ...declared.map(label=>new Option(label+' · standards field','custom:'+label)));
  ui['capture-kind-label'].hidden = !!field || !(available.length||declared.length);
  const fixed = field?.id === sheetSizeField.id;
  ui['capture-editor-title'].textContent = fixed ? 'Edit printed sheet size' : `${field ? 'Edit' : 'Add'} field`;
  ui['capture-name-label'].hidden = ui['capture-colour-label'].hidden = fixed;
  ui['capture-name'].value = field?.label ?? '';
  ui['capture-colour'].replaceChildren(...colours.map(([name, colour]) => new Option(name, colour)));
  ui['capture-colour'].value = field?.colour ?? fieldColour(template.fields.length);
  ui['capture-format'].value = field?.format ?? 'text';
  ui['capture-read-mode'].value = field?.readMode ?? 'auto';
  ui['remove-capture-field'].hidden = !field || fixed;
  ui['capture-editor-error'].hidden = true;
  ui['configure-field-check'].hidden=!field || !profileName;
  ui['capture-purpose-note'].textContent=field?fieldPurpose(field)+' · set by applied rules. Reading mode is separate.':'Metadata until used by a Step 2 check.';
  updateCaptureEditor();
  ui['capture-editor'].showModal();
  ui[fixed ? 'capture-read-mode' : 'capture-name'].focus();
}

function updateCaptureEditor() {
  const custom = editCapture ? isCustomField(editCapture.id) : ui['capture-kind'].value.startsWith('custom');
  ui['capture-format-label'].hidden = !custom;
}

ui['capture-kind'].addEventListener('change', () => {
  const preset = captureFields.find(field => field.id === ui['capture-kind'].value);
  if (preset) {
    ui['capture-name'].value = preset.label;
    ui['capture-colour'].value = preset.colour;
  } else if(ui['capture-kind'].value.startsWith('custom:')) {
    ui['capture-name'].value=ui['capture-kind'].value.slice(7);
  }
  updateCaptureEditor();
});
ui['add-capture-field'].addEventListener('click', () => openCaptureEditor(null));
ui['cancel-capture-edit'].addEventListener('click', () => ui['capture-editor'].close());
ui['configure-field-check'].addEventListener('click',()=>{
  if(!editCapture || busy || sharedActive())return;
  if(!window.confirm('Open Drawing checks using this saved field? Unsaved field edits will be discarded.'))return;
  const key=ruleFieldKey(editCapture);
  ui['capture-editor'].close();
  setStep('verification');
  drawingCheckBuilder.openForField(key);
});

ui['capture-editor-form'].addEventListener('submit', event => {
  event.preventDefault();
  const field = editCapture;
  if (field?.id === sheetSizeField.id) {
    template.sheetSizeReadMode = ui['capture-read-mode'].value;
    ui['capture-editor'].close();
    ui['setup-test'].hidden = true;
    drawSetup();
    scheduleCheckpoint();
    return;
  }
  const entries = template.fields;
  const label = ui['capture-name'].value.trim();
  const error = ui['capture-editor-error'];
  if (!label || entries.some(item => item !== field && canonical(item.label) === canonical(label)) ||
      (!field && entries.length >= 64)) {
    error.hidden = false;
    error.textContent = 'Use a unique, non-empty name. A layout supports up to 64 fields or key plan types per list.';
    return;
  }
  const preset = captureFields.find(item => item.id === ui['capture-kind'].value);
  const id = field?.id ?? preset?.id ?? `field-${crypto.randomUUID()}`;
  const updated = { ...field, id, label, colour: ui['capture-colour'].value };
  updated.readMode = ui['capture-read-mode'].value;
  if (isCustomField(id)) {
    updated.format = ui['capture-format'].value;

  }
  if (field) entries[entries.indexOf(field)] = updated;
  else entries.push(updated);
  ui['capture-editor'].close();
  activateCapture(id);
  if (!template.boxes[id]) message(`Drag a box around ${label} on the drawing.`);
  scheduleCheckpoint();
});

ui['remove-capture-field'].addEventListener('click', () => {
  const field = editCapture;
  const entries = template.fields;
  entries.splice(entries.indexOf(field), 1);
  ui['capture-editor'].close();
  if (activeField === field.id) activeField = template.fields[0]?.id ?? titleBlockField.id;
  clearCapture(field.id);
  message(`Removed ${field.label} from the open layout. Save the layout to keep the change.`);
});

async function capturePresenceExample(id, label) {
  const page = previewPage;
  const box = template.boxes[id];
  if (busy || grabbingReference || !page || !box) return;
  const layout = template;
  grabbingReference = true;
  updateControls();
  const canvas = document.createElement('canvas');
  try {
    await renderRegionPreview(page, canvas, box, 440).promise;
    if (template !== layout || layout.boxes[id] !== box || page !== previewPage) return;
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let ink = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] > 128 && pixels[index] + pixels[index + 1] + pixels[index + 2] < 450) ink++;
    }
    if (ink < 30) throw new Error('The mapped area looks blank. Choose a sheet showing the symbol.');
    const reference = canvas.toDataURL('image/png');
    if (reference.length > 450_000) throw new Error('Draw a tighter crop around the symbol.');
    layout.presenceReferences[id] = reference;
    message(`${label} example captured. Save the layout or profile to keep it.`);
    scheduleCheckpoint();
  } catch (error) {
    message(error.message);
  } finally {
    canvas.width = canvas.height = 0;
    grabbingReference = false;
    drawSetup();
  }
}

function captureDefinitions(layout) {
  return [titleBlockField, sheetSizeField, ...presenceFields, ...(layout?.fields ?? []),
    ...(layout?.criteria ?? []).map((criterion, index) => ({
      id: `match-${index}`, label: criterion.text || 'Matching phrase', colour: '#627419',
    }))];
}

function drawMatchingCriteria() {
  const list = ui['match-fields'];
  list.replaceChildren(...template.criteria.map((criterion, index) => {
    const panel = document.createElement('fieldset');
    panel.append(cell('legend', `Phrase ${index + 1}`));
    const phrase = document.createElement('input');
    phrase.type = 'text';
    phrase.maxLength = 100;
    phrase.placeholder = 'e.g. HDR';
    phrase.setAttribute('aria-label', `Matching phrase ${index + 1}`);
    phrase.value = criterion.text;
    phrase.addEventListener('input', () => { criterion.text = phrase.value; drawRegions(); scheduleCheckpoint(); });
    const scope = document.createElement('select');
    scope.setAttribute('aria-label', `Search area for phrase ${index + 1}`);
    scope.replaceChildren(new Option('Whole page', 'page'), new Option('Title block area', 'titleBlock'),
      new Option('Drawn area', 'area'));
    scope.value = criterion.scope === 'legacy' ? 'page' : criterion.scope;
    const purpose = cell('p', criterion.purpose === 'verify' ? 'Legacy verification only · not run' : 'Used only to identify this template', 'hint');
    const required = document.createElement('input');
    required.type = 'checkbox';
    required.checked = criterion.required;
    required.disabled = criterion.purpose === 'verify';
    required.addEventListener('change', () => { criterion.required = required.checked; scheduleCheckpoint(); });
    const requiredLabel = document.createElement('label');
    requiredLabel.append(required, ' Required to identify this template');
    const id = `match-${index}`;
    const map = button(template.boxes[id] ? 'Redraw search area' : 'Draw search area', () => activateCapture(id));
    map.hidden = criterion.scope !== 'area';
    scope.addEventListener('change', () => {
      criterion.scope = scope.value;
      map.hidden = criterion.scope !== 'area';
      if (map.hidden && activeField === id) activeField = titleBlockField.id;
      if (map.hidden) delete template.boxes[id];
      drawRegions();
      scheduleCheckpoint();
    });
    const remove = button('Remove phrase', () => {
      template.criteria.splice(index, 1);
      const { boxes } = template;
      delete boxes[id];
      for (let position = index; position < template.criteria.length; position++) {
        const from = `match-${position + 1}`;
        if (boxes[from]) boxes[`match-${position}`] = boxes[from];
        delete boxes[from];
      }
      if (activeField?.startsWith('match-')) activeField = titleBlockField.id;
      drawMatchingCriteria();
      drawRegions();
      scheduleCheckpoint();
    });
    const actions = cell('div', '', 'actions');
    actions.append(map, remove);
    panel.append(phrase, purpose, scope, requiredLabel, actions);
    return panel;
  }));
}
ui['add-match'].addEventListener('click', () => {
  if (template.criteria.length >= 40) return;
  template.criteria.push({ text: '', scope: 'page', required: true, purpose: 'verify' });
  drawMatchingCriteria();
  ui['match-fields'].lastElementChild?.querySelector('input').focus();
});

async function loadStandards() {
  const saved=await readStandardsProfiles();
  standardsLibrary=Array.isArray(saved)?saved.map(parseStandardsProfile):[];
  drawStandardsStatus();
}
function drawStandardsStatus() {
  const usage=standardsUsage(profileName,rules,standardsPin,standardsLibrary);
  ui['standards-active-card'].dataset.tone=usage.tone;
  ui['standards-status'].textContent=usage.title;
  ui['standards-detail'].textContent=usage.detail;
  ui['standards-newer'].textContent=usage.newer;
  ui['standards-newer'].hidden=!usage.newer;
  ui['manage-standards'].disabled=busy || sharedActive();
  ui['launch-standards'].disabled=busy;
}
async function manageStandards() {
  if(busy || sharedActive()) return;
  try { await loadStandards(); }
  catch(error){message('Could not open standards profiles. '+error.message);return;}
  openStandardsManager({ui,entries:standardsLibrary,current:standardsPin,projectName:profileName,projectRules:rules,
    async save(profile){
      validateExportHeadings(profile.rules);
      standardsLibrary=await updateStandardsProfiles(entries=>addStandardsVersion(entries,profile));
      drawStandardsStatus();return standardsLibrary;
    },
    projectSource: profileName?()=>({name:profileName,rules:readRuleForm(),fields:[...checkableFields()].filter(([id])=>id.startsWith('custom:')).map(([,label])=>label)}):null,
    apply:profileName?async profile=>{
      if(busy||sharedActive()||inputs.length||results.length)throw new Error('Start with an empty drawing set before changing standards. Save the review backup if needed.');
      if(!profile) return false;
      if(!window.confirm('Apply '+profile.name+' v'+profile.revision+' to '+profileName+'? This replaces the drawing checks and export defaults. Layout mappings, packages, register and team stay unchanged.'))return false;
      const next=adoptStandards(rules,profile);
      validateExportHeadings(next);
      standardsPin=parseStandardsProfile(profile);rules=next;
      drawRuleForm();drawSetup();storeSettings();scheduleCheckpoint();refresh();
      message('Standards applied. Check the mappings in Project preflight, then save or publish the project.');
      return true;
    }:null});
}
ui['launch-standards'].onclick=ui['manage-standards'].onclick=()=>void manageStandards();
ui['launch-team'].onclick=()=>{if(!busy&&!sharedActive())void openTeamDirectory();};

const isActiveProfileArchived = () => profiles.some(item => item.name === profileName && item.archived);
function drawRecentProjects(){
  const recent=recentWorkspaces(profiles,recentSharedWorkspaces);
  ui['launch-recent-empty'].hidden=recent.length>0;
  ui['launch-recent'].hidden=!recent.length;
  const captions={solo:'Solo project',project:'Shared project · setup',review:'Shared review · resume drawing set'};
  const icons={
    solo:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2',
    project:'M3 19v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M9 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm9 2a3 3 0 1 0 0-6m0 7a4 4 0 0 1 4 4v2',
    review:'M7 5H5v16h14V5h-2m-8 0V3h6v2h2v3H7V5m1 8 3 3 5-5',
  };
  ui['launch-recent'].replaceChildren(...recent.map(record=>{
    const item=el('li','','launch-recent-row');item.dataset.kind=record.kind;
    const identity=el('div','','launch-recent-identity'), icon=el('span','','launch-recent-icon');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[record.kind]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.7');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);icon.append(svg);
    const details=el('div','','launch-recent-details');
    details.append(el('span',record.name,'launch-recent-name'),el('span',captions[record.kind],'launch-recent-kind'));
    if(record.kind==='review'&&record.reference)details.append(el('small',record.reference,'hint'));
    if(record.kind==='project'&&record.projectPin?.version)details.append(el('small','Last opened setup v'+record.projectPin.version,'hint'));
    identity.append(icon,details);
    const controls=el('div','','actions launch-recent-buttons');
    const open=action(record.kind==='review'?'Resume':'Open',()=>{
      if(record.kind==='review')void sharedReview.open(record);
      else if(record.kind==='project')void openRecentProject({name:record.name,projectPin:record.projectPin,projectRoot:record.folder});
      else void openRecentProject(record.profile);
    });
    open.setAttribute('aria-label',(record.kind==='review'?'Resume shared review ':'Open ')+record.name);
    open.disabled=busy;
    controls.append(open);
    if(record.kind!=='solo'&&record.folder){
      const locate=action('Locate',()=>{
        if(record.kind==='review')void sharedReview.open(record,true);
        else void openRecentProject({name:record.name,projectPin:record.projectPin},true);
      });locate.setAttribute('aria-label','Locate '+record.kind+' '+record.name);locate.disabled=busy;controls.append(locate);
    }
    item.append(identity,controls);return item;
  }));
}
async function rememberSharedWorkspace(record){
  const value={...record,openedAt:Date.now()};
  recentSharedWorkspaces=rememberWorkspace(recentSharedWorkspaces,value);drawRecentProjects();
  try {recentSharedWorkspaces=await updateRecentSharedWorkspaces(previous=>rememberWorkspace(previous,value));}
  catch{
    // Some managed browsers cannot persist handles. Keep the identity and
    // let the reviewer choose the correct folder again rather than losing it.
    const portable={...value,folder:undefined};
    try {recentSharedWorkspaces=await updateRecentSharedWorkspaces(previous=>rememberWorkspace(previous,portable));}
    catch{/* In-memory recent remains usable until the app closes. */}
  }
  drawRecentProjects();
  updateProjectControls();
}
function drawProfiles() {
  drawStandardsStatus();
  const selector = ui['saved-profiles'];
  drawRecentProjects();
  updateProjectControls();
  selector.replaceChildren(new Option('Choose a saved project', ''),
    ...profiles.filter(profile => !profile.archived).map(profile => new Option(profile.name, profile.name)), new Option('Create project…', newProfileOption));
  ui['profile-file'].textContent = profileHandle ? `Project file · ${profileHandle.name}` :
    profileName ? `Active project · ${profileName}${isActiveProfileArchived() ? ' (archived)' : ''}` : 'Choose an existing project or create a new one.';
  ui['save-profile'].disabled = busy || !profileName || Boolean(projectPin) || isActiveProfileArchived();
  selector.value = profiles.find(profile => profile.name === profileName && !profile.archived)?.name ?? '';
}

async function rememberProfile(profile, handle = profileHandle, previousName = profile.name) {
  if(profile.projectPin)await rememberSharedWorkspace({kind:'project',id:profile.projectPin.projectId,name:profile.name,projectPin:profile.projectPin,folder:profile.projectRoot});
  const saved = profiles.filter(item => ![canonical(profile.name), canonical(previousName)].includes(canonical(item.name))).concat({ ...profile, handle,openedAt:Date.now() });
  profiles = saved;
  drawProfiles();
  await writeProfiles(saved);
  try { await adoptProfilePeople(profile.reviewRoster); }
  catch { /* The saved profile still carries the complete team if the directory is unavailable. */ }
}

let setupDrawingNotice = '';
async function applyProfile(profile, confirmed = false, connection, {restoreDraft=true,preserveSubmission=false}={}) {
  if (sharedActive()) { message('Leave shared review before replacing the project.'); return false; }
  const profileRules = parseRules(profile.rules,profile.templates);
  if (confirmed) try { verifySinglePageInputs(profileRules); }
  catch (error) { message(error.message); drawProfiles(); return false; }
  if (!confirmed && (inputs.length||results.length) && !window.confirm('Open this project and clear the current drawing set? Save a review backup first if needed.')) {
    drawProfiles();
    return false;
  }
  if (!confirmed && (inputs.length||results.length)) await clearDrawingSet();
  if(!preserveSubmission){submissionDetails=null;if(!inputs.length)reviewOriginId=crypto.randomUUID();}
  localReviewer.reset();
  if (!connection) resetProjectConnection();
  else {
    ({project,publication}=connection);
    observedPublication=publication;
    projectPin=toPin(publication);
    }
  profile = await restoreSavedLayoutDraft(profile,projectPin,{restore:restoreDraft});
  enterWorkspace();
  results = [];
  packageRunNeeded = false;
  reviewControls.resetSession();
  selectedRow = undefined;
  currentCheck = undefined;
  quick = false;
  bulkSelection.clear();
  templates = structuredClone(profile.templates);
  rules = parseRules(profile.rules,profile.templates);
  clearPreviousPack();
  previousSubmissionCompare.reset();
  baseline = null;
  comparisonViewed = referenceOutdated = false;
  comparisonMapping = null;
  referenceStats = null;
  excludedReferenceNumbers = [];
  comparisonReviewIndex = -1;
  comparisonSource = '';
  referenceRead = undefined;
  const linked=parseProjectReferenceLink(profile.referenceLink);
  referenceInput=linked?{web:linked.address,format:linked.format}:undefined;
  ui['register-address'].value=linked?.address??'';
  ui['register-link-format'].value=linked?.format??'';
  closeReferenceEditor();
  drawReferenceStatus();
  setProfileName(profile.name);
  standardsPin=profile.standardsProfile ? parseStandardsProfile(profile.standardsProfile) : null;
  setReviewRoster(profile.reviewRoster);
  profileHandle = profile.handle;
  const wasBusy = busy;
  busy = true;
  updateControls();
  try {
    layoutSetups=layoutSetupMap(profile.setupDrawings,templates);
    legacySetupDrawing=profile.legacySetupDrawing;
    if(profile.setupDrawing && !profile.draftLayout && templates.length===1 && !layoutSetups.has(templates[0].name))
      layoutSetups.set(templates[0].name,{drawing:profile.setupDrawing});
    if(profile.setupDrawing && !profile.draftLayout && templates.length>1)
      legacySetupDrawing=profile.setupDrawing; // Never guess which older layout owned the single example.
    loadTemplate(profile.draftLayout ?? templates.find(item=>item.name===profile.selectedLayout) ?? templates[0] ?? newProjectTemplate());
    setupDrawingNotice=await restoreProfileDrawing(templateSource.startsWith('saved:')?layoutSetups.get(template.name)?.drawing:profile.setupDrawing);
    if(layoutDraftState==='local')setupDrawingNotice+=' Restored saved local layouts. '+(projectPin?'Publish the project to share them.':'Save project file to update the portable project.');
    if(legacySetupDrawing)setupDrawingNotice+=' Older project contains an unassigned setup PDF. Choose the correct layout’s example PDF.';
  } finally {
    busy = wasBusy;
    drawSetup();updateTemplateList();
  }
  drawRuleForm();
  drawProfiles();
  setProfileTab(profileTab);
  storeSettings();
  refresh();
  return true;
}

async function openNewProfile() {
  if (busy || sharedActive()) return;
  drawProfiles();
  try { await loadStandards(); } catch { standardsLibrary=[]; message('Standards library unavailable. You can still create a project-only file or open a saved project.'); }
  ui['new-project-standards'].replaceChildren(new Option('Build project-only rules',''),...latestStandards(standardsLibrary).map(p=>new Option(p.name+' · v'+p.revision,p.id)));
  ui['new-profile-name'].value = '';
  ui['new-profile-error'].hidden = true;
  ui['new-profile-dialog'].showModal();
  ui['new-profile-name'].focus();
}

ui['saved-profiles'].addEventListener('change', async () => {
  if (ui['saved-profiles'].value === newProfileOption) { openNewProfile(); return; }
  const saved = profiles.find(item => item.name === ui['saved-profiles'].value);
  if (saved?.projectPin) { await openRecentProject(saved); return; }
  if (saved && await applyProfile(saved)) message(`Project “${saved.name}” opened.${setupDrawingNotice}`);
});
ui['cancel-new-profile'].addEventListener('click', () => ui['new-profile-dialog'].close());
ui['new-profile-dialog'].addEventListener('cancel', event => { if (busy) event.preventDefault(); });
ui['new-profile-form'].addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const name = ui['new-profile-name'].value.trim();
  if (!name || name === newProfileOption || profiles.some(profile => canonical(profile.name) === canonical(name))) {
    ui['new-profile-error'].hidden = false;
    ui['new-profile-error'].textContent = 'Enter a unique project name.';
    return;
  }
  if ((inputs.length||results.length) && !window.confirm('Create this project and clear the current drawing set? Save a review backup first if needed.')) return;
  busy = true;
  ui['create-profile'].disabled = ui['cancel-new-profile'].disabled = true;
  updateControls();
  try {
    const pin=latestStandards(standardsLibrary).find(p=>p.id===ui['new-project-standards'].value)??null;
    const profile = { version: 1, type: projectType, name,
      rules: pin?adoptStandards(defaultRules,pin,{newProject:true}):parseRules(defaultRules), templates: [],
      standardsProfile:pin, reviewRoster:{members:[]} };
    const saved = await saveJson(profile, 'project');
    if (saved.cancelled) { message(saved.message); return; }
    await clearDrawingSet();
    await applyProfile({ ...profile, handle: saved.handle }, true);
    setStep('template');
    ui['new-profile-dialog'].close();
    try { await rememberProfile(profile, saved.handle); } catch { /* The named file is already available. */ }
    message(saved.message);
  } catch (error) {
    ui['new-profile-error'].hidden = false;
    ui['new-profile-error'].textContent = error.message;
  } finally {
    busy = false;
    ui['create-profile'].disabled = ui['cancel-new-profile'].disabled = false;
    drawProfiles();
    refresh();
  }
});
async function saveActiveProfile(name = profileName) {
  if (busy || isActiveProfileArchived()) return false;
  const previousName = profileName;
  try {
    if (!name) throw new Error('Enter a project name.');
    const layouts = availableTemplates();
    const mappingNote = applyReferenceDraft() ? '' : ` Check the reference mapping in Step 2. ${referenceDraftError}`;
    const projectRules = readRuleForm();
    ensureDrawingChecksApplied(projectRules);
    const draft = Object.keys(template.boxes).length ? layouts.find(item=>item.name===checkedDraft().name) : null;
    const profile = { version: 1, type: projectType, name, standardsProfile:standardsPin, referenceLink:safeReferenceLink(), rules: projectRules, templates: layouts, draftLayout: unmappedProfileLayout(), reviewRoster: reviewRoster(), setupDrawings:projectLayoutSetups(layouts), setupDrawing:unmappedProfileLayout()?serialiseProfileDrawing(setupDocument,setupPage):undefined, legacySetupDrawing };
    busy = true;
    updateControls();
    if (projectPin) throw new Error('Use Publish to project folder to save changes to the shared profile.');
    const saved = await saveJson(profile, 'project', profileHandle);
    if (saved.cancelled) { message(saved.message); return false; }
    setProfileName(name);
    profileHandle = saved.handle;
    templates = layouts;
    layoutSetups=layoutSetupMap(profile.setupDrawings,layouts);
    rules = projectRules;
    if (draft) loadTemplate(draft);
    else updateTemplateList();
    drawRuleForm();
    storeSettings();
    scheduleCheckpoint();
    try {
      await markLayoutsPublished(profile);
      await rememberProfile(profile, saved.handle, previousName);
      message(saved.message + mappingNote);
    } catch {
      message(`${saved.message} Import the JSON to reopen the profile if browser storage is unavailable.${mappingNote}`);
    }
    return true;
  } catch (error) { message(`Could not save the profile. ${error.message}`); return false; }
  finally {
    busy = false;
    refresh();
  }
}

ui['save-profile'].addEventListener('click', () => void saveActiveProfile());
ui['manage-project'].addEventListener('click', () => openManageProject());
function openManageProject() {
  if (busy || sharedActive()) return;
  const { dialog, body, footer, status, show } = createManagementDialog('Manage project',
    'Manage saved projects and a team list shared by those projects in this browser.', 'manage-project-dialog');
  let showArchived = false, task = false;
  let editorRow;
  const allowLeave = () => !task && (!editorRow || window.confirm('Discard the unsaved project name?'));
  const backToProjects = () => { if (!busy && !sharedActive()) openManageProject(); };
  const teamTab = action('Team', () => {
    if (!allowLeave() || !directoryLoaded) return;
    dialog.close();
    openTeamDirectory(backToProjects);
  });
  teamTab.disabled = !directoryLoaded;
  const tabs = group(action('Projects', () => {}),teamTab);
  tabs.firstElementChild.setAttribute('aria-pressed','true');
  const search = el('input'); search.type = 'search'; search.placeholder = 'Search projects…'; search.setAttribute('aria-label','Search projects');
  const archived = action('Show archived', () => { showArchived = !showArchived; draw(); });
  const toolbar = el('div', '', 'management-toolbar');
  toolbar.append(search, group(archived, action('Open project file', () => {
    if (!allowLeave()) return;
    dialog.close(); ui['import-profile'].click();
  }), action('+ Create project', () => { if (allowLeave()) { dialog.close(); openNewProfile(); } }, 'primary')));
  const editor = el('div', '', 'management-editor');
  const list = el('div', '', 'management-table');
  const count = el('span', '', 'hint');
  const done = action('Done', () => dialog.dispatchEvent(new Event('cancel', {cancelable:true})), 'primary');
  footer.append(count, done);
  body.append(tabs, toolbar, editor, list);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (allowLeave()) dialog.close();
  });
  async function update(next, after) {
    if (task) return;
    task = true; body.inert = true; done.disabled = true; status.textContent = 'Saving…';
    try {
      await writeProfiles(next);
      profiles = next;
      after?.();
      drawProfiles();
      status.textContent = '';
      draw();
    } catch (error) { status.textContent = `Could not update saved projects. ${error.message}`; }
    finally { task = false; body.inert = false; done.disabled = false; }
  }
  function edit(profile, duplicate) {
    if (!allowLeave()) return;
    editorRow = profile;
    const input = el('input'); input.maxLength = 80; input.value = duplicate ? `${profile.name.slice(0,73)} copy` : profile.name;
    const error = el('p','','review'); error.setAttribute('role','status');
    const apply = async () => {
      const name = input.value.trim();
      if (!name || name === newProfileOption || profiles.some(item => (duplicate || item !== profile) && canonical(item.name) === canonical(name))) {
        error.textContent = 'Enter a unique project name.'; input.focus(); return;
      }
      const updated = {...profile,name,handle:undefined,archived:false, ...(duplicate?{projectPin:undefined,projectRoot:undefined,setupExample:undefined}:{})};
      await update(duplicate ? [...profiles,updated] : profiles.map(item => item === profile ? updated : item), () => {
        if (!duplicate && profileName === profile.name) { setProfileName(name); storeSettings(); scheduleCheckpoint(); }
        editorRow = undefined; editor.replaceChildren();
      });
      if (!editorRow) search.focus();
    };
    input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); void apply(); } });
    editor.replaceChildren(field(duplicate ? 'Name for the project copy' : 'New project name', input), error,
      group(action('Cancel edit', () => { editorRow = undefined; editor.replaceChildren(); search.focus(); }),
        action(duplicate ? 'Create copy' : 'Save name', apply, 'primary')));
    input.focus(); input.select();
  }
  function draw() {
    const term = canonical(search.value);
    const matching = profiles.filter(profile => (showArchived ? profile.archived : !profile.archived) && canonical(profile.name).includes(term));
    archived.textContent = showArchived ? 'Show active projects' : 'Show archived';
    archived.setAttribute('aria-pressed',String(showArchived));
    count.textContent = `${matching.length} ${showArchived ? 'archived' : 'active'} projects`;
    const table = el('table'), head = el('thead'), tr = el('tr'), tbody = el('tbody');
    tr.append(...['Project','Status','Team','Actions'].map(text => el('th',text)));
    head.append(tr); table.append(head,tbody);
    for (const profile of matching) {
      const active = profile.name === profileName;
      const row = el('tr'), actions = el('td');
      const archive = action('Archive', () => {
        if (window.confirm(`Archive “${profile.name}”? The current review and any exported project files are not changed.`)) void update(profiles.map(item => item === profile ? {...item,archived:true} : item));
      });
      const restore = action('Restore', () => void update(profiles.map(item => item === profile ? {...item,archived:false} : item)));
      const remove = action('Delete from this browser', () => {
        if (!active && window.confirm(`Permanently remove “${profile.name}” from this browser? Exported JSON files and saved reviews are not deleted.`)) void update(profiles.filter(item => item !== profile));
      },'destructive-action');
      remove.disabled = active;
      actions.append(profile.archived ? group(restore,remove) : group(action('Rename', () => edit(profile,false)),
        action('Duplicate', () => edit(profile,true)),action('Edit team', () => {
          if (!allowLeave()) return;
          dialog.close();
          openTeamMembers(profile,backToProjects);
        }),archive));
      const team = active ? rosterDraft.members : normaliseProfileTeam(profile.reviewRoster);
      row.append(el('td',profile.name), el('td',active ? profile.archived ? 'Archived · open here' : 'In use' : profile.archived ? 'Archived' : 'Saved'),
        el('td',`${team.length} assigned`),actions);
      tbody.append(row);
    }
    list.replaceChildren(matching.length ? table : el('p', 'No matching projects.', 'register-note hint'));
  }
  search.addEventListener('input',draw);
  body.append(el('p','Archive to hide a project from the picker without changing an active review. This never deletes exported project files.','hint'));
  draw(); show(); search.focus();
}

function registerValue(row, id, value = valueOf(row, id)) {
  const td = cell('td');
  const mapped = row.template?.boxes?.[id] ?? (id === 'sheetSize' ? row.sheetSize?.box : null);
  if (!value && !mapped) return td;
  td.className = 'value-cell';
  const displayed = value || (row.pendingOcr?.includes(id) ? 'Waiting for OCR' : '—');
  const control = button(displayed, () => {
    if (canVerifyWaitingOcr(row,id)) { openManualOcrVerification(row,id); return; }
    currentCheck = undefined;
    quick = false;
    pickRow(row, id);
    drawCheckReview();
  }, { class: 'value-link',
    'data-help': id === 'filename' ? 'Open this sheet and show the original filename.' : 'Open this sheet and zoom to the mapped evidence when available.' });
  control.disabled = reviewBusy();
  control.title = String(displayed === '—' ? 'Mapped field' : displayed);
  decorateFieldStatus(control,row,id);
  td.append(control);
  return td;
}

function fieldReading(row, id) {
  if (id === 'sheetSize') {
    const reading = row.sheetSize?.printed;
    return reading?.source === 'OCR' ? { ...reading, source: `OCR · ${reading.confidence}%` } : reading;
  }
  if (id === 'history') return row.history;
  const reading = row.values[id];
  return reading?.override !== undefined ? { ...reading,value: reading.override, source: currentManualOcrVerification(row,id) ? 'Manually verified' : 'Manual edit' } : reading;
}

const verificationFieldLabel=(row,id)=>id==='history'?'Revision history':id==='sheetSize'?'Printed sheet size':reviewFields(row.template).find(field=>field.id===id)?.label??id;
function canVerifyWaitingOcr(row,id,allowAlreadyRead=false) {
  const conflict=uncertainReading(row,id);
  return !isGraphicalField(id) && !row.error && !reviewBusy() && reviewAvailable(row) &&
    sharedWriteAllowed(row) && !!row.template?.boxes?.[id] && documents.has(row.input.key) &&
    (allowAlreadyRead||conflict||(!sharedActive()&&row.pendingOcr?.includes(id)));
}
function waitingOcrAction(row,id,allowAlreadyRead=false) {
  if (!canVerifyWaitingOcr(row,id,allowAlreadyRead)) return null;
  return button('Verify manually',()=>openManualOcrVerification(row,id,allowAlreadyRead),{
    class:'selection-action manual-ocr-action','aria-label':`Verify manually: ${verificationFieldLabel(row,id)}`});
}
function openManualOcrVerification(row,id,allowAlreadyRead=false) {
  if (!canVerifyWaitingOcr(row,id,allowAlreadyRead)) return;
  const box=row.template.boxes[id], label=verificationFieldLabel(row,id), entry=documents.get(row.input.key);
  const {dialog,body,footer,status,show}=createManagementDialog('Verify manually: '+label,
    'Read the highlighted PDF area and enter what is printed. This verifies this field only; project checks still run.','manual-ocr-dialog');
  const value=el('input'); value.maxLength=4000; value.value=id==='history'?row.history?.revision??'':id==='sheetSize'?row.sheetSize?.printed?.code??'':valueOf(row,id);
  const chosen=selectedReviewer();
  const reviewer=rosterDraft.members.length?el('select'):el('input');
  if(rosterDraft.members.length)reviewer.append(new Option('Choose your name',''),...rosterDraft.members.map(member=>new Option(member.name,member.id)));
  else {reviewer.maxLength=80;reviewer.value=chosen;}
  if(rosterDraft.members.length)reviewer.value=localReviewer.selected(rosterDraft);
  reviewer.disabled=Boolean(chosen);
  const blank=el('input');blank.type='checkbox';
  const blankLabel=el('label','', 'hint');
  blankLabel.append(blank,' Confirm the field is blank on the drawing');
  const canvas=el('canvas','','manual-ocr-crop');canvas.hidden=true;
  canvas.setAttribute('aria-label',label+' PDF crop');
  const source=el('p',row.input.name+' · Page '+row.number,'hint');
  const previous=el('input');previous.maxLength=120;
  previous.value=row.history?.previousRevision??'';
  const inQuick=step==='review'&&reviewControls.mode==='quick';
  const queueWasIssue=quick;
  let saving=false;
  async function commit(advance) {
    if(saving)return;
    if (!cropReady || !results.includes(row) || !sharedWriteAllowed(row) || !documents.has(row.input.key) || row.template?.boxes?.[id]!==box) {
      status.textContent='The drawing or mapping changed. Close this dialog and reopen the current field.';
      return;
    }
    saving=true;save.disabled=true;if(stay)stay.disabled=true;
    let succeeded=false;
    try {
      if(sharedActive()){
        if(!canVerifyWaitingOcr(row,id,allowAlreadyRead))throw new Error('The reading was already changed. Reopen the current field.');
        const checked=blank.checked?'':value.value.trim();
        if(!checked&&!blank.checked)throw new Error('Enter the value or explicitly confirm the field is blank.');
        if(id==='sheetSize'&&!/^A[0-6]$/i.test(checked))throw new Error('Enter the printed size (A0–A6).');
        const ok=await sharedReview.write({kind:'correction',sheetKey:sharedSheetKey(row),issueKey:`field:${id}`,
          correction:{field:id,value:checked,verify:true,...(id==='history'?{previousRevision:previous.value}:{})}});
        if(!ok){status.textContent=sharedReview.lastError||'Could not save verification. Try again.';return;}
        succeeded=true;refresh();message(label+' manually verified in the shared review. Drawing checks recalculated.');
      }else{
        if(!selectedReviewer()){
          if(rosterDraft.members.length)localReviewer.select(reviewer.value,rosterDraft);
          else localReviewer.declare(reviewer.value,rosterDraft);
        }
        const actor=selectedReviewer();
        if(!actor)throw new Error('Choose your reviewer name.');
        const record=verifyWaitingOcrField(row,id,{value:blank.checked?'':value.value,blank:blank.checked,
          actor,at:new Date().toISOString(),previousRevision:previous.value},{allowAlreadyRead:true});
        paintReviewerIdentity();
        if (!rowAwaitingOcr(row)) progressRun?.manualOcrComplete?.(row);
        succeeded=true;refresh();
        message(`${label} manually verified by ${record.actor}. Drawing checks recalculated.`);
      }
    } catch(error) { status.textContent=error.message; }
    finally {
      saving=false;save.disabled=!cropReady;if(stay)stay.disabled=!cropReady;
      if(succeeded){
        if(advance&&inQuick)dialog.addEventListener('close',()=>continueAfterQuickVerification(row,id,queueWasIssue),{once:true});
        dialog.close();
      }
    }
  }
  const save=action(inQuick?'Verify & next':'Verify value',()=>void commit(inQuick),'primary');
  const stay=inQuick?action('Verify & stay',()=>void commit(false)):null;
  let cropReady=false,render;
  save.disabled=true;if(stay)stay.disabled=true;
  value.addEventListener('keydown',event=>{if(event.key==='Enter'&&cropReady&&!saving){event.preventDefault();save.click();}});
  blank.addEventListener('change',()=>{value.disabled=blank.checked;});
  body.append(source);
  const conflict=readingConflictText(mappedReading(row,id));
  if(conflict)body.append(el('p','Competing readings: '+conflict,'hint'));
  body.append(canvas,field(id==='history'?'Latest printed revision':'Value read from PDF',value));
  if(id!=='sheetSize')body.append(blankLabel);
  if (id==='history') body.append(field('Previous printed revision (optional)',previous));
  if(chosen)body.append(el('p','Verified by: '+chosen,'hint'));
  else if(!sharedActive())body.append(field('Verified by (your name)',reviewer));
  footer.append(action('Cancel',()=>{if(!saving)dialog.close();}),...(stay?[stay]:[]),save);
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!saving)dialog.close();});
  dialog.addEventListener('close',()=>render?.cancel(),{once:true});
  show();
  status.textContent='Opening the mapped PDF area…';
  void (async()=>{
    let lease;
    try {
      lease=await acquirePdf(entry);
      const page=await lease.pdf.getPage(row.number);
      if(!dialog.open) return;
      render=renderRegionPreview(page,canvas,box,1200);
      await render.promise;
      if(!dialog.open) return;
      cropReady=true;canvas.hidden=false;save.disabled=false;if(stay)stay.disabled=false;status.textContent='';
      value.focus();
    } catch {
      if(dialog.open) status.textContent='Could not show the mapped PDF area. Reconnect the original PDF and try again.';
    } finally { lease?.release(); }
  })();
}

function appendFieldEvidence(parent, row, id) {
  const reading = fieldReading(row, id);
  const verification=currentManualOcrVerification(row,id);
  const sourceLabel=verification ? `Manually verified by ${verification.actor} · ${new Date(verification.at).toLocaleString('en-GB')}` : describeReadSource(reading);
  const manual=waitingOcrAction(row,id);
  if (manual) parent.append(manual);
  if (!sourceLabel) return;
  const evidence = cell('p', sourceLabel, 'field-evidence hint');
  if (ocrConfidence(reading) != null) evidence.title = 'OCR engine confidence. Agreement is reported separately when several passes were needed.';
  parent.append(evidence);
}

const decisionLabels = { return: 'Returned for review', approve: 'Approved', reject: 'Rejected', ignore: 'Ignored' };
const queueKey = (row, issue) => JSON.stringify([row.input.key, row.number, issueKey(row, issue)]);
const quickDrawingKey = row => JSON.stringify([row.input.key, row.number]);
function resetQuickCheck() { currentCheck = undefined; quick = false; }
function pauseQuickCheck(){
  pausedQuickCheck=currentCheck?{rowKey:sharedSheetKey(currentCheck.row),key:currentCheck.key}:undefined;
  resetQuickCheck();
}
function resumeQuickCheck(byIssue){
  if(byIssue){
    const entry=queueEntries().get(quickKeys[quickIndex]);
    const decision=entry&&decisionFor(entry.row,entry.issue)?.outcome;
    if(entry&&!['reject','approve','ignore'].includes(decision))openCheck(entry.row,entry.issue,true);
    else if(quickIndex<quickKeys.length)moveReviewQueue(1);
    else resetQuickCheck();
  }else if(pausedQuickCheck&&selectedRow&&sharedSheetKey(selectedRow)===pausedQuickCheck.rowKey){
    const issue=selectedRow.issues.find(item=>issueKey(selectedRow,item)===pausedQuickCheck.key);
    if(issue&&!['reject','approve','ignore'].includes(decisionFor(selectedRow,issue)?.outcome))openCheck(selectedRow,issue);
  }
  pausedQuickCheck=undefined;
}
function quickDrawingEntries(rows = filteredDrawings()) {
  const severity = reviewControls.drawingFilterState().kinds.filter(kind=>kind==='warning' || kind==='blocking');
  return rows.map(original => {
    const key = quickDrawingKey(original);
    const getRow = () => {
      const row = results.includes(original) ? original : results.find(item => quickDrawingKey(item) === key);
      return row && sharedViewScope(row) ? row : null;
    };
    return { key, selected: bulkSelection.has(original), available: documents.has(original.input.key) && !original.error,
      getRow, checks:defer=>quickDrawingChecks(getRow(),severity,defer), render: defer => quickDrawingCard(getRow(), severity, defer) };
  });
}
function openQuickDrawing(item) {
  const row = item.getRow();
  if (!row || row.error || !documents.has(row.input.key)) return false;
  resetQuickCheck();
  pickRow(row);
  const first=item.checks(ui['review-defer-warnings'].checked)[0];
  if(first)openCheck(row,first);
  else drawCheckReview();
  return true;
}
function quickDrawingChecks(row,severity,deferWarnings){
  return row?openIssues(row).filter(issue=>{
    const kind=issue.blocking===false?'warning':'blocking';
    return (!severity.length||severity.includes(kind))&&isQuickReviewCandidate({row,issue,severity:kind,state:decisionFor(row,issue)?.outcome??'open'},deferWarnings);
  }):[];
}
function continueAfterQuickVerification(row,id,wasIssueQueue){
  if(step!=='review'||reviewControls.mode!=='quick'||!results.includes(row)||!sharedViewScope(row))return;
  // A verified reading can reveal a genuine QA failure. Keep it on screen;
  // never automatically approve a rule exception or mark a whole sheet reviewed.
  const remaining=openIssues(row).find(issue=>issue.field===id);
  if(remaining){openCheck(row,remaining,wasIssueQueue);return;}
  if(wasIssueQueue){moveReviewQueue(1);return;}
  const next=reviewControls.currentQuickDrawing()?.checks(ui['review-defer-warnings'].checked)[0];
  if(next){openCheck(row,next);return;}
  reviewControls.nextQuickDrawing();
}
function quickDrawingCard(row, severity, deferWarnings) {
  if (!row) return null;
  const card = cell('div', '', 'quick-drawing-card');
  const issues = openIssues(row);
  const connected = documents.has(row.input.key) && !row.error;
  card.append(cell('strong', valueOf(row, 'number') || row.input.name),
    cell('p', `${row.input.name} · Page ${row.number} · ${issues.length} open checks`, 'hint'));
  if(!row.template && row.templateWarning){
    card.append(cell('p','Assign the title block layout before reviewing extracted fields. The dependent checks remain unresolved.','check-mapping-note'));
    if(connected&&!sharedActive())card.append(button('Assign layout in sheet review',()=>setStep('sheet'),{class:'primary'}));
  }
  const checks = quickDrawingChecks(row,severity,deferWarnings);
  if (checks.length) {
    const list = cell('ul', '', 'inspection-checks');
    for (const issue of checks) {
      const li = cell('li');
      const control = button(issue.text, () => openCheck(row, issue), { class: 'value-link' });
      control.disabled = reviewBusy() || !connected;
      li.append(control);
      list.append(li);
    }
    card.append(list);
  } else card.append(cell('p', rowAwaitingOcr(row) ? 'Available text checks ran. '+pendingReadingLabel(row)+'.' : issues.length ? 'No open checks match this pass. Other checks are unchanged.' :
    row.confirmed ? 'Drawing already marked reviewed.' : 'No open checks.', 'hint'));
  for (const id of row.pendingOcr??[]) {
    const verify=waitingOcrAction(row,id);
    if (verify) { verify.textContent=`Verify manually: ${verificationFieldLabel(row,id)}`; card.append(verify); }
  }
  if (!connected) card.append(cell('p', 'Reconnect or re-extract the PDF before reviewing it.', 'hint'));
  const confirm = button('Mark reviewed & next', async () => {
    if (reviewBusy() || !results.includes(row) || !sharedScope(row) || !sharedWriteAllowed(row) ||
      !documents.has(row.input.key) || row.error || rowAwaitingOcr(row) || row.confirmed || !row.template || openIssues(row).length) return;
    if (sharedActive()) { if (!(await sharedReview.write(sharedConfirmation(row, true)))) return; }
    else {if(!requireReviewer())return;row.confirmed = { at: new Date().toISOString(), issueKey: row.issueKey,actor:selectedReviewer() };}
    refresh();
    if(reviewControls.mode==='quick')reviewControls.nextQuickDrawing();
  }, { class: 'selection-action' });
  confirm.hidden = !!row.confirmed;
  confirm.disabled = reviewBusy() || !connected || rowAwaitingOcr(row) || !!issues.length || !row.template || !sharedWriteAllowed(row);
  card.append(confirm);
  return card;
}
const currentReviewKey = () => {
  const row = currentCheck?.row;
  const issue = row?.issues?.find(item => issueKey(row, item) === currentCheck.key);
  return issue ? queueKey(row, issue) : '';
};

function queueEntries() {
  const entries = new Map();
  for (const row of results.filter(sharedViewScope)) for (const issue of openIssues(row)) {
    if (!row.error) entries.set(queueKey(row, issue), { row, issue });
  }
  return entries;
}
function checkEvidence(row, issue) {
  const id = issue.field;
  if (issue.group?.startsWith('Matching text ·')) {
    const result = row.matchingText?.find(item => issue.group === `Matching text · ${row.template?.criteria?.[item.index]?.text}`);
    const confidence = ocrConfidence(result);
    return { value: result?.status === 'missing' ? 'Phrase not found' : 'Text unreadable', source: result?.source,
      confidence: confidence == null ? '' : `${confidence}% OCR confidence` };
  }
  if (id === 'sheetSize') {
    const printed = row.sheetSize?.printed;
    return { value: printed?.code ?? '', source: describeReadSource(fieldReading(row, id)),
      expected: pdfSizeLabel(row.sheetSize?.pdf),
      confidence: printed?.source === 'OCR' ? `${printed.confidence}% OCR confidence` : '' };
  }
  if (presenceFields.some(field => field.id === id)) {
    const result = row.presence?.[id];
    return { value: presenceLabel(result).split(' · ')[0], source: 'Mapped PDF area',
      confidence: Number.isFinite(result?.score) ? `${result.score}% reference match` : '' };
  }
  const reading = fieldReading(row, id);
  const confidence = ocrConfidence(reading);
  return { value: issue.observed ?? (id === 'history' ? row.history?.revision : valueOf(row, id)), expected: issue.expected, source: describeReadSource(reading),
    confidence: confidence == null ? '' : `${confidence}% OCR confidence` };
}

function openCheck(row, issue, inQueue = false) {
  if (!sharedViewScope(row)) return;
  if(needsManualReview(row)&&!sharedActive()&&!busy&&documents.has(row.input.key)&&(row.error||issue.group==='PDF extraction')){openSkippedManualQueue(row);return;}
  quick = inQueue;
  currentCheck = { row, key: issueKey(row, issue) };
  pickRow(row, issue.field || (issue.group?.startsWith('Matching text ·') ? undefined : 'titleBlock'));
  drawCheckReview();
  if(step==='review'&&reviewControls.mode==='quick'&&uncertainReading(row,issue.field)&&canVerifyWaitingOcr(row,issue.field)){
    queueMicrotask(()=>{
      if(step==='review'&&reviewControls.mode==='quick'&&currentCheck?.row===row&&currentCheck.key===issueKey(row,issue)&&!document.querySelector('#manual-ocr-dialog[open]'))openManualOcrVerification(row,issue.field);
    });
  }
  if (step === 'sheet' || (step === 'review' && window.matchMedia('(max-width: 950px)').matches)) ui['check-review'].scrollIntoView({ block: 'nearest' });
}

function moveReviewQueue(direction = 1) {
  const entries = queueEntries();
  for (let index = quickIndex + direction; index >= 0 && index < quickKeys.length; index += direction) {
    const key = quickKeys[index];
    const next = entries.get(key);
    if (next && (direction < 0 || !visited.has(key))) {
      quickIndex = index;
      openCheck(next.row, next.issue, true);
      return;
    }
  }
  if (direction < 0) { message('Already at the first available issue.'); return; }
  quickIndex = quickKeys.length;
  currentCheck = undefined;
  quick = false;
  drawRegister();
  drawCheckReview();
  message('Quick review complete for this pass. Rejected and skipped checks stay in Needs attention.');
}
function startReviewQueue(keys) {
  quickKeys = keys;
  quickIndex = -1;
  visited.clear();
  moveReviewQueue();
}
function sharedConfirmation(row, confirmed) {
  const sheetKey = sharedSheetKey(row);
  return { kind: 'confirm', sheetKey, confirmed, reviewBasis: sharedSheetReviewBasis(sharedReview.state, sheetKey) };
}

function buildSharedDecision(row, issue, outcome, reason) {
  return { kind: 'decision', sheetKey: sharedSheetKey(row), issueKey: issueKey(row, issue),
    decision: { outcome: outcome || 'clear', reason } };
}
async function recordDecision(row, issue, outcome, reason) {
  if(!reviewAvailable(row)||!results.includes(row))return false;
  if(outcome==='approve'&&uncertainReading(row,issue.field)){
    if(issue.blocking!==false){message('Verify the conflicting required reading from the PDF before approving.');return false;}
    if(!reason.trim()){message('Enter a reason for accepting the unverified warning.');return false;}
    reason=('Unverified reading warning accepted: '+reason).slice(0,1000);
  }
  if (sharedActive()) {
    if (!sharedWriteAllowed(row)) return false;
    return sharedReview.write(buildSharedDecision(row, issue, outcome, reason));
  }
  if(!requireReviewer())return false;
  saveDecision(row, issue, outcome, reason,selectedReviewer());
  return true;
}

const reviewControls = createReviewControls({
  ui, cell, button, evidence: checkEvidence,
  getResults: () => results, getCoverage: currentCoverage, getDocuments: () => documents, getBusy: reviewBusy, getExportBusy: () => busy,
  isRowInScope: sharedViewScope, canDecide: sharedWriteAllowed, includePackItems: () => !sharedActive() || sharedReview.canManage && !sharedReview.onlyMine, getExportInfo: sharedExportInfo,
  getCurrentKey: currentReviewKey, keyFor: queueKey, open: openCheck,
  getDrawingStatus: () => filter, resetDrawingStatus: () => { filter = 'all'; }, getDrawingQa:drawingQaStatus,
  getQuickDrawings: quickDrawingEntries, openQuickDrawing, resetQuickCheck,
  getStep:()=>step,navigateReview,pauseQuickCheck,resumeQuickCheck,isSharedReview:sharedActive,
  getIssueQueuePosition: () => ({ index: quickIndex, length: quickKeys.length }),
  retry(entry) {
    ui['skipped-drawings'].open = true;
    setStep('files');
    message(`Retry ${entry.file} from Add PDFs, or record an explicit exclusion under Skipped drawings.`);
  },
  save: (row,issue,outcome,reason)=>{if(requireReviewer())saveDecision(row,issue,outcome,reason,selectedReviewer());},
  configureBatchReviewer: configureDecisionReviewer,
  async saveBatch(entries, outcome, reason) {
    if(outcome==='ignore'&&entries.some(entry=>entry.severity!=='warning'||entry.state!=='open'))throw new Error('Only open warnings can be ignored in bulk.');
    if(['approve','ignore'].includes(outcome)&&entries.some(({row,issue})=>issue.blocking!==false&&uncertainReading(row,issue.field)))throw new Error('Verify conflicting required PDF readings before accepting those blocking findings. Non-blocking warnings may be accepted without verification.');
    if(['approve','ignore'].includes(outcome)&&entries.some(({row})=>!row.template&&row.templateWarning))throw new Error('Assign missing title block layouts before accepting dependent findings.');
    const noteFor=(row,issue)=>['approve','ignore'].includes(outcome)&&uncertainReading(row,issue.field)?('Unverified reading warning '+(outcome==='ignore'?'ignored: ':'accepted: ')+reason).slice(0,1000):reason;
    let saved=true;
    if(!sharedActive()){if(!selectedReviewer())throw new Error('Choose your reviewer name before applying decisions.');for(const {row,issue} of entries)saveDecision(row,issue,outcome,noteFor(row,issue),selectedReviewer());}
    else{if(!entries.every(({row})=>sharedWriteAllowed(row)))throw new Error('Your review scope changed. Cancel and preview the current selection again.');saved=await sharedReview.writeMany(entries.map(({row,issue})=>buildSharedDecision(row,issue,outcome,noteFor(row,issue))));if(!saved)throw new Error(sharedReview.lastError||'The shared review could not confirm the decisions. Refresh the shared review and check for conflicts.');}
    if(saved&&['reject','approve','ignore'].includes(outcome)&&entries.some(({row,issue})=>currentCheck?.row===row&&currentCheck.key===issueKey(row,issue))){
      for(const {row,issue} of entries)visited.add(queueKey(row,issue));
      if(quick&&reviewControls.mode==='quick')moveReviewQueue();else resetQuickCheck();
    }
    return saved;
  },
  startQueue: startReviewQueue, moveQueue: moveReviewQueue, message,
  repaint(persist) {
    if (persist) refresh();
    else { drawRegister(); drawCheckReview(); }
  },
});

// Replacement snapshots change the active version only. Keep unchanged row
// objects, PDF handles and approvals; supply fresh baseline for new versions.
function reconcileReplacementSnapshot(data,shared=false) {
  const currentKeys=new Set(inputs.map(i=>i.key));
  const nextKeys=new Set(data.inputs.map(i=>i.key));
  const changed=currentKeys.size!==nextKeys.size||[...currentKeys].some(key=>!nextKeys.has(key));
  replacementHistory=Array.isArray(data.replacementHistory)?data.replacementHistory:[];
  if(!changed)return;
  const saved=parseSession(data),currentInputs=new Map(inputs.map(i=>[i.key,i]));
  const currentRows=new Map(results.map(row=>[sharedSheetKey(row),row]));
  const retired=inputs.filter(i=>!nextKeys.has(i.key));
  inputs=saved.inputs.map(input=>currentInputs.get(input.key)??input);
  const inputMap=new Map(inputs.map(i=>[i.key,i]));
  results=saved.rows.map(row=>{
    const existing=currentRows.get(sharedSheetKey(row));
    if(existing)return existing;
    row.input=inputMap.get(row.input.key);
    const entry=pendingReplacementEntries.get(row.input.key);
    if(entry){entry.input=row.input;documents.set(row.input.key,entry);}
    if(shared&&sharedBaseline)sharedBaseline.set(sharedSheetKey(row),captureSharedBaseline([row]).get(sharedSheetKey(row)));
    return row;
  });
  for(const input of retired){
    const entry=documents.get(input.key);documents.delete(input.key);
    if(entry)void entry.close().catch(()=>{});
    if(!inputs.some(i=>i.hash===input.hash)){byteCache.delete(input.hash);void diskStage.delete(input.hash);}
    if(sharedBaseline)for(let i=1;i<=input.pages;i++)sharedBaseline.delete(JSON.stringify([input.key,i]));
  }
  expected=saved.expected;comparisonCache=undefined;comparisonReviewIndex=-1;
  bulkSelection.clear();reviewControls.resetSession();currentCheck=undefined;quick=false;
  if(selectedRow&&!results.includes(selectedRow)){selectedRow=undefined;selectedResult=undefined;void showPage(undefined,1);}
}
function openCorrectionHistory(){
  const {dialog,body,footer,show}=createManagementDialog('Correction history','Original results remain in the submission audit. Current checks and approvals use the latest PDF only.','correction-history-dialog');
  for(const record of replacementHistory.slice().reverse()){
    const old=record.previous??{},section=el('section','','section-card');
    section.append(el('strong',(old.number||'Drawing')+' · '+(old.input?.name??'Previous PDF')+' → '+record.input.name),
      el('p',record.actorName+' · '+new Date(record.at).toLocaleString()+' · '+(record.applied===false?'Not applied · ':'')+(record.note||'Corrected PDF'),'hint'));
    const list=el('ul');for(const finding of old.findings??[])list.append(el('li',finding.message+' · '+(finding.decision?.outcome??'Unresolved')+(finding.decision?.actor?' by '+finding.decision.actor:'')));
    if(list.childElementCount)section.append(list);
    body.append(section);
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();});
  footer.append(action('Close',()=>dialog.close()));show();
}
async function openCorrectedDrawings(){
  if(rosterDraft.members.length&&!requireReviewer())return;
  if(busy||!results.length||sharedActive()&&!sharedReview.actor)return;
  if(sharedActive()&&!await sharedReview.sync({force:true}))return;
  if(!sharedActive())try{ensureDrawingChecksApplied(readRuleForm());}catch(error){showRuleBlocker(error,{focus:ui['apply-project-rules']});return;}
  const {dialog,body,footer,status,show,close}=createManagementDialog('Upload corrected drawings',
    'Replace PDFs within this submission. Only new files are extracted; previous approvals on the replaced drawings are cleared. Other drawings retain their results.','corrected-drawings-dialog');
  const picker=el('input');picker.type='file';picker.accept='.pdf,application/pdf';picker.multiple=true;picker.id='corrected-pdf-files';
  const actor=el('input');actor.maxLength=90;actor.placeholder='Your name';actor.value=selectedReviewer();actor.disabled=sharedActive()||Boolean(actor.value);
  const note=el('input');note.maxLength=300;note.placeholder='e.g. Revised following QA comments';
  const table=el('div'),items=[];let running=false,committed=false;
  const choices=()=>results.filter(row=>row.input.pages===1);
  const labels=new Map();
  const list=el('datalist');list.id='corrected-drawing-targets';
  choices().forEach((row,index)=>{const label=(valueOf(row,'number')||'Unreadable number')+' · '+row.input.name+' · '+(index+1);labels.set(label,row);const option=el('option');option.value=label;list.append(option);});
  const apply=action('Replace & recheck',async()=>{
    if(running||!items.length)return;
    const ready=items.filter(item=>item.row&&labels.has(item.match.value));
    if(ready.length!==items.length||!actor.value.trim()){status.textContent='Confirm a target for every corrected PDF and enter the reviewer name.';return;}
    if(!sharedActive()&&!selectedReviewer()&&!localReviewer.declare(actor.value,rosterDraft)){status.textContent='Use a valid reviewer name.';return;}
    if(new Set(ready.map(item=>labels.get(item.match.value).input.key)).size!==ready.length){status.textContent='Choose a different target for each PDF; two files target the same drawing.';return;}
    if(ready.some(item=>!results.includes(labels.get(item.match.value)))){status.textContent='The drawing set changed. Close and reopen this dialog.';return;}
    if(ready.some(item=>item.row.input.hash===labels.get(item.match.value).input.hash)){status.textContent='An updated PDF is identical to its current version. Remove it and choose a changed PDF.';return;}
    const uncertain=ready.some(item=>item.needsConfirmationReason||rawDrawingNumber(item.row)!==oldDrawingNumber(labels.get(item.match.value)));
    if(uncertain&&!note.value.trim()){status.textContent='Enter a reason for uncertain matches or differing drawing numbers.';return;}
    if(!window.confirm('Replace '+ready.length+' PDF(s), reset their QA approvals, and keep the remaining drawings unchanged?'+(uncertain?' Some drawing numbers differ; confirm the chosen targets are correct.':'')))return;
    running=true;busy=true;apply.disabled=picker.disabled=true;dialog.inert=true;updateControls();
    try{
    const drafts=ready.map(item=>{
      const old=labels.get(item.match.value), row=item.row;
      row.input.manualPackages=old.input.manualPackages??[];
      row.packages=combinePackageNames(row.automaticPackages??[],row.input.manualPackages);
      const saved=saveSession({inputs:[row.input],rows:[row],rules,templates,baseline:null});
      const reading={...saved.rows[0],template:row.template,templateIndex:null,confirmed:null,decisions:{}};
      const previous={input:structuredClone(old.input),number:valueOf(old,'number'),revision:valueOf(old,'revision'),title:valueOf(old,'title'),
        row:{...saveSession({inputs:[old.input],rows:[old],rules,templates,baseline:null}).rows[0],template:old.template,templateIndex:null},
        findings:(old.issues??[]).map(issue=>({message:issue.text??issue.message??issue.group??'Drawing check',expected:issue.expected,observed:issue.observed,decision:decisionFor(old,issue)??null}))};
      const conflicts=sharedActive()?sharedReview.state.replacementConflicts?.find(c=>c.fromKey===old.input.key):null;
      return replacementRecord({packId:sharedActive()?sharedReview.state.pack.id:null,actor:sharedActive()?sharedReview.actor:actor.value.trim(),actorName:actor.value.trim(),
        from:old.input,previous,reading,input:row.input,resolves:conflicts?.records.map(r=>r.id)??[],note:note.value.trim()});
    });
    for(const item of ready)pendingReplacementEntries.set(item.row.input.key,item.entry);
      if(sharedActive()){
        await writeSharedReplacements(sharedReview.state.folder,sharedReview.state.pack,sharedReview.actor,drafts);
        if(!await sharedReview.sync({force:true}))throw new Error('Corrections saved; refresh the shared review to see the latest changes.');
      }else{
        const next=deriveReplacementSnapshot(snapshot(),drafts);
        if(next.invalid.length||next.conflicts.length)throw new Error('Could not validate these corrections. Nothing was replaced.');
        reconcileReplacementSnapshot(next.snapshot);
      }
      committed=true;dialog.close();
      refresh();
      const applied=ready.filter(item=>results.some(row=>row.input.key===item.row.input.key)).length;
      message(applied+' of '+ready.length+' corrected PDFs applied. '+(applied<ready.length?'Resolve competing corrections in shared review before completion.':'Review updated findings; approvals on replaced PDFs were reset.'));
    }catch(error){if(sharedActive()&&error.saved?.length)await sharedReview.sync({force:true});status.textContent=error.message;apply.disabled=true;}
    finally{for(const item of ready)pendingReplacementEntries.delete(item.row.input.key);running=false;busy=false;dialog.inert=false;picker.disabled=false;refresh();sharedReview?.render();}
  });
  apply.disabled=true;
  footer.append(action('Cancel',()=>{if(!running)dialog.close();}),apply);
  body.append(field('Corrected PDF files',picker),field('Reviewed by',actor),field('Reason / note (required for uncertain matches)',note),list,table);
  function clearDrafts(){for(const item of items)if(item.entry&&!documents.has(item.row?.input.key??item.target?.input.key))void item.entry.close().catch(()=>{});items.length=0;table.replaceChildren();}
  dialog.addEventListener('cancel',event=>{event.preventDefault();if(!running)dialog.close();});
  dialog.addEventListener('close',()=>{if(!committed)clearDrafts();else for(const item of items)if(!documents.has(item.row?.input.key??item.target?.input.key))void item.entry?.close().catch(()=>{});},{once:true});
  picker.addEventListener('change',async()=>{
    if(running)return;
    clearDrafts();const files=[...picker.files];if(!files.length)return;
    running=true;busy=true;picker.disabled=true;apply.disabled=true;updateControls();
    const batch=createBatchOcr(createOcr);
    try{
      const candidates=sharedActive()?templates:availableTemplates();
      // First perform native text reads on every replacement, then finish OCR
      // and graphical evidence, without touching the active drawing set.
      for(const [index,file] of files.entries()){
        status.textContent='Reading corrected PDFs '+(index+1)+' of '+files.length+'…';
        const item={file};items.push(item);let source;
        try{
          source=await withDrawingDeadline(signal=>openDrawingPdf(file,{signal}));
          if(source.pdf.numPages!==1)throw new Error('Use a single-sheet PDF.');
          const input={key:JSON.stringify([source.hash,file.name,crypto.randomUUID()]),hash:source.hash,name:file.name,path:file.name,pages:1};
          item.entry=pdfCache.register(input,file,source);source=undefined;
          const target={input,number:1};item.target=target;
          try{item.row=await readTimedSheet(item.entry,target,candidates,null,batch,{probe:true});}
          catch(error){if(error!==deferDrawingOcr)throw error;}
        }catch(error){item.problem=error.message;}
        finally{if(source)void source.close().catch(()=>{});}
      }
      for(const [index,item] of items.entries()){
        if(item.problem)continue;
        status.textContent='Finishing corrected PDF '+(index+1)+' of '+items.length+'…';
        try{
          if(!item.row||rowAwaitingOcr(item.row)){
            const seed=item.row;
            const read=await readTimedSheet(item.entry,item.target,candidates,null,batch,{seed});
            if(seed&&rowAwaitingOcr(seed)){mergeOcrFields(seed,read);item.row=seed;}else item.row=read;
          }
          const row=item.row;
          if(row.error||row.ocrError||rowAwaitingOcr(row)||!row.template||!rawDrawingNumber(row))throw new Error('Could not reliably extract this drawing. Original remains unchanged.');
          setAutomaticPackages(row,await groupDrawing(row,item.entry,batch));
          if(row.packageScanIssue)throw new Error('Could not finish grouping this drawing. Retry the PDF.');
          row.decisions={};row.confirmed=null;
          const matches=replacementMatches(results,row,item.file.name);const section=el('section','','section-card');
          section.append(el('strong',item.file.name+' · '+valueOf(row,'number')+' · Rev '+(valueOf(row,'revision')||'—')));
          item.match=el('input');item.match.setAttribute('list',list.id);item.match.placeholder='Search existing drawing number or filename';
          const suggested=[...labels].find(([,old])=>old===matches.suggested);
          if(suggested)item.match.value=suggested[0];
          item.needsConfirmationReason=!suggested;
          section.append(field('Replace existing drawing',item.match),el('p',suggested?'Exact drawing number match. Confirm the target above.':matches.filename.length?'Filename is similar, but drawing number must be confirmed.':'No unique number match. Search and explicitly select the intended existing drawing.','hint'));
          table.append(section);
        }catch(error){item.problem=error.message;}
      }
      for(const item of items.filter(item=>item.problem))table.append(el('p',item.file.name+' · '+item.problem,'register-note'));
      apply.disabled=items.some(item=>item.problem)||!items.length;
      status.textContent=apply.disabled?'Some PDFs could not be prepared. Choose the corrected files again; no drawings changed.':'Confirm matches, then Replace & recheck. No changes have been applied yet.';
    }catch(error){status.textContent=error.message;}
    finally{batch.reset();running=false;busy=false;picker.disabled=false;updateControls();sharedReview?.render();}
  });
  show();
}
ui['upload-corrected-files'].onclick=ui['upload-corrected-review'].onclick=()=>void openCorrectedDrawings();
ui['replacement-history'].onclick=openCorrectionHistory;

sharedReview = createSharedReviewControls({
  mount: ui['shared-review-tools'], teamMount:ui['shared-team-mount'], showTeam:()=>navigateReview('team'), teamVisible:()=>step==='review'&&reviewControls.mode==='team', getSnapshot: snapshot,
  getRows: () => results, getRoster: reviewRoster, getBusy: () => busy, hasLocalWorkspace, saveLocalWorkspace, onSyncStatus:paintReviewSave,
  onOpened:state=>rememberSharedWorkspace({kind:'review',id:state.pack.id,name:state.pack.snapshot.profileName||state.folder?.name||'Shared drawing set',reference:submissionReference(state.pack.snapshot.submissionDetails),originId:state.pack.snapshot.reviewOriginId,submissionId:state.pack.snapshot.submissionDetails?.id,folder:state.folder}),
  canPublish() {
    if (!results.length) return 'Extract your drawing set before sharing it.';
    if (currentCoverage().incomplete) return 'Finish extraction and resolve or explicitly exclude skipped items before publishing the review.';
    if (packageRunNeeded) return 'Refresh package groups in Step 2 before publishing.';
    try { ensureDrawingChecksApplied(readRuleForm()); }
    catch (error) { return error.message; }
    return true;
  },
  async restoreSnapshot(data) {
    sharedBaseline = undefined;
    sharedPackId = undefined;
    switchingWorkspace = true;
    clearTimeout(checkpointTimer);
    try { await restoreWorkspace(data); }
    finally { switchingWorkspace = false; }
    return true;
  },
  onChanged(state, _actor, { scopeChanged } = {}) {
    if (!state) {
      if(sharedBaseline)reviewOriginId=crypto.randomUUID(); // Leaving explicitly creates an independent solo copy.
      if (sharedBaseline && sharedReview?.lastRoster) setReviewRoster({members:sharedReview.lastRoster.filter(member => member.active)});
      sharedBaseline = undefined;
      sharedPackId = undefined;
      sharedStale = 0;
    } else {
      const linkedPin=parseProjectPin(state.pack.snapshot.projectPin??(state.projectLinkConflict?null:state.projectLink?.projectPin));
      if(projectPin?.projectId!==linkedPin?.projectId||projectPin?.hash!==linkedPin?.hash){resetProjectConnection();projectPin=linkedPin;}
      if(sharedPackId===state.pack.id&&sharedBaseline)reconcileReplacementSnapshot(state.pack.snapshot,true);
      if (sharedPackId !== state.pack.id || !sharedBaseline) {
        sharedBaseline = captureSharedBaseline(results);
        sharedPackId = state.pack.id;
      }
      sharedStale = applySharedReviewState(results, sharedBaseline, state, rules, previousPack,{fullScope:fullRuleScope(),inputs});
    }
    if (scopeChanged || (selectedRow && !sharedViewScope(selectedRow))) {
      bulkSelection.clear();
      const stayTeam=state&&reviewControls.mode==='team';
      reviewControls.resetSession();
      if(stayTeam)reviewControls.setMode('team',{paint:false});
      currentCheck = undefined;
      quick = false;
    }
    if (selectedRow && !sharedViewScope(selectedRow)) {
      selectedRow = undefined; selectedResult = undefined;
      void showPage(undefined, 1);
    }
    refresh();
    updateControls();
  },
  message,
});
ui['open-shared-review'].addEventListener('click', () => { if (!busy) void sharedReview.open(); });
ui['review-show-all-scope'].addEventListener('click',()=>sharedReview.setOnlyMine(false));
sharedReview.render();

function drawCheckReview(keepDraft = false) {
  const panel = ui['check-review'];
  const row = currentCheck?.row;
  const issue = results.includes(row) ? row.issues.find(item => issueKey(row, item) === currentCheck.key) : null;
  const decision = issue ? decisionFor(row, issue) : null;
  const resolved = decision?.outcome === 'approve' || decision?.outcome === 'ignore';
  const rejected=decision?.outcome==='reject';
  panel.classList.toggle('check-warning',!resolved&&!rejected);
  panel.classList.toggle('check-approved',resolved);
  panel.classList.toggle('check-rejected',rejected);
  const hiddenResolved = step==='review' && resolved && !reviewControls.showsIssue(queueKey(row, issue));
  panel.hidden = !['review','sheet'].includes(step) || step==='review'&&['submission','team'].includes(reviewControls.mode) || !issue || !sharedViewScope(row) || hiddenResolved;
  if(step==='sheet'&&row!==selectedRow)panel.hidden=true;
  if (panel.hidden) {
    if (hiddenResolved || !issue) {
      currentCheck = undefined;
      delete panel.dataset.draftKey;
      panel.replaceChildren();
    }
    return;
  }
  if (keepDraft && panel.dataset.draftKey === queueKey(row, issue) && !row.error) return;
  panel.dataset.draftKey = queueKey(row, issue);
  const name = row.input.path || row.input.name;
  const connected = documents.has(row.input.key);
  const actionable = connected && !row.error && sharedWriteAllowed(row);
  const header = cell('h2', quick && reviewControls.mode === 'quick' ? `Issue ${quickIndex + 1} of ${quickKeys.length}` : 'Check review');
  const location = cell('p', `${name} · Page ${row.number}`, 'hint');
  const description = cell('p', issue.text);
  const evidence = checkEvidence(row, issue);
  const details = cell('p', [
    evidence.value && `Value: ${evidence.value}`, evidence.source && `Source: ${evidence.source}`,
    evidence.expected && `Expected: ${evidence.expected}`, evidence.confidence,
  ].filter(Boolean).join(' · '), 'check-evidence');
  const label = cell('label', issue.blocking !== false||uncertainReading(row,issue.field) ? 'Reason required to approve this exception' : 'Review note (optional)');
  const reason = document.createElement('textarea');
  reason.rows = 2;
  reason.maxLength = 1000;
  reason.value = decision?.reason ?? '';
  label.append(reason);
  const actions = cell('div', '', 'actions');
  const reviewIdentity=el('div','','decision-reviewer');
  const reviewError=el('p','','decision-save-error');reviewError.hidden=true;reviewError.setAttribute('role','alert');
  const decisionReviewer=actionable?configureDecisionReviewer(reviewIdentity):()=>{};
  function confirmDecisionReviewer(){
    reviewError.hidden=true;
    try{decisionReviewer();return true;}catch(error){reviewError.textContent=error.message;reviewError.hidden=false;return false;}
  }
  const missingLayout = !row.template && !!row.templateWarning;
  const approve = button('Approve exception', () => decide('approve'), {
    'data-help': 'Record approval. A blocking exception requires a reason.',
  });
  const reject = button('Reject', () => decide('reject'), {
    'data-help': 'Record rejection, close this check and keep the drawing failed until corrected or the decision changes.',
  });
  const returnForReview=button('Return for review',()=>decide('return'));
  const similar = button('Review all similar…', () => reviewControls.previewSimilar(queueKey(row, issue)), {
    'data-help': 'Preview equivalent issues with the same decision state across your review scope. Filters do not narrow this action.',
  });
  similar.disabled = !actionable || reviewBusy() || resolved || (issue.blocking!==false&&uncertainReading(row,issue.field));
  const close = button('Close check', () => { resetQuickCheck(); drawRegister(); drawCheckReview(); });
  const reopen = button('Clear decision', async () => {
    if(!confirmDecisionReviewer())return;
    if (await recordDecision(row, issue, '', '')) refresh();
  });
  const next = button('Skip for later', () => {
    visited.add(queueKey(row, issue));
    moveReviewQueue();
  });
  const field = reviewFields(row.template).find(item => item.id === issue.field);
  const correction = cell('label', 'Correct extracted value', 'stack');
  const corrected = document.createElement('input');
  corrected.type = 'text';
  corrected.value = field ? valueOf(row, field.id) : '';
  correction.append(corrected);
  const correct = button(quick && reviewControls.mode === 'quick' ? 'Save correction & next' : 'Save correction', async () => {
    if (!actionable || !field || reviewBusy()) return;
    const text = corrected.value.trim();
    if (text === valueOf(row, field.id)) return;
    if (sharedActive()) {
      if (!(await sharedReview.write({ kind: 'correction', sheetKey: sharedSheetKey(row), issueKey: `field:${field.id}`,
        correction: { field: field.id, value: text } }))) return;
    } else {
      const reading = row.values[field.id] ??= { value: '', source: 'Not mapped' };
      reading.override = text === reading.value ? undefined : text;
      row.confirmed = null;
    }
    visited.add(queueKey(row, issue));
    const wasQuick = quick && reviewControls.mode === 'quick';
    refresh();
    if (wasQuick) moveReviewQueue();
    else message('Correction saved. Checks recalculated for this drawing.');
  }, { class: 'primary' });
  const retrySheet = button('Retry extraction', () => {
    if (!connected || busy) return;
    try { void runExtraction([row], availableTemplates()); }
    catch (error) { message(error.message); }
  });
  corrected.addEventListener('input', () => { correct.disabled = !actionable || reviewBusy() || corrected.value.trim() === valueOf(row, field?.id); });
  correct.disabled = true;
  retrySheet.disabled = busy || !connected || sharedActive();
  function noteRequired(outcome) { return outcome === 'return' || (outcome === 'approve' && (issue.blocking !== false||uncertainReading(row,issue.field))); }
  async function decide(outcome) {
    if (!actionable || (noteRequired(outcome) && !reason.value.trim()) || !confirmDecisionReviewer()) return;
    if (!(await recordDecision(row, issue, outcome, reason.value.trim()))) {reviewError.textContent=sharedActive()?sharedReview.lastError||'The shared decision could not be confirmed. Refresh and try again.':'The decision could not be saved. Check the selected drawing and try again.';reviewError.hidden=false;return;}
    visited.add(queueKey(row, issue));
    const wasQuick=quick&&reviewControls.mode==='quick';
    if(!wasQuick&&(outcome==='reject'||(step==='sheet'&&outcome==='approve')))resetQuickCheck();
    refresh();
    if(wasQuick)moveReviewQueue();
    else if(step==='review'&&reviewControls.mode==='quick'){
      const next=reviewControls.currentQuickDrawing()?.checks(ui['review-defer-warnings'].checked).find(item=>issueKey(row,item)!==issueKey(row,issue));
      if(next)openCheck(row,next);else reviewControls.nextQuickDrawing();
    }
    else if(outcome==='reject')message('Rejected. Check closed; the drawing still needs correction.');
    else if(outcome==='approve'&&step==='sheet')message('Exception approved. Check closed; click its badge to view the decision.');
  }
  function update() {
    approve.disabled = reviewBusy() || !actionable || missingLayout || (issue.blocking!==false&&uncertainReading(row,issue.field)) || (noteRequired('approve') && !reason.value.trim());
    reject.disabled = reviewBusy() || !actionable;
    returnForReview.disabled=reviewBusy()||!actionable||!reason.value.trim();
    reopen.disabled = reviewBusy() || !actionable;
  }
  reason.addEventListener('input', update);
  update();
  const references = cell('div', '', 'actions');
  if (actionable && !sharedActive() && !row.error && (!row.template || issue.text === row.templateWarning)) {
    references.append(button('Assign layout in sheet review', () => {
      currentCheck = undefined;
      quick = false;
      setStep('sheet');
    }, {class:'primary'}));
  }
  actions.classList.add('check-review-actions');
  actions.append(...(row.error ? [retrySheet] : [approve, reject, ...(sharedActive()?[returnForReview]:[]), ...(step==='sheet'?[]:[similar])]), ...(decision && !row.error ? [reopen] : []), ...(quick && reviewControls.mode === 'quick' ? [next] : []), close);
  const layoutEvidence=issue.group==='Title block layout'?recognitionEvidencePanel(row):null;
  const verifyConflict=uncertainReading(row,issue.field)?waitingOcrAction(row,issue.field):null;
  panel.replaceChildren(header, location, cell('p', issue.group || 'Check', 'hint'), description,
    ...(details.textContent ? [details] : []),
    ...(decision ? [cell('p', `Decision · ${decisionLabels[decision.outcome]}${decision.actor ? ` · ${decision.actor} (self-declared)` : ''}${decision.at ? ` · ${new Date(decision.at).toLocaleString('en-GB')}` : ''}`, rejected?'check-rejection-detail':'hint')] : []),
    ...(rejected?[cell('p','This check is closed as rejected and the drawing remains failed. Clear the decision to review it again, or upload a corrected PDF.','check-rejection-detail')]:[]),
    ...(!connected ? [cell('p', 'Reconnect the PDF before recording a check decision.', 'hint')] : []),
    ...(layoutEvidence ? [layoutEvidence] : []),
    ...(missingLayout?[cell('p','Assign the title block layout before assessing dependent drawing checks.','check-mapping-note')]:[]),
    references, ...(verifyConflict?[verifyConflict]:[]), ...(actionable && field && !uncertainReading(row,issue.field) ? [correction, correct] : []), ...(row.error ? [] : [label,reviewIdentity,reviewError]), actions);
}
function parseProjectReferenceLink(link) {
  if(!link?.address)return null;
  try{
    const url=new URL(link.address);
    // Never store credentials, query tokens, fragments or non-HTTPS URLs.
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)return null;
    return {address:url.href,format:['xlsx','csv'].includes(link.format)?link.format:''};
  }catch{return null;}
}
function safeReferenceLink() {
  return parseProjectReferenceLink({address:referenceInput?.web,format:referenceInput?.format});
}
function toPin(entry) {
  return {projectId:entry.projectId,version:entry.version,hash:entry.hash,name:entry.profile.name};
}
function parseProjectPin(pin) {
  return pin && /^[a-f0-9-]{36}$/.test(pin.projectId) && /^[a-f0-9]{64}$/.test(pin.hash) &&
    Number.isSafeInteger(pin.version) && pin.version>0 && typeof pin.name==='string' ? toPin({...pin,profile:{name:pin.name}}) : undefined;
}
function paintSubmissionDetails(){
  const panel=ui['submission-details-banner'],edit=ui['edit-submission-details'];
  panel.hidden=projectStartup()||(!submissionDetails&&!['files','review','sheet','compare'].includes(step));
  ui['submission-details-heading'].textContent=submissionDetails?'Current submission':'Submission details';
  ui['submission-details-summary'].textContent=submissionDetails?(sharedActive()?'Shared submission · details are fixed in the published review.':'Details stay with this drawing set, including corrected drawings.'):'Set the milestone / submission ref before adding PDFs; optional for ad-hoc draft reviews.';
  const items=submissionDetails?[['Milestone / Submission ref',submissionReference(submissionDetails)],...(submissionDetails.package?[['Package',submissionDetails.package]]:[]),...(submissionDetails.purpose?[['Purpose',submissionDetails.purpose]]:[])]:[];
  const mount=ui['submission-details-values'],signature=JSON.stringify(items);
  if(mount.dataset.signature!==signature){mount.dataset.signature=signature;mount.replaceChildren(...items.map(([label,value])=>{
    const item=el('span','','submission-detail-item');item.append(el('strong',label),el('span',value));return item;
  }));}
  edit.hidden=sharedActive();edit.disabled=reviewBusy();
  edit.textContent=submissionDetails?'Edit submission details':inputs.length?'Set submission details':'Start submission';
}
function askSubmissionDetails(previous=null,{fresh=false}={}){
  return new Promise(resolve=>{
    const {dialog,body,footer,status,show}=createManagementDialog(previous?'Edit submission details':'Start submission',
      fresh?'Enter the milestone / submission ref for the new drawing set. Existing drawings will be cleared only after confirming.':'Enter the milestone / submission ref for this drawing set. These details do not change the standards profile or individual PDF checks.','submission-details-dialog');
    const fields=[['reference','Milestone / Submission ref (required)','e.g. Stage 4 · QA-02'],['package','Package / discipline (optional)','e.g. Mechanical'],['purpose','Issue purpose (optional)','e.g. For Construction']];
    const controls=Object.fromEntries(fields.map(([key,label,placeholder])=>{
      const input=el('input');input.maxLength=100;input.placeholder=placeholder;input.value=previous?.[key]??'';input.id='submission-detail-'+key;input.required=key==='reference';input.addEventListener('input',()=>status.textContent='');
      body.append(field(label,input));return [key,input];
    }));
    if(previous?.milestone&&previous.milestone!==previous.reference)body.append(el('p','Previous separate milestone: '+previous.milestone+'. It is retained if the reference is unchanged.','hint'));
    let answer=null;
    footer.append(action('Cancel',()=>dialog.close()),action(previous?'Save submission details':fresh?'Start new submission':'Start submission',()=>{
      try{answer=buildSubmissionDetails(Object.fromEntries(Object.entries(controls).map(([key,input])=>[key,input.value])),previous);dialog.close();}
      catch(error){status.textContent=error.message;}
    },'primary'));
    dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close();});
    dialog.addEventListener('close',()=>resolve(answer),{once:true});
    show();controls.reference.focus();
  });
}
ui['edit-submission-details'].onclick=async()=>{
  if(reviewBusy()||sharedActive())return;
  const details=await askSubmissionDetails(submissionDetails);
  if(!details)return;submissionDetails=details;paintSubmissionDetails();scheduleCheckpoint();
};
function updateProjectControls() {
  paintSubmissionDetails();
  drawStandardsStatus();
  const startup=projectStartup();
  const authoritative=sharedResumeTarget(checkpoint,recentSharedWorkspaces);
  ui['launch-resume'].hidden=!checkpoint&&!authoritative;
  ui['launch-resume'].textContent=authoritative?'Resume last shared review':'Resume last review';
  ui['launch-recovery-hint'].textContent=authoritative?'Continue the live shared review; the earlier solo copy is not used.':checkpoint?'Pick up your last unfinished solo submission or open another saved review.':'Continue an unfinished shared review, or use optional local recovery.';
  ui['restore-checkpoint'].textContent=authoritative?'Resume live shared review':'Resume last review';
  for (const button of ui['project-launch'].querySelectorAll('button')) button.disabled=busy;
  ui['launch-team'].disabled=busy || !directoryLoaded;
  ui['check-project-version'].hidden=!projectPin;
  ui['start-new-submission'].hidden=!projectPin || sharedActive();
  ui['resume-project-checkpoint'].hidden=!projectPin || checkpoint?.projectPin?.projectId!==projectPin.projectId;
  ui['publish-project-profile'].disabled=busy || sharedActive() || !profileName;
  ui['connect-project-folder'].disabled=busy || sharedActive();
  ui['open-issue-register'].disabled=busy;
  ui['complete-submission'].disabled=busy || draftQaExporting || verifyingFinal || (sharedActive() && (!projectPin||!sharedReview.canManage));
  if (!startup && projectPin) ui['profile-file'].textContent=
    (sharedActive()?'Shared project · ':'Published project · ')+projectPin.name+' · v'+projectPin.version+
    (!project ? ' · Reconnect to verify latest' : observedPublication?.hash!==projectPin.hash ?
      ' · Newer project setup available; this review remains pinned' : ' · Latest at last check');
}
async function chooseProjectRoot(mode='read') {
  if (!supportsFolderScan) throw new Error('Open DC Wizard in a browser that supports choosing a shared project folder.');
  return window.showDirectoryPicker({mode,id:'dc-wizard-project'});
}
async function ensureProjectWritable(root) {
  if (typeof root.requestPermission==='function' && await root.requestPermission({mode:'readwrite'})!=='granted')
    throw new Error('Write permission is needed on the project folder. Nothing was completed or published.');
}
async function clearDrawingSet() {
  checkpointVersion++; lastCheckpointAt=0; checkpointPending=false; checkpointError='';
  clearTimeout(checkpointTimer);
  const opened=[...documents.values()];
  documents.clear();
  byteCache.clear();
  await diskStage.clear();
  resetPdfParsers();
  inputs=[]; results=[]; expected=[]; missing=[]; replacementHistory=[];submissionDetails=null;reviewOriginId=crypto.randomUUID();
  skippedLoads=new Map(); excludedLoads=new Map();
  selectedRow=selectedResult=currentCheck=undefined;
  bulkSelection.clear();
  quick=false;
  clearPreviousPack();
  previousSubmissionCompare.reset();
  reviewControls.resetSession();
  // An open PDF preview may still have a render; cancelling via showPage releases it.
  await showPage(undefined,1);
  await Promise.allSettled(opened.map(entry=>entry.close()));
}
async function loadSharedProject(root, mode='open', expectedProject) {
  const connected=await openProject(root),latest=await latestPublication(connected);
  if (!latest) throw new Error('This folder does not contain a published DC Wizard project setup.');
  if (expectedProject && latest.projectId!==expectedProject.projectId)
    throw new Error('This folder belongs to “'+latest.profile.name+'”, not “'+expectedProject.name+'”. Choose the correct project folder.');

  if (mode==='reconnect' || (projectPin?.projectId===latest.projectId && (inputs.length||results.length||sharedActive()))) {
    if (!projectPin || projectPin.projectId!==latest.projectId) throw new Error('This folder belongs to another project.');
    project=connected; observedPublication=latest;
    publication=projectPin.hash===latest.hash ? latest : await findPublication(connected,projectPin);
    updateProjectControls();
    message('Connected '+root.name+' · published v'+latest.version+'; this review uses v'+projectPin.version+'.');
    return;
  }
  if (sharedActive()) throw new Error('Leave shared review before opening a different project.');
  if ((inputs.length||results.length) && !window.confirm('Open this project and clear the current drawing set? Save a review backup first if you need it.')) return;
  const parsed=parseProjectProfile(latest.profile);
  parsed.setupDrawing=await loadPublishedExample(connected,latest.profile);
  parsed.setupDrawings=await loadPublishedLayoutExamples(connected,latest.profile);
  if(latest.profile.legacyExample)parsed.legacySetupDrawing=await loadPublishedExample(connected,{setupExample:latest.profile.legacyExample});
  await clearDrawingSet();
  await applyProfile(parsed,true,{project:connected,publication:latest});
  setStep('template');
  try { await rememberProfile({...parsed,setupDrawing:undefined,setupDrawings:undefined,legacySetupDrawing:undefined,projectRoot:root,projectPin},undefined); } catch { /* Reopen via folder if recents are unavailable. */ }
  message('Opened '+latest.profile.name+' · published v'+latest.version+'. Resume a saved review or add PDFs for a new submission.'+(latest.profile.setupExample&&!parsed.setupDrawing?' Example PDF not found or not verified; use Choose setup PDF to reconnect it.':setupDrawingNotice));
}
async function actOnProject(task) {
  if (busy) return;
  busy=true; updateControls();
  try { await task(); }
  catch (e) { if (e.name!=='AbortError') message(e.message); }
  finally { busy=false; refresh(); updateControls(); }
}
const connectProject = () => actOnProject(async()=>loadSharedProject(await chooseProjectRoot(),sharedActive()?'reconnect':'open'));
ui['launch-shared'].onclick=connectProject;
ui['connect-project-folder'].onclick=connectProject;
ui['launch-new'].onclick=openNewProfile;
ui['launch-import'].onclick=()=>ui['import-profile'].click();
ui['launch-backup'].onclick=()=>ui['open-session'].click();
ui['launch-resume'].onclick=ui['resume-project-checkpoint'].onclick=()=>ui['restore-checkpoint'].click();
ui['launch-shared-review'].onclick=()=>ui['open-shared-review'].click();
async function openRecentProject(selected,chooseFolder=false) {
  if (!selected || busy) return;
  if (selected.projectPin) return actOnProject(async()=>{
    const root=(!chooseFolder?await usableFolder(selected.projectRoot,'read'):null)??await chooseProjectRoot();
    await loadSharedProject(root,'open',selected.projectPin);
  });
  if (await applyProfile(selected)) message('Opened '+selected.name+'.'+setupDrawingNotice);
}
ui['check-project-version'].onclick=()=>actOnProject(async()=>{
  if (!project) return loadSharedProject(await chooseProjectRoot(),'reconnect');
  const latest=await latestPublication(project);
  if (!latest || latest.projectId!==projectPin.projectId) throw new Error('Latest version could not be verified.');
  observedPublication=latest;
  if (latest.hash===projectPin.hash) return message('You’re using the latest published project setup (v'+latest.version+').');
  if (sharedActive()) return message('New project setup v'+latest.version+' is available. This shared review stays pinned to v'+projectPin.version+'. Any active reviewer can create a new shared review to adopt the changes.');
  if (!window.confirm('Use project setup v'+latest.version+'? Current PDFs stay loaded, but extracted results and decisions are cleared. Save a review backup first if needed.')) return;
  const parsed=parseProjectProfile(latest.profile);
  parsed.setupDrawing=await loadPublishedExample(project,latest.profile);
  parsed.setupDrawings=await loadPublishedLayoutExamples(project,latest.profile);
  if(latest.profile.legacyExample)parsed.legacySetupDrawing=await loadPublishedExample(project,{setupExample:latest.profile.legacyExample});
  await applyProfile(parsed,true,{project,publication:latest},{preserveSubmission:true});
  message('Now using project setup v'+latest.version+'. Reconnect the reference register if used and re-extract the PDFs.');
});
ui['publish-project-profile'].onclick=()=>actOnProject(async()=>{
  if (sharedActive()) throw new Error('Leave shared review before publishing project changes.');
  if (!applyReferenceDraft()) throw new Error(referenceDraftError);
  const layouts=availableTemplates();
  const applied=readRuleForm();
  ensureDrawingChecksApplied(applied);
  if (!layouts.length || !applied.drawingChecks.length) throw new Error('Save at least one mapped layout and apply a drawing check before publishing.');
  const root=project?.root ?? await chooseProjectRoot('readwrite');
  await ensureProjectWritable(root);
  if (!window.confirm('Publish “'+profileName+'” in '+root.name+'? This makes the setup available to anyone with access to that folder.')) return;
  const target=await openProject(root,true);
  const current=await latestPublication(target);
  if (current && current.projectId!==projectPin?.projectId) throw new Error('That folder already belongs to another published project. Choose a dedicated project folder.');
  if (current && current.hash!==projectPin.hash) throw new Error('A newer project setup was published. Load the latest version before publishing edits.');
  const activeSetups=projectLayoutSetups(layouts);
  const setupExamples=[];
  for(const entry of activeSetups) {
    const example=entry.drawing?await savePublishedExample(target,entry.drawing):entry.example;
    if(example)setupExamples.push({layout:entry.layout,example});
  }
  const setupExample=unmappedProfileLayout()?await savePublishedExample(target,serialiseProfileDrawing(setupDocument,setupPage)):undefined;
  const legacyExample=legacySetupDrawing?await savePublishedExample(target,legacySetupDrawing):undefined;
  const profile={type:projectType,version:1,name:profileName,standardsProfile:standardsPin,templates:layouts,
    draftLayout:unmappedProfileLayout(),rules:applied,reviewRoster:reviewRoster(),
    setupExamples,setupExample,legacyExample,referenceLink:safeReferenceLink()};
  const next=await publishProfile(target,profile,current);
  project=target; publication=observedPublication=next; projectPin=toPin(next);
  const savedLayout=Object.keys(template.boxes).length?layouts.find(item=>item.name===checkedDraft().name):undefined;
  templates=layouts; layoutSetups=layoutSetupMap(activeSetups,layouts); rules=applied;
  if(savedLayout)loadTemplate(savedLayout);
  await markLayoutsPublished(profile,projectPin);
  try { await rememberProfile({...profile,projectRoot:root,projectPin},undefined); } catch { /* Shared publication is already verified. */ }
  updateTemplateList();scheduleCheckpoint();
  message('Published project setup v'+next.version+' to '+root.name+'.');
});
ui['start-new-submission'].onclick=()=>actOnProject(async()=>{
  if (sharedActive()) throw new Error('Leave shared review before starting a new submission.');
  if(layoutDraftState==='local'&&!window.confirm('This project has unpublished layout edits saved on this computer. Start with the published layouts instead? Cancel to publish your changes first.'))return;
  const connected=project ?? await openProject(await chooseProjectRoot());
  const latest=await latestPublication(connected);
  if (!latest || latest.projectId!==projectPin?.projectId) throw new Error('Could not verify the latest setup for this project.');
  if ((inputs.length||results.length) && !window.confirm('Start a new drawing set? Save a review backup first if you need the current set.')) return;
  const details=await askSubmissionDetails(null,{fresh:true});
  if(!details)return;
  const parsed=parseProjectProfile(latest.profile);
  parsed.setupDrawing=await loadPublishedExample(connected,latest.profile);
  parsed.setupDrawings=await loadPublishedLayoutExamples(connected,latest.profile);
  if(latest.profile.legacyExample)parsed.legacySetupDrawing=await loadPublishedExample(connected,{setupExample:latest.profile.legacyExample});
  await clearDrawingSet();
  if(!await applyProfile(parsed,true,{project:connected,publication:latest},{restoreDraft:false}))return;
  submissionDetails=details;
  setStep('files');paintSubmissionDetails();scheduleCheckpoint();
  message('New drawing set · project v'+latest.version+'. Add the submission PDFs and set expected filenames.');
});

function verifyReviewProjectSetup(candidate,reviewLayouts=templates){
      const originalRules=parseRules(candidate.rules,candidate.templates);
      const scopeRules=value=>JSON.stringify([value.drawingChecks,value.drawingPackages,value.filename,value.referenceComparisonMode,
        value.referenceComparisonMode==='required'?comparisonMappingKey(value.referenceMapping):null]);
      const sortedLayouts=value=>JSON.stringify(value.map(parseTemplate).sort((a,b)=>a.name.localeCompare(b.name)));
      // Layout names and the applied rules must match the pinned publication, not an unsaved setup.
      const originalStandards=candidate.standardsProfile?parseStandardsProfile(candidate.standardsProfile):null;
      if (JSON.stringify(originalStandards)!==JSON.stringify(standardsPin) || scopeRules(originalRules)!==scopeRules(rules) || sortedLayouts(candidate.templates)!==sortedLayouts(reviewLayouts))
        throw new Error('Applied rules, mappings or layouts differ from the pinned project setup. Publish the edits and start a drawing set on that version.');
      const publishedLayouts=new Map(candidate.templates.map(l=>[l.name,sortedLayouts([l])]));
      if (results.some(row=>!row.template || publishedLayouts.get(row.template.name)!==sortedLayouts([row.template])))
        throw new Error('Some drawings were read with a different layout. Re-extract them with the published setup.');
}
// Associate the current drawing set without clearing extracted rows or decisions.
async function linkCurrentReviewToProject() {
  if(projectPin)return true;
  const shared=sharedActive();
  if(shared&&!sharedReview.canManage)throw new Error('Choose your reviewer name before linking this review.');
  if(shared&&sharedReview.state.projectLinkConflict)throw new Error('Resolve the conflicting project links first.');
  if(!profileName)throw new Error('Choose a project name before recording this submission.');
  const layouts=shared?templates:availableTemplates();
  if(!layouts.length||!rules.drawingChecks.length)throw new Error('Save at least one mapped layout and apply a drawing check before linking.');
  if(!shared)ensureDrawingChecksApplied(readRuleForm());
  const root=await chooseProjectRoot('readwrite');
  await ensureProjectWritable(root);
  let target, latest;
  try{target=await openProject(root);latest=await latestPublication(target);}
  catch(error){
    if(error.name!=='NotFoundError')throw error;
    // Check existing setup before creating project subfolders.
    try{const profiles=await root.getDirectoryHandle('Project Profile');latest=await latestPublication({profiles});}
    catch(error){if(error.name!=='NotFoundError')throw error;}
  }
  const activeSetups=projectLayoutSetups(layouts);
  const mode=shared?'shared':'solo';
  if(latest){
    if(canonical(latest.profile.name)!==canonical(profileName))throw new Error('That folder belongs to “'+latest.profile.name+'”, not “'+profileName+'”. Choose the correct project folder.');
    verifyReviewProjectSetup(latest.profile,layouts);
    if(!window.confirm('Link this '+mode+' drawing set to “'+latest.profile.name+'” published setup v'+latest.version+'? All drawings and decisions remain unchanged.'))return false;
    target??=await openProject(root,true);
  }else{
    if(!window.confirm('Save the project setup for “'+profileName+'” in '+root.name+' and link this '+mode+' review? Anyone with folder access can see the setup and saved QA records. The drawing set and decisions will not change.'+(shared?'':' This does not share the live review.')))return false;
    target??=await openProject(root,true);
    const setups=[];
    for(const entry of activeSetups){
      const example=entry.drawing?await savePublishedExample(target,entry.drawing):undefined;
      if(example)setups.push({layout:entry.layout,example});
    }
    const profile={type:projectType,version:1,name:profileName,standardsProfile:standardsPin,templates:layouts,rules,
      reviewRoster:shared?{members:sharedReview.state.team.filter(person=>person.active)}:reviewRoster(),
      setupExamples:setups,referenceLink:safeReferenceLink()};
    verifyReviewProjectSetup(profile,layouts);
    latest=await publishProfile(target,profile,null);
  }
  const pin=toPin(latest);
  if(shared){
    if(!await sharedReview.sync({verify:true}))throw new Error('Could not verify the shared review before linking. Refresh and try again.');
    if(!sharedReview.canManage)throw new Error('Choose an active reviewer before linking.');
    verifyReviewProjectSetup(latest.profile,layouts);
    const source=sharedReview.state;
    await writeSharedProjectLink(source.folder,source.pack,sharedReview.actor,pin);
    if(!await sharedReview.sync({verify:true})||sharedReview.state.projectLinkConflict||projectPin?.hash!==pin.hash)
      throw new Error('The link was written but could not be verified. Refresh before completing.');
  }else{
    // Pin the exact published setup and retain the current solo workspace.
    verifyReviewProjectSetup(latest.profile,layouts);
    projectPin=pin;templates=layouts;layoutSetups=layoutSetupMap(activeSetups,layouts);
    await markLayoutsPublished(latest.profile,pin).catch(()=>{layoutDraftState='error';drawLayoutSaveState();});
    try{await rememberProfile({...latest.profile,projectRoot:root,projectPin:pin},undefined);}catch{/* The verified central publication remains available. */}
    storeSettings();scheduleCheckpoint();updateTemplateList();
  }
  project=target;publication=observedPublication=latest;
  await rememberSharedWorkspace({kind:'project',id:pin.projectId,name:pin.name,projectPin:pin,folder:root});
  updateProjectControls();
  message((shared?'Shared review':'Solo review')+' linked to '+pin.name+' · project v'+pin.version+'. Existing extraction, approvals and assignments retained.');
  return true;
}
ui['link-review-project'].onclick=()=>actOnProject(linkCurrentReviewToProject);
function completionReasons(readiness=currentReadiness(), compare=currentRegisterComparison()) {
  const reasons=submissionBlockers({rows:results,rules,readiness,expected,
    excludedCount:excludedLoads.size});
  reasons.push(...compare.blockers);
  if (progressiveIntake) reasons.unshift('Wait for all drawing batches to finish.');
  if (packageRunNeeded) reasons.unshift('Refresh the drawing packages after applying the latest rules.');
  if (sharedActive()) {
    const blocker=finalRegisterBlocker();
    if (blocker && (blocker!=='Resolve the outstanding drawing set readiness items first.' || !reasons.length)) reasons.unshift(blocker);
  } else {
    try { ensureDrawingChecksApplied(readRuleForm()); }
    catch (err) { reasons.unshift(err.message); }
  }
  return reasons;
}
const localLegacyCompletionDrafts=new Map();
function legacySharedCompletionDraft() {
  const pack=sharedActive()?sharedReview.state?.pack:null;
  if(!pack||submissionDetails)return null;
  // A replacement can advance a pack version without creating a new submission.
  const key='dcw-completion-draft:'+pack.id;
  const fallback=localLegacyCompletionDrafts.get(key)??{key};
  try{const data=JSON.parse(localStorage.getItem(key)||'null');
    return data&&typeof data.reference==='string'&&typeof data.purpose==='string'?{key,reference:data.reference.slice(0,100),purpose:data.purpose.slice(0,100)}:fallback;
  }catch{return fallback;}
}
function openCompleteSubmission() {
  if(rosterDraft.members.length&&!requireReviewer())return;
  if (busy || draftQaExporting || verifyingFinal || (sharedActive()&&!sharedReview.canManage)) return;
  if (!projectPin && sharedActive()) {
    message('Link this existing shared review to its project folder before completing.');
    return;
  }
  const {dialog,body,footer,status,show,close}=createManagementDialog('Complete submission',
    'Record QA completion centrally. This does not issue the drawings.','complete-submission-dialog');
  const reasons=completionReasons();
  const actor=el('input');actor.maxLength=100;actor.value=selectedReviewer();
  actor.disabled=sharedActive()||Boolean(actor.value);
  const label=el('input');label.maxLength=100;label.placeholder='e.g. Structures · Stage 4 · QA 02';
  const purpose=el('input');purpose.maxLength=100;purpose.placeholder='e.g. For coordination';
  const legacyDraft=legacySharedCompletionDraft();
  if(legacyDraft){label.value=legacyDraft.reference??'';purpose.value=legacyDraft.purpose??'';}
  if(submissionDetails){label.value=submissionDetails.reference;purpose.value=submissionDetails.purpose;label.readOnly=purpose.readOnly=sharedActive();
    const legacy=submissionDetails.milestone!==submissionDetails.reference?submissionDetails.milestone:'';
    if(legacy||submissionDetails.package)body.append(el('p',[legacy?'Previous milestone: '+legacy:'',submissionDetails.package?'Package: '+submissionDetails.package:''].filter(Boolean).join(' · '),'hint'));}
  label.required=true;
  function rememberDetails(){
    if(!label.value.trim())return true;
    if(sharedActive()){
      if(legacyDraft){
        const draft={key:legacyDraft.key,reference:label.value.trim(),purpose:purpose.value.trim()};
        localLegacyCompletionDrafts.set(legacyDraft.key,draft);
        try{localStorage.setItem(legacyDraft.key,JSON.stringify(draft));}catch{/* Retain it in this browser session if storage is disabled. */}
      }
      return true;
    }
    try{
      if(!submissionDetails||submissionDetails.reference!==label.value.trim()||submissionDetails.purpose!==purpose.value.trim()){
        submissionDetails=buildSubmissionDetails({reference:label.value,purpose:purpose.value,package:submissionDetails?.package??''},submissionDetails);
        paintSubmissionDetails();scheduleCheckpoint();
      }
      return true;
    }catch(error){status.textContent=error.message;return false;}
  }
  const back=()=>{if(!busy&&rememberDetails())dialog.close();};
  const local=el('input');local.type='file';local.accept='.xlsx,.csv';
  const showReasons=()=>{ const ul=el('ul');ul.append(...reasons.map(reason=>el('li',reason)));return ul; };
  body.append(el('p',(projectPin?projectPin.name+' · project v'+projectPin.version:profileName+' · Choose a folder when saving')+' · '+results.length+' drawings','hint'));
  if(!projectPin)body.append(el('p','Choose a dedicated local or network project folder when saving. Existing matching setup is reused, or the current setup is saved in a new project folder. This review stays solo; nothing is shared as a live review.','hint'));
  body.append(el('p','Passing checks and accepted exceptions are ready automatically. Saving records your final sign-off of the whole submission; it does not claim every sheet was manually reviewed.','hint'));
  if(!expected.length)body.append(el('p','Expected PDF list not supplied (optional). Completion covers the loaded drawing set; completeness against an independent list has not been checked.','hint'));
  if (reasons.length) body.append(el('p','Resolve these items before completing:'),showReasons());
  const identityFindings=submissionIdentityFindings(results);
  if(identityFindings.length){
    const details=el('details','','section-card');details.open=true;
    details.append(el('summary','Drawing identities to resolve · '+identityFindings.length),
      el('p','Each number must identify exactly one real drawing. Open its PDF to verify or correct the extracted number; if the PDF itself is wrong, upload the corrected drawing. Do not invent a number to complete QA. If the same drawing was accidentally included twice, remove the unintended copy from the drawing set.','hint'));
    const list=el('div','','management-table');
    const table=el('table'),head=el('thead'),heading=el('tr'),bodyRows=el('tbody');
    heading.append(...['Drawing number','Finding','Source PDF / page','Action'].map(text=>el('th',text)));head.append(heading);table.append(head,bodyRows);
    for(const finding of identityFindings){
      const tr=el('tr'),td=el('td');
      tr.append(el('td',finding.number||'(blank)'),el('td',finding.kind==='duplicate'?'Duplicate · '+finding.count+' sheets':finding.kind==='uncertain'?'Conflicting read':'Blank drawing number'),el('td',(finding.row.input.path||finding.row.input.name)+' · Page '+finding.row.number),td);
      const open=action('Open sheet',()=>{
        if(busy||!results.includes(finding.row)||!rememberDetails())return;
        dialog.close();
        if(sharedActive()&&sharedReview.onlyMine)sharedReview.setOnlyMine(false);
        selectedRow=finding.row;setStep('sheet');pickRow(finding.row,'number');
      });
      open.setAttribute('aria-label','Open '+finding.row.input.name+' page '+finding.row.number+' drawing number');
      td.append(open);
      if(!sharedActive()&&finding.kind==='duplicate'&&finding.row.input.pages===1){
        const remove=action('Remove PDF…',async()=>{
          if(busy||!results.includes(finding.row)||!rememberDetails())return;
          const count=await removeDocuments(new Set([finding.row.input.key]));
          if(count){dialog.close();message('Unintended duplicate removed from the drawing set. Reopen Complete submission to continue.');}
        });
        remove.classList.add('destructive-action');td.append(remove);
      }
      bodyRows.append(tr);
    }
    list.append(table);details.append(list);body.append(details);
  }
  const accepted=results.flatMap(row=>submissionExceptions(row).map(exception=>({row,exception})));
  if(accepted.length) {
    const details=el('details','','section-card');
    details.append(el('summary',accepted.length+' recorded exception(s) · included in QA completion'),
      el('p','Approved exceptions count as passed for completion. The original finding, approval, reason and time remain in the central record and final QA report. Saving completion confirms these exceptions; unnamed local decisions are attested by the completion reviewer.','hint'));
    const list=el('ul');list.append(...accepted.slice(0,50).map(({row,exception})=>el('li',(valueOf(row,'number')||row.input.name)+' · '+exception.severity+' · '+exception.finding+' · '+(exception.reviewer||'Local decision; completion reviewer attests')+(exception.reason?' · '+exception.reason:''))));
    if(accepted.length>50)list.append(el('li',String(accepted.length-50)+' more recorded in the final report.'));
    details.append(list);body.append(details);
  }
  body.append(field('Milestone / Submission ref (required)',label),field('Issue purpose (optional)',purpose),field('Completed by (self-declared)',actor));
  const compare=currentRegisterComparison();
  body.append(el('p','Register comparison: '+compare.label+'. '+(compare.mode==='optional'?
    'An optional comparison is recorded as a snapshot and does not block completion.':''),'hint'));
  if (compare.mode==='required' && !reasons.length && !referenceInput?.web)
    body.append(field('Re-select the current reference file to verify it has not changed',local));
  const complete=action('Save QA completion',async()=>{
    if (busy) return;
    if (!actor.value.trim()||!label.value.trim()) {status.textContent='Enter a milestone / submission ref and reviewer.';return;}
    if(!sharedActive()&&!selectedReviewer()&&!localReviewer.declare(actor.value,rosterDraft)){status.textContent='Use a valid reviewer name.';return;}
    if(!rememberDetails())return;
    busy=true; body.inert=true; close.disabled=complete.disabled=true; refresh();
    try {
      if(!projectPin&&!await linkCurrentReviewToProject()){status.textContent='Project folder was not linked. Nothing was completed.';return;}
      const connected=project ?? await openProject(await chooseProjectRoot('readwrite'));
      await ensureProjectWritable(connected.root);
      const latest=await latestPublication(connected);
      if (!latest || latest.projectId!==projectPin.projectId) throw new Error('This is not the published project folder for this drawing set.');
      project=connected; observedPublication=latest;
      const pin=projectPin;
      const original=latest.hash===pin.hash ? latest : await findPublication(connected,pin);
      const token=()=>JSON.stringify([sharedReview?.state.events,sharedReview?.state.replacements,sharedReview?.state.projectLinks]);
      if (sharedActive() && !await sharedReview.sync({verify:true})) throw new Error('Shared decisions could not be verified.');
      const sharedToken=sharedActive()?token():'';
      verifyReviewProjectSetup(original.profile);
      const pending=completionReasons();
      if (pending.length) throw new Error(pending.join(' '));
      let reference=null, referenceFile=null, refDigest='';
      async function verifyReference() {
        const state=currentRegisterComparison();
        if (!state.checked || state.status==='stale' || !baseline || !comparisonMapping) return;
        const fields=Object.keys(comparisonMapping.columns).sort();
        const canonicalReference=(rows,excluded)=>JSON.stringify([
          rows.map(r=>[r.sourceRow??null,...fields.map(key=>String(r[key]??''))]),[...excluded].sort(),
        ]);
        refDigest=await digest(canonicalReference(baseline,excludedReferenceNumbers));
        if (state.mode==='required') {
          referenceFile=referenceInput?.web ? await fetchReferenceFile(referenceInput.web,referenceInput.format) : local.files[0];
          if (!referenceFile) throw new Error('Choose the current reference file to verify it before completing.');
          if (referenceFile.name!==comparisonSource) throw new Error('This is not the reference file used in Compare. Reload it in Compare before completing.');
          const mapped=readMappedReference(await openReferenceRegister(referenceFile),comparisonMapping);
          if (await digest(canonicalReference(mapped.rows,mapped.excluded))!==refDigest) {
            referenceOutdated=true;
            throw new Error('The reference register changed. Reload it in Compare and review the new results. For a shared review, update and republish the drawing set.');
          }
        }
        const keys=new Set(submissionDrawings(results).map(d=>d.key));
        const compared=comparisonResults();
        reference={source:comparisonSource,readAt:referenceRead?.at??null,verifiedAt:state.mode==='required'?new Date().toISOString():null,digest:refDigest,
          mapping:comparisonMapping,rows:baseline.filter(r=>keys.has(drawingNumberKey(r.number))),outcomes:Object.fromEntries(Object.keys(drawingOutcomes).map(kind=>[kind,compared.drawings.filter(d=>d.kind===kind).length]))};
      }
      await verifyReference();
      if (latest.hash!==pin.hash && !window.confirm('Project setup v'+latest.version+' is available. Record completion against the pinned v'+pin.version+'? Cancel to update and rerun.')) return;
      const currentRegister=await listSubmissions(project,pin.projectId);
      if(currentRegister.unreadable) throw new Error('Some issue register records could not be read. Check the shared folder before completing.');
      const prior=new Map(latestDrawings(currentRegister.submissions).map(({drawing,submission})=>[drawing.key,submission.id]));
      const basis={projectId:pin.projectId,profileName:pin.name,profileVersion:pin.version,profileHash:pin.hash,
        ...(standardsPin?{standardsProfile:standardsPin}:{}),...(submissionDetails?{submissionDetails}:{}),name:label.value.trim(),purpose:purpose.value.trim(),drawings:submissionDrawings(results),
        rules,layouts:templates,expected:[...expected].sort(),reference,
        sharedReview:sharedActive()?{id:sharedReview.state.pack.id,version:sharedReview.state.pack.version}:null,
        ...(replacementHistory.length?{replacementHistory}:{})};
      // Identify the review basis independently of retry time and the rendering of its HTML evidence.
      const identity={...basis,drawings:basis.drawings.map(({exceptions,qaDisposition,reviewAcknowledgement,...drawing})=>drawing),reference:reference?{digest:refDigest,mapping:reference.mapping,outcomes:reference.outcomes}:null,
        findings:await digest(JSON.stringify(results.map(r=>[r.input.hash,r.number,r.issues,r.decisions,r.values])))};
      let saved;
      const submissionId=await digest(JSON.stringify(identity));
      basis.drawings=basis.drawings.map(d=>({...d,previousSubmission:prior.get(d.key)===submissionId?null:prior.get(d.key)??null}));
      status.textContent='Preparing and verifying the final QA report…';
      await downloadQaSnapshot(true,async html=>{
        if (sharedActive()) {
          if (!await sharedReview.sync({verify:true}) || token()!==sharedToken || !sharedReview.canManage)
            throw new Error('The shared review changed while generating the report. Reopen this dialogue and verify again.');
        }
        if (compare.mode==='required' && referenceInput?.web) await verifyReference();
        if (completionReasons().length) throw new Error('Drawing set is no longer ready. Nothing was completed.');
        saved=await saveSubmission(project,{basis,identity,actor:actor.value.trim(),html});
      },{id:submissionId.slice(0,12),actor:actor.value.trim(),submissionDetails:submissionDetails??{reference:label.value.trim(),purpose:purpose.value.trim()},exceptionCount:basis.drawings.reduce((sum,d)=>sum+d.exceptions.length,0),approvedCount:basis.drawings.reduce((sum,d)=>sum+d.exceptions.filter(e=>e.outcome==='approve').length,0)});
      dialog.close();
      message((saved.existing?'Already recorded':'QA complete')+' · '+basis.drawings.length+' drawings · '+saved.record.id.slice(0,12)+' · Not issued.');
    } catch (e) { status.textContent=e.name==='AbortError'?'Folder selection cancelled. Nothing was completed.':e.message; }
    finally { busy=false; body.inert=false; close.disabled=complete.disabled=false; ui.progress.hidden=true; refresh(); updateControls(); }
  },'primary');
  complete.disabled=Boolean(reasons.length);
  if (reasons.length) footer.append(action('Back to review',back)); else footer.append(complete);
  dialog.addEventListener('cancel',e=>{e.preventDefault();back();});
  show();
}
ui['complete-submission'].onclick=openCompleteSubmission;

ui['open-issue-register'].onclick=()=>{
  if (busy) return;
  if (!projectPin) {message('Open or link a published project folder to view its Issue Register.');return;}
  const {dialog,body,footer,status,show}=createManagementDialog('Drawing Issue Register',
    'QA-complete submissions only. These records do not confirm issue.','issue-register-dialog');
  const search=el('input');search.type='search';search.placeholder='Search drawing, revision, submission, milestone or package';
  search.setAttribute('aria-label','Search Issue Register');
  let submissions=[], mode='latest', page=0;
  const grid=el('div','','management-table submission-register-table');
  const next=action('Next page',()=>{page++;render();}),back=action('Previous page',()=>{page--;render();});
  const count=el('span','','hint');
  const latest=action('Latest by drawing',()=>{mode='latest';page=0;render();});
  const history=action('Submission history',()=>{mode='history';page=0;render();});
  const reportButton=record=>action('Download final QA report',async()=>{
    try {download('QA-'+record.id.slice(0,12)+'.html',await readSubmissionReport(project,record),'text/html;charset=utf-8');}
    catch(e){status.textContent=e.message;}
  });
  function render(){
    const term=canonical(search.value);
    const match=(r,d)=>[r.name,r.purpose,r.submissionDetails?.milestone,r.submissionDetails?.package,r.actor,r.id,d?.number,d?.title,d?.revision].some(v=>canonical(v).includes(term));
    const rows=mode==='latest'?latestDrawings(submissions).filter(({drawing,submission})=>match(submission,drawing)):
      submissions.filter(r=>match(r)||r.drawings.some(d=>match(r,d))).map(submission=>({submission}));
    latest.setAttribute('aria-pressed',String(mode==='latest'));
    history.setAttribute('aria-pressed',String(mode==='history'));
    const table=el('table'), head=el('thead'), headings=el('tr'), rowBody=el('tbody');
    headings.append(...(mode==='latest'?['Drawing','Revision','Milestone / Submission ref','QA completed','Report']:['Milestone / Submission ref','Package','Purpose','Drawings','QA completed','Report']).map(v=>el('th',v)));
    head.append(headings);table.append(head,rowBody);
    for(const {drawing,submission:r} of rows.slice(page*50,(page+1)*50)){
      const tr=el('tr'), td=el('td');
      const count=(drawing?[drawing]:r.drawings).reduce((sum,d)=>sum+(d.exceptions?.length??0),0);
      const date=new Date(r.completedAt).toLocaleString('en-GB')+' · '+r.actor+(count?' · '+count+' recorded exception'+(count===1?'':'s'):'');
      if(drawing) tr.append(el('td',drawing.number+' · '+drawing.title),el('td',drawing.revision||'—'),el('td',[submissionReference(r.submissionDetails,r.name),r.submissionDetails?.package].filter(Boolean).join(' · ')),el('td',date),td);
      else {
        const details=el('details');details.append(el('summary',r.drawings.length+' drawings'));
        const list=el('ul');
        details.addEventListener('toggle',()=>{if(details.open&&!list.childElementCount)list.append(...r.drawings.map(d=>el('li',d.number+' · '+(d.revision||'—')+(d.previousSubmission?' · Supersedes '+d.previousSubmission.slice(0,12):''))));});
        details.append(list);const drawingCell=el('td');drawingCell.append(details);
        tr.append(el('td',submissionReference(r.submissionDetails,r.name)+' · project v'+r.profileVersion+(r.standardsProfile?' · '+r.standardsProfile.name+' v'+r.standardsProfile.revision:'')+' · '+r.id.slice(0,12)),el('td',r.submissionDetails?.package||'—'),el('td',r.purpose||'—'),drawingCell,el('td',date),td);
      }
      td.append(reportButton(r));rowBody.append(tr);
    }
    count.textContent=rows.length?((page*50+1)+'–'+Math.min((page+1)*50,rows.length)+' of '+rows.length):'0 results';
    back.disabled=!page;next.disabled=(page+1)*50>=rows.length;
    grid.replaceChildren(rows.length?table:el('p','No matching entries.'));
  }
  async function load() {
    status.textContent='Reading completed submissions…';
    try {
      if (!project) await loadSharedProject(await chooseProjectRoot(),'reconnect');
      const data=await listSubmissions(project,projectPin.projectId);
      submissions=data.submissions;page=0;
      status.textContent=data.unreadable?data.unreadable+' record(s) could not be read. Check the shared folder.':'';
      render();
    } catch(e){status.textContent=e.name==='AbortError'?'Project folder not connected.':e.message;}
  }
  dialog.addEventListener('cancel',event=>{event.preventDefault();dialog.close();});
  search.oninput=()=>{page=0;render();};
  body.append(group(latest,history,action('Refresh',load)),search,grid);
  footer.append(count,back,next);
  render(); show(); void load();
};

const previousSubmissionCompare=installPreviousSubmissionCompare({
  ui,
  getState(){
    const readiness=currentReadiness();
    return {projectId:projectPin?.projectId,busy:busy||sharedActive()&&!sharedReview.actor,
      rows:results.filter(sharedViewScope),fullScope:!sharedActive()||(sharedReview.canManage&&!sharedReview.onlyMine),
      incomplete:Boolean(progressRun||readiness.coverage.incomplete||readiness.unassigned||readiness.missingPdfs.length),
      canOpen:row=>Boolean(row&&documents.has(row.input.key))};
  },
  async loadRecords(projectId){
    if(!projectPin||projectPin.projectId!==projectId)throw new Error('The selected project changed.');
    if(!project)await loadSharedProject(await chooseProjectRoot(),'reconnect');
    if(projectPin?.projectId!==projectId)throw new Error('The selected project changed.');
    return listSubmissions(project,projectId);
  },
  onTabChange(){setComparePdfOpen(false);drawComparisonResults();},
  onOpenPdf(row,trigger){openComparisonPdf(row,undefined,trigger);},
  exportCsv(name,rows){download(name,toCsv(rows),'text/csv;charset=utf-8');},
  async exportWorkbook(record,model) {
    if(busy||sharedActive()&&!sharedReview.actor)return;
    busy=true;refresh();
    try{
      await downloadComparisonWorkbook(createPreviousComparisonWorkbook(model,record,exportCoverage(scopedExportCoverage(currentCoverage(),model.fullScope))),
        (sharedActive()?'draft-':'')+'previous-submission-'+record.id.slice(0,12));
    }catch(error){message('Could not export the previous submission comparison. '+error.message);}
    finally{busy=false;refresh();}
  },
});

document.body.classList.add('choosing-project');
ui['project-launch'].hidden = false;
loadTemplate(newTemplate());
drawRuleForm();
setStep('template');

readPdfFolderSources().then(saved=>{pdfFolderSources=Array.isArray(saved)?saved:[];updateControls();}).catch(()=>{pdfFolderSaveProblem=true;});
readCheckpoint().then(saved => {
  checkpointAvailable = true;
  checkpoint = saved;
  ui.recovery.hidden = !saved;
  updateProjectControls();
  paintReviewSave();
}).catch(() => {checkpointError='Not saved · use Recovery options';paintReviewSave();message('Automatic checkpoints are unavailable. You can open or save a review backup manually.');});

readRecentSharedWorkspaces().then(saved=>{recentSharedWorkspaces=Array.isArray(saved)?saved:[];drawRecentProjects();updateProjectControls();}).catch(()=>{});
readProfiles().catch(() => []).then(async saved => {
  profiles = Array.isArray(saved) ? saved : [];
  try {
    await adoptProfilePeople(...profiles.filter(item => !item.archived).map(item => item.reviewRoster));
    directoryLoaded = true;
  } catch { /* Portable profiles still carry their own team. */ }
  drawProfiles();
}).catch(() => drawProfiles());
void loadStandards().catch(()=>{});
installHelp();
