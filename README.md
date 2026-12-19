# [Mao](https://mao-game.onrender.com)

Online multiplayer Mao using a 48-card Spanish deck.

## Stack

- TypeScript for game and room logic.
- Fastify HTTP API with Zod request validation.
- React and Vite for the browser application.
- Socket.IO for realtime multiplayer updates.
- Node's built-in test runner for the test suite.

## Game rules

The game uses a Spanish deck with four suits and values from 1 through 12.

Two deck modes are available:

- Random: every draw independently selects one of the 48 card identities, so repetitions are allowed.
- Non-repeating: cards in players' hands are unavailable. Played cards return to the available pool. If the pool is exhausted, another complete 48-card pack is added.

The initial hand size defaults to five cards and can be configured per room. Players may play any card from their hands at any time.

Penalties require approval from both the proposer and the target. A proposal may also require the target to recover their most recently played card. Card-return proposals require unanimous approval and return a randomly selected percentage of the target's hand, rounded up.

## Runtime and deployment

Mao is a server-authoritative multiplayer application. Rooms, guest sessions, players, games, hands, proposals, and game history are stored only in the running server process.

There is no database and no external persistence. Restarting or replacing the server process discards all rooms, sessions, and active games. A player can reconnect to an existing room after a temporary disconnection while that server process remains alive.

The repository is configured for Render as a Node.js web service:

- Build command: `pnpm install --frozen-lockfile && pnpm build`
- Start command: `pnpm start`
- Node.js: 22.16.0 or newer.

The service binds to `0.0.0.0` and uses Render's `PORT` environment variable. No `DATABASE_URL` or PostgreSQL service is required.

## HTTP endpoints

- `POST /api/rooms`: create a room and guest session.
- `POST /api/rooms/:code/join`: join a waiting room.
- `GET /api/rooms/:id`: retrieve room state using a bearer token.
- `POST /api/rooms/:id/start`: start the game as host.
- `GET /api/games/:id`: retrieve game state using a bearer token.
- `POST /api/games/:id/actions`: execute a validated, authorized action.

The API exposes only the requesting player's hand for room games. Other players' hands remain private; their hand counts are public.

## Tests

Tests are organized from small rules to complete runtime behavior:

- `tests/unit/`: value objects, domain models, and pure functions.
- `tests/component/`: isolated domain components such as decks and hands.
- `tests/integration/`: complete server and game-engine workflows.

Add each test at the narrowest layer that can verify the behavior. Higher layers compose lower-level components.
