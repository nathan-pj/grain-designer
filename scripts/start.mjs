import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
if(Number(process.versions.node.split('.')[0])!==24){console.error('Grain needs Node.js 24 LTS. Ask Claude to install Node 24, then run npm run setup.');process.exit(1);}
if(!existsSync(path.join(root,'dist/index.html'))){console.error('First run: npm run setup');process.exit(1);}
const child=spawn(process.execPath,['--import','tsx','server/index.ts'],{cwd:root,stdio:'inherit',env:process.env});
child.on('error',e=>{console.error(e.message);process.exitCode=1;});
child.on('exit',code=>{process.exitCode=code??1;});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
const url=`http://127.0.0.1:${process.env.PORT||4320}`;
let attempts=0;
const timer=setInterval(async()=>{
 try{const r=await fetch(url+'/api/settings');if(!r.ok)throw new Error();clearInterval(timer);
 console.log(`\nGrain is ready: ${url}\nKeep this terminal open. Press Ctrl+C to stop.\n`);
 if(process.env.GRAIN_NO_OPEN!=='1'){
 const command=process.platform==='darwin'?'open':process.platform==='win32'?'explorer.exe':'xdg-open';
 spawn(command,[url],{stdio:'ignore'}).on('error',()=>console.log('Open the address above in your browser.'));
 }
 }catch{if(++attempts>=30)clearInterval(timer);}
},1000);
child.on('exit',()=>clearInterval(timer));
