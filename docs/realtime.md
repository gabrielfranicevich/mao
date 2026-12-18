# Realtime protocol

The server attaches Socket.IO to the existing Fastify HTTP server. A client connects to the same origin and authenticates with its guest session.

## Connection

```ts
const socket = io(origin, {
  auth: {
    roomId,
    token
  }
});
```

The server validates the session token and confirms that the authenticated player belongs to the requested room before joining the room channel. The room ID is the Socket.IO room name.

## Server events

| Event | Payload | Purpose |
| --- | --- | --- |
| `room:state` | Room | Current room configuration, status, host, and player identities. |
| `room:presence` | `{ roomId, players: [{ id, name, connected }] }` | Connection presence for every room member. |
| `game:state` | `{ public, private }` | Shared game state plus the recipient's private hand. |

The public game state contains the deck mode and remaining deck size. In random mode, `deckSize` is `null` because draws are made with replacement and the deck has no finite remaining count. It also contains the central card, complete play history, proposals, player identities, and hand counts. It never contains any player's hand.

The private state contains only the authenticated recipient's player ID and hand. The server emits a separate private state to each connected socket.

## Client event

Clients submit the same validated action objects used by the HTTP action endpoint:

```ts
socket.emit("game:action", action, (result) => {
  if (!result.ok) {
    handleError(result.error);
  }
});
```

Supported actions include `draw-card`, `play-card`, `propose-penalty`, `vote-penalty`, `propose-card-return`, `vote-card-return`, and `finish`.

The server derives the actor from the authenticated socket session and rejects actions whose actor ID does not match that player. The acknowledgement is `{ ok: true }` or `{ ok: false, error }`.

## Reconnection and consistency

Socket.IO's client reconnects automatically. Every successful connection, including a reconnect, receives a fresh room snapshot, presence state, public game state, and private hand. The server does not rely on a client's cached game state for recovery.

Socket actions and HTTP actions share the per-game operation queue. With PostgreSQL enabled, each mutation also runs in a transaction that locks the game row with `SELECT ... FOR UPDATE`, preventing lost updates across server instances. Presence is currently held in process memory; horizontal deployment requires a shared Socket.IO adapter and shared presence coordination.
