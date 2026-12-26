# zhdk-portfolio

Portfolio for the application to the ZHdK (Bachelor Game Design).

- Domain: zhdk-portfolio.ditshej.ch
- Status: foundation (core, controls, room modules, DE/EN). Rooms and content follow.

## Setup

After cloning, enable the repository's Git hooks once:

```sh
git config core.hooksPath .githooks/base
```

## Run locally

Needs Node.js 22 or newer.

```sh
npm ci
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm test           # unit tests with coverage
npm run test:e2e   # browser tests (needs: npx playwright install)
bin/preview        # production build served on http://localhost:8132
```

Controls: move with WASD or arrow keys, interact with E/Enter/Space, cancel with C/Escape, click or tap the floor to set a target. Rooms are switched in the menu; the language (DE/EN) too.

Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
Nothing is committed directly to `main`; work goes through pull requests.

Look and building blocks: [`docs/element-library.md`](docs/element-library.md).

See `docs/plan.md` for the plan and `CLAUDE.md` for project knowledge.
