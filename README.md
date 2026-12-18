# Mao

Online multiplayer Mao using a 48-card Spanish deck.

## Stack

- TypeScript for domain logic.
- Fastify HTTP API with Zod request validation.
- PostgreSQL with Drizzle ORM for room, guest-session, game-state, and action-event persistence.
- React and Socket.IO remain planned for the next frontend and realtime milestones.
- Node's built-in test runner for the layered test suite.

## Domain foundation

The domain foundation provides:

- A Spanish deck with four suits and values from 1 through 12.
- Random draws, where each draw is independent and repeated identities are allowed.
- Non-repeating draws, where cards held by players are unavailable until returned.
- Automatic replenishment with a complete 48-card pack when the non-repeating pool is empty.
- Player hands, an initial neutral table card, and initial game setup.
- An initial hand size of five cards by default, configurable per game.
- An injectable random source for deterministic tests.

The rules milestone adds free card play, mutual penalty approval, optional recovery of the target's most recently played card, unanimous card-return proposals, random selection of returned cards, and manual game termination. Card-return percentages are supplied per proposal; fractional card counts are rounded up.

A game requires at least two players and has no artificial maximum player count. Each player's initial hand is dealt in player-list order. In non-repeating mode, every dealt card is removed from the available pool until returned.

## Deployment

The repository is configured for Render as a Node.js web service:

- Build command: `pnpm install --frozen-lockfile && pnpm build`
- Start command: `pnpm start`
- Node.js: 22.16.0 or newer.

The service binds to `0.0.0.0` and uses Render's `PORT` environment variable. Set `DATABASE_URL` to a PostgreSQL connection string to enable durable room, guest-session, and game-state storage. Without it, the server uses in-memory storage for local development. The root path serves an unstyled room and game page. Players can create a room, join by code, start a game as host, play cards, propose and vote on penalties, propose unanimous card returns, and finish the game. The page stores the guest session token locally and can restore the room after reload. Room games expose only the requesting player's hand; opponents' hand counts remain visible.\n\nRoom endpoints:\n\n- `POST /api/rooms`: create a room and guest session.\n- `POST /api/rooms/:code/join`: join a waiting room.\n- `GET /api/rooms/:id`: retrieve room state using a bearer token.\n- `POST /api/rooms/:id/start`: start the game as host.\n- `GET /api/games/:id`: retrieve game state using a bearer token.\n- `POST /api/games/:id/actions`: execute a validated, authorized action.\n\n`DATABASE_URL` enables durable PostgreSQL storage. Game actions are serialized with row-level transactions, and the action log is stored in `game_events`. Without `DATABASE_URL`, in-memory mode is available for local development and tests. Direct game creation is retained for development tests and disabled in production.

## Test structure

Tests are organized from small rules to complete runtime behavior:

- `tests/unit/`: value objects, domain models, and pure functions.
- `tests/component/`: isolated domain components such as decks and hands.
- `tests/integration/`: complete server and game-engine workflows.
- `tests/system/`: multiplayer behavior, concurrency, and transport boundaries.

Add each test at the narrowest layer that can verify the behavior. Higher layers compose lower-level components.
