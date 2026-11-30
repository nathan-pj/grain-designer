import { MAIN_GENERATOR_TAB_ID, type GeneratorFolder, type GeneratorTab } from './generator-tabs';
import type { Asset, Run } from './types';

export type ProjectSort = 'recent' | 'name' | 'newest' | 'oldest';

export type ProjectSummary = {
  tabId: string;
  thumbnail?: Asset;
  imageCount: number;
  activeCount: number;
  failedCount: number;
  createdAt?: string;
  activityAt?: string;
  folderPath: string[];
  folderIds: string[];
  searchText: string;
};

type RunSummary = {
  thumbnail?: Asset;
  thumbnailTime: number;
  imageIds: Set<string>;
  activeCount: number;
  failedCount: number;
  firstRunAt?: string;
  activityAt?: string;
};

const time = (value?: string): number => {
  if (!value) return 0;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
};

function later(a?: string, b?: string): string | undefined {
  return time(b) > time(a) ? b : a;
}

function emptyRunSummary(): RunSummary {
  return { thumbnailTime: -1, imageIds: new Set(), activeCount: 0, failedCount: 0 };
}

/** Summarize the library in one pass rather than rescanning every run for every project. */
export function buildProjectSummaries(
  tabs: readonly GeneratorTab[],
  folders: readonly GeneratorFolder[],
  runs: readonly Run[],
  assets: Readonly<Record<string, Asset>>,
): Map<string, ProjectSummary> {
  const runSummaries = new Map<string, RunSummary>();
  const allRuns = emptyRunSummary();
  runSummaries.set(MAIN_GENERATOR_TAB_ID, allRuns);

  for (const run of runs) {
    if (run.kind === 'upscale') continue;
    let projectRuns: RunSummary | undefined;
    if (run.generatorTabId && run.generatorTabId !== MAIN_GENERATOR_TAB_ID) {
      projectRuns = runSummaries.get(run.generatorTabId);
      if (!projectRuns) {
        projectRuns = emptyRunSummary();
        runSummaries.set(run.generatorTabId, projectRuns);
      }
    }
    const targets = projectRuns ? [allRuns, projectRuns] : [allRuns];
    for (const summary of targets) {
      if (time(run.createdAt) && (!summary.firstRunAt || time(run.createdAt) < time(summary.firstRunAt))) {
        summary.firstRunAt = run.createdAt;
      }
      summary.activityAt = later(summary.activityAt, run.createdAt);
    }

    for (const job of run.jobs) {
      // Hiding a pending card does not cancel its work. Keep that activity visible in navigation.
      if (job.status === 'queued' || job.status === 'generating') {
        for (const summary of targets) summary.activeCount += 1;
      }
      const asset = job.assetId ? assets[job.assetId] : undefined;
      if (job.hiddenAt || asset?.deletedAt) continue;
      for (const summary of targets) {
        if (job.status === 'failed' || job.status === 'interrupted') summary.failedCount += 1;
        if (!asset) continue;
        summary.imageIds.add(asset.id);
        summary.activityAt = later(summary.activityAt, asset.createdAt);
        const assetTime = time(asset.createdAt) || time(run.createdAt);
        if (assetTime > summary.thumbnailTime) {
          summary.thumbnail = asset;
          summary.thumbnailTime = assetTime;
        }
      }
    }
  }

  const foldersById = new Map(folders.map(folder => [folder.id, folder]));
  const pathCache = new Map<string, GeneratorFolder[]>();
  function folderPath(folderId: string, ancestors = new Set<string>()): GeneratorFolder[] {
    const cached = pathCache.get(folderId);
    if (cached) return cached;
    const folder = foldersById.get(folderId);
    if (!folder || ancestors.has(folderId)) return [];
    const nextAncestors = new Set(ancestors).add(folderId);
    const path = [...(folder.parentId ? folderPath(folder.parentId, nextAncestors) : []), folder];
    pathCache.set(folderId, path);
    return path;
  }

  const summaries = new Map<string, ProjectSummary>();
  for (const tab of tabs) {
    const summary = runSummaries.get(tab.id);
    const path = tab.folderId ? folderPath(tab.folderId) : [];
    const reference = tab.draft.referenceIds.map(id => assets[id]).find(asset => asset && !asset.deletedAt);
    const createdAt = time(tab.createdAt) ? tab.createdAt : summary?.firstRunAt;
    const activityAt = later(later(summary?.activityAt, createdAt), tab.updatedAt);
    summaries.set(tab.id, {
      tabId: tab.id,
      thumbnail: summary?.thumbnail ?? reference,
      imageCount: summary?.imageIds.size ?? 0,
      activeCount: summary?.activeCount ?? 0,
      failedCount: summary?.failedCount ?? 0,
      createdAt,
      activityAt,
      folderPath: path.map(folder => folder.name),
      folderIds: path.map(folder => folder.id),
      searchText: [tab.name, tab.draft.prompt, ...path.map(folder => folder.name)].join(' ').toLocaleLowerCase(),
    });
  }
  return summaries;
}

/** Every term can appear anywhere in the name, prompt, or containing folder path. */
export function matchesProjectSearch(tab: GeneratorTab, summary: ProjectSummary | undefined, query: string): boolean {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const text = summary?.searchText ?? `${tab.name} ${tab.draft.prompt}`.toLocaleLowerCase();
  return terms.every(term => text.includes(term));
}

const nameOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Pinned projects lead every sort; undated legacy drafts remain undated and sort last. */
export function sortProjectTabs(
  tabs: readonly GeneratorTab[],
  summaries: ReadonlyMap<string, ProjectSummary>,
  sort: ProjectSort,
): GeneratorTab[] {
  const originalOrder = new Map(tabs.map((tab, index) => [tab.id, index]));
  return [...tabs].sort((a, b) => {
    const pinned = Number(!!b.pinned) - Number(!!a.pinned);
    if (pinned) return pinned;
    if (sort !== 'name') {
      const left = summaries.get(a.id);
      const right = summaries.get(b.id);
      const aTime = time(sort === 'recent' ? left?.activityAt : left?.createdAt);
      const bTime = time(sort === 'recent' ? right?.activityAt : right?.createdAt);
      if (!aTime && bTime) return 1;
      if (aTime && !bTime) return -1;
      const chronological = sort === 'oldest' ? aTime - bTime : bTime - aTime;
      if (chronological) return chronological;
    }
    const byName = nameOrder.compare(a.name, b.name);
    return byName || (originalOrder.get(a.id) ?? 0) - (originalOrder.get(b.id) ?? 0);
  });
}
