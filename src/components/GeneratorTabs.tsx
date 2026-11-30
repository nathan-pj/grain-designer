import { preferences } from '../preferences';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Archive, ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus, Grid2X2, Image, Layers, LoaderCircle, MoreHorizontal, PanelLeftClose, Pin, Plus, Search, X } from 'lucide-react';
import { MAIN_GENERATOR_TAB_ID, type GeneratorFolder, type GeneratorTab } from '../generator-tabs';
import type { GeneratorProjectGroup } from '../generator-groups';
import { buildProjectSummaries, matchesProjectSearch, sortProjectTabs, type ProjectSort } from '../generator-navigation';
import type { Asset, Run } from '../types';

type Props = {
  tabs: GeneratorTab[]; folders: GeneratorFolder[]; activeId: string; runs: Run[]; assets: Record<string, Asset>;
  groups: GeneratorProjectGroup[]; activeGroupId?: string; selectGroup: (id: string) => void;
  select: (id: string) => void; add: (folderId?: string) => void; close: (id: string) => void; reopen: (id: string) => void;
  rename: (id: string, name: string) => void; pin: (id: string) => void;
  renameFolder: (id: string, name: string) => void; deleteFolder: (id: string) => void;
  addFolder: (parentId?: string) => string; setFolderOpen: (id: string, open: boolean) => void;
  moveToFolder: (tabId: string, folderId?: string) => void; moveFolder: (folderId: string, parentId?: string) => void;
  createFolder: (sourceTabId: string, targetTabId: string) => void; hide: () => void; show: () => void;
};
type View = 'projects' | 'folders' | 'archived';
type Menu = { kind: 'project' | 'folder'; id: string; x: number; y: number };

export default function GeneratorTabs(p: Props) {
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);
  const [view, setView] = useState<View>(() => preferences.getItem('grain-project-view') === 'folders' ? 'folders' : 'projects');
  const [sort, setSort] = useState<ProjectSort>(() => {
    const saved = preferences.getItem('grain-project-sort');
    return ['recent', 'name', 'newest', 'oldest'].includes(saved || '') ? saved as ProjectSort : 'recent';
  });
  const [editing, setEditing] = useState<{ kind: 'project' | 'folder'; id: string } | null>(null);
  const [name, setName] = useState('');
  const [drag, setDrag] = useState<{ kind: 'project' | 'folder'; id: string } | null>(null);
  const [drop, setDrop] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    try { const saved = JSON.parse(preferences.getItem('grain-project-groups-open') || '{}'); return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}; } catch { return {}; }
  });
  const searchInput = useRef<HTMLInputElement>(null), nameInput = useRef<HTMLInputElement>(null), menuRef = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const summaries = useMemo(() => buildProjectSummaries(p.tabs, p.folders, p.runs, p.assets), [p.tabs, p.folders, p.runs, p.assets]);
  const projects = p.tabs.filter(t => t.id !== MAIN_GENERATOR_TAB_ID);
  const open = projects.filter(t => !t.closed), archived = projects.filter(t => t.closed);
  const searching = !!search.trim();
  const visible = sortProjectTabs((searching ? projects : view === 'archived' ? archived : open).filter(t => matchesProjectSearch(t, summaries.get(t.id), search)), summaries, sort);
  const knownFolders = new Set(p.folders.map(f => f.id));
  const main = summaries.get(MAIN_GENERATOR_TAB_ID);
  const groupByTab = new Map(p.groups.flatMap(group => group.tabs.map(tab => [tab.id, group] as const)));
  const selectedGroup = p.groups.find(group => group.id === p.activeGroupId);
  const revealedGroupId = p.activeGroupId || groupByTab.get(p.activeId)?.id;
  const currentTabId = selectedGroup?.tabs[0]?.id || p.activeId;
  const openGroupCount = new Set(open.map(tab => groupByTab.get(tab.id)?.id || tab.id)).size;

  useEffect(() => { preferences.setItem('grain-project-sort', sort); }, [sort]);
  useEffect(() => { preferences.setItem('grain-project-groups-open', JSON.stringify(expandedGroups)); }, [expandedGroups]);
  useEffect(() => {
    if (revealedGroupId) setExpandedGroups(current => current[revealedGroupId] ? current : { ...current, [revealedGroupId]: true });
  }, [revealedGroupId]);
  useEffect(() => { if (view !== 'archived') preferences.setItem('grain-project-view', view); }, [view]);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
    if (view === 'folders' && !search.trim()) requestAnimationFrame(() => list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  }, [view, search, sort]);
  useEffect(() => { if (editing) nameInput.current?.select(); }, [editing]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); p.show(); requestAnimationFrame(() => { searchInput.current?.focus(); searchInput.current?.select(); });
      }
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [p.show]);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector('button')?.focus();
    const dismiss = (e: PointerEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(null); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('pointerdown', dismiss); window.addEventListener('keydown', escape);
    return () => { window.removeEventListener('pointerdown', dismiss); window.removeEventListener('keydown', escape); };
  }, [menu]);
  useEffect(() => {
    // Opening through MCP or search also reveals every containing folder.
    if (!p.activeGroupId && p.tabs.find(t=>t.id===p.activeId && !t.closed) && view==='archived') setView('projects');
    const path = summaries.get(currentTabId)?.folderIds || [];
    path.forEach(id => { if (!p.folders.find(f => f.id === id)?.open) p.setFolderOpen(id, true); });
    requestAnimationFrame(() => list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  }, [p.activeId, p.activeGroupId]);

  function beginRename(kind: 'project' | 'folder', id: string, currentName: string) {
    setMenu(null); setEditing({ kind, id }); setName(currentName);
  }
  function finishRename() {
    if (editing?.kind === 'project') p.rename(editing.id, name);
    if (editing?.kind === 'folder') p.renameFolder(editing.id, name);
    setEditing(null);
  }
  function nameField(kind: 'project' | 'folder', id: string) {
    return <input ref={nameInput} className="project-rename" aria-label={kind === 'project' ? 'Project name' : 'Folder name'} value={name} maxLength={80} onChange={e => setName(e.target.value)} onBlur={finishRename} onKeyDown={e => {
      e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); finishRename(); } if (e.key === 'Escape') setEditing(null);
    }}/>;
  }
  function showMenu(e: React.MouseEvent, kind: Menu['kind'], id: string) {
    e.preventDefault(); e.stopPropagation();
    setMenu({ kind, id, x: Math.max(8, Math.min(e.clientX, window.innerWidth - 232)), y: Math.max(8, Math.min(e.clientY, window.innerHeight - 260)) });
  }
  function startDrag(e: React.DragEvent, kind: 'project' | 'folder', id: string) {
    setDrag({ kind, id }); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${kind}:${id}`);
  }
  function clearDrag() { setDrag(null); setDrop(null); }
  function dropOn(e: React.DragEvent, kind: 'project' | 'folder' | 'root', id?: string) {
    e.preventDefault(); e.stopPropagation(); if (!drag) return;
    if (kind === 'root') { if (drag.kind === 'project') p.moveToFolder(drag.id); else p.moveFolder(drag.id); }
    if (kind === 'folder' && id && drag.id !== id) {
      if (drag.kind === 'project') p.moveToFolder(drag.id, id); else p.moveFolder(drag.id, id);
      p.setFolderOpen(id, true);
    }
    if (kind === 'project' && id && drag.kind === 'project' && drag.id !== id) {
      p.createFolder(drag.id, id); setView('folders'); setQuery('');
    }
    clearDrag();
  }
  function dragOver(e: React.DragEvent, id: string, kind: 'project' | 'folder' | 'root') {
    if (!drag || drag.id === id || (kind === 'project' && drag.kind === 'folder')) return;
    e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; setDrop(id);
  }
  function choose(tab: GeneratorTab) {
    if (tab.closed) { p.reopen(tab.id); setView('projects'); } else p.select(tab.id);
    if (matchMedia('(max-width: 900px)').matches) p.hide();
  }
  function rowKeys(e: React.KeyboardEvent, tab?: GeneratorTab) {
    if (e.key === 'F2' && tab) { e.preventDefault(); beginRename('project', tab.id, tab.name); }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault(); const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('.project-open, .project-family-open') || [])];
    const at = buttons.indexOf(e.currentTarget as HTMLButtonElement), next = buttons[at + (e.key === 'ArrowDown' ? 1 : -1)]; next?.focus();
  }
  function projectRow(tab: GeneratorTab, label = tab.name, grouped = false) {
    const s = summaries.get(tab.id), path = grouped ? '' : s?.folderPath.join(' / ');
    const count = s?.imageCount || 0;
    const active = !p.activeGroupId && tab.id === p.activeId;
    return <div key={tab.id} className={`project-row ${active ? 'is-active' : ''} ${drag?.id === tab.id ? 'is-dragging' : ''} ${drop === tab.id ? 'is-drop-target' : ''}`} data-project-id={tab.id}
      draggable={!editing && !tab.closed} onDragStart={e => startDrag(e, 'project', tab.id)} onDragEnd={clearDrag}
      onDragOver={e => dragOver(e, tab.id, 'project')} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }} onDrop={e => dropOn(e, 'project', tab.id)}
      onContextMenu={e => showMenu(e, 'project', tab.id)}>
      {editing?.kind === 'project' && editing.id === tab.id ? nameField('project', tab.id) : <button className="project-open" aria-label={grouped ? `${tab.name} · ${count} ${count === 1 ? 'image' : 'images'}` : undefined} aria-current={active ? 'page' : undefined} title={[tab.name, path].filter(Boolean).join('\n')} onClick={() => choose(tab)} onDoubleClick={() => beginRename('project', tab.id, tab.name)} onKeyDown={e => rowKeys(e, tab)}>
        <span className="project-preview">{s?.thumbnail ? <img src={s.thumbnail.thumbnail} alt="" loading="lazy" draggable={false}/> : <Image size={18}/>}</span>
        <span className="project-copy"><span className="project-label">{label}</span><span className="project-meta">{tab.closed ? 'Archived · ' : ''}{path ? `${path} · ` : ''}{count} {count === 1 ? 'image' : 'images'}</span></span>
        <span className="project-indicators">{tab.pinned && <Pin size={12} aria-label="Pinned"/>}{!!s?.activeCount && <span className="project-activity" title={`${s.activeCount} generating`}><LoaderCircle size={13} className="spin"/><span>{s.activeCount}</span></span>}{!s?.activeCount && !!s?.failedCount && <span className="project-failed" title={`${s.failedCount} failed images`}>!</span>}</span>
      </button>}
      <button className="project-more" aria-label={`Actions for ${tab.name}`} title="Project actions" onClick={e => showMenu(e, 'project', tab.id)}><MoreHorizontal size={16}/></button>
    </div>;
  }
  function chooseGroup(group: GeneratorProjectGroup) {
    setExpandedGroups(current => ({ ...current, [group.id]: true })); p.selectGroup(group.id);
    if (matchMedia('(max-width: 900px)').matches) p.hide();
  }
  function groupRow(group: GeneratorProjectGroup, members: GeneratorTab[]) {
    const entries = group.tabs.map(tab => summaries.get(tab.id));
    const count = entries.reduce((sum, s) => sum + (s?.imageCount || 0), 0);
    const activeCount = entries.reduce((sum, s) => sum + (s?.activeCount || 0), 0);
    const failedCount = entries.reduce((sum, s) => sum + (s?.failedCount || 0), 0);
    const preview = entries.flatMap(s => s?.thumbnail ? [s.thumbnail] : []).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const path = entries[0]?.folderPath.join(' / ');
    const expanded = searching || !!expandedGroups[group.id];
    return <div key={group.id} className="project-family">
      <div className={`project-family-row ${p.activeGroupId === group.id ? 'is-active' : ''}`}>
        <button className="folder-disclosure" aria-label={`${expanded ? 'Collapse' : 'Expand'} ${group.name} variations`} aria-expanded={expanded} disabled={searching} onClick={() => setExpandedGroups(current => ({ ...current, [group.id]: !expanded }))}>{expanded ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button>
        <button className="project-family-open" aria-label={`Open ${group.name} group${group.closed ? ' · Archived' : ''}`} aria-current={p.activeGroupId === group.id ? 'page' : undefined} title={[group.name, path].filter(Boolean).join('\n')} onClick={() => chooseGroup(group)} onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setExpandedGroups(current => ({ ...current, [group.id]: e.key === 'ArrowRight' })); } else rowKeys(e);
        }}>
          <span className="project-preview">{preview ? <img src={preview.thumbnail} alt="" loading="lazy" draggable={false}/> : <Layers size={18}/>}</span>
          <span className="project-copy"><span className="project-label">{group.name}</span><span className="project-meta">{group.closed ? 'Archived · ' : ''}{group.tabs.length} variations · {count} {count === 1 ? 'image' : 'images'}</span>{view !== 'folders' && path && <span className="project-meta">{path}</span>}</span>
          <span className="project-indicators">{group.tabs.some(tab => tab.pinned) && <Pin size={12} aria-label="Pinned"/>}{!!activeCount && <span className="project-activity" title={`${activeCount} generating`}><LoaderCircle size={13} className="spin"/><span>{activeCount}</span></span>}{!activeCount && !!failedCount && <span className="project-failed" title={`${failedCount} failed images`}>!</span>}</span>
        </button>
      </div>
      {expanded && <div className="project-family-children">{group.tabs.filter(tab => members.some(member => member.id === tab.id)).map(tab => projectRow(tab, group.labels[tab.id], true))}</div>}
    </div>;
  }
  function projectItems(tabs: GeneratorTab[]): React.ReactNode[] {
    const shown = new Set<string>();
    return tabs.flatMap(tab => {
      const group = groupByTab.get(tab.id);
      if (!group) return [projectRow(tab)];
      if (shown.has(group.id)) return [];
      shown.add(group.id); return [groupRow(group, tabs)];
    });
  }
  function folderRow(folder: GeneratorFolder, depth = 0): React.ReactNode {
    const children = p.folders.filter(f => f.parentId === folder.id).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const tabs = visible.filter(t => t.folderId === folder.id);
    const count = open.filter(t => summaries.get(t.id)?.folderIds.includes(folder.id)).length;
    const containsActive = summaries.get(currentTabId)?.folderIds.includes(folder.id);
    const family = p.groups.find(group => group.folderId === folder.id && !group.closed && group.name.toLocaleLowerCase() === folder.name.toLocaleLowerCase() && group.tabs.length === tabs.length && !children.length);
    return <div key={folder.id} className={`project-folder ${drop === folder.id ? 'is-drop-target' : ''}`} style={{ '--folder-depth': Math.min(depth, 5) } as React.CSSProperties}
      onDragOver={e => dragOver(e, folder.id, 'folder')} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrop(null); }} onDrop={e => dropOn(e, 'folder', folder.id)}>
      <div className={`project-folder-row ${containsActive ? 'contains-active' : ''} ${family ? 'project-family-folder' : ''} ${family && p.activeGroupId === family.id ? 'is-active' : ''}`} draggable={!editing} onDragStart={e => { e.stopPropagation(); startDrag(e, 'folder', folder.id); }} onDragEnd={clearDrag} onContextMenu={e => showMenu(e, 'folder', folder.id)}>
        <button className="folder-disclosure" aria-label={`${folder.open ? 'Collapse' : 'Expand'} ${folder.name}`} aria-expanded={folder.open} onClick={() => p.setFolderOpen(folder.id, !folder.open)}>{folder.open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}</button>
        {editing?.kind === 'folder' && editing.id === folder.id ? nameField('folder', folder.id) : <button className="folder-open" aria-current={family && p.activeGroupId === family.id ? 'page' : undefined} onClick={() => { p.setFolderOpen(folder.id, true); if (family) chooseGroup(family); }} onDoubleClick={() => p.setFolderOpen(folder.id, true)} title={folder.name} onKeyDown={e => { if (e.key === 'F2') beginRename('folder', folder.id, folder.name); }}>
          {folder.open ? <FolderOpen size={16}/> : <Folder size={16}/>}<span>{folder.name}</span><small>{count}</small>
        </button>}
        <button className="project-more" aria-label={`Actions for folder ${folder.name}`} onClick={e => showMenu(e, 'folder', folder.id)}><MoreHorizontal size={16}/></button>
      </div>
      {folder.open && <div className="project-folder-children">{children.map(f => folderRow(f, depth + 1))}{family ? family.tabs.map(tab => projectRow(tab, family.labels[tab.id], true)) : projectItems(tabs)}{!children.length && !tabs.length && <span className="project-folder-empty">Empty folder</span>}</div>}
    </div>;
  }
  const targetTab = menu?.kind === 'project' ? p.tabs.find(t => t.id === menu.id) : undefined;
  const targetFolder = menu?.kind === 'folder' ? p.folders.find(f => f.id === menu.id) : undefined;
  const folderName = (f: GeneratorFolder): string => {
    const names = [f.name], seen = new Set([f.id]); let parent = p.folders.find(pf => pf.id === f.parentId);
    while (parent && !seen.has(parent.id)) { seen.add(parent.id); names.unshift(parent.name); parent = p.folders.find(pf => pf.id === parent?.parentId); } return names.join(' / ');
  };
  const destinations = p.folders.filter(f => {
    if (!targetFolder) return true;
    let cursor: GeneratorFolder | undefined = f; const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) { if (cursor.id === targetFolder.id) return false; seen.add(cursor.id); cursor = p.folders.find(pf => pf.id === cursor?.parentId); } return true;
  }).sort((a, b) => folderName(a).localeCompare(folderName(b)));

  return <aside className="project-sidebar" aria-label="Image projects">
    <header className="project-sidebar-heading"><h2>Projects <span>{openGroupCount}</span></h2><div><button aria-label="New folder" title="New folder" onClick={() => { setView('folders'); setQuery(''); const id = p.addFolder(); beginRename('folder', id, 'New folder'); }}><FolderPlus size={17}/></button><button aria-label="Hide projects" title="Hide projects" onClick={p.hide}><PanelLeftClose size={17}/></button></div></header>
    <button className="new-project" onClick={() => { setQuery(''); setView('projects'); p.add(); }}><Plus size={17}/><span>New project</span></button>
    <div className="project-search"><Search size={16}/><input ref={searchInput} type="search" aria-label="Search projects by name, prompt or folder" placeholder="Search projects" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setQuery(''); } if (e.key === 'ArrowDown') { e.preventDefault(); list.current?.querySelector<HTMLButtonElement>('.project-open, .project-family-open')?.focus(); } }}/>{query ? <button aria-label="Clear project search" onClick={() => { setQuery(''); searchInput.current?.focus(); }}><X size={13}/></button> : <kbd>⌘K</kbd>}</div>
    <div className="project-browser-controls"><div className="project-views" aria-label="Project view"><button aria-pressed={view !== 'folders' && view !== 'archived'} onClick={() => { setView('projects'); setQuery(''); }}>Projects</button><button aria-pressed={view === 'folders'} onClick={() => { setView('folders'); setQuery(''); }}>Folders</button></div><label><span className="sr-only">Sort projects</span><select aria-label="Sort projects" value={sort} onChange={e => setSort(e.target.value as ProjectSort)}><option value="recent">Recent</option><option value="name">Name A–Z</option><option value="newest">Newest</option><option value="oldest">Oldest</option></select></label></div>
    <div className="project-browser-list" ref={list}>
      {!searching && view !== 'archived' && <button className={`all-images-row ${!p.activeGroupId && p.activeId === MAIN_GENERATOR_TAB_ID ? 'is-active' : ''} ${drop === 'root' ? 'is-drop-target' : ''}`} aria-current={!p.activeGroupId && p.activeId === MAIN_GENERATOR_TAB_ID ? 'page' : undefined} title="All generated images. Drop a project or folder here to move it to the top level." onClick={() => { p.select(MAIN_GENERATOR_TAB_ID); if (matchMedia('(max-width: 900px)').matches) p.hide(); }} onDragOver={e => dragOver(e, 'root', 'root')} onDrop={e => dropOn(e, 'root')} onDragLeave={() => setDrop(null)}><Grid2X2 size={17}/><span>All images</span><small>{main?.imageCount || 0}</small></button>}
      {searching && <div className="project-search-count" role="status">{visible.length} {visible.length === 1 ? 'result' : 'results'}</div>}
      {view === 'folders' && !searching ? <>{p.folders.filter(f => !f.parentId || !knownFolders.has(f.parentId)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(f => folderRow(f))}{visible.some(t => !t.folderId || !knownFolders.has(t.folderId)) && <div className="project-group-label">Unfiled</div>}{projectItems(visible.filter(t => !t.folderId || !knownFolders.has(t.folderId)))}</> : projectItems(visible)}
      {!visible.length && !(view === 'folders' && p.folders.length && !searching) && <div className="project-list-empty"><span>{searching ? 'No matching projects' : view === 'archived' ? 'No archived projects' : 'No projects yet'}</span>{searching && <button onClick={() => setQuery('')}>Clear search</button>}</div>}
    </div>
    <button className={`project-archive-button ${view === 'archived' ? 'is-active' : ''}`} aria-pressed={view === 'archived'} onClick={() => { setView(view === 'archived' ? 'projects' : 'archived'); setQuery(''); }}><Archive size={16}/><span>Archived</span><small>{archived.length}</small></button>
    {menu && (targetTab || targetFolder) && <div ref={menuRef} className="project-context-menu" role="menu" aria-label="Project actions" style={{ left: menu.x, top: menu.y }}>
      <button role="menuitem" onClick={() => beginRename(menu.kind, menu.id, targetTab?.name || targetFolder!.name)}>Rename</button>
      {targetTab && <button role="menuitem" onClick={() => { p.pin(targetTab.id); setMenu(null); }}>{targetTab.pinned ? 'Unpin' : 'Pin to top'}</button>}
      <label>Move to folder<select aria-label="Move to folder" value={targetTab?.folderId || targetFolder?.parentId || ''} onChange={e => { if (targetTab) p.moveToFolder(targetTab.id, e.target.value || undefined); else p.moveFolder(targetFolder!.id, e.target.value || undefined); setMenu(null); }}><option value="">Top level</option>{destinations.map(f => <option key={f.id} value={f.id}>{folderName(f)}</option>)}</select></label>
      {targetFolder && <button role="menuitem" onClick={() => { p.add(targetFolder.id); setQuery(''); setMenu(null); }}>New project inside</button>}
      {targetFolder && <button role="menuitem" onClick={() => { const id = p.addFolder(targetFolder.id); setView('folders'); setQuery(''); beginRename('folder', id, 'New folder'); }}>New folder inside</button>}
      <button role="menuitem" onClick={() => { if (targetTab) { if (targetTab.closed) p.reopen(targetTab.id); else p.close(targetTab.id); } else p.deleteFolder(targetFolder!.id); setMenu(null); }}>{targetTab ? targetTab.closed ? 'Reopen project' : 'Archive project' : 'Delete folder'}</button>
    </div>}
  </aside>;
}
