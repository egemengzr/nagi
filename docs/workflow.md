# Branch and release workflow

Use pull requests for changes to both long-lived branches. Keep each topic branch short-lived and focused on a single change.

| Purpose | Branch from | Example head | PR base | Merge |
| --- | --- | --- | --- | --- |
| Feature | dev | feature/controller-focus | dev | Merge commit |
| Bug fix | dev | fix/duplicate-input | dev | Merge commit |
| Documentation | dev | docs/contributor-guide | dev | Merge commit |
| Maintenance | dev | chore/build-tools | dev | Merge commit |
| Release | dev | dev | main | Merge commit |
| Urgent fix for a released version | main | hotfix/startup-crash | main | Merge commit |
| Synchronize after a hotfix | updated main | main | dev | Merge commit |

## First contribution

For a fork, set `upstream` to the project repository and keep `origin` pointed at your fork. Maintainers working in the project repository can substitute `origin` for `upstream`.

```sh
git fetch upstream
git switch --no-track -c fix/duplicate-input upstream/dev
```

Review the diff, stage only intended files and check staged whitespace with `git diff --cached --check`. Use a descriptive PR title such as `fix(input): ignore held buttons after reconnect`. Push the topic branch to your fork. Select the project's dev branch as the PR base and complete the template.

## Review

Review the diff and test evidence before merging. Link the relevant issue, record any missing hardware checks and resolve review threads. Prefer independent review when available. A sole maintainer may review and merge their own PR after recording the checks. Delete merged topic branches. Keep dev after a release.

## Releases and urgent fixes

Keep main stable. Before a release, freeze merges to dev, verify the exact candidate using the [device test plan](device-test.md), and attach results, known limitations and rollback instructions to the release PR. Merge dev into main with a merge commit to preserve ancestry. Tag the resulting main commit with the approved version, for example `v0.1.0`. Resume development on dev.

For an urgent regression, start from main and include a regression test or reproduction procedure. After the hotfix merges, open a main-to-dev synchronization PR before the next release. Resolve conflicts on a separate sync branch based on dev if needed.

## Maintainer setup

Initialize main with a minimal first commit, then create dev from it. Keep main as the default branch. Merge the templates into main during bootstrap so contributors can use them before the first software release. Publish both branches before enabling protection.

For main and dev, require pull requests, block force pushes and deletion, and require resolved conversations. Enable merge commits only. Disable squash merging, rebase merging and the linear history requirement. Leave required approvals at zero while there is only one maintainer. Raise the minimum to one once an independent reviewer is available. Only require status checks that already run on the target branch. Keep automatic branch deletion off or ensure dev is protected from deletion.
