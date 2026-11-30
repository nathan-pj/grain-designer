import { studioHome } from './paths.js';
import { applyWorkspaceCommand, type Workspace } from '../src/workspace-command.js';
import { Router } from 'express';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, mkdirSync, chmodSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import type { Store } from './store.js';
import type { Queue } from './queue.js';
import type { Draft, Run } from '../src/types.js';
import { sumeModels } from './sume.js';

export const agentTokenFile = path.join(studioHome, 'grain-agent-token');
export function agentRoutes(store:Store, queue:Queue, provider:()=> 'openai'|'higgsfield'|'codex'|'sume') {
 const router=Router();
 if(!existsSync(agentTokenFile)){mkdirSync(path.dirname(agentTokenFile),{recursive:true});writeFileSync(agentTokenFile,randomBytes(32).toString('hex'),{mode:0o600});}
 chmodSync(agentTokenFile,0o600);
 const token=readFileSync(agentTokenFile,'utf8').trim();
 let lastSeen = 0;
 let revision = store.get<number>('meta', 'agent-workspace-revision') || 0;
 const saveWorkspace = (workspace: Workspace) => {
  store.put('meta', 'agent-workspace', workspace);
  revision++;
  store.put('meta', 'agent-workspace-revision', revision);
 };
 router.post('/bridge', (req, res) => {
  const { snapshot } = req.body;
  if (!snapshot || !Array.isArray(snapshot.tabs) || !Array.isArray(snapshot.folders)) throw new Error('Invalid workspace snapshot.');
  lastSeen = Date.now();
  const saved = store.get<Workspace>('meta', 'agent-workspace');
  if (!saved) {
   saveWorkspace(snapshot);
  } else if (req.body.revision !== revision) {
   return res.json({ revision, workspace: saved });
  } else if (JSON.stringify(snapshot) !== JSON.stringify(saved)) {
   saveWorkspace(snapshot);
  }
  res.json({ revision });
 });
 router.use('/agent',(req,res,next)=>{
  const supplied=Buffer.from(String(req.headers['x-grain-agent']||''));const expected=Buffer.from(token);
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(403).json({error:'Invalid Grain connector token.'});next();
 });
 router.get('/agent/workspace',(_req,res)=>res.json({online:Date.now()-lastSeen<5000,workspace:store.get('meta','agent-workspace'),provider:provider()}));
 router.get('/agent/models',async(req,res)=>res.json(await sumeModels()));
 router.post('/agent/command', (req, res) => {
  const workspace = store.get<Workspace>('meta', 'agent-workspace');
  if (!workspace) throw new Error('Open Grain once to initialize the workspace.');
  const args = req.body.args || {};
  if (req.body.action === 'update_draft') args.draft = store.validateDraft(args.draft);
  const updated = applyWorkspaceCommand(workspace, req.body.action, args);
  saveWorkspace(updated.workspace);
  res.json({ id: randomUUID(), action: req.body.action, status: 'completed', result: updated.result });
 });
 router.post('/agent/generate',(req,res)=>{
  const w=store.get<any>('meta','agent-workspace');const tab=w?.tabs?.find((t:any)=>t.id===req.body.tabId);if(!tab)throw new Error('Tab not found.');
  const draft=store.validateDraft(tab.draft);draft.provider=provider();
  if(!draft.prompt.trim()&&!draft.referenceIds.length)throw new Error('Add a prompt or references.');
  const limit=req.body.userRequestedLimit===undefined?4:req.body.userRequestedLimit;
  if(!Number.isInteger(limit)||limit<1||limit>40)throw new Error('Invalid concurrency limit.');
  if(limit>4&&(!req.body.userRequest||typeof req.body.userRequest!=='string'))throw new Error('A larger limit requires the user’s explicit request.');
  const id=req.body.requestId;if(typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id))throw new Error('A unique requestId is required.');
  const prior=store.get<Run>('run',id);if(prior)return res.json(prior);
  const active=store.list<Run>('run').filter(r=>r.kind!=='upscale').reduce((n,r)=>n+r.jobs.filter(j=>['queued','generating'].includes(j.status)).length,0);
  if(active+draft.count>limit)return res.status(409).json({error:`${active} images are active. The limit is ${limit}; wait for results before submitting more.`});
  const run=store.createRun(id,draft,tab.id);res.status(202).json(run);void queue.pump();
 });
 router.post('/agent/retry',async(req,res)=>{
  const active=store.list<Run>('run').filter(r=>r.kind!=='upscale').reduce((n,r)=>n+r.jobs.filter(j=>['queued','generating'].includes(j.status)).length,0);
  if(active>=4)return res.status(409).json({error:'Four images are already active. Wait before retrying.'});
  res.json(await queue.retry(req.body.runId,req.body.jobId));
 });
 router.get('/agent/results',(req,res)=>{const runs=store.list<Run>('run').filter(r=>!req.query.tabId||req.query.tabId==='main'||r.generatorTabId===req.query.tabId);const recent=runs.slice(0,100);const ids=new Set(recent.flatMap(r=>[...r.draft.referenceIds,...r.jobs.flatMap(j=>j.assetId?[j.assetId]:[])]));res.json({runs:recent,assets:Object.fromEntries(Object.entries(store.state().assets).filter(([id])=>ids.has(id)))});});
 return router;
}
