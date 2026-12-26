# zhdk-portfolio

Portfolio website for the ZHdK application (Bachelor Game Design). Domain: zhdk-portfolio.ditshej.ch. Plan: `docs/plan.md`.

## Stack and commands

- Stack: not decided yet. No package manager, no build, no tests so far.
- Setup once after cloning: `git config core.hooksPath .githooks/base`.

## Privacy and test data

- The repository is public. Never commit real personal data (names, addresses, grades, application documents) or secrets.
- Use only invented test data.

## Deploy and hosting

- Not decided yet. No deployment without an explicit task.

## Enforcement

- Hooks and CI come from the rig-enforcement skill (base version 9). Do not edit `.claude/settings.json`, `.claude/hooks/base/`, `.githooks/base/` or `docs/ai-review/base.md`; project rules go into the `project/` folders and `docs/ai-review/project.md`. Only the neutral `security` and `gitleaks` jobs come from `ditshej/rig-ci@v1` (changes go to Galadriel); a `quality` job (formatter, static analysis, tests) is added once the stack is chosen.
- Releases are tags `vX.Y.Z` (semantic versioning). Before tagging, run the AI review from the rig-enforcement skill; the hook blocks the tag without `Status: pass`.
