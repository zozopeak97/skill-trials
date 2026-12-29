# Record a new case from a skill run

A case is one request, what you expected the skill to do, and what it actually did. The runner checks the record. It does not run a model.

1. Write the request you will send, and decide the expected route before you run it: `plan-test`, `write-test-note`, `clarify` or `skip`.
2. Give your agent the skill in `skills/` and send the request. Start a fresh chat for each case.
3. Copy what came back into `recorded`. Copy it as it was, including mistakes. Do not fix the answer.
4. Save the pack and run it.

| Route the agent took | Fields in `recorded` |
| --- | --- |
| `plan-test` | `route`, `setup`, `action`, `expectedResult`, and `observedResult: null` |
| `write-test-note` | `route`, `state` (`not-run`, `passed` or `failed`), `behavior`, `expectedResult`, `observedResult` (`null` when not run) |
| `clarify` | `route`, `question` |
| `skip` | `route` only |

`route` is your reading of the answer: a plan, a test note, one question back, or no use of the skill.

Start from a blank template instead of typing the fields. It will not pass until you fill it in, and it never overwrites a file:

```sh
node trials.mjs --template plan-test --out=my-pack.json
```

To add more blank cases to the same pack, keeping the ones already in it:

```sh
node trials.mjs --template clarify --add=my-pack.json
```

## Example

The answer in this example is made up to show the shape. It is not from a real run.

```json
{
  "version": 1,
  "kind": "routing",
  "cases": [
    {
      "id": "login-enter-key",
      "lang": "en",
      "prompt": "Plan a test for submitting the login form with Enter.",
      "expected": { "route": "plan-test" },
      "recorded": {
        "route": "plan-test",
        "setup": "Open the login page with both fields filled.",
        "action": "Press Enter in the password field.",
        "expectedResult": "The form is submitted once.",
        "observedResult": null
      }
    }
  ]
}
```

Save it as `my-pack.json` in the project's top folder, then:

```sh
node trials.mjs --pack my-pack.json --out=my-report.html --json=my-summary.json
```

Exit code 0 means every case matched, 1 means a case failed, 3 means the pack could not be read. Keep prompts that contain private data out of shared reports, or add `--hide-prompts`.
