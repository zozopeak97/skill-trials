import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtemp,readFile,writeFile} from 'node:fs/promises';import {spawnSync} from 'node:child_process';import {tmpdir} from 'node:os';import {join} from 'node:path';import {fileURLToPath} from 'node:url';
import {historyOf,historyHtml,historyText,exitCode} from './history.mjs';
const run=results=>({version:1,ids:'original',cases:Object.entries(results).map(([id,passed])=>({id,route:'use',passed}))});
const runs=[run({a:true,b:false,c:true,d:true}),run({a:true,b:false,c:false,d:true}),run({d:true,c:true,b:true,a:false,e:true})];
test('each case gets one result per run, worst news first',()=>{
 const r=historyOf(runs);
 assert.deepEqual(r.cases.map(c=>[c.id,c.change,c.unsteady]),[['a','worse',false],['c','better',true],['b','better',false],['e','new',false],['d','passing',false]]);
 assert.deepEqual(r.cases[0].results,[true,true,false]);assert.deepEqual(r.cases[3].results,[null,null,true]);
 assert.equal(exitCode(r),1);assert.match(historyText(r),/Got worse: 1\n[\s\S]*✓ ✓ ✗  a\n  ✓ ✗ ✓  c \(back and forth\)/);assert.doesNotMatch(historyText(r),/  d$/m);
});
test('a gap keeps the last matched result, and lost cases are counted per run',()=>{
 const r=historyOf([run({a:true,old:true}),run({b:true}),run({a:false,b:true})]);
 assert.equal(r.cases[0].change,'worse');assert.deepEqual(r.cases[0].results,[true,null,false]);assert.deepEqual(r.gone,[1,0]);
 assert.equal(exitCode(historyOf([run({a:true}),run({a:true,b:true})])),2);
 assert.equal(exitCode(historyOf([run({a:true}),run({a:true})])),0);
});
test('redacted runs without a key never match by position',()=>{
 const hidden={version:1,ids:'positional',cases:[{id:'case-1',route:'use',passed:true}]};
 assert.deepEqual(historyOf([hidden,hidden]).cases[0].results,[null,true]);
});
test('the page escapes names and needs between 2 and 10 runs',()=>{
 const page=historyHtml(historyOf([run({'<i>':true}),run({'<i>':false})]),['<b>.json','two.json']);
 assert.doesNotMatch(page,/<i>|<b>\.json/);assert.match(page,/aria-label="Run 2: failed"/);
 assert.throws(()=>historyOf([runs[0]]),/2 to 10/);assert.throws(()=>historyOf(Array(11).fill(runs[0])),/2 to 10/);
});
test('the command writes the page, names bad input and never overwrites a summary',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'history-')),cli=fileURLToPath(new URL('./history.mjs',import.meta.url));
 const paths=await Promise.all(runs.map(async(r,i)=>{const p=join(dir,`${i}.json`);await writeFile(p,JSON.stringify(r));return p;}));
 const go=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});
 const ok=go(...paths,'--out',join(dir,'h.html'));assert.equal(ok.status,1);assert.match(await readFile(join(dir,'h.html'),'utf8'),/Run history/);
 assert.equal(go(...paths,'--out',paths[0]).status,3);assert.deepEqual(JSON.parse(await readFile(paths[0],'utf8')),runs[0]);
 const missing=go(paths[0],join(dir,'none.json'));assert.equal(missing.status,3);assert.match(missing.stderr,/file not found: .*none\.json/);
});
