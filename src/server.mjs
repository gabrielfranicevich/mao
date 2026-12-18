import Fastify from "fastify";
import { z } from "zod";
import { initializeDatabase, loadGame, loadGames, persistGame, updateGameTransaction } from "./persistence/database.ts";
import { RoomService } from "./server/room-service.ts";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createGame } from "./domain/game.ts";
import { playCard } from "./domain/actions.ts";
import { proposePenalty, votePenaltyProposal } from "./domain/penalties.ts";
import { proposeCardReturn, voteCardReturnProposal } from "./domain/returns.ts";
import { finishGame } from "./domain/lifecycle.ts";

const games = new Map();

const page = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Mao</title>
  </head>
  <body>
    <main>
      <h1>Mao</h1>
      <p>Partidas de Mao con baraja española.</p>
      <section>
        <h2>Nueva sala</h2>
        <form id="room-create-form">
          <label for="room-player-name">Tu nombre</label>
          <input id="room-player-name" name="name" maxlength="64" required>
          <label for="room-deck-mode">Modo de mazo</label>
          <select id="room-deck-mode" name="deckMode">
            <option value="non-repeating">Sin repetición</option>
            <option value="random">Aleatorio</option>
          </select>
          <label for="room-hand-size">Cartas iniciales</label>
          <input id="room-hand-size" name="initialHandSize" type="number" min="0" max="1000" value="5" required>
          <button type="submit">Crear sala</button>
        </form>
        <h2>Unirse a una sala</h2>
        <form id="room-join-form">
          <label for="room-code">Código de sala</label>
          <input id="room-code" name="code" maxlength="8" required>
          <label for="join-player-name">Tu nombre</label>
          <input id="join-player-name" name="name" maxlength="64" required>
          <button type="submit">Unirse</button>
        </form>
      </section>
      <section id="room" aria-live="polite">
        <h2>Sala</h2>
        <p>Todavía no estás en una sala.</p>
      </section>
      <section hidden>
        <h2>Partida directa (modo de desarrollo)</h2>
        <form id="game-form">
          <label for="players">Jugadores (uno por línea)</label>
          <textarea id="players" name="players" required>Jugador 1
Jugador 2</textarea>
          <label for="deck-mode">Modo de mazo</label>
          <select id="deck-mode" name="deckMode">
            <option value="non-repeating">Sin repetición</option>
            <option value="random">Aleatorio</option>
          </select>
          <label for="hand-size">Cartas iniciales por jugador</label>
          <input id="hand-size" name="initialHandSize" type="number" min="0" value="5" required>
          <button type="submit">Crear partida</button>
        </form>
      </section>
      <section id="game" aria-live="polite">
        <h2>Partida</h2>
        <p>Todavía no hay una partida abierta.</p>
      </section>
      <p id="message" role="status"></p>
    </main>
    <script type="module">
      const form = document.querySelector("#game-form");
      const roomCreateForm = document.querySelector("#room-create-form");
      const roomJoinForm = document.querySelector("#room-join-form");
      const roomSection = document.querySelector("#room");
      const gameSection = document.querySelector("#game");
      const message = document.querySelector("#message");
      let currentGame = null;
      let currentRoom = null;
      let currentPlayer = null;
      let sessionToken = localStorage.getItem("mao-session-token");

      function node(tag, content) {
        const element = document.createElement(tag);
        if (content !== undefined) element.textContent = content;
        return element;
      }

      function cardName(card) {
        const suits = { oros: "Oros", copas: "Copas", espadas: "Espadas", bastos: "Bastos" };
        return card.value + " de " + suits[card.suit];
      }

      async function act(action) {
        if (!currentGame) return;
        message.textContent = "";

        try {
          const response = await fetch("/api/games/" + currentGame.id + "/actions", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              ...(sessionToken ? { authorization: "Bearer " + sessionToken } : {})
            },
            body: JSON.stringify(action)
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error ?? "La acción no se pudo completar");
          currentGame = result;
          renderGame(result);
        } catch (error) {
          message.textContent = error.message;
        }
      }

      function playerSelect(players, name) {
        const select = node("select");
        select.name = name;
        for (const player of players) {
          const option = node("option", player.name);
          option.value = player.id;
          select.append(option);
        }
        return select;
      }



      async function refreshRoom() {
        if (!currentRoom || !sessionToken) return;
        const response = await fetch("/api/rooms/" + currentRoom.id, {
          headers: { authorization: "Bearer " + sessionToken }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "No se pudo actualizar la sala");
        currentRoom = result.room;
        currentPlayer = result.player;
        renderRoom(result.room);
        if (result.game) renderGame(result.game);
      }

      function renderRoom(room) {
        currentRoom = room;
        roomSection.replaceChildren();
        roomSection.append(node("h2", "Sala " + room.code));
        roomSection.append(node("p", "Estado: " + room.status));
        const players = node("ul");
        for (const player of room.players) {
          players.append(node("li", player.name + (player.id === room.hostPlayerId ? " (anfitrión)" : "")));
        }
        roomSection.append(players);
        const refresh = node("button", "Actualizar sala");
        refresh.type = "button";
        refresh.addEventListener("click", () => refreshRoom().catch((error) => { message.textContent = error.message; }));
        roomSection.append(refresh);
        if (room.status === "waiting" && currentPlayer?.id === room.hostPlayerId) {
          const start = node("button", "Iniciar partida");
          start.type = "button";
          start.addEventListener("click", async () => {
            try {
              const response = await fetch("/api/rooms/" + room.id + "/start", {
                method: "POST",
                headers: { authorization: "Bearer " + sessionToken }
              });
              const result = await response.json();
              if (!response.ok) throw new Error(result.error ?? "No se pudo iniciar la partida");
              currentRoom = result.room;
              renderRoom(result.room);
              renderGame(result.game);
            } catch (error) {
              message.textContent = error.message;
            }
          });
          roomSection.append(start);
        }
      }

      async function submitRoom(url, body) {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body)
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "No se pudo procesar la sala");
        sessionToken = result.token;
        currentRoom = result.room;
        currentPlayer = result.player;
        localStorage.setItem("mao-session-token", sessionToken);
        localStorage.setItem("mao-room-id", currentRoom.id);
        renderRoom(currentRoom);
      }

      roomCreateForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";
        try {
          await submitRoom("/api/rooms", {
            name: roomCreateForm.elements.name.value.trim(),
            config: {
              deckMode: roomCreateForm.elements.deckMode.value,
              initialHandSize: Number(roomCreateForm.elements.initialHandSize.value)
            }
          });
        } catch (error) {
          message.textContent = error.message;
        }
      });

      roomJoinForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";
        try {
          await submitRoom("/api/rooms/" + encodeURIComponent(roomJoinForm.elements.code.value.trim()) + "/join", {
            name: roomJoinForm.elements.name.value.trim()
          });
        } catch (error) {
          message.textContent = error.message;
        }
      });

      function renderGame(game) {
        currentGame = game;
        gameSection.replaceChildren();

        const heading = node("h2", "Partida " + game.id);
        const status = node("p", "Estado: " + game.status + " · Mazo: " + game.config.deckMode);
        gameSection.append(heading, status);

        const tableSection = node("section");
        tableSection.append(node("h3", "Mesa"));
        tableSection.append(node("p", "Carta actual: " + cardName(game.tableCard)));
        tableSection.append(node("h4", "Pila de la mesa"));
        const tableHistory = node("ol");
        for (const entry of game.tableHistory) {
          const owner = game.players.find((player) => player.id === entry.playerId);
          tableHistory.append(node("li", cardName(entry.card) + " · " + (owner?.name ?? "Neutral")));
        }
        tableSection.append(tableHistory);
        gameSection.append(tableSection);

        const playerHeading = node("h3", "Jugadores y cartas");
        gameSection.append(playerHeading);

        for (const player of game.players) {
          const section = node("section");
          section.append(node("h4", player.name + " (" + (player.handCount ?? player.hand.length) + " cartas)"));
          const hand = node("ul");

          for (const card of player.hand) {
            const item = node("li");
            item.append(node("span", cardName(card) + " "));
            const play = node("button", "Jugar");
            play.type = "button";
            play.disabled = game.status !== "active";
            play.addEventListener("click", () => act({
              type: "play-card",
              playerId: player.id,
              card
            }));
            item.append(play);
            hand.append(item);
          }

          section.append(hand);
          gameSection.append(section);
        }

        if (game.status !== "active") return;

        const penaltySection = node("section");
        penaltySection.append(node("h3", "Proponer penalización"));
        const penaltyForm = node("form");
        const penaltyProposer = playerSelect(game.players, "proposerId");
        if (sessionToken && currentPlayer) {
          penaltyProposer.value = currentPlayer.id;
          penaltyProposer.disabled = true;
        }
        const penaltyTarget = playerSelect(game.players, "targetPlayerId");
        const penaltyCount = node("input");
        penaltyCount.type = "number";
        penaltyCount.name = "count";
        penaltyCount.min = "1";
        penaltyCount.value = "1";
        const recoverLabel = node("label", "Recuperar la última carta jugada ");
        const recover = node("input");
        recover.type = "checkbox";
        recover.name = "recoverPlayedCard";
        recoverLabel.append(recover);
        penaltyForm.append(
          node("label", "Propone "), penaltyProposer,
          node("label", " Penalizado "), penaltyTarget,
          node("label", " Cantidad "), penaltyCount,
          recoverLabel,
          node("button", "Proponer penalización")
        );
        penaltyForm.addEventListener("submit", (event) => {
          event.preventDefault();
          act({
            type: "propose-penalty",
            proposerId: penaltyProposer.value,
            targetPlayerId: penaltyTarget.value,
            count: Number(penaltyCount.value),
            recoverPlayedCard: recover.checked
          });
        });
        penaltySection.append(penaltyForm);
        gameSection.append(penaltySection);

        const returnSection = node("section");
        returnSection.append(node("h3", "Proponer devolución de cartas"));
        const returnForm = node("form");
        const returnProposer = playerSelect(game.players, "proposerId");
        if (sessionToken && currentPlayer) {
          returnProposer.value = currentPlayer.id;
          returnProposer.disabled = true;
        }
        const returnTarget = playerSelect(game.players, "targetPlayerId");
        const percentage = node("input");
        percentage.type = "number";
        percentage.name = "percentage";
        percentage.min = "0.01";
        percentage.max = "100";
        percentage.step = "any";
        percentage.value = "";
        percentage.required = true;
        returnForm.append(
          node("label", "Propone "), returnProposer,
          node("label", " Jugador con más de 10 cartas "), returnTarget,
          node("label", " Porcentaje "), percentage,
          node("button", "Proponer devolución")
        );
        returnForm.addEventListener("submit", (event) => {
          event.preventDefault();
          act({
            type: "propose-card-return",
            proposerId: returnProposer.value,
            targetPlayerId: returnTarget.value,
            percentage: Number(percentage.value)
          });
        });
        returnSection.append(returnForm);
        gameSection.append(returnSection);

        const proposalsSection = node("section");
        proposalsSection.append(node("h3", "Propuestas"));
        for (const proposal of game.proposals) {
          const item = node("section");
          const target = game.players.find((player) => player.id === proposal.targetPlayerId);
          const summary = proposal.kind === "penalty"
            ? "Penalización a " + target.name + ": " + proposal.count + " cartas"
            : "Devolución a " + target.name + ": " + proposal.percentage + "%";
          item.append(node("h4", summary + " · " + proposal.status));

          if (proposal.kind === "card-return" && proposal.returnedCount !== undefined) {
            item.append(node("p", "Cartas devueltas: " + proposal.returnedCount));
          }

          if (proposal.status === "pending") {
            const eligible = proposal.kind === "penalty"
              ? [proposal.proposerId, proposal.targetPlayerId]
              : game.players.map((player) => player.id);

            const voters = sessionToken && currentPlayer
              ? eligible.filter((id) => id === currentPlayer.id)
              : eligible;
            for (const voterId of voters) {
              if (Object.hasOwn(proposal.votes, voterId)) continue;
              const voter = game.players.find((player) => player.id === voterId);
              for (const approve of [true, false]) {
                const vote = node("button", voter.name + (approve ? ": aprobar" : ": rechazar"));
                vote.type = "button";
                vote.addEventListener("click", () => act({
                  type: proposal.kind === "penalty" ? "vote-penalty" : "vote-card-return",
                  proposalId: proposal.id,
                  voterId,
                  approve
                }));
                item.append(vote);
              }
            }
          }

          proposalsSection.append(item);
        }
        gameSection.append(proposalsSection);

        const finishForm = node("form");
        const finishPlayer = playerSelect(game.players, "playerId");
        if (sessionToken && currentPlayer) {
          finishPlayer.value = currentPlayer.id;
          finishPlayer.disabled = true;
        }
        const finish = node("button", "Finalizar partida");
        finish.type = "submit";
        finishForm.append(node("label", "Finaliza "), finishPlayer, finish);
        finishForm.addEventListener("submit", (event) => {
          event.preventDefault();
          act({ type: "finish", playerId: finishPlayer.value });
        });
        gameSection.append(finishForm);
      }


      const savedRoomId = localStorage.getItem("mao-room-id");
      if (sessionToken && savedRoomId) {
        refreshRoom().catch(() => {
          localStorage.removeItem("mao-session-token");
          localStorage.removeItem("mao-room-id");
          sessionToken = null;
        });
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";

        const players = form.elements.players.value
          .split("\\n")
          .map((name) => name.trim())
          .filter(Boolean)
          .map((name, index) => ({ id: "player-" + (index + 1), name }));

        try {
          const response = await fetch("/api/games", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              players,
              config: {
                deckMode: form.elements.deckMode.value,
                initialHandSize: Number(form.elements.initialHandSize.value)
              }
            })
          });
          const result = await response.json();

          if (!response.ok) throw new Error(result.error ?? "No se pudo crear la partida");
          currentGame = result;
          renderGame(result);
        } catch (error) {
          message.textContent = error.message;
        }
      });
    </script>
  </body>
</html>`;

const cardSchema = z.object({
  suit: z.enum(["oros", "copas", "espadas", "bastos"]),
  value: z.number().int().min(1).max(12)
}).strict();

const playerSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(64)
}).strict();

const gameSetupSchema = z.object({
  players: z.array(playerSchema).min(2),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().min(0).max(1000).optional()
  }).strict()
}).strict();

const roomCreateSchema = z.object({
  name: z.string().trim().min(1).max(64),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().min(0).max(1000).optional()
  }).strict()
}).strict();
const roomJoinSchema = z.object({ name: z.string().trim().min(1).max(64) }).strict();

const gameConfigResponseSchema = z.object({
  deckMode: z.enum(["random", "non-repeating"]),
  initialHandSize: z.number().int().nonnegative()
});

const proposalStatusSchema = z.enum(["pending", "accepted", "rejected", "applied"]);
const penaltyProposalResponseSchema = z.object({
  id: z.string().uuid(),
  kind: z.literal("penalty"),
  proposerId: z.string().min(1),
  targetPlayerId: z.string().min(1),
  count: z.number().int().positive(),
  recoverPlayedCard: z.boolean(),
  reservedCard: cardSchema.optional(),
  reservedPlayId: z.string().uuid().optional(),
  votes: z.record(z.boolean()),
  status: proposalStatusSchema
});
const cardReturnProposalResponseSchema = z.object({
  id: z.string().uuid(),
  kind: z.literal("card-return"),
  proposerId: z.string().min(1),
  targetPlayerId: z.string().min(1),
  percentage: z.number().positive().max(100),
  returnedCount: z.number().int().nonnegative().optional(),
  votes: z.record(z.boolean()),
  status: proposalStatusSchema
});
const gameResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["active", "finished"]),
  config: gameConfigResponseSchema,
  tableCard: cardSchema,
  tableHistory: z.array(z.object({ card: cardSchema, playerId: z.string().min(1).nullable(), playId: z.string().uuid().nullable() })),
  tableCardPlayerId: z.string().min(1).nullable(),
  players: z.array(z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    hand: z.array(cardSchema),
    handCount: z.number().int().nonnegative()
  })),
  proposals: z.array(z.discriminatedUnion("kind", [
    penaltyProposalResponseSchema,
    cardReturnProposalResponseSchema
  ]))
});
const roomResponseSchema = z.object({
  id: z.string().uuid(),
  code: z.string().regex(/^[A-F0-9]{8}$/),
  status: z.enum(["waiting", "active"]),
  config: z.object({
    deckMode: z.enum(["random", "non-repeating"]),
    initialHandSize: z.number().int().nonnegative().optional()
  }),
  hostPlayerId: z.string().uuid(),
  players: z.array(z.object({
    id: z.string().uuid(),
    name: z.string().min(1)
  }))
});
const guestSessionResponseSchema = z.object({
  room: roomResponseSchema,
  player: z.object({ id: z.string().uuid(), name: z.string().min(1) }),
  token: z.string().min(32)
});
const roomStateResponseSchema = z.object({
  room: roomResponseSchema,
  game: gameResponseSchema.nullable(),
  player: z.object({
    id: z.string().uuid(),
    roomId: z.string().uuid(),
    name: z.string().min(1)
  })
});
const roomStartResponseSchema = z.object({
  room: roomResponseSchema,
  game: gameResponseSchema
});

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("play-card"), playerId: z.string().min(1), card: cardSchema }).strict(),
  z.object({ type: z.literal("propose-penalty"), proposerId: z.string().min(1), targetPlayerId: z.string().min(1), count: z.number().int().positive(), recoverPlayedCard: z.boolean().optional() }).strict(),
  z.object({ type: z.literal("vote-penalty"), proposalId: z.string().min(1), voterId: z.string().min(1), approve: z.boolean() }).strict(),
  z.object({ type: z.literal("propose-card-return"), proposerId: z.string().min(1), targetPlayerId: z.string().min(1), percentage: z.number().positive().max(100) }).strict(),
  z.object({ type: z.literal("vote-card-return"), proposalId: z.string().min(1), voterId: z.string().min(1), approve: z.boolean() }).strict(),
  z.object({ type: z.literal("finish"), playerId: z.string().min(1) }).strict()
]);

function serializeGame(game, viewerId = null) {
  return gameResponseSchema.parse({
    id: game.id,
    status: game.status,
    config: game.config,
    tableCard: game.tableCard,
    tableHistory: game.tableHistory,
    tableCardPlayerId: game.tableCardPlayerId,
    players: game.players.map((player) => ({
      id: player.id,
      name: player.name,
      hand: viewerId === null || player.id === viewerId ? player.hand : [],
      handCount: player.hand.length
    })),
    proposals: game.proposals
  });
}

function executeAction(game, body) {
  switch (body.type) {
    case "play-card":
      playCard(game, body.playerId, body.card);
      break;
    case "propose-penalty":
      proposePenalty(game, body.proposerId, body.targetPlayerId, body.count, body.recoverPlayedCard);
      break;
    case "vote-penalty":
      votePenaltyProposal(game, body.proposalId, body.voterId, body.approve);
      break;
    case "propose-card-return":
      proposeCardReturn(game, body.proposerId, body.targetPlayerId, body.percentage);
      break;
    case "vote-card-return":
      voteCardReturnProposal(game, body.proposalId, body.voterId, body.approve);
      break;
    case "finish":
      finishGame(game, body.playerId);
      break;
    default:
      throw new TypeError("Unknown game action");
  }
}

export async function createApp(options = {}) {
  const app = Fastify({ logger: false, bodyLimit: 65536 });
  const games = new Map();
  const queues = new Map();
  const directGamesEnabled = process.env.MAO_ENABLE_DIRECT_GAMES === "true" && process.env.NODE_ENV !== "production";
  const database = options.database ?? (process.env.DATABASE_URL
    ? await initializeDatabase(process.env.DATABASE_URL)
    : null);

  const roomService = new RoomService(database);

  if (database) {
    for (const game of await loadGames(database.db)) games.set(game.id, game);
    app.addHook("onClose", async () => database.pool.end());
  }

  function enqueue(gameId, operation) {
    const previous = queues.get(gameId) ?? Promise.resolve();
    const current = previous.then(operation, operation);
    const tracked = current.catch(() => {});
    queues.set(gameId, tracked);
    return current.finally(() => {
      if (queues.get(gameId) === tracked) queues.delete(gameId);
    });
  }

  app.get("/", async (_request, reply) => reply.type("text/html; charset=utf-8").send(page));

  app.get("/health", async () => ({ status: "ok", service: "mao" }));
  app.get("/api/health", async () => ({
    status: "ok",
    service: "mao",
    persistence: database ? "postgres" : "memory"
  }));


  app.post("/api/rooms", async (request, reply) => {
    const parsed = roomCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid room setup" });
    }
    try {
      const created = await roomService.create(parsed.data);
      return reply.code(201).send(guestSessionResponseSchema.parse(created));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.post("/api/rooms/:code/join", async (request, reply) => {
    const parsed = roomJoinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid player name" });
    }
    try {
      const joined = await roomService.join(request.params.code, parsed.data.name);
      return reply.code(200).send(guestSessionResponseSchema.parse(joined));
    } catch (error) {
      const status = error instanceof RangeError ? 404 : 409;
      return reply.code(status).send({ error: error.message });
    }
  });

  app.get("/api/rooms/:id", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    const room = await roomService.get(request.params.id);
    if (!room) return reply.code(404).send({ error: "Room not found" });
    if (!(await roomService.isMember(room.id, player.id))) {
      return reply.code(403).send({ error: "Player does not belong to this room" });
    }
    const gameId = await roomService.getGameId(room.id);
    const game = gameId ? (database ? await loadGame(database.pool, gameId) : games.get(gameId)) : null;
    if (game) games.set(game.id, game);
    return roomStateResponseSchema.parse({ room, game: game ? serializeGame(game, player.id) : null, player });
  });

  app.post("/api/rooms/:id/start", async (request, reply) => {
    const player = await roomService.authenticate(request.headers.authorization);
    if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
    const room = await roomService.get(request.params.id);
    if (!room) return reply.code(404).send({ error: "Room not found" });
    try {
      const activeRoom = await roomService.activate(room.id, player.id);
      const game = createGame({
        id: randomUUID(),
        players: activeRoom.players,
        config: activeRoom.config
      });
      games.set(game.id, game);
      if (database) await persistGame(database.db, game, room.id);
      else await roomService.attachGame(room.id, game.id);
      return reply.code(201).send(roomStartResponseSchema.parse({ room: activeRoom, game: serializeGame(game, player.id) }));
    } catch (error) {
      return reply.code(409).send({ error: error.message });
    }
  });

  app.post("/api/games", async (request, reply) => {
    if (!directGamesEnabled) return reply.code(404).send({ error: "Direct game creation is disabled" });
    const parsed = gameSetupSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid game setup" });
    }

    try {
      const game = createGame({
        id: randomUUID(),
        players: parsed.data.players,
        config: parsed.data.config
      });
      games.set(game.id, game);
      if (database) await persistGame(database.db, game);
      return reply.code(201).send(serializeGame(game));
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.get("/api/games/:id", async (request, reply) => {
    let game = games.get(request.params.id);
    if (database) game = await loadGame(database.pool, request.params.id);
    if (!game) return reply.code(404).send({ error: "Game not found" });
    games.set(game.id, game);
    const roomId = await roomService.findRoomForGame(game.id);
    if (!roomId && !directGamesEnabled) return reply.code(404).send({ error: "Game not found" });
    let viewerId = null;
    if (roomId) {
      const player = await roomService.authenticate(request.headers.authorization);
      if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
      if (!(await roomService.isMember(roomId, player.id))) {
        return reply.code(403).send({ error: "Player does not belong to this room" });
      }
      viewerId = player.id;
    }
    return serializeGame(game, viewerId);
  });

  app.post("/api/games/:id/actions", async (request, reply) => {
    const parsed = actionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(422).send({ error: parsed.error.issues[0]?.message ?? "Invalid game action" });
    }

    let game = games.get(request.params.id);
    if (database) game = await loadGame(database.pool, request.params.id);
    if (!game) return reply.code(404).send({ error: "Game not found" });
    games.set(game.id, game);
    const roomId = await roomService.findRoomForGame(game.id);
    if (!roomId && process.env.NODE_ENV === "production") return reply.code(404).send({ error: "Game not found" });
    let viewerId = null;
    if (roomId) {
      const player = await roomService.authenticate(request.headers.authorization);
      if (!player) return reply.code(401).send({ error: "A valid guest session is required" });
      if (!(await roomService.isMember(roomId, player.id))) {
        return reply.code(403).send({ error: "Player does not belong to this room" });
      }
      const actorId = parsed.data.playerId ?? parsed.data.proposerId ?? parsed.data.voterId;
      if (actorId !== player.id) return reply.code(403).send({ error: "Cannot act as another player" });
      viewerId = player.id;
    }

    try {
      return await enqueue(game.id, async () => {
        if (database) {
          game = await updateGameTransaction(database.pool, game.id, (current) => {
            executeAction(current, parsed.data);
          }, parsed.data);
          games.set(game.id, game);
        } else {
          executeAction(game, parsed.data);
        }
        return serializeGame(game, viewerId);
      });
    } catch (error) {
      return reply.code(422).send({ error: error.message });
    }
  });

  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: "Not found" }));
  app.setErrorHandler((error, _request, reply) => {
    const status = error.statusCode === 413 ? 413 : 500;
    reply.code(status).send({ error: status === 413 ? "Request body is too large" : "Internal server error" });
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number.parseInt(process.env.PORT ?? "10000", 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port");
  }

  const server = await createApp();
  await server.listen({ port, host: "0.0.0.0" });
  process.stdout.write(`Mao listening on 0.0.0.0:${port}\\n`);
}
