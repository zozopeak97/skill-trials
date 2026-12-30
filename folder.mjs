// Runs every *.json pack in one folder and totals them. A rejected pack is listed, not skipped silently.
import {readdir,readFile,lstat,writeFile,stat} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {runPack} from './trials.mjs';
export async function runFolder(folder,{redact=false}={}){
 const names=(await readdir(folder)).filter(n=>n.endsWith('.json')).sort();
 if(!names.length||names.length>50)throw Error('The folder needs 1 to 50 .json packs.');
 const packs=[];
 for(const [i,name] of names.entries()){
  const label=redact?`pack-${i+1}`:name;
  try{
   const info=await lstat(join(folder,name));if(!info.isFile()||info.size>512_000)throw Error('Not a regular file of at most 512 KB.');
   let pack;const source=await readFile(join(folder,name),'utf8');try{pack=JSON.parse(source);}catch{throw Error('Not valid JSON.');}
   const rows=runPack(pack,{redact}),passed=rows.filter(r=>r.passed).length;
   packs.push({name:label,total:rows.length,passed,failed:rows.length-passed,failures:rows.flatMap((r,n)=>r.passed?[]:[redact?`case-${n+1}`:r.id])});
  }catch(e){packs.push({name:label,error:e.code?`Could not read (${e.code}).`:e.message});}
 }
 const sum=k=>packs.reduce((a,p)=>a+(p[k]??0),0);
 return {packs,total:sum('total'),passed:sum('passed'),failed:sum('failed'),rejected:packs.filter(p=>p.error).length};
}
// Packs are paired by file name, never by position, so summaries with hidden names cannot be compared.
export function folderDiff(old,now){
 const usable=s=>s?.version===1&&s.names==='original'&&Array.isArray(s.packs)&&s.packs.every(p=>typeof p?.name==='string'&&(typeof p.error==='string'||Number.isInteger(p.total)&&Array.isArray(p.failures)));
 if(!usable(old)||!usable(now))throw Error('Both totals must be saved by folder.mjs without --hide-prompts.');
 const before=new Map(old.packs.map(p=>[p.name,p])),lines=[];let worse=false;
 for(const p of now.packs){
  const was=before.get(p.name);before.delete(p.name);
  if(!was){lines.push(`NEW PACK ${p.name}`);worse||=Boolean(p.error||p.failed);continue;}
  if(p.error){if(!was.error){lines.push(`NOW REJECTED ${p.name}`);worse=true;}continue;}
  if(was.error){lines.push(`NOW READABLE ${p.name}: ${p.passed}/${p.total}`);worse||=p.failed>0;continue;}
  const broke=p.failures.filter(id=>!was.failures.includes(id)),cleared=was.failures.filter(id=>!p.failures.includes(id));
  if(broke.length){lines.push(`NEW FAILURES ${p.name}: ${broke.join(', ')}`);worse=true;}
  if(cleared.length)lines.push(`NO LONGER FAILING ${p.name} (fixed or removed): ${cleared.join(', ')}`);
  if(p.total!==was.total)lines.push(`CASE COUNT ${p.name}: ${was.total} to ${p.total}`);
 }
 for(const name of before.keys()){lines.push(`MISSING PACK ${name}`);worse=true;}
 return {worse,text:[...(lines.length?lines:['No change in failures, packs or case counts.']),`Passed before ${old.passed}/${old.total}, now ${now.passed}/${now.total}.`].join('\n')};
}
// One plain next step for a rejected pack. It never repeats anything from inside the file.
export function fixHint(error){
 if(error==='Not valid JSON.')return 'Open the file in an editor that checks JSON and look for a missing quote, comma or bracket.';
 if(error.startsWith('Not a regular file'))return 'Put a real file in the folder, not a link, and keep it at 512 KB or less.';
 if(error.startsWith('Could not read'))return 'Check that the file can be opened by your user.';
 if(error.startsWith('Expected a version 1'))return 'Set "version": 1, "kind" to "note" or "routing", and "cases" to a list of up to 250.';
 if(error.startsWith('At least one'))return 'Add at least one case. See RECORDING.md.';
 if(error.startsWith('Invalid'))return 'Edit the cases named above. RECORDING.md shows the fields each one needs.';
 return 'Compare the pack with sample-pack.json.';
}
export function folderText(s){
 return [...s.packs.map(p=>p.error?`REJECTED ${p.name}: ${p.error.split('\n').join(' ')}\n  To fix: ${fixHint(p.error)}`:`${p.failed?'FAIL':'PASS'} ${p.name}: ${p.passed}/${p.total}${p.failures.length?` (${p.failures.slice(0,5).join(', ')}${p.failures.length>5?', ...':''})`:''}`),
  `Total: ${s.passed}/${s.total} cases passed in ${s.packs.length-s.rejected} packs, ${s.rejected} rejected.`].join('\n');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{
  const {values,positionals}=parseArgs({allowPositionals:true,options:{'hide-prompts':{type:'boolean'},json:{type:'string'},since:{type:'string'}}});
  if(positionals.length!==1)throw Error('Give one folder of packs.');
  if(values.json&&resolve(values.json).startsWith(resolve(positionals[0])+'/'))throw Error('Save the totals outside the packs folder.');
  if(values.since&&values['hide-prompts'])throw Error('--since cannot be used with --hide-prompts.');
  let old;
  if(values.since){const info=await stat(values.since);if(!info.isFile()||info.size>2_000_000)throw Error('The earlier totals must be a JSON file of at most 2 MB.');try{old=JSON.parse(await readFile(values.since,'utf8'));}catch{throw Error('The earlier totals are not valid JSON.');}}
  const summary={version:1,names:values['hide-prompts']?'positional':'original',...await runFolder(positionals[0],{redact:values['hide-prompts']})};
  const diff=old===undefined?null:folderDiff(old,summary);
  if(values.json)await writeFile(values.json,JSON.stringify(summary,null,2)+'\n');
  console.log(folderText(summary));if(diff)console.log(`\nSince ${values.since}:\n${diff.text}`);
  process.exitCode=summary.rejected?3:summary.failed||diff?.worse?1:0;
 }catch(e){console.error(`Skill Trials: ${e.code==='ENOENT'?`folder not found: ${e.path}`:e.message}`);process.exitCode=3;}
}
