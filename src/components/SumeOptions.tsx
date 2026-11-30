import {useEffect,useState} from 'react';
import {api} from '../api';
import type {Draft} from '../types';
export default function SumeOptions({draft,update}:{draft:Draft;update:(d:Draft)=>void}){
 const [models,setModels]=useState<any[]>([]),[error,setError]=useState('');
 useEffect(()=>{api<any[]>('/api/sume/models').then(setModels).catch(e=>setError(e.message));},[]);
 const id=draft.sumeModel||'gpt-image-2.5-sunburst',model=models.find(m=>m.id===id);
 return <><label className="quality-control"><span className="sr-only">Sume model</span><select aria-label="Sume model" value={id} onChange={e=>update({...draft,sumeModel:e.target.value,sumeOptions:{}})}>{!models.length&&<option value={id}>Loading Sume models…</option>}{models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>{Object.entries({aspect_ratio:'aspect_ratios',resolution:'resolutions',quality:'qualities',output_format:'output_formats'}).map(([field,cap])=>model?.capabilities[cap]?.length>0&&<label className="quality-control" key={field}><span className="sr-only">{field.replaceAll('_',' ')}</span><select aria-label={`Sume ${field.replaceAll('_',' ')}`} value={draft.sumeOptions?.[field]||''} onChange={e=>update({...draft,sumeModel:id,sumeOptions:{...draft.sumeOptions,[field]:e.target.value}})}><option value="">{field.replaceAll('_',' ')} · Auto</option>{model.capabilities[cap].map((v:string)=><option key={v}>{v}</option>)}</select></label>)}{model?.constraints?.length>0&&<details className="quality-control"><summary>Model notes</summary>{model.constraints.map((v:string)=><p key={v}>{v}</p>)}</details>}{error&&<span role="alert">{error}</span>}</>;
}
