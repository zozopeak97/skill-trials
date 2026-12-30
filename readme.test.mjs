// Runs every `node ...` command written in the README, in order, in a scratch copy of the project.
import {test} from 'node:test';import assert from 'node:assert/strict';
import {cp,mkdtemp,readFile,symlink} from 'node:fs/promises';import {existsSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
test('README commands run as written',async()=>{
 const here=fileURLToPath(new URL('.',import.meta.url)),dir=await mkdtemp(join(tmpdir(),'readme-'));
 await cp(here,dir,{recursive:true,filter:p=>!/node_modules|previews|\.git$/.test(p)});
 if(existsSync(join(here,'node_modules')))await symlink(join(here,'node_modules'),join(dir,'node_modules'));
 const text=(await readFile(join(dir,'README.md'),'utf8')).replace(/\\\n\s*/g,'');
 const commands=[...text.matchAll(/```sh\n([\s\S]*?)```/g)].flatMap(m=>m[1].split('\n')).filter(l=>l.startsWith('node '));
 assert.ok(commands.length>2);
 for(const command of commands){
  const r=spawnSync('sh',['-c',command],{cwd:dir,encoding:'utf8',timeout:60_000});
  assert.equal(r.status,command.includes('examples/wide.html')?1:0,`${command}\n${r.stderr}`);
 }
});
