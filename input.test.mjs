import {test} from 'node:test';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';import {mkdtemp,writeFile,readFile,readdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
const cli=fileURLToPath(new URL('./trials.mjs',import.meta.url));
test('an invalid pack gives one plain line, exit 3, and leaves an earlier report alone',async()=>{const dir=await mkdtemp(join(tmpdir(),'trials-')),out=join(dir,'out.html');await writeFile(out,'earlier');
 const file=async(name,text)=>{const p=join(dir,name);await writeFile(p,text);return p;};
 const cases=[[join(dir,'none.json'),/file not found/],[await file('broken.json','{"secret-prompt": oops'),/not valid JSON/],[await file('version.json','{"version":2}'),/version 1/],[await file('null.json','{"version":1,"kind":"routing","cases":[null]}'),/routing fixture definition \(case 1\)/],[await file('big.json',' '.repeat(600_000)),/600 KB; the limit is 512 KB/],[dir,/not a file/]];
 for(const [pack,expected] of cases){const r=spawnSync(process.execPath,[cli,'--pack',pack,'--out',out],{encoding:'utf8'});assert.equal(r.status,3,pack);assert.match(r.stderr,expected);assert.equal(r.stderr.trim().split('\n').length,1);assert.doesNotMatch(r.stderr,/secret-prompt/);assert.equal(await readFile(out,'utf8'),'earlier');}});
test('an unwritable report path gives one line and leaves both earlier files alone',async()=>{const dir=await mkdtemp(join(tmpdir(),'trials-out-')),out=join(dir,'out.html');await writeFile(out,'earlier');
 for(const [args,expected] of [[['--out',join(dir,'missing','x.html')],/Could not write the report \(ENOENT\)/],[['--out',dir],/\(EISDIR\)/],[['--out',out,'--json',join(dir,'missing','x.json')],/\(ENOENT\).*x\.json/]]){const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});assert.equal(r.status,3);assert.match(r.stderr,expected);assert.equal(r.stderr.trim().split('\n').length,1);}
 assert.equal(await readFile(out,'utf8'),'earlier');assert.deepEqual(await readdir(dir),['out.html']);});

test('repeated prompts are warned about without failing the run, and hidden IDs stay hidden',async()=>{const {repeats,html,runRouting}=await import('./trials.mjs');
 const c=(id,prompt,route)=>({id,prompt,expected:{route},recorded:{route,...(route==='clarify'?{question:'Which?'}:{})}});
 const rows=runRouting([c('secret-a','Fix  the page','skip'),c('secret-b','fix the page ','clarify'),c('other','Something else','skip')]);
 assert.deepEqual(repeats(rows),[{names:['secret-a','secret-b'],conflict:true}]);assert.ok(rows.every(r=>r.passed));
 assert.match(html(rows),/same prompt in secret-a, secret-b, with different expected routes/);
 const hidden=html(rows,{redact:true});assert.match(hidden,/same prompt in case-1, case-2/);assert.doesNotMatch(hidden,/secret-/);
 assert.deepEqual(repeats(runRouting([c('a','one','skip'),c('b','two','skip')])),[]);});

test('the brief is short, bilingual on request, and keeps hidden IDs and prompts out',async()=>{const {brief,runRouting}=await import('./trials.mjs');
 const rows=runRouting(Array.from({length:13},(_,i)=>({id:`secret-${i}`,prompt:`private words ${i}`,expected:{route:'skip'},recorded:{route:i?'clarify':'skip'}})));
 const en=brief(rows,{redact:true});assert.match(en,/^Skill Trials: 1 of 13 passed, 12 failed\./);assert.match(en,/- case-2: Recorded route differs/);assert.match(en,/And 2 more failed/);assert.doesNotMatch(en,/secret|private/);
 assert.match(brief(rows,{lang:'ar'}),/المسار المسجّل يختلف/);assert.throws(()=>brief(rows,{lang:'fr'}),/en or ar/);
 const {spawnSync}=await import('node:child_process');const {fileURLToPath}=await import('node:url');const {mkdtemp}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'brief-')),r=spawnSync(process.execPath,[fileURLToPath(new URL('./trials.mjs',import.meta.url)),'--brief','en','--out',join(dir,'r.html')],{encoding:'utf8'});
 assert.equal(r.status,0);assert.equal(r.stdout.trim().split('\n')[0],'Skill Trials: 11 of 11 passed, 0 failed.');});

test('a rejected pack names each wrong case and the reason, without IDs when hidden',async()=>{const {runPack}=await import('./trials.mjs');
 const ok={id:'fine',prompt:'p',expected:{route:'skip'},recorded:{route:'skip'}};
 const pack={version:1,kind:'routing',cases:[ok,{...ok,id:'secret-twin'},{...ok,id:'secret-twin',prompt:' '},{id:'x',prompt:'p',lang:'fr',expected:{route:'nope'}},null]};
 assert.throws(()=>runPack(pack),e=>/case 3\) "secret-twin": id is already used by an earlier case; prompt is missing or empty\./.test(e.message)&&/case 4\) "x": lang must be ar or en; expected\.route must be one of/.test(e.message)&&/case 5\): the case is not an object/.test(e.message));
 assert.throws(()=>runPack(pack,{redact:true}),e=>/case 3\)/.test(e.message)&&!/secret/.test(e.message));
 assert.throws(()=>runPack({version:1,kind:'note',cases:Array(9).fill({id:'',prompt:'',expected:{route:'use'}})}),/And 4 more invalid cases/);});

test('failed-only lists failures, keeps their positions and full counts, and leaves the summary complete',async()=>{const {html,summarize,runRouting}=await import('./trials.mjs');
 const c=(id,got)=>({id,prompt:'p '+id,expected:{route:'skip'},recorded:{route:got}});const rows=runRouting([c('good','skip'),c('broken','clarify')]);
 const page=html(rows,{failedOnly:true});assert.match(page,/1 of 2 fixtures passed/);assert.match(page,/Showing the 1 failed case only/);assert.match(page,/broken/);assert.doesNotMatch(page,/>good</);
 assert.match(html(rows,{failedOnly:true,redact:true}),/<h2>Case 2<\/h2>/);assert.match(html(rows.slice(0,1),{failedOnly:true}),/Nothing failed/);assert.equal(summarize(rows).cases.length,2);});
