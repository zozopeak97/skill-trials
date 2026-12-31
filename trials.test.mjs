import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {run,runRouting,runPack,summarize,html,scorecard,failureText,validateSkill} from './trials.mjs';
const cases=JSON.parse(await readFile(new URL('./cases.json',import.meta.url),'utf8'));
test('sample covers positive/negative routing and all cases pass',()=>{const r=run(cases);assert.deepEqual(r.map(x=>x.route),['use','use','use','skip','skip','skip']);assert.equal(r.filter(x=>x.passed).length,6)});
test('bad notes fail regardless of claimed success',()=>{const wrong=structuredClone(cases);wrong[0].recorded.observedResult='';wrong[2].recorded.observedResult='Claimed run';assert.deepEqual(run(wrong).filter(x=>!x.passed).map(x=>x.id),['keyboard','unrun']);});
test('duplicate definitions are rejected and prompt HTML is escaped',()=>{assert.throws(()=>run([cases[0],cases[0]]),/Invalid fixture/);const s=html(run([{...cases[0],prompt:'<button>bad</button>'}]));assert.match(s,/&lt;button&gt;/);assert.doesNotMatch(s,/<button>bad/);});
test('sample metadata passes and malformed metadata fails',async()=>{assert.equal(validateSkill(await readFile(new URL('./skills/write-test-note/SKILL.md',import.meta.url),'utf8')),true);assert.equal(validateSkill('no metadata'),false)});

const mixed=JSON.parse(await readFile(new URL('./routing-cases.json',import.meta.url),'utf8'));
test('two skill routes, ambiguous and mixed prompts, and skip all match',()=>{const r=runRouting(mixed);assert.equal(r.filter(x=>x.passed).length,5);assert.equal(r.filter(x=>x.route==='clarify').length,2);});
test('clarification and plans reject claimed outcomes',()=>{const r=structuredClone(mixed);r[0].recorded.observedResult='Made up';r[2].recorded.state='passed';assert.deepEqual(runRouting(r).filter(x=>!x.passed).map(x=>x.id),['new-test','ambiguous']);});

test('custom packs enforce version and format, JSON summary omits prompt and recorded evidence',()=>{const r=runPack({version:1,kind:'routing',cases:mixed});const sum=summarize(r);assert.equal(sum.total,5);assert.equal(sum.passed,5);assert.equal(sum.failed,0);assert.equal(Object.hasOwn(sum.cases[0],'prompt'),false);assert.throws(()=>runPack({version:2,kind:'routing',cases:mixed}),/version 1/);assert.throws(()=>runPack({version:1,kind:'other',cases:mixed}),/version 1/);});

test('Arabic pack accepts mixed prompts, keeps RTL metadata in HTML, and omits prompts in JSON',async()=>{const pack=JSON.parse(await readFile(new URL('./sample-pack-ar.json',import.meta.url),'utf8'));const r=runPack(pack);assert.deepEqual(r.map(x=>x.route),['plan-test','write-test-note','clarify','skip']);assert.equal(summarize(r).passed,4);assert.match(html(r),/lang="ar" dir="auto"/);assert.equal(Object.hasOwn(summarize(r).cases[0],'prompt'),false);const bad=structuredClone(pack);bad.cases[2].recorded.question='';assert.equal(summarize(runPack(bad)).failed,1);});

test('redacted reports suppress prompt and identifying case ID while keeping failure detail',()=>{const forged=structuredClone(mixed[0]);forged.id='unique-private-id';forged.prompt='unique-private-prompt';forged.recorded.observedResult='unique-private-output';const r=runRouting([forged]);const settings={redact:true};const rendered=html(r,settings), summary=JSON.stringify(summarize(r,settings));assert.doesNotMatch(rendered+summary,/unique-private/);assert.match(rendered,/Case 1/);assert.match(rendered,/A plan cannot claim/);assert.match(summary,/case-1/);assert.equal(summarize(r,settings).failed,1);});

test('Arabic case names in the repeat warning keep their own order', () => {
  const rows = run([0, 1].map(i => ({ id: `حالة ${i + 1}`, prompt: 'same', expected: { route: 'skip' }, recorded: { route: 'skip' } })));
  assert.match(html(rows), /same prompt in <bdi>حالة 1<\/bdi>, <bdi>حالة 2<\/bdi>/);
});

test('the scorecard counts by expected kind and links each failure to its card', () => {
  const bad = structuredClone(mixed); bad[0].recorded.observedResult = 'Made up';
  const rows = runRouting(bad);
  assert.deepEqual(scorecard(rows).map(k => [k.route, k.passed, k.total]), [['plan-test', 0, 1], ['write-test-note', 1, 1], ['clarify', 2, 2], ['skip', 1, 1]]);
  const page = html(rows);
  assert.match(page, /<a href="#case-1"><bdi>new-test<\/bdi><\/a>/);
  assert.match(page, /<article id="case-1">/);
  assert.match(html(rows, { redact: true }), /<bdi>Case 1<\/bdi>/);
  assert.doesNotMatch(html(rows, { redact: true }), /new-test/);
  assert.match(html(runRouting(mixed), { failedOnly: true }), /No failures in these recorded outputs[\s\S]*2 of 2/);
});

test('copy text never brings back IDs, prompts or recorded output when prompts are hidden', async () => {
  const { mkdtemp, writeFile, readFile } = await import('node:fs/promises');
  const { spawnSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const cases = [{ id: 'ZEBRA-id', prompt: 'ZEBRA-prompt', expected: { route: 'plan-test' }, recorded: { route: 'ZEBRA-route', state: 'ZEBRA-state', setup: 'ZEBRA-setup', observedResult: 'ZEBRA-output' } }];
  const rows = runRouting(cases);
  for (const details of [false, true]) {
    assert.doesNotMatch(failureText(rows[0], 1, { redact: true, details }) + html(rows, { redact: true, details }), /ZEBRA/);
  }
  const plain = failureText(rows[0], 1);
  assert.match(plain, /ZEBRA-id failed\nExpected: Plan a test\nRecorded: not a known route\n- /);
  assert.doesNotMatch(plain, /ZEBRA-(prompt|route|state|setup|output)/);
  assert.match(failureText(rows[0], 1, { details: true }), /ZEBRA-prompt[\s\S]*ZEBRA-output/);
  const dir = await mkdtemp(join(tmpdir(), 'copy-'));
  const pack = join(dir, 'pack.json'), out = join(dir, 'out.html');
  await writeFile(pack, JSON.stringify({ version: 1, kind: 'routing', cases }));
  const run = extra => spawnSync(process.execPath, [fileURLToPath(new URL('./trials.mjs', import.meta.url)), '--pack', pack, '--out', out, ...extra], { encoding: 'utf8' });
  assert.equal(run(['--hide-prompts']).status, 1);
  const hidden = await readFile(out, 'utf8');
  assert.match(hidden, /Case 1 failed/);
  assert.doesNotMatch(hidden, /ZEBRA/);
  const both = run(['--hide-prompts', '--copy-details']);
  assert.equal(both.status, 3);
  assert.match(both.stderr, /cannot be used with/);
});
