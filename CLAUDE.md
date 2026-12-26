# zhdk-portfolio

Portfolio website for the ZHdK application (Bachelor Game Design). Domain: zhdk-portfolio.ditshej.ch. Plan: `docs/plan.md`.

## Stack and commands

- Stack: not decided yet. No package manager, no build, no tests so far.
- Setup once after cloning: `git config core.hooksPath .githooks/base`.
- Checks of the CI job `quality` (run before every push):
  - `npx --yes prettier@3.10.3 --check .`
  - `shellcheck -S warning .githooks/base/* .claude/hooks/base/post-edit.sh`
  - `python3 -m py_compile .claude/hooks/base/pre-bash.py`
- The object format is SHA-256. CI checks out with `ditshej/rig-ci/checkout@v1`, not `actions/checkout`.

## Look

- The look (palette 3g, UI, room blocks, glasses) is documented in `docs/element-library.md`. Follow it when building. No game code exists yet.

## Privacy and test data

- The repository is public. Never commit real personal data (names, addresses, grades, application documents) or secrets.
- Use only invented test data.

## Deploy and hosting

- Not decided yet. No deployment without an explicit task.

## Enforcement

- Hooks and CI come from the rig-enforcement skill (base version 9). Do not edit `.claude/settings.json`, `.claude/hooks/base/`, `.githooks/base/` or `docs/ai-review/base.md`; project rules go into the `project/` folders and `docs/ai-review/project.md`. Only the neutral `security` and `gitleaks` jobs come from `ditshej/rig-ci@v1` (changes go to Galadriel). The project's own `quality` job checks only the repository files so far; once the stack is chosen, it gets the stack's formatter, static analysis, tests with coverage and dependency audit.
- Releases are tags `vX.Y.Z` (semantic versioning). Before tagging, run the AI review from the rig-enforcement skill; the hook blocks the tag without `Status: pass`.
