# Mao

Online multiplayer Mao using a 48-card Spanish deck.

## Stack

- TypeScript for domain logic.
- Node.js HTTP service for the initial deployment.
- React, Fastify, Socket.IO, and PostgreSQL are planned for the game implementation.
- Node's built-in test runner for the layered test suite.

## Deployment

The repository is configured for Render as a Node.js web service:

- Build command: `pnpm install --frozen-lockfile && pnpm build`
- Start command: `pnpm start`
- Node.js: 22.16.0 or newer.

The service binds to `0.0.0.0` and uses Render's `PORT` environment variable. The root path serves a landing page; `/health` and `/api/health` return a JSON health response.

## Test structure

Tests are organized from small rules to complete runtime behavior:

- `tests/unit/`: value objects and pure functions.
- `tests/component/`: isolated domain components such as decks and hands.
- `tests/integration/`: complete server and game-engine workflows.
- `tests/system/`: multiplayer behavior, concurrency, and transport boundaries.

Add each test at the narrowest layer that can verify the behavior. Higher layers compose lower-level components.
