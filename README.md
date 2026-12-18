# Mao

Online multiplayer Mao using a 48-card Spanish deck.

## Stack

- TypeScript across frontend and backend.
- React for the web client.
- Node.js with Fastify and Socket.IO for the server.
- PostgreSQL for persistent data.
- Vitest for the layered test suite.

## Test structure

Tests are organized from small rules to complete runtime behavior:

- `tests/unit/`: value objects and pure functions.
- `tests/component/`: isolated domain components such as decks and hands.
- `tests/integration/`: complete game-engine workflows.
- `tests/system/`: multiplayer behavior, concurrency, and transport boundaries.

Add each test at the narrowest layer that can verify the behavior. Higher layers compose lower-level components.
