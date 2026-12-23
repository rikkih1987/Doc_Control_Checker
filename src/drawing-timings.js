export function createDrawingTimings(mode, files, discovery = null, now = () => performance.now()) {
  const start = now(), stats = new Map();
  let first = null, finished, firstVisible = null, textDone=null;
  function record(label, ms) {
    if (finished !== undefined) return;
    const stat = stats.get(label) ?? { count:0, total:0, max:0 };
    stat.count++;
    stat.total += ms;
    stat.max = Math.max(stat.max,ms);
    stats.set(label,stat);
  }
  async function measure(label, work) {
    const time = now();
    try { return await work(); }
    finally { record(label,now()-time); }
  }
  function review(work) {
    const time = now();
    try { return work(); }
    finally { record('reviewUpdate', now()-time); }
  }
  return {
    measure, review, record,
    textPassComplete(){textDone??=now()-start;},
    firstReady() { first ??= now() - start; },
    firstShown() { firstVisible ??= now() - start; },
    finish(counts) {
      finished = now();
      const round = value => value === null ? null : Math.round(value);
      return {
        version:1, mode, files, discovery,
        processingMs:round(finished-start), endToEndMs:round(finished-start+(discovery?.elapsedMs ?? 0)),
        firstSheetReadyMs:round(first), nativeTextPassMs:round(textDone),
        firstReviewAvailableMs:round(firstVisible === null ? null : firstVisible+(discovery?.elapsedMs ?? 0)),
        ...counts,
        stages:Object.fromEntries([...stats].map(([label,s]) => [label,{
          count:s.count, totalMs:round(s.total), maxMs:round(s.max),
        }])),
        notes:'Stage totals are summed task times and can overlap. Folder picker time includes user interaction. No filenames, paths or drawing data are included.',
      };
    },
  };
}
