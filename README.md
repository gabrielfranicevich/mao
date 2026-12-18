# Mao

Online multiplayer Mao using a 48-card Spanish deck.

## Stack

- TypeScript for domain logic.
- Node.js HTTP service for the initial deployment.
- React, Fastify, Socket.IO, and PostgreSQL are planned for the game implementation.
- Node's built-in test runner for the layered test suite.

## Domain foundation

The first domain milestone provides:

- A Spanish deck with four suits and values from 1 through 12.
- Random draws, where each draw is independent and repeated identities are allowed.
- Non-repeating draws, where cards held by players are unavailable until returned.
- Automatic replenishment with a complete 48-card pack when the non-repeating pool is empty.
- Player hands and initial game setup.
- An initial hand size of five cards by default, configurable per game.
- An injectable random source for deterministic tests.

A game requires at least two players and has no artificial maximum player count. Each player's initial hand is dealt in player-list order. In non-repeating mode, every dealt card is removed from the available pool until returned.

## Deployment

The repository is configured for Render as a Node.js web service:

- Build command: `pnpm install --frozen-lockfile && pnpm build`
- Start command: `pnpm start`
- Node.js: 22.16.0 or newer.

The service binds to `0.0.0.0` and uses Render's `PORT` environment variable. The root path serves an unstyled game setup page. It can create an in-memory game and display each player's initial hand. `/api/games` creates games, `/api/games/:id` retrieves them, and `/health` plus `/api/health` return a JSON health response.

## Test structure

Tests are organized from small rules to complete runtime behavior:

- `tests/unit/`: value objects, domain models, and pure functions.
- `tests/component/`: isolated domain components such as decks and hands.
- `tests/integration/`: complete server and game-engine workflows.
- `tests/system/`: multiplayer behavior, concurrency, and transport boundaries.

Add each test at the narrowest layer that can verify the behavior. Higher layers compose lower-level components.
