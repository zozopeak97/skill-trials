import {readFile,stat,realpath,writeFile} from 'node:fs/promises'; import {fileURLToPath} from 'node:url'; import {resolve} from 'node:path'; import {parseArgs} from 'node:util'; import {messageHtml} from './messages.mjs';
function check(s){
 if(s?.version!==1||!Array.isArray(s.cases)||s.cases.length>250)throw Error('Expected a version 1 summary with up to 250 cases.');
 const ids=new Set(),marks=new Set();
 for(const c of s.cases){
  if(typeof c?.id!=='string'||typeof c.passed!=='boolean'||ids.has(c.id))throw Error('Each case needs a unique ID and a pass or fail result.');
  ids.add(c.id);
  if(c.match!==undefined){if(marks.has(c.match))throw Error('Duplicate match value.');marks.add(c.match);}
 }
}
// Keyed match values win. Original IDs are the fallback. Positions never match.
export function compareSummaries(before,after){
 check(before);check(after);
 const keyed=Boolean(before.keyId)&&before.keyId===after.keyId;
 const named=before.ids==='original'&&after.ids==='original';
 const field=keyed?'match':named?'id':null;
 const old=new Map(field?before.cases.filter(c=>c[field]!==undefined).map(c=>[c[field],c]):[]);
 const out={matchedBy:keyed?'key':named?'id':'none',regressions:[],fixed:[],stillPassing:[],stillFailing:[],unmatchedBefore:[],unmatchedAfter:[],wasId:{}};
 const used=new Set();
 for(const c of after.cases){
  const b=field?old.get(c[field]):undefined;
  if(!b||b.route!==c.route||b.state!==c.state){out.unmatchedAfter.push(c.id);continue;}
  used.add(b);out.wasId[c.id]=b.id;
  out[b.passed?(c.passed?'stillPassing':'regressions'):(c.passed?'fixed':'stillFailing')].push(c.id);
 }
 out.unmatchedBefore=before.cases.filter(c=>!used.has(c)).map(c=>c.id);
 return out;
}
export const exitCode=r=>r.regressions.length?1:r.unmatchedBefore.length||r.unmatchedAfter.length?2:0;
const h=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Takes the result of compareSummaries plus the two summaries it came from. Adds no data they lack.
export function compareHtml(result,before,after){
 const now=new Map(after.cases.map(c=>[c.id,c])),then=new Map(before.cases.map(c=>[c.id,c]));
 const matched=result.regressions.length+result.fixed.length+result.stillPassing.length+result.stillFailing.length;
 const unmatched=result.unmatchedBefore.length+result.unmatchedAfter.length;
 const count=result.regressions.length;
 const verdictAr=count?`إخفاقات جديدة: ${count}`:!matched?'تعذّرت مطابقة أي حالة. لا يمكن الحكم.':unmatched?'لا إخفاقات جديدة في الحالات المطابقة. بعض الحالات لم تتطابق.':'لا توجد إخفاقات جديدة.';
 const ar=text=>`<span lang="ar" dir="rtl">${text}</span>`;
 const routes={use:'استخدام السكل','skip':'تخطّي السكل','plan-test':'تخطيط اختبار','write-test-note':'كتابة ملاحظة اختبار',clarify:'طلب توضيح'};
 const verdict=result.regressions.length?`${result.regressions.length} new ${result.regressions.length===1?'failure':'failures'}`:!matched?'Nothing could be matched. No conclusion.':unmatched?'No new failures among matched cases. Some cases could not be matched.':'No new failures.';
 const item=(id,cases,was,errors)=>`<li><strong dir="auto">${h(id)}</strong>${was&&was!==id?` <span>(was ${/[\u0590-\u08FF]/.test(was)?`<bdi>${h(was)}</bdi>`:h(was)})</span>`:''} <span>${h(cases.get(id).route??'')}${Object.hasOwn(routes,cases.get(id).route)?` · ${ar(routes[cases.get(id).route])}`:''}</span>${errors&&Array.isArray(cases.get(id).errors)?`<ul>${cases.get(id).errors.map(e=>messageHtml(e,h)).join('')}</ul>`:''}</li>`;
 const section=(key,[title,titleAr],ids,cases,errors=false)=>ids.length?`<section class="${key}"><h2>${title} (${ids.length}) · ${ar(titleAr)}</h2><ol>${ids.map(id=>item(id,cases,cases===now?result.wasId[id]:undefined,errors)).join('')}</ol></section>`:'';
 const [how,howAr]={key:['Cases matched by private match key.','طوبقت الحالات بمفتاح مطابقة خاص.'],id:['Cases matched by original ID. Edited prompts are not detected.','طوبقت الحالات بالمعرّف الأصلي. تعديل نص الطلب لا يُكتشف.'],none:['These summaries share no match key or original IDs. Positions are never used.','لا يوجد مفتاح مطابقة أو معرّفات أصلية مشتركة. لا تُستخدم المواضع أبداً.']}[result.matchedBy];
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Skill Trials comparison</title><style>
:root{font:16px system-ui;background:#13121b;color:#f8f2ff}body{max-width:820px;margin:0 auto;padding:clamp(20px,5vw,60px)}h1{font:clamp(2.4rem,8vw,4rem)/1.05 Georgia,serif;margin:.3em 0}h2{font-size:1.1rem}p,span{color:#d6c9e2}output{display:inline-block;background:#311f47;color:#f0d6ff;padding:.35em .7em;border-radius:5px;font-weight:700}section{border:1px solid #4c3b60;border-radius:12px;padding:0 16px 6px;margin:14px 0;background:#20192a;overflow-wrap:anywhere}.new{border-color:#ffb3c2}.new h2{color:#ffb3c2}li{margin:6px 0}.ar{display:block}
</style><main><h1>Run comparison</h1><p class="title-ar" lang="ar" dir="rtl">مقارنة التشغيلين</p><output>${verdict}</output><p class="verdict-ar" lang="ar" dir="rtl">${verdictAr}</p><p>${how}</p><p lang="ar" dir="rtl">${howAr}</p>${section('new',['New failures','إخفاقات جديدة'],result.regressions,now,true)}${section('un-after',['Unmatched in the new run','غير مطابقة في التشغيل الجديد'],result.unmatchedAfter,now,true)}${section('un-before',['Unmatched in the old run','غير مطابقة في التشغيل القديم'],result.unmatchedBefore,then)}${section('failing',['Still failing','ما زالت تفشل'],result.stillFailing,now,true)}${section('fixed',['Fixed','تم إصلاحها'],result.fixed,now)}${section('passing',['Still passing','ما زالت تنجح'],result.stillPassing,now)}</main></html>`;
}
export async function sameFile(out,paths){
 const real=p=>realpath(p).catch(e=>{if(e.code!=='ENOENT')throw e;return resolve(p);});
 return (await Promise.all(paths.map(real))).includes(await real(out));
}
export async function readSummary(p){
 const s=await stat(p).catch(e=>{throw Error(e.code==='ENOENT'?`file not found: ${p}`:`could not open ${p} (${e.code})`);});
 if(!s.isFile()||s.size>512_000)throw Error(`Summary must be a local JSON file at most 512 KB: ${p}`);
 const source=await readFile(p,'utf8');
 if(!source.trim())throw Error(`the summary file is empty: ${p}`);
 try{return JSON.parse(source);}catch{throw Error(`the summary is not valid JSON: ${p}`);}
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 try{
  const {values,positionals:paths}=parseArgs({options:{out:{type:'string'}},allowPositionals:true});
  if(paths.length!==2)throw Error('Usage: node compare.mjs before.json after.json [--out report.html]');
  if(values.out&&await sameFile(values.out,paths))throw Error('The report path must differ from both summaries.');
  const [before,after]=await Promise.all(paths.map(readSummary));
  const result=compareSummaries(before,after);
  if(values.out)await writeFile(values.out,compareHtml(result,before,after));
  console.log(JSON.stringify(result,null,2));process.exitCode=exitCode(result);
 }catch(e){console.error(`Could not compare: ${e.message}`);process.exitCode=3;}
}
