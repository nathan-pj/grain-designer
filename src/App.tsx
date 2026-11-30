import { preferences } from './preferences';
import AgentBridge from './components/AgentBridge';
import CopyImageButton from './components/CopyImageButton';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Copy, ImagePlus, Images, LoaderCircle, Maximize2, Trash2, X } from 'lucide-react';
import { api } from './api';
import type { Asset, Connection, Draft, Run, StudioState } from './types';
import Composer from './components/Composer';
import ImageInspector from './components/ImageInspector';
import GrainField from './components/GrainField';
import Gallery from './components/Gallery';
import Toolbar from './components/Toolbar';
import UpscalePanel from './components/UpscaleCanvas';
import GeneratorTabs from './components/GeneratorTabs';
import { buildGeneratorGroups } from './generator-groups';
import { attachReferencesToTab, closeGeneratorTab, deleteGeneratorFolder, MAIN_GENERATOR_TAB_ID, makeGeneratorFolder, makeGeneratorTab, moveGeneratorFolder, moveGeneratorTabToFolder, restoreGeneratorFolders, restoreGeneratorTabs, runsForGeneratorTab, serializeGeneratorFolders, serializeGeneratorTabs, type GeneratorFolder, type GeneratorTab } from './generator-tabs';
const blank = (): Draft => ({ prompt: '', referenceIds: [], count: 1, quality: 'high' });
const GENERATOR_TABS_KEY = 'grain-generator-tabs-v1', GENERATOR_FOLDERS_KEY = 'grain-generator-folders-v1', ACTIVE_GENERATOR_TAB_KEY = 'grain-generator-active-v1';
export default function App() {
 const [state, setState] = useState<StudioState | null>(null), [draft, setDraft] = useState<Draft>(blank);
 const [generatorTabs, setGeneratorTabs] = useState<GeneratorTab[]>([]), [generatorFolders, setGeneratorFolders] = useState<GeneratorFolder[]>([]), [activeGeneratorTabId, setActiveGeneratorTabId] = useState('');
 const [selectedGroupId, setSelectedGroupId] = useState<string>();
 const [composerFocusRequest, setComposerFocusRequest] = useState(0);
 const generatorGroups = useMemo(() => buildGeneratorGroups(generatorTabs), [generatorTabs]);
 const selectedGroup = generatorGroups.find(group => group.id === selectedGroupId);
 const [status, setStatus] = useState<Connection | null>(null), [error, setError] = useState<string | null>(null), [uploading, setUploading] = useState(false), [submitting, setSubmitting] = useState(false);
 const [saveStatus, setSaveStatus] = useState('Saved'), [previewId, setPreview] = useState<string | null>(null);
 const [deleting, setDeleting] = useState(false), [dismissedDeletion, setDismissedDeletion] = useState<string | null>('__initial__');
 const [upscale, setUpscale] = useState<Asset | null>(null);
 const [section,setSection]=useState<'images'|'upscaler'>('images');
 const [projectsVisible,setProjectsVisible]=useState(()=>preferences.getItem('grain-project-sidebar-hidden')!=='true');
 const showProjects=useCallback(()=>setProjectsVisible(true),[]),hideProjects=useCallback(()=>setProjectsVisible(false),[]);
 useEffect(()=>{preferences.setItem('grain-project-sidebar-hidden',String(!projectsVisible));},[projectsVisible]);
 const [theme,setTheme]=useState<'light'|'dark'>(()=>{const saved=preferences.getItem('grain-theme');return saved==='light'||saved==='dark'?saved:matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';});
 useEffect(()=>{document.documentElement.dataset.theme=theme;preferences.setItem('grain-theme',theme);},[theme]);
 const [thumbnailSize, setThumbnailSize] = useState(() => { const n=Number(preferences.getItem('grain-thumbnail-size'));return n>=150&&n<=520?n:270; });
 const [hiddenUndo, setHiddenUndo] = useState<{runId:string;jobId:string}|null>(null);
 useEffect(() => {document.documentElement.style.setProperty('--thumbnail-size', `${thumbnailSize}px`);preferences.setItem('grain-thumbnail-size',String(thumbnailSize));},[thumbnailSize]);
 const [ready, setReady] = useState(false), [revision, setRevision] = useState(0);
 const draftRef = useRef(draft), activeGeneratorTabIdRef = useRef(''), saveQueue = useRef(Promise.resolve()), version = useRef(0), uploadLock = useRef(false), submitLock = useRef(false), submitId = useRef<{ id: string; content: string } | null>(null);
 const dialog = useRef<HTMLDialogElement>(null);
 const refresh = useCallback(async () => { const data = await api<StudioState>('/api/state'); setState(data); return data; }, []);
 const checkConnection = useCallback(async () => { try { const c = await api<Connection>('/api/connection'); setStatus(c); if (c.connected) setError(null); if (!c.connected) setError(c.message); } catch { setError('Connection lost. Keep the local server running and reload.'); } }, []);
 useEffect(() => { let live = true; api<StudioState>('/api/state').then(data => { if (live) { const restored=restoreGeneratorTabs(localStorage.getItem(GENERATOR_TABS_KEY),data.draft,localStorage.getItem(ACTIVE_GENERATOR_TAB_KEY));const active=restored.tabs.find(tab=>tab.id===restored.activeId)!;setState(data);setGeneratorTabs(restored.tabs);setGeneratorFolders(restoreGeneratorFolders(localStorage.getItem(GENERATOR_FOLDERS_KEY)));setActiveGeneratorTabId(active.id);activeGeneratorTabIdRef.current=active.id;setDraft(active.draft);draftRef.current=active.draft;setReady(true); } }).catch(e => { if (live) setError(e.message); }); void checkConnection(); return () => { live = false; }; }, [checkConnection]);
 useEffect(()=>{if(!ready||!generatorTabs.length)return;try { localStorage.setItem(GENERATOR_TABS_KEY,serializeGeneratorTabs(generatorTabs));localStorage.setItem(GENERATOR_FOLDERS_KEY,serializeGeneratorFolders(generatorFolders));localStorage.setItem(ACTIVE_GENERATOR_TAB_KEY,activeGeneratorTabId); } catch { /* The backend bridge persists large workspaces beyond WebKit storage limits. */ }},[generatorTabs,generatorFolders,activeGeneratorTabId,ready]);
 useEffect(() => {
  if (!ready) return;
  let stopped = false;
  let after = '';
  let timer: ReturnType<typeof setTimeout>;
  const controller = new AbortController();
  const poll = async () => {
   try {
    const update = await api<{ revision: string; state?: StudioState }>(
     '/api/state-updates?after=' + encodeURIComponent(after), { signal: controller.signal });
    if (stopped) return;
    after = update.revision;
    if (update.state) setState(update.state);
   } catch { /* Retry when the local service returns. */ }
   if (!stopped) timer = setTimeout(poll, document.hidden ? 15000 : 2000);
  };
  void poll();
  return () => { stopped = true; controller.abort(); clearTimeout(timer); };
 }, [ready]);
 useEffect(() => { if (!revision || !ready) return; const currentVersion = version.current; setSaveStatus('Saving'); const timer = setTimeout(() => {
  const snapshot = structuredClone(draftRef.current);
  saveQueue.current = saveQueue.current.catch(() => {}).then(async () => { try { await api('/api/draft', { method: 'PUT', body: JSON.stringify(snapshot) }); if (currentVersion === version.current) setSaveStatus('Saved'); } catch (e) { if (currentVersion === version.current) { setSaveStatus('Not saved'); setError(`Changes haven’t saved. ${(e as Error).message}`); } } });
 }, 250); return () => clearTimeout(timer); }, [revision, ready]);
 useEffect(() => { if (previewId) dialog.current?.showModal(); else dialog.current?.close(); }, [previewId]);
 useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (saveStatus !== 'Saved' || uploading) { e.preventDefault(); e.returnValue = ''; } }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [saveStatus, uploading]);
 useEffect(() => {
  if (status?.provider !== 'sume' || status.connected) return;
  const timer = setTimeout(() => { void checkConnection(); }, 15000);
  return () => clearTimeout(timer);
 }, [status, checkConnection]);
 const update = (value: Draft) => { draftRef.current = value; setDraft(value);setGeneratorTabs(tabs=>tabs.map(tab=>tab.id===activeGeneratorTabIdRef.current?{...tab,draft:structuredClone(value),updatedAt:new Date().toISOString()}:tab)); version.current++; setRevision(version.current); setSaveStatus('Saving'); };
 const activateGeneratorTab=(id:string,tabs=generatorTabs)=>{const tab=tabs.find(item=>item.id===id&&!item.closed);if(!tab)return;setSelectedGroupId(undefined);setGeneratorTabs(current=>current.map(t=>t.id===id?{...t,lastOpenedAt:new Date().toISOString()}:t));let folderId=tab.folderId;const seen=new Set<string>();while(folderId&&!seen.has(folderId)){seen.add(folderId);const f=generatorFolders.find(f=>f.id===folderId);if(!f)break;setGeneratorFolders(current=>current.map(item=>item.id===f.id?{...item,open:true}:item));folderId=f.parentId;}window.scrollTo(0,0);activeGeneratorTabIdRef.current=id;setActiveGeneratorTabId(id);draftRef.current=structuredClone(tab.draft);setDraft(draftRef.current);version.current++;setRevision(version.current);setSaveStatus('Saving');setError(null);};
 const addGeneratorTab=(folderId?:string)=>{const tab=makeGeneratorTab(blank(),`Untitled ${generatorTabs.filter(item=>item.id!==MAIN_GENERATOR_TAB_ID).length+1}`);if(folderId)tab.folderId=folderId;const tabs=[...generatorTabs,tab];setGeneratorTabs(tabs);activateGeneratorTab(tab.id,tabs);};
 const closeGenerator=(id:string)=>{if(id!==activeGeneratorTabId){setGeneratorTabs(tabs=>tabs.map(tab=>tab.id===id?{...tab,closed:true}:tab));return;}const result=closeGeneratorTab(generatorTabs,id);setGeneratorTabs(result.tabs);activateGeneratorTab(result.activeId,result.tabs);};
 const reopenGenerator=(id:string)=>{const tabs=generatorTabs.map(tab=>tab.id===id?{...tab,closed:false}:tab);setGeneratorTabs(tabs);activateGeneratorTab(id,tabs);};
 const renameGenerator=(id:string,name:string)=>setGeneratorTabs(tabs=>tabs.map(tab=>tab.id===id?{...tab,name:name.trim().slice(0,80)||tab.name,updatedAt:new Date().toISOString()}:tab));
 const pinGenerator=(id:string)=>setGeneratorTabs(tabs=>tabs.map(tab=>tab.id===id?{...tab,pinned:!tab.pinned}:tab));
 const addGeneratorFolder=(parentId?:string)=>{const folder=makeGeneratorFolder('New folder');folder.parentId=parentId;setGeneratorFolders(folders=>[...folders.map(f=>f.id===parentId?{...f,open:true}:f),folder]);return folder.id;};
 const renameGeneratorFolder=(id:string,name:string)=>setGeneratorFolders(folders=>folders.map(folder=>folder.id===id?{...folder,name:name.trim().slice(0,80)||folder.name}:folder));
 const setGeneratorFolderOpen=(id:string,open:boolean)=>setGeneratorFolders(folders=>folders.map(folder=>folder.id===id?{...folder,open}:folder));
 const moveGeneratorToFolder=(tabId:string,folderId?:string)=>setGeneratorTabs(tabs=>moveGeneratorTabToFolder(tabs,tabId,folderId));
 const moveGeneratorFolderToFolder=(folderId:string,parentId?:string)=>setGeneratorFolders(folders=>moveGeneratorFolder(folders,folderId,parentId));
 const deleteGeneratorFolderById=(folderId:string)=>{const result=deleteGeneratorFolder(generatorTabs,generatorFolders,folderId);setGeneratorTabs(result.tabs);setGeneratorFolders(result.folders);};
 const createGeneratorFolder=(sourceTabId:string,targetTabId:string)=>{if(sourceTabId===targetTabId||sourceTabId===MAIN_GENERATOR_TAB_ID||targetTabId===MAIN_GENERATOR_TAB_ID)return;const target=generatorTabs.find(tab=>tab.id===targetTabId);if(target?.folderId&&generatorFolders.some(folder=>folder.id===target.folderId)){moveGeneratorToFolder(sourceTabId,target.folderId);setGeneratorFolderOpen(target.folderId,true);return;}const folder=makeGeneratorFolder(`Folder ${generatorFolders.length+1}`);setGeneratorFolders(folders=>[...folders,folder]);setGeneratorTabs(tabs=>tabs.map(tab=>tab.id===sourceTabId||tab.id===targetTabId?{...tab,folderId:folder.id}:tab));};
 const selectGeneratorGroup=(id:string)=>{if(!generatorGroups.some(group=>group.id===id))return;setSelectedGroupId(id);setSection('images');setError(null);window.scrollTo(0,0);};
 const activateGroupSource=(matches:(run:Run)=>boolean)=>{
  if(!selectedGroup)return true;
  const members=new Set(selectedGroup.tabs.map(tab=>tab.id));
  const run=state?.runs.find(run=>run.kind!=='upscale'&&!!run.generatorTabId&&members.has(run.generatorTabId)&&matches(run));
  const tab=selectedGroup.tabs.find(tab=>tab.id===run?.generatorTabId);
  if(!tab){setError('Could not find the source project.');return false;}
  if(tab.closed)reopenGenerator(tab.id);else activateGeneratorTab(tab.id);
  return true;
 };
 const load = (value: Draft) => { if(!activateGroupSource(run=>run.draft===value))return;setSection('images'); update(structuredClone(value)); setPreview(null); setError(null); setComposerFocusRequest(value=>value+1); };
 const upload = async (files: File[]) => {
  if (uploadLock.current || !files.length) return;
  const originTabId = activeGeneratorTabIdRef.current;
  if (files.length + draftRef.current.referenceIds.length > 20) return setError('Up to 20 references. Remove one to add another.');
  if (files.some(f => !['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 20 * 1024 * 1024)) return setError('Use PNG, JPEG, or WebP, up to 20 MB each.');
  uploadLock.current = true; setUploading(true); setError(null);
  try { const body = new FormData(); files.forEach(f => body.append('images', f)); const assets = await api<Asset[]>('/api/assets', { method: 'POST', body });
   setState(s => s && ({ ...s, assets: { ...s.assets, ...Object.fromEntries(assets.map(a => [a.id, a])) } }));
   const ids=assets.map(a=>a.id);
   setGeneratorTabs(tabs=>{const next=attachReferencesToTab(tabs,originTabId,ids);if(activeGeneratorTabIdRef.current===originTabId){const origin=next.find(tab=>tab.id===originTabId)!;draftRef.current=structuredClone(origin.draft);setDraft(draftRef.current);version.current++;setRevision(version.current);setSaveStatus('Saving');}return next;});
  } catch (e) { setError((e as Error).message); } finally { uploadLock.current = false; setUploading(false); }
 };
 const saveOpenAIKey=async(key:string)=>{await api('/api/openai/key',{method:'PUT',body:JSON.stringify({key})});await checkConnection();setError(null);};
 const submit = async (override?: Draft, generatorTabId = activeGeneratorTabIdRef.current) => {
  if (submitLock.current || uploadLock.current || !status?.connected) return;
  const snapshot = structuredClone(override || draftRef.current);
  if (!snapshot.prompt.trim() && !(status?.provider === 'higgsfield' && snapshot.referenceIds.length)) return;
  submitLock.current = true; setSubmitting(true); setError(null);
  const content = JSON.stringify({ draft: snapshot, generatorTabId });
  if (!submitId.current || submitId.current.content !== content) submitId.current = { id: crypto.randomUUID(), content };
  try { await api('/api/runs', { method: 'POST', body: JSON.stringify({ id: submitId.current.id, draft: snapshot, generatorTabId }) }); submitId.current = null; await refresh(); }
  catch (e) { setError((e as Error).message); }
  finally { submitLock.current = false; setSubmitting(false); }
 };
 const reuse = (id: string) => { if(!activateGroupSource(run=>run.jobs.some(job=>job.assetId===id)))return;setSection('images'); if (draftRef.current.referenceIds.includes(id)) return; if (draftRef.current.referenceIds.length >= 20) return setError('All 20 reference slots are filled. Remove one first.'); update({ ...draftRef.current, referenceIds: [...draftRef.current.referenceIds, id] }); setPreview(null); };
 const retry = async (runId: string, jobId: string) => { try { await api(`/api/runs/${runId}/jobs/${jobId}/retry`, { method: 'POST' }); await refresh(); } catch (e) { setError((e as Error).message); } };
 const remove = async (id: string) => {
  if (deleting) return;
  setDeleting(true);
  try { await api(`/api/images/${id}`, { method: 'DELETE' }); setPreview(null); setDismissedDeletion(null); await refresh(); }
  catch (e) { setError((e as Error).message); }
  finally { setDeleting(false); }
 };
 const restore = async (id: string) => {
  if (deleting) return;
  setDeleting(true);
  try { await api(`/api/images/${id}/restore`, { method: 'POST' }); await refresh(); }
  catch (e) { setError((e as Error).message); }
  finally { setDeleting(false); }
 };
 const hide = async (runId:string,jobId:string) => {try{await api(`/api/runs/${runId}/jobs/${jobId}/hide`,{method:'POST'});setHiddenUndo({runId,jobId});await refresh();}catch(e){setError((e as Error).message);}};
 const showHidden = async () => {if(!hiddenUndo)return;try{await api(`/api/runs/${hiddenUndo.runId}/jobs/${hiddenUndo.jobId}/restore`,{method:'POST'});setHiddenUndo(null);await refresh();}catch(e){setError((e as Error).message);}};
 const openUpscale=(asset:Asset)=>{setPreview(null);setUpscale(asset);setSection('upscaler');window.scrollTo(0,0);};
 const lastDeleted = state && Object.values(state.assets).filter(a => a.deletedAt).sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!))[0];
 const previewRun = state?.runs.find(r => r.jobs.some(j => j.id === previewId));
 const previewJob = previewRun?.jobs.find(j => j.id === previewId);
 const preview = previewJob?.assetId ? state?.assets[previewJob.assetId] : undefined;
 const previewSource = previewRun?.sourceAssetId ? state?.assets[previewRun.sourceAssetId] : undefined;
 const visibleRuns = state?.runs.filter(r => r.kind !== 'upscale') || [];
 const groupMemberIds = selectedGroup ? new Set(selectedGroup.tabs.map(tab=>tab.id)) : undefined;
 const tabRuns = groupMemberIds ? visibleRuns.filter(run=>!!run.generatorTabId&&groupMemberIds.has(run.generatorTabId)) : runsForGeneratorTab(visibleRuns, activeGeneratorTabId);
 const previewImages = tabRuns.flatMap(run => run.jobs.flatMap(job => {
  const asset = job.assetId ? state?.assets[job.assetId] : undefined;
  return !asset?.deletedAt && !job.hiddenAt ? [{ id: job.id, name: asset?.name ?? `Image ${job.index + 1} · ${job.status}`, asset, job }] : [];
 }));
 const imageCount = tabRuns.reduce((n,r) => n + r.jobs.filter(j => j.assetId && !j.hiddenAt && !state?.assets[j.assetId]?.deletedAt).length, 0);
 useEffect(()=>{if(!lastDeleted)return;const timer=setTimeout(()=>{setDismissedDeletion(lastDeleted.id);preferences.setItem('grain-dismissed-deletion',lastDeleted.id);},5000);return()=>clearTimeout(timer);},[lastDeleted?.id]);
 return <>{ready&&<AgentBridge snapshot={{tabs:generatorTabs,folders:generatorFolders,activeId:activeGeneratorTabId}} apply={w=>{setSelectedGroupId(undefined);setGeneratorTabs(w.tabs);setGeneratorFolders(w.folders);const active=w.tabs.find(t=>t.id===w.activeId)!;activeGeneratorTabIdRef.current=w.activeId;setActiveGeneratorTabId(w.activeId);draftRef.current=structuredClone(active.draft);setDraft(draftRef.current);version.current++;setRevision(version.current);setSaveStatus('Saving');setSection('images');}}/>}<nav className="side-nav" aria-label="Main navigation"><div className="brand" aria-label="Grain"><span className="grain-sigil" aria-hidden="true">{'::\n:∙:\n ::'}</span><span>grain</span></div><button aria-current={section==='images'?'page':undefined} onClick={()=>{setSection('images');window.scrollTo(0,0);}}><Images size={20}/><span>Create</span></button><button aria-current={section==='upscaler'?'page':undefined} onClick={()=>{setSection('upscaler');window.scrollTo(0,0);}}><Maximize2 size={20}/><span>Upscaler</span></button><button className="theme-toggle" aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'} onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?'Light':'Dark'}</button></nav><div className="app-content">{section==='upscaler'&&error&&<div className="global-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={()=>setError(null)}><X size={16}/></button></div>}{ready && state ? section==='upscaler'?<UpscalePanel asset={upscale} setAsset={setUpscale} state={state} refresh={refresh}/>:<div className={`generator-layout ${projectsVisible?'':'projects-hidden'}`}><button className="project-sidebar-backdrop" aria-label="Close projects" onClick={hideProjects}/><GeneratorTabs tabs={generatorTabs} groups={generatorGroups} activeGroupId={selectedGroup?.id} selectGroup={selectGeneratorGroup} folders={generatorFolders} activeId={activeGeneratorTabId} runs={visibleRuns} assets={state.assets} select={activateGeneratorTab} add={addGeneratorTab} close={closeGenerator} reopen={reopenGenerator} rename={renameGenerator} pin={pinGenerator} renameFolder={renameGeneratorFolder} deleteFolder={deleteGeneratorFolderById} addFolder={addGeneratorFolder} setFolderOpen={setGeneratorFolderOpen} moveToFolder={moveGeneratorToFolder} moveFolder={moveGeneratorFolderToFolder} createFolder={createGeneratorFolder} hide={hideProjects} show={showProjects}/><div className="generator-main"><Toolbar size={thumbnailSize} setSize={setThumbnailSize} section={section} count={imageCount} saveStatus={saveStatus} projectName={selectedGroup?.name??(activeGeneratorTabId==='main'?'All images':generatorTabs.find(t=>t.id===activeGeneratorTabId)?.name)} folderName={generatorFolders.find(f=>f.id===(selectedGroup?selectedGroup.folderId:generatorTabs.find(t=>t.id===activeGeneratorTabId)?.folderId))?.name} projectsVisible={projectsVisible} toggleProjects={()=>setProjectsVisible(v=>!v)}/><div className="creation-workspace">{imageCount>0&&<GrainField/>}{selectedGroup&&error&&<div className="global-error" role="alert"><span>{error}</span><button aria-label="Dismiss error" onClick={()=>setError(null)}><X size={16}/></button></div>}{!selectedGroup&&<Composer focusRequest={composerFocusRequest} draft={draft} assets={state.assets} update={update} upload={upload} uploading={uploading} generating={submitting} connection={status} refreshConnection={checkConnection} saveStatus={saveStatus} submit={() => void submit()} saveKey={saveOpenAIKey} error={error} clearError={() => { setError(null); if (saveStatus === 'Not saved') update(draftRef.current); if (!status?.connected) void checkConnection(); }}/>}<Gallery overview={!!selectedGroup} size={thumbnailSize} runs={tabRuns} assets={state.assets} load={load} reuse={reuse} preview={asset=>setPreview(tabRuns.flatMap(run=>run.jobs).find(job=>job.assetId===asset.id)?.id??null)} previewJob={setPreview} retry={retry} remove={id => void remove(id)} hide={(r,j)=>void hide(r,j)} upscale={openUpscale}/></div></div></div> : <div className="loading-state" role="status">{error ? <><p>{error}</p><button onClick={() => location.reload()}>Retry</button></> : <LoaderCircle className="spin" size={22}/>}</div>}
 {hiddenUndo&&<div className="delete-notice" role="status"><span>Generation hidden</span><button onClick={()=>void showHidden()}>Undo</button><button aria-label="Dismiss notification" onClick={()=>setHiddenUndo(null)}><X size={14}/></button></div>}
 {!hiddenUndo && lastDeleted && dismissedDeletion !== '__initial__' && dismissedDeletion !== lastDeleted.id && <div className="delete-notice" role="status"><span>Image deleted</span><button disabled={deleting} onClick={() => void restore(lastDeleted.id)}>Undo</button><button aria-label="Dismiss notification" onClick={() => {setDismissedDeletion(lastDeleted.id);preferences.setItem('grain-dismissed-deletion',lastDeleted.id);}}><X size={14}/></button></div>}
 <dialog className="preview-dialog" ref={dialog} onCancel={() => setPreview(null)} onClick={e => { if (e.target === e.currentTarget) setPreview(null); }} aria-label="Image preview">{previewJob && <><div className="preview-heading"><div><h2>{previewSource ? 'Inspect upscale' : 'Image detail'}</h2><span>{preview?.name ?? `Image ${previewJob.index + 1}`}</span></div><button className="icon-button" onClick={() => setPreview(null)} aria-label="Close preview"><X size={20}/></button></div><ImageInspector image={preview} original={previewSource} items={previewImages} selectedId={previewId ?? undefined} onSelect={setPreview}/><div className="preview-actions">{preview && <><CopyImageButton url={preview.url}/><a className="round-action" href={`${preview.url}?download=1`} aria-label="Download original image" title="Download"><ArrowDownToLine size={19}/><span>Download</span></a></>}{previewRun && previewRun.kind !== 'upscale' && <button className="round-action" onClick={() => load(previewRun.draft)} aria-label="Recreate" title="Recreate"><Copy size={19}/><span className="action-tooltip">Recreate</span></button>}{preview && <><button className="round-action" onClick={() => reuse(preview.id)} aria-label="Use image as reference" title="Use as reference"><ImagePlus size={19}/><span>Use as reference</span></button><button className="round-action" onClick={()=>openUpscale(preview)} aria-label="Upscale image" title="Upscale"><Maximize2 size={19}/><span>Upscale</span></button><button className="round-action" disabled={deleting} onClick={() => void remove(preview.id)} aria-label="Delete image" title="Delete image"><Trash2 size={19}/></button></>}{!preview && previewRun && <>{!['queued','generating'].includes(previewJob.status) && !previewJob.retryBlocked && <button className="round-action" onClick={()=>void retry(previewRun.id,previewJob.id)}>Retry</button>}<button className="round-action" onClick={()=>{void hide(previewRun.id,previewJob.id);setPreview(null);}}>Hide image</button></>}</div></>}</dialog>
 </div>
 </>;
}
