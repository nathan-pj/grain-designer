import { studioHome } from './paths.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import https from 'node:https';
import { Resolver } from 'node:dns/promises';
import {readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import type {Connection} from '../src/types.js';
import type {GenerateInput} from './openai.js';
class TemporarySumeError extends Error {}

function checkTemporaryStatus(response: Response) {
 if ([408, 425, 429, 502, 503, 504].includes(response.status)) {
  throw new TemporarySumeError(`Sume temporarily unavailable (HTTP ${response.status}).`);
 }
}

async function readWithRetry<T>(read: () => Promise<T>): Promise<T> {
 for (let attempt = 1; ; attempt++) {
  try {
   return await read();
  } catch (error) {
   const networkError = error instanceof TypeError && error.message === 'fetch failed' ||
    error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name) ||
    error instanceof TypeError && error.message === 'terminated';
   if (!networkError && !(error instanceof TemporarySumeError)) throw error;
   await new Promise(resolve => setTimeout(resolve, Math.min(60000, 1000 * 2 ** Math.min(attempt - 1, 6))));
  }
 }
}
async function sumeFetch(url: string, init: RequestInit): Promise<Response> {
 try {
  return await fetch(url, init);
 } catch (error) {
  const code = (error as { cause?: { code?: string } }).cause?.code;
  if (code !== 'ENOTFOUND' && code !== 'EAI_AGAIN') throw error;
  const resolver = new Resolver({ timeout: 5000, tries: 2 });
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  const addresses = await resolver.resolve4(new URL(url).hostname);
  // Override only address resolution. HTTPS still verifies the original hostname.
  return new Promise((resolve, reject) => {
   const request = https.request(url, {
    method: init.method,
    headers: init.headers as Record<string, string>,
    signal: init.signal ?? undefined,
    lookup: (_hostname, options, callback) => {
     if (options.all) callback(null, addresses.map(address => ({ address, family: 4 })));
     else callback(null, addresses[0], 4);
    },
   }, response => {
    const chunks: Buffer[] = [];
    response.on('data', chunk => chunks.push(Buffer.from(chunk)));
    response.on('error', reject);
    response.on('end', () => resolve(new Response(Buffer.concat(chunks), { status: response.statusCode || 502 })));
   });
   request.on('error', reject);
   request.end(init.body as string | undefined);
  });
 }
}
export async function sume(route:string,body?:unknown,id?:string):Promise<any>{
 const key=process.env.SUME_API_KEY||readFileSync(path.join(studioHome, 'sume-key'),'utf8').trim();
 const r=await sumeFetch('https://api.sume.com/v1'+route,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(60000),headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json',...(id?{'Idempotency-Key':id}:{})},...(body?{body:JSON.stringify(body)}:{})});
 checkTemporaryStatus(r);
 const data=await r.json();if(!r.ok)throw new Error(`Sume: ${data.error?.message||r.status}`);return data.data;
}
export async function sumeConnection():Promise<Connection>{try{const b=await sume('/open/balance');return {provider:'sume',connected:true,verified:true,message:`Sume · $${Number(b.balance).toFixed(2)} available`};}catch(error){const e=error as Error & {code?:string;cause?:{code?:string}};
 const code=e.cause?.code||e.code;
 const message=code==='ENOTFOUND'||code==='EAI_AGAIN'?'Sume DNS lookup failed. Reconnecting automatically.':e.message==='fetch failed'?'Unable to reach Sume. Reconnecting automatically.':e.message;
 return {provider:'sume',connected:false,verified:false,message};}}
export async function sumeModels(){return (await sume('/image-router/models')).models;}
export function sumePayload(input:GenerateInput,model:any,urls:string[]){
 if(urls.length&& !model.capabilities.image_edit)throw new Error('This Sume model does not support references.');
 if(urls.length>16)throw new Error('Sume accepts up to 16 reference images.');
 const options=input.sumeOptions||{};const body:Record<string,unknown>={model:model.id,prompt:input.prompt,num_images:1,mode:'async'};
 for(const [field,cap] of Object.entries({aspect_ratio:'aspect_ratios',resolution:'resolutions',quality:'qualities',output_format:'output_formats'})){
  const v=options[field];if(v){if(!model.capabilities[cap]?.includes(v))throw new Error(`Invalid ${field} for this Sume model.`);body[field]=v;}
 }
 if(urls.length)body.image_urls=urls;return body;
}
const executeFile = promisify(execFile);
async function downloadSumeImage(url: string): Promise<Response> {
 if (process.platform === 'darwin') {
  const { stdout } = await executeFile('/usr/sbin/scutil', ['--proxy']);
  const enabled = /HTTPSEnable : 1/.test(stdout);
  const host = stdout.match(/HTTPSProxy : (\S+)/)?.[1];
  const port = stdout.match(/HTTPSPort : (\d+)/)?.[1];
  if (enabled && host && port) {
   try {
    const result = await executeFile('/usr/bin/curl', [
     '--proxy', `http://${host}:${port}`, '--fail', '--silent', '--show-error',
     '--connect-timeout', '20', '--max-time', '120', '--max-filesize', '20971520',
     '--proto', '=https', url,
    ], { encoding: 'buffer', maxBuffer: 21 * 1024 * 1024, timeout: 125000 });
    return new Response(new Uint8Array(result.stdout));
   } catch (error) {
    const code = (error as { code?: number }).code;
    if ([5, 6, 7, 18, 28, 35, 52, 55, 56].includes(code ?? 0)) {
     throw new TemporarySumeError('Sume image download connection interrupted.');
    }
    throw new Error('Sume image download failed through the configured proxy.');
   }
  }
 }
 return fetch(url, { redirect: 'error', signal: AbortSignal.timeout(120000) });
}
export async function sumeGenerate(input:GenerateInput){
 let remote=input.remoteJobId;
 if(!remote){
  const model=(await sumeModels()).find((m:any)=>m.id===(input.sumeModel||'gpt-image-2.5-sunburst'));if(!model)throw new Error('Choose an available Sume model.');
  sumePayload(input,model,input.references.map(()=>''));
  const urls:string[]=[];
  for(const file of input.references){const bytes=await readFile(file),m=await sharp(bytes).metadata();const type=`image/${m.format}`;const u=await sume('/files/generate-upload-url',{filename:path.basename(file),content_type:type,size_bytes:bytes.length});if(new URL(u.upload_url).protocol!=='https:')throw new Error('Invalid Sume upload URL.');const put=await fetch(u.upload_url,{method:'PUT',headers:u.upload_headers,body:new Uint8Array(bytes),redirect:'error',signal:AbortSignal.timeout(120000)});if(!put.ok)throw new Error('Sume reference upload failed.');urls.push(u.public_url);}
  const r=await sume('/image-router/generate',sumePayload(input,model,urls),path.basename(input.directory));remote=r.job?.id||r.request_id;if(!remote)throw new Error('Sume returned no job ID.');input.onRemoteJob?.(remote);
 }
 for (;;) {
  const status=await readWithRetry(() => sume(`/jobs/${encodeURIComponent(remote!)}/status`));
  if(status.status==='FAILED'||status.status==='CANCELED')throw new Error('Sume job '+status.status.toLowerCase()+'.');
  if(status.result_ready){return readWithRetry(async () => {const r=await sume(`/jobs/${encodeURIComponent(remote!)}/result`);const a=r.result?.artifacts?.find((a:any)=>a.type==='image'||a.content_type?.startsWith('image/'));const url=a?.url;if(!url||new URL(url).protocol!=='https:'||!new URL(url).hostname.endsWith('.sume.com'))throw new Error('Sume returned no supported image artifact.');const response=await downloadSumeImage(url);checkTemporaryStatus(response);if(!response.ok)throw new Error(`Sume image download failed (HTTP ${response.status}).`);const chunks:Uint8Array[]=[];let total=0;const reader=response.body!.getReader();for(;;){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>20*1024*1024){await reader.cancel();throw new Error('Sume output exceeds 20 MB.');}chunks.push(r.value);}return {bytes:Buffer.concat(chunks),name:'sume.png'};});}
  await new Promise(r=>setTimeout(r,Math.max(2,Math.min(status.next_poll_after_seconds||2,30))*1000));
 }
}
