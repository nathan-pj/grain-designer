import { useEffect, useRef, useState } from 'react';
import { Settings, X } from 'lucide-react';
import { api } from '../api';

export default function StudioSettings() {
 const dialog = useRef<HTMLDialogElement>(null);
 const [status,setStatus]=useState<{sume:boolean;fal:boolean}>();
 const [sume,setSume]=useState(''),[fal,setFal]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{void api<{sume:boolean;fal:boolean}>('/api/settings').then(s=>{setStatus(s);if(!s.sume)dialog.current?.showModal();}).catch(()=>setError('Could not reach Grain. Restart it and try again.'));},[]);
 async function save() {
  setBusy(true);setError('');
  try {
   if(sume.trim())await api('/api/sume/key',{method:'PUT',body:JSON.stringify({key:sume})});
   if(fal.trim())await api('/api/fal/key',{method:'PUT',body:JSON.stringify({key:fal})});
   const next=await api<{sume:boolean;fal:boolean}>('/api/settings');setStatus(next);
   if(!next.sume)throw new Error('Add your Sume key to start generating.');
   const connection=await api<{connected:boolean;message:string}>('/api/connection');
   if(!connection.connected)throw new Error(connection.message || 'Sume could not verify the key. Check it and try again.');
   setSume('');setFal('');window.location.reload();
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 return <><button className="studio-settings-trigger" title="API keys and getting started" onClick={()=>dialog.current?.showModal()}><Settings size={17}/> Settings</button>
 <dialog ref={dialog} className="studio-settings" aria-labelledby="studio-setup-title" onCancel={e=>{if(busy)e.preventDefault();}}>
  <form onSubmit={e=>{e.preventDefault();void save();}}>
   <header><h2 id="studio-setup-title">{status?.sume?'Studio settings':'Welcome to Grain'}</h2><button type="button" aria-label="Close settings" disabled={busy} onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
   <p>Your image studio. Add a key, describe an image, and create.</p>
   <label htmlFor="sume-key">Sume API key {status?.sume&&<small>· Saved</small>}</label>
   <input id="sume-key" type="password" autoComplete="off" spellCheck={false} value={sume} onChange={e=>setSume(e.target.value)} placeholder={status?.sume?'Paste a new key to replace it':'sume_live_…'}/>
   <p className="setup-help">Copy the full key from <a href="https://www.sume.com" target="_blank" rel="noreferrer">Sume → workspace Settings → API keys</a>. Generation uses your Sume balance.</p>
   <details><summary>Optional: image upscaling</summary><label htmlFor="fal-key">fal API key {status?.fal&&<small>· Saved</small>}</label><input id="fal-key" type="password" autoComplete="off" spellCheck={false} value={fal} onChange={e=>setFal(e.target.value)} placeholder="Paste your fal key"/><p className="setup-help">For SeedVR2 upscaling. Get a key from <a href="https://fal.ai/dashboard/keys" target="_blank" rel="noreferrer">fal</a>. Upscaling is billed separately.</p></details>
   <details><summary>How to use Grain</summary><ol><li>Add reference images, or just type a prompt.</li><li>Choose a model, shape and number of images. Press Generate.</li><li>Open an image to inspect it; use ← and → to browse.</li><li>Use Recreate to reuse a prompt, or Upscale to enlarge an image.</li></ol><p className="setup-help">Projects keep your ideas together. Name them however you like. Enter generates; Shift+Enter adds a line. Keys and images stay on this computer; prompts and selected images go to your chosen provider.</p></details>
   {error&&<p role="alert" className="inline-error">{error}</p>}
   <button className="generate-button" disabled={busy||(!sume.trim()&&!fal.trim()&&!status?.sume)}>{busy?'Checking connection…':status?.sume?'Save & check connection':'Connect & start'}</button>
  </form>
 </dialog></>;
}
