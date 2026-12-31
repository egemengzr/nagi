# Contributing

Nagi targets handheld and docked Switch consoles. Every daily action must work with the right Joy-Con alone. See the [control and startup contract](docs/controls.md). Start with [the first release](docs/first-release.md) and [the device test plan](docs/device-test.md). These describe targets. No hardware pass is implied.

## First contribution

1. Pick one reproducible issue or propose a small change. Include the user action and the expected result. Documentation fixes need no issue.
2. Branch from the latest upstream `dev` and open your pull request against `dev`. See [Branch and release workflow](docs/workflow.md). Keep unrelated formatting and dependency updates separate.
3. For a bug, reproduce the failure first. Add a regression test for logic that can run without hardware. For hardware behavior, record the smallest repeatable test.
4. Run the relevant checks. Include exact commands and results in your pull request. Mark unavailable checks as untested and explain why.
5. Update the controls, setup steps and recovery instructions affected by your change. Use the pull request template. Flag any new permissions or background processes.

The executable and build system are pending. The first executable change must include a clean checkout build, run, test and uninstall procedure with supported dependency versions. Until then, check documentation links and run `git diff --check`.

## Code and comments

Write documentation and comments in English. Use the language's native documentation format for public APIs. Describe purpose, inputs and units, outputs, ownership, side effects and failure behavior where applicable. State thread or event-loop constraints when callers need them.

Document non-obvious decisions next to the relevant code. Explain the failure prevented, including hardware workarounds. Link a test or issue when useful. Avoid narrating individual statements. For example, a focus handler might need this comment.

    Ignore held buttons until release after reconnect. Otherwise the A press
    used to reconnect can also launch the currently focused application.

Keep device events separate from navigation decisions. Test focus changes with synthetic actions. Make the launcher the only owner of its focus state. Only one input path may dispatch an action at a time.

## Reporting safely

Never attach account credentials, authentication files, cookies, pairing keys, full browser profiles, game files or SD card images. Redact identifiers and personal paths in logs. Report security issues privately to the maintainer before posting reproduction details.

## Contribution license

Nagi uses the [Apache License 2.0](LICENSE). Unless you explicitly state otherwise, contributions you intentionally submit for inclusion in Nagi are covered by the same license. No separate contributor agreement is required. Only submit work you have the right to contribute. Identify third-party code and assets in your pull request and include their licenses and attribution notices.
