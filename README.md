# Skill Trials · مختبر السكلز

Repeatable checks on recorded outputs of agent skills, with English and Arabic cases. It checks what you recorded and never runs or scores a live model.

<p dir="rtl" lang="ar">فحوصات قابلة للتكرار لمخرجات مسجّلة من مهارات الوكلاء، بحالات عربية وإنكليزية. يفحص ما سجّلته، ولا يشغّل أي نموذج.</p>

![The sample report: recorded cases and how many passed](screenshot.png)

## Try it

You need Node.js 22 or newer. Nothing is uploaded anywhere.

```sh
node trials.mjs --out=trials.html
```

Open `trials.html`. All 11 sample cases should pass. The top of the report counts passes by kind of case and links any failure to its card. Add `--brief en` or `--brief ar` for a few lines to paste into a chat, or `--failed-only` to list only failures. Each failed case has a short text to copy: what was expected, the route recorded and what is wrong. Prompts and recorded output stay out of it unless you add `--copy-details`, which cannot be combined with `--hide-prompts`. `node folder.mjs examples/packs` runs a folder of packs and says how to fix any it rejects; add `--json before.json` to save the totals and `--since before.json` next time. See [RECORDING.md](RECORDING.md) to add your own case.

## Details

### Run your own recorded skill pack

```sh
node trials.mjs --pack sample-pack-ar.json \
  --out review.html --json summary.json
```

Packs contain `version: 1`, `kind: "note"` or `"routing"`, and a `cases` array. Every fixture has a unique ID, a prompt, an expected route and recorded output. See the included sample pack for a routing example, and `cases.json` for note case shapes. The structured summary includes case IDs, routes and check results, but not prompt text or recorded evidence. The HTML report includes the prompts and case IDs by default. Add `--hide-prompts` to leave out prompt text and replace case IDs with neutral numbers in both HTML and JSON. Routes, outcomes and check messages stay visible, so still review a report before sharing it. A failed case returns exit 1 after writing the reports. The Arabic sample includes four Arabic or mixed-language prompts with right-to-left display and explicit routing. CI runs both built-in and Arabic packs plus an expected-exit-1 control.

### Compare two skill runs

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" > match.key
node trials.mjs --hide-prompts --match-key match.key --out before.html --json before.json
node trials.mjs --hide-prompts --match-key match.key --out after.html --json after.json
node compare.mjs before.json after.json --out comparison.html
```

To see more than two runs, give `history.mjs` 2 to 10 summaries, oldest first. Each case in the latest run gets a strip of its results, marked when it got worse, got better or keeps going back and forth:

```sh
node history.mjs before.json after.json --out history.html
```

It matches cases the same way and uses the same exit codes, based on each case's last matched result.

Exit codes of `compare.mjs`: 0 everything matched with no new failures, 1 a case passed before and fails now, 2 some cases could not be matched, 3 bad input. Cases are never matched by their position. With the same key, a case is followed through inserts, removals and reorders, and one whose ID, prompt or expected result changed is unmatched. Keep the key private and out of exports: anyone holding it can test guesses against the match values. The values also show that two exports contain the same case. Without a key, only unredacted summaries match, by ID, and prompt edits are not detected.

## Tests

```sh
npm ci
npx playwright install chromium
npm test
```

Tested on Linux. No license has been chosen yet.

<div dir="rtl" lang="ar">

## التجربة

تحتاج Node.js 22 أو أحدث. لا يُرفع أي شيء.

```sh
node trials.mjs --out=trials.html
```

افتح `trials.html`. يجب أن تنجح الحالات الإحدى عشرة كلها. أضف `--brief ar` لتحصل على أسطر قصيرة تلصقها في أي محادثة.

لتشغيل مجلد حزم كامل:

```sh
node folder.mjs examples/packs
```

</div>
