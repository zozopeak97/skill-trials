import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,writeFile,symlink,mkdir} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
import {runFolder,folderText} from './folder.mjs';
test('a folder of packs is totalled, and rejected files are listed instead of dropped',async()=>{
 const root=await mkdtemp(join(tmpdir(),'packs-')),dir=join(root,'packs');await mkdir(dir);
 const pack=(...got)=>JSON.stringify({version:1,kind:'routing',cases:got.map((route,i)=>({id:`secret-${i}`,prompt:`words ${i}`,expected:{route:'skip'},recorded:{route}}))});
 await writeFile(join(dir,'a.json'),pack('skip','skip'));await writeFile(join(dir,'b.json'),pack('skip','clarify'));await writeFile(join(dir,'c.json'),'{');await writeFile(join(dir,'notes.txt'),'x');
 await writeFile(join(root,'outside.json'),pack('skip'));await symlink(join(root,'outside.json'),join(dir,'d.json'));
 const s=await runFolder(dir);assert.deepEqual([s.total,s.passed,s.failed,s.rejected,s.packs.length],[4,3,1,2,4]);
 assert.match(folderText(s),/FAIL b\.json: 1\/2 \(secret-1\)/);assert.match(folderText(s),/REJECTED d\.json: Not a regular file/);
 const hidden=folderText(await runFolder(dir,{redact:true}));assert.doesNotMatch(hidden,/secret|words|a\.json/);assert.match(hidden,/FAIL pack-2: 1\/2 \(case-2\)/);
 const cli=fileURLToPath(new URL('./folder.mjs',import.meta.url));assert.equal(spawnSync(process.execPath,[cli,dir]).status,3);assert.equal(spawnSync(process.execPath,[cli,join(root,'none')]).status,3);
});

test('saved totals can be compared by pack name, and hidden names are refused',async()=>{
 const {readFile}=await import('node:fs/promises');const root=await mkdtemp(join(tmpdir(),'since-')),dir=join(root,'packs');await mkdir(dir);
 const pack=(...got)=>JSON.stringify({version:1,kind:'routing',cases:got.map((route,i)=>({id:`c${i}`,prompt:`words ${i}`,expected:{route:'skip'},recorded:{route}}))});
 const cli=fileURLToPath(new URL('./folder.mjs',import.meta.url)),go=(...a)=>spawnSync(process.execPath,[cli,dir,...a],{encoding:'utf8'}),before=join(root,'before.json');
 await writeFile(join(dir,'a.json'),pack('skip','clarify'));await writeFile(join(dir,'b.json'),pack('skip'));assert.equal(go('--json',before).status,1);
 assert.equal(JSON.parse(await readFile(before,'utf8')).packs.length,2);assert.match(go('--since',before).stdout,/No change in failures/);
 const {rm}=await import('node:fs/promises');await rm(join(dir,'b.json'));await writeFile(join(dir,'a.json'),pack('clarify','skip','skip'));
 const r=go('--since',before);assert.equal(r.status,1);assert.match(r.stdout,/NEW FAILURES a\.json: c0/);assert.match(r.stdout,/NO LONGER FAILING a\.json \(fixed or removed\): c1/);assert.match(r.stdout,/CASE COUNT a\.json: 2 to 3/);assert.match(r.stdout,/MISSING PACK b\.json/);
 assert.equal(go('--since',before,'--hide-prompts').status,3);assert.equal(go('--json',join(dir,'x.json')).status,3);
 const hidden=join(root,'hidden.json');go('--hide-prompts','--json',hidden);assert.match(go('--since',hidden).stderr,/without --hide-prompts/);
});

test('each kind of rejected pack gets a next step that matches the real error',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hint-'));
 const files={'a.json':'{secret','b.json':'{"version":2}','c.json':'{"version":1,"kind":"routing","cases":[]}','d.json':'{"version":1,"kind":"routing","cases":[{"id":"secret-x"}]}','e.json':' '.repeat(600_000)};
 for(const [n,body] of Object.entries(files))await writeFile(join(root,n),body);
 const lines=folderText(await runFolder(root,{redact:true})).split('\n').filter(l=>l.startsWith('  To fix:'));
 assert.equal(lines.length,5);for(const [i,word] of [/quote, comma/,/"version": 1/,/at least one case/,/cases named above/,/512 KB/].entries())assert.match(lines[i],word);
 assert.doesNotMatch(lines.join(' '),/secret/);
});
