// How each case did over several runs, oldest first. Matching is the same as compare.mjs, never by position.
import {writeFile} from 'node:fs/promises'; import {fileURLToPath} from 'node:url'; import {resolve,basename} from 'node:path'; import {parseArgs} from 'node:util';
import {compareSummaries,readSummary,sameFile} from './compare.mjs';
const h=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Every earlier run is matched against the latest one, so the rows are the latest run's cases.
export function historyOf(runs){
 if(!Array.isArray(runs)||runs.length<2||runs.length>10)throw Error('Give 2 to 10 summaries, oldest first.');
 const latest=runs.at(-1),earlier=runs.slice(0,-1).map(run=>{
  const r=compareSummaries(run,latest),passed=new Map();
  for(const [list,value] of [[r.regressions,true],[r.stillPassing,true],[r.fixed,false],[r.stillFailing,false]])for(const id of list)passed.set(id,value);
  return {passed,gone:r.unmatchedBefore.length};
 });
 const cases=latest.cases.map(c=>{
  const results=[...earlier.map(e=>e.passed.get(c.id)??null),c.passed];
  const seen=results.filter(x=>x!==null),before=results.slice(0,-1).findLast(x=>x!==null);
  const flips=seen.slice(1).filter((x,i)=>x!==seen[i]).length;
  const change=before===undefined?'new':before&&!c.passed?'worse':!before&&c.passed?'better':c.passed?'passing':'failing';
  return {id:c.id,route:c.route??'',results,change,unsteady:flips>1};
 });
 const order=['worse','failing','better','new','passing'];
 cases.sort((a,b)=>order.indexOf(a.change)-order.indexOf(b.change)||b.unsteady-a.unsteady);
 return {cases,gone:earlier.map(e=>e.gone),unmatchedPrevious:earlier.at(-1).gone>0||earlier.at(-1).passed.size<latest.cases.length};
}
export const exitCode=r=>r.cases.some(c=>c.change==='worse')?1:r.unmatchedPrevious?2:0;
const words={worse:['Got worse','تراجعت'],failing:['Still failing','ما زالت تفشل'],better:['Got better','تحسّنت'],new:['No earlier result','لا نتيجة سابقة'],passing:['Still passing','ما زالت تنجح']};
const marks=value=>value===null?['none','–','no match','لا مطابقة']:value?['pass','✓','passed','نجحت']:['fail','✗','failed','فشلت'];
export function historyText(result){
 const count=key=>result.cases.filter(c=>c.change===key).length;
 const lines=Object.entries(words).filter(([key])=>count(key)).map(([key,[en]])=>`${en}: ${count(key)}`);
 for(const c of result.cases)if(c.change!=='passing'||c.unsteady)lines.push(`  ${c.results.map(v=>marks(v)[1]).join(' ')}  ${c.id}${c.unsteady?' (back and forth)':''}`);
 return lines.join('\n');
}
export function historyHtml(result,names){
 const ar=text=>`<span lang="ar" dir="rtl">${text}</span>`;
 const count=key=>result.cases.filter(c=>c.change===key).length;
 const cell=(value,i)=>{const [kind,sign,en]=marks(value);return `<li class="${kind}" aria-label="Run ${i+1}: ${en}"><small aria-hidden="true">${i+1}</small><b aria-hidden="true">${sign}</b></li>`;};
 const gone=result.gone.map((n,i)=>n?`<li>Run ${i+1}: ${n} ${n===1?'case does':'cases do'} not match anything in the latest run. · ${ar(`حالات بلا مطابقة في آخر تشغيل: ${n}`)}</li>`:'').join('');
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Skill Trials history</title><style>
:root{font:16px system-ui;background:#13121b;color:#f8f2ff}body{max-width:820px;margin:0 auto;padding:clamp(20px,5vw,60px)}h1{font:clamp(2.4rem,8vw,4rem)/1.05 Georgia,serif;margin:.3em 0}h2{font-size:1.05rem;margin:0 0 4px}p,span{color:#d6c9e2}output{display:inline-block;background:#311f47;color:#f0d6ff;padding:.35em .7em;border-radius:5px;font-weight:700}section{border:1px solid #4c3b60;border-radius:12px;padding:12px 16px;margin:12px 0;background:#20192a;overflow-wrap:anywhere}section.worse{border-color:#ffb3c2}section.worse .tag{color:#ffb3c2;font-weight:700}section.better .tag{color:#a5edbd;font-weight:700}.strip{display:flex;flex-wrap:wrap;gap:6px;list-style:none;padding:0;margin:8px 0 0}.strip li{display:grid;place-items:center;width:40px;padding:3px 0;border-radius:6px;border:1px solid #6a5b80}.strip small{font-size:.65rem;color:#d6c9e2}.strip .pass{background:#17382b;border-color:#5fbf8b}.strip .fail{background:#46202c;border-color:#ff8fa5}.strip .none{border-style:dashed}
</style><main><h1>Run history</h1><p lang="ar" dir="rtl">سجل التشغيلات</p><output>Got worse: ${count('worse')} · Got better: ${count('better')} · Still failing: ${count('failing')}</output><p lang="ar" dir="rtl">تراجعت: ${count('worse')} · تحسّنت: ${count('better')} · ما زالت تفشل: ${count('failing')}</p><p>Each case is compared with its last matched result. ✓ passed, ✗ failed, – no match.</p><p lang="ar" dir="rtl">تُقارن كل حالة بآخر نتيجة مطابقة لها.</p><ol>${names.map(n=>`<li><bdi>${h(n)}</bdi></li>`).join('')}</ol>${gone?`<ul>${gone}</ul>`:''}${result.cases.map(c=>`<section class="${c.change}"><h2 dir="auto">${h(c.id)}</h2><span>${h(c.route)}</span> · <span class="tag">${words[c.change][0]} · ${ar(words[c.change][1])}</span>${c.unsteady?` · <span class="tag">Back and forth · ${ar('متذبذبة')}</span>`:''}<ol class="strip" dir="ltr">${c.results.map(cell).join('')}</ol></section>`).join('')}</main></html>`;
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{
  const {values,positionals:paths}=parseArgs({options:{out:{type:'string'}},allowPositionals:true});
  if(paths.length<2||paths.length>10)throw Error('Usage: node history.mjs oldest.json ... latest.json [--out history.html] (2 to 10 summaries)');
  if(values.out&&await sameFile(values.out,paths))throw Error('The report path must differ from every summary.');
  const result=historyOf(await Promise.all(paths.map(readSummary)));
  if(values.out)await writeFile(values.out,historyHtml(result,paths.map(p=>basename(p))));
  console.log(historyText(result));process.exitCode=exitCode(result);
 }catch(e){console.error(`Could not read the history: ${e.message}`);process.exitCode=3;}
}
