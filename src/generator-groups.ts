import type { GeneratorTab } from './generator-tabs';
export type GeneratorProjectGroup = { id: string; name: string; folderId?: string; closed: boolean; tabs: GeneratorTab[]; labels: Record<string,string> };
// Designers organize projects explicitly; names never imply campaign metadata.
export function buildGeneratorGroups(_tabs: readonly GeneratorTab[]): GeneratorProjectGroup[] { return []; }
