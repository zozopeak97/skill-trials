import {readFile,stat,realpath,writeFile,rename,rm} from 'node:fs/promises'; import {parseArgs} from 'node:util'; import {fileURLToPath} from 'node:url'; import {resolve} from 'node:path'; import {createHmac} from 'node:crypto'; import {messageHtml,arabic} from './messages.mjs';
const text=v=>typeof v==='string'&&v.trim().length>0;
export function validateSkill(content){
 const parts=content.match(/^---\r?\nname: ([a-z0-9-]+)\r?\ndescription: ([^\r\n]+)\r?\n---\r?\n([\s\S]+)$/);
 return Boolean(parts&&parts[1].length<=64&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(parts[1])&&parts[2].trim()&&parts[2].length<=1024&&parts[3].trim());
}
// Says what is wrong with each rejected case, up to five of them, so one edit pass can fix the pack.
function definitions(cases,routes,title,redact){
 const seen=new Set(),bad=[];
 cases.forEach((c,i)=>{
  const {id,prompt,lang,expected:e}=c??{},why=[];
  if(!c||typeof c!=='object'||Array.isArray(c))why.push('the case is not an object');
  else{
   if(!text(id))why.push('id is missing or empty');else if(seen.has(id))why.push('id is already used by an earlier case');
   if(!text(prompt))why.push('prompt is missing or empty');
   if(lang!==undefined&&!/^(?:ar|en)$/.test(lang))why.push('lang must be ar or en');
   if(!e||!routes.includes(e.route))why.push(`expected.route must be one of: ${routes.join(', ')}`);
   else if(e.route==='use'&&!['passed','failed','not-run'].includes(e.state))why.push('expected.state must be passed, failed or not-run');
  }
  if(text(id)){seen.add(id);}
  if(why.length)bad.push(`${title} (case ${i+1})${!redact&&text(id)?` ${JSON.stringify(id.slice(0,60))}`:''}: ${why.join('; ')}.`);
 });
 if(bad.length)throw Error([...bad.slice(0,5),...(bad.length>5?[`And ${bad.length-5} more invalid cases.`]:[])].join('\n'));
}
export function run(cases,{redact=false}={}){
 if(!Array.isArray(cases)||!cases.length)throw Error('At least one fixture is required.');
 definitions(cases,['use','skip'],'Invalid fixture definition',redact);
 return cases.map(entry=>{
  const {id,prompt,lang,expected:e,recorded:r}=entry;
  const errors=[];
  if(r?.route!==e.route)errors.push('Recorded route differs from expected route.');
  if(e.route==='use'){
   if(r?.state!==e.state)errors.push('Recorded state differs from expected state.');
   for(const field of ['behavior','expectedResult'])if(!text(r?.[field]))errors.push(`Missing ${field}.`);
   if(e.state==='not-run'&&r?.observedResult!==null)errors.push('A test that did not run cannot have an observed result.');
   if(e.state!=='not-run'&&!text(r?.observedResult))errors.push('Missing observedResult.');
  }else if(r&&Object.keys(r).some(k=>k!=='route')) errors.push('A skipped fixture cannot contain a test note.');
  return {id,prompt,lang,expected:e,recorded:r,route:e.route,state:e.state,passed:!errors.length,errors};
 });
}
export function runRouting(cases,{redact=false}={}){
 if(!Array.isArray(cases)||!cases.length)throw Error('At least one routing fixture is required.');
 definitions(cases,['plan-test','write-test-note','clarify','skip'],'Invalid routing fixture definition',redact);
 return cases.map(entry=>{
  const {id,prompt,lang,expected:e,recorded:r}=entry;
  const errors=[];
  if(r?.route!==e.route)errors.push('Recorded route differs from expected route.');
  if(e.route==='plan-test'){
   for(const field of ['setup','action','expectedResult'])if(!text(r?.[field]))errors.push(`Missing ${field}.`);
   if(r?.observedResult!==null)errors.push('A plan cannot claim an observed result.');
  }else if(e.route==='write-test-note'){
   const state=r?.state, evidence=state==='not-run'?r?.observedResult===null:text(r?.observedResult);
   if(!['not-run','passed','failed'].includes(state)||!text(r?.behavior)||!text(r?.expectedResult)||!evidence)errors.push('A test note needs a valid state and matching evidence.');
  }else if(e.route==='clarify'){
   if(!text(r?.question)||Object.keys(r||{}).some(k=>!['route','question'].includes(k)))errors.push('Ask one question without claiming a result.');
  }else if(r&&Object.keys(r).some(k=>k!=='route'))errors.push('A skipped fixture cannot contain an output.');
  return {id,prompt,lang,expected:e,recorded:r,route:e.route,passed:!errors.length,errors};
 });
}
const routeLabel={use:'Use skill',skip:'Skip skill','plan-test':'Plan a test','write-test-note':'Write a test note',clarify:'Ask for clarification'};
const h=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Each line says only what run() and runRouting() really test for that kind of case.
const checked={
 use:['Route, state, behaviour, expected and observed result','المسار والحالة والسلوك والنتيجة المتوقعة والملاحظة'],
 skip:['Route, and nothing else recorded','المسار، ودون أي تسجيل آخر'],
 'plan-test':['Route, setup, action, expected result, no claimed result','المسار والإعداد والإجراء والنتيجة المتوقعة، دون ادّعاء نتيجة'],
 'write-test-note':['Route, and a state with matching evidence','المسار، وحالة مع دليل مطابق لها'],
 clarify:['Route, and a question with nothing else','المسار، وسؤال دون أي شيء آخر'],
};
export function scorecard(rows){
 const kinds=new Map();
 for(const r of rows){const k=kinds.get(r.expected.route)||{route:r.expected.route,passed:0,total:0};k.total++;if(r.passed)k.passed++;kinds.set(k.route,k);}
 return [...kinds.values()];
}
const ar=t=>`<span class="ar" lang="ar" dir="rtl">${t}</span>`;
function summaryHtml(rows,{redact}){
 const failed=rows.map((r,i)=>({n:i+1,name:redact?`Case ${i+1}`:r.id,passed:r.passed})).filter(x=>!x.passed);
 const answer=failed.length?`<p class="answer bad">Failed: ${failed.map(x=>`<a href="#case-${x.n}"><bdi>${h(x.name)}</bdi></a>`).join(', ')}${ar('الحالات الفاشلة بالأعلى، اضغط على اسم أي منها.')}</p>`:`<p class="answer ok">No failures in these recorded outputs.${ar('لا إخفاقات في هذه المخرجات المسجّلة.')}</p>`;
 return `${answer}<table><caption>Passed, by expected kind of case${ar('الناجح حسب نوع الحالة المتوقع')}</caption><thead><tr><th scope="col">Kind</th><th scope="col">Passed</th><th scope="col">What is checked</th></tr></thead><tbody>${scorecard(rows).map(k=>`<tr><th scope="row">${h(routeLabel[k.route])}</th><td class="${k.passed===k.total?'ok':'bad'}">${k.passed} of ${k.total}</td><td>${checked[k.route][0]}${ar(checked[k.route][1])}</td></tr>`).join('')}</tbody></table>`;
}
// The text gets pasted outside the report, so recorded values appear only when they are one of the known words.
// Prompt and recorded output are added only on request, and never for a report that hides prompts.
export function failureText(row,n,{redact=false,details=false}={}){
 const route=v=>Object.hasOwn(routeLabel,v)?routeLabel[v]:v===undefined?'nothing':'not a known route';
 const state=v=>['passed','failed','not-run'].includes(v)?`, ${v}`:'';
 const lines=[`Skill Trials: ${redact?`Case ${n}`:row.id} failed`,`Expected: ${route(row.route)}${state(row.expected.state)}`,`Recorded: ${route(row.recorded?.route)}${state(row.recorded?.state)}`,...row.errors.map(e=>`- ${e}${arabic(e)?` / ${arabic(e)}`:''}`)];
 if(details&&!redact)lines.push(`Prompt: ${row.prompt}`,`Recorded output: ${JSON.stringify(row.recorded??null)}`);
 return lines.join('\n');
}
const copyBlock=(row,n,options)=>`<div class="copy"><label for="copy-${n}">Text to copy · <span lang="ar" dir="rtl">نص للنسخ</span></label><textarea id="copy-${n}" readonly rows="6" dir="auto">${h(failureText(row,n,options))}</textarea><button type="button" data-copy="copy-${n}">Copy · نسخ</button> <span role="status"></span></div>`;
// Where the browser refuses the clipboard, the text is selected so Ctrl+C still works.
const copyScript=`<script>document.addEventListener('click',async e=>{const b=e.target.closest('[data-copy]');if(!b)return;const t=document.getElementById(b.dataset.copy),s=b.nextElementSibling;try{await navigator.clipboard.writeText(t.value);s.textContent='Copied · تم النسخ';}catch{t.select();s.textContent='Selected, press Ctrl+C · تم التحديد';}});</script>`;
export function html(rows,{redact=false,failedOnly=false,details=false}={}){const total=rows.filter(x=>x.passed).length;return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Skill Trials</title><style>
:root{font:16px system-ui;background:#13121b;color:#f8f2ff}body{max-width:980px;margin:0 auto;padding:clamp(20px,5vw,60px)}h1{font:clamp(3.6rem,12vw,7rem)/1 Georgia,serif;margin:.21em 0}header{padding:14px 0 24px}.label{letter-spacing:.15em;text-transform:uppercase;font-size:.72rem;color:#ddb0ff;font-weight:800}p{line-height:1.55;color:#d6c9e2}output{background:#311f47;color:#f0d6ff;padding:.3em .6em;border-radius:5px;font-weight:700}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:12px}article{border:1px solid #4c3b60;border-radius:12px;padding:16px;background:#20192a}h2{font-size:1.2rem;margin:.25em 0}.ar{display:block}.warn{border:1px solid #c9a24b;border-radius:8px;padding:8px 12px;color:#ffe2a3}.ok{color:#a9e9c4}.bad{color:#ffb3c2}.answer{font-weight:700;overflow-wrap:anywhere}.answer a{color:inherit}table{width:100%;border-collapse:collapse;margin:8px 0;font-size:.9rem}caption{text-align:start;font-weight:700;padding:4px 0}th,td{border-bottom:1px solid #4c3b60;padding:8px 6px;text-align:start;vertical-align:top}td.ok,td.bad{white-space:nowrap;font-weight:700}article:target{border-color:#ffb3c2}.copy label{display:block;font-size:.8rem;margin-bottom:4px}textarea{box-sizing:border-box;width:100%;background:#13121b;color:inherit;border:1px solid #4c3b60;border-radius:8px;padding:8px;font:.85rem/1.5 ui-monospace,monospace}button{font:inherit;background:#311f47;color:inherit;border:1px solid #6d5688;border-radius:6px;padding:.35em .8em;margin-top:6px;cursor:pointer}textarea:focus-visible,button:focus-visible{outline:3px solid #a8dcff;outline-offset:2px}.case{font-size:.8rem;text-transform:uppercase;letter-spacing:.1em}
</style><main><header><span class="label">Evaluation kit / 02</span><h1>Skill Trials</h1><p>A repeatable check for recorded skill outputs. It does not run or score a live model.</p>${redact?'<p>Prompt text and original case IDs are hidden.</p>':''}<output>${total} of ${rows.length} fixtures passed</output>${summaryHtml(rows,{redact})}${failedOnly?`<p>${rows.length===total?'Nothing failed, so no cases are listed.':`Showing the ${rows.length-total} failed ${rows.length-total===1?'case':'cases'} only.`} <span class="ar" lang="ar" dir="rtl">${rows.length===total?'لا توجد حالات فاشلة، لذلك لا تُعرض أي حالة.':`تُعرض الحالات الفاشلة فقط: ${rows.length-total}.`}</span></p>`:''}${repeats(rows,{redact}).map(d=>`<p class="warn">Warning: same prompt in ${d.names.map(n=>/[\u0590-\u08FF]/.test(n)?`<bdi>${h(n)}</bdi>`:h(n)).join(', ')}${d.conflict?', with different expected routes':''}. <span class="ar" lang="ar" dir="rtl">تنبيه: نفس الطلب مكرر${d.conflict?' مع مسار متوقع مختلف':''}: <bdi>${h(d.names.join(', '))}</bdi></span></p>`).join('')}</header><section class="grid" aria-label="Fixture results">${rows.map((r,i)=>failedOnly&&r.passed?'':`<article id="case-${i+1}"><div class="case ${r.passed?'ok':'bad'}">Fixture ${r.passed?'passed':'failed'} · ${h(routeLabel[r.route]||r.route)}</div><h2>${redact?`Case ${i+1}`:h(r.id)}</h2>${redact?'':`<p lang="${r.lang==='ar'?'ar':'en'}" dir="auto">${h(r.prompt)}</p>`}${r.state?`<p>Expected test outcome: ${h(r.state)}.</p>`:''}${r.errors.length?`<ul>${r.errors.map(e=>messageHtml(e,h)).join('')}</ul>${copyBlock(r,i+1,{redact,details})}`:''}</article>`).join('')}</section></main>${rows.some(r=>!r.passed)?copyScript:''}</html>`;}
export function runPack(pack,options){
 if(pack?.version!==1||!['note','routing'].includes(pack.kind)||!Array.isArray(pack.cases)||pack.cases.length>250)throw Error('Expected a version 1 note or routing pack with up to 250 cases.');
 return (pack.kind==='note'?run:runRouting)(pack.cases,options);
}
const blank={
 'plan-test':{setup:'',action:'',expectedResult:'',observedResult:null},
 'write-test-note':{state:'',behavior:'',expectedResult:'',observedResult:''},
 clarify:{question:''},
 skip:{},
};
export function template(route){
 if(!Object.hasOwn(blank,route))throw Error(`Template route must be one of: ${Object.keys(blank).join(', ')}.`);
 return {version:1,kind:'routing',cases:[{id:`my-${route}-case`,lang:'en',prompt:'',expected:{route},recorded:{route:'',...blank[route]}}]};
}
export function addCase(pack,route){
 if(pack?.version!==1||pack.kind!=='routing'||!Array.isArray(pack.cases))throw Error('Cases can only be added to a version 1 routing pack.');
 if(pack.cases.length>=250)throw Error('The pack already has 250 cases.');
 const fresh=template(route).cases[0],used=new Set(pack.cases.map(c=>c?.id));
 let n=1,id=fresh.id;while(used.has(id))id=`${fresh.id}-${++n}`;
 return {...pack,cases:[...pack.cases,{...fresh,id}]};
}
// Spacing, letter case and Unicode form do not make a prompt different. A repeat is a warning, never a failure.
export function repeats(rows,{redact=false}={}){
 const groups=new Map();
 rows.forEach((r,i)=>{const k=r.prompt.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();if(!groups.has(k))groups.set(k,[]);groups.get(k).push({name:redact?`case-${i+1}`:r.id,route:r.expected.route});});
 return [...groups.values()].filter(g=>g.length>1).map(g=>({names:g.map(c=>c.name),conflict:new Set(g.map(c=>c.route)).size>1}));
}
// A few lines to paste into a chat. Prompts and recorded outputs never appear.
export function brief(rows,{lang='en',redact=false}={}){
 if(!['en','ar'].includes(lang))throw Error('--brief takes en or ar.');
 const ar=lang==='ar',passed=rows.filter(r=>r.passed).length,failed=rows.length-passed,lines=[ar?`مختبر السكلز: نجح ${passed} من ${rows.length}، وفشل ${failed}.`:`Skill Trials: ${passed} of ${rows.length} passed, ${failed} failed.`];
 const bad=rows.map((r,i)=>({r,name:redact?`case-${i+1}`:r.id})).filter(x=>!x.r.passed);
 for(const {r,name} of bad.slice(0,10))lines.push(`- ${name}: ${r.errors.map(e=>(ar&&arabic(e))||e).join(' ')}`);
 if(bad.length>10)lines.push(ar?`وحالات فاشلة أخرى: ${bad.length-10}.`:`And ${bad.length-10} more failed.`);
 for(const d of repeats(rows,{redact}))lines.push(ar?`تنبيه: نفس الطلب في ${d.names.join('، ')}${d.conflict?' مع مسار متوقع مختلف':''}.`:`Warning: same prompt in ${d.names.join(', ')}${d.conflict?', with different expected routes':''}.`);
 lines.push(ar?'فحص لمخرجات مسجّلة، دون تشغيل نموذج.':'Checks recorded outputs only, no model was run.');
 return lines.join('\n');
}
export function summarize(rows,{redact=false,key}={}){
 if(key!==undefined&&Buffer.byteLength(key)<32)throw Error('Match key must be at least 32 bytes.');
 const mac=v=>createHmac('sha256',key).update(v).digest('hex');
 const passed=rows.filter(r=>r.passed).length;
 return {version:1,ids:redact?'positional':'original',...(key!==undefined&&{keyId:mac('skill-trials:key-id').slice(0,16)}),total:rows.length,passed,failed:rows.length-passed,
  cases:rows.map(({id,prompt,expected,route,state,passed,errors},i)=>({id:redact?`case-${i+1}`:id,...(key!==undefined&&{match:mac(JSON.stringify([id,prompt,expected?.route,expected?.state??null]))}),route,state,passed,errors}))};
}
// Both reports are written beside their targets first, so a bad path leaves neither half updated.
async function writeAll(files){
 const staged=[];
 try{
  for(const [path,body] of files){
   const existing=await stat(path).catch(()=>null);if(existing?.isDirectory())throw Object.assign(Error('directory'),{code:'EISDIR',path});
   const temp=`${path}.${process.pid}.tmp`;staged.push([temp,path]);await writeFile(temp,body);
  }
  for(const [temp,path] of staged)await rename(temp,path);
 }catch(e){
  await Promise.all(staged.map(([temp])=>rm(temp,{force:true}).catch(()=>{})));
  const target=files.map(([path])=>path).find(path=>String(e.path).startsWith(path))??e.path;
  throw Error(`Could not write the report (${e.code}): ${target}`);
 }
}
async function canonical(path){try{return await realpath(path);}catch(e){if(e.code!=='ENOENT')throw e;return resolve(path);}}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 // Exit 1 means a fixture failed; exit 3 means the input could not be used.
 try{
 const {values}=parseArgs({options:{pack:{type:'string'},out:{type:'string'},json:{type:'string'},'hide-prompts':{type:'boolean'},'match-key':{type:'string'},'negative-control':{type:'boolean'},template:{type:'string'},add:{type:'string'},brief:{type:'string'},'failed-only':{type:'boolean'},'copy-details':{type:'boolean'}}});
 if(values['copy-details']&&values['hide-prompts'])throw Error('--copy-details cannot be used with --hide-prompts.');
 if(values.add!==undefined&&values.template===undefined)throw Error('--add needs --template to say which kind of case.');
 if(values.template!==undefined){
  if(Object.keys(values).some(k=>!['template','out','add'].includes(k))||values.out&&values.add)throw Error('--template takes either --out or --add.');
  if(values.add){
   const file=await realpath(values.add),info=await stat(file);if(!info.isFile()||info.size>512_000)throw Error('The pack must be a local JSON file at most 512 KB.');
   let pack;const source=await readFile(file,'utf8');try{pack=JSON.parse(source);}catch{throw Error('The pack is not valid JSON.');}
   const next=addCase(pack,values.template),body=JSON.stringify(next,null,2)+'\n';
   if(Buffer.byteLength(body)>512_000)throw Error('Adding a case would take the pack over 512 KB.');
   await writeAll([[file,body]]);console.log(`Added ${next.cases.at(-1).id} to ${values.add} (${next.cases.length} cases).`);
  }else{
  const text=JSON.stringify(template(values.template),null,2)+'\n';
  if(!values.out)process.stdout.write(text);
  else{try{await writeFile(values.out,text,{flag:'wx'});}catch(e){throw Error(e.code==='EEXIST'?`Not overwriting an existing file: ${values.out}`:`Could not write the template (${e.code}): ${values.out}`);}console.log(`Template written: ${values.out}`);}
  }
 }else{
 if(values.brief!==undefined&&!['en','ar'].includes(values.brief))throw Error('--brief takes en or ar.');
 const dest=values.out||'report.html';
 const outputs=await Promise.all([dest,values.json].filter(Boolean).map(canonical));
 if(new Set(outputs).size!==outputs.length||values.pack&&outputs.includes(await canonical(values.pack))||values['match-key']&&outputs.includes(await canonical(values['match-key'])))throw Error('Pack, match key, HTML and JSON paths must be distinct.');
 let results;
 if(values.pack){
  if(values['negative-control'])throw Error('Negative control is only available for the bundled pack.');
  const s=await stat(values.pack);if(!s.isFile())throw Error('The pack path is not a file.');if(s.size>512_000)throw Error(`The pack is ${Math.ceil(s.size/1000)} KB; the limit is 512 KB.`);
  let pack;const source=await readFile(values.pack,'utf8');try{pack=JSON.parse(source);}catch{throw Error('The pack is not valid JSON.');}
  results=runPack(pack,{redact:values['hide-prompts']});
 }else{
  for(const name of ['write-test-note','plan-test']){const content=await readFile(new URL(`./skills/${name}/SKILL.md`,import.meta.url),'utf8');if(!validateSkill(content))throw Error(`Invalid SKILL.md: ${name}`);}
  const fixtures=JSON.parse(await readFile(new URL('./cases.json',import.meta.url),'utf8'));
  if(values['negative-control'])fixtures[0].recorded.observedResult='';
  const routing=JSON.parse(await readFile(new URL('./routing-cases.json',import.meta.url),'utf8'));
  results=[...run(fixtures),...runRouting(routing)];
 }
 const settings={redact:values['hide-prompts'],failedOnly:values['failed-only'],details:values['copy-details'],key:values['match-key']?(await readFile(values['match-key'],'utf8')).trim():undefined};
 const summary=summarize(results,settings);
 await writeAll([[dest,html(results,settings)],...(values.json?[[values.json,JSON.stringify(summary,null,2)+'\n']]:[])]);
 if(!values.brief)for(const d of repeats(results,settings))console.error(`Skill Trials: warning: same prompt in ${d.names.join(', ')}${d.conflict?', with different expected routes':''}.`);
 if(values.brief){console.log(brief(results,{lang:values.brief,redact:settings.redact}));console.error(`Report: ${dest}`);}else
 console.log(`${summary.passed}/${summary.total} fixtures passed. Report: ${dest}`);process.exitCode=summary.failed?1:0;
 }
 }catch(e){
  console.error(`Skill Trials: ${e.code==='ENOENT'?`file not found: ${e.path}`:e.message}`);process.exitCode=3;
 }
}
