import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { createGame } from "./domain/game.ts";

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
        <h2>Nueva partida</h2>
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
      const gameSection = document.querySelector("#game");
      const message = document.querySelector("#message");

      function cardName(card) {
        const suits = { oros: "Oros", copas: "Copas", espadas: "Espadas", bastos: "Bastos" };
        return card.value + " de " + suits[card.suit];
      }

      function renderGame(game) {
        gameSection.replaceChildren();
        const heading = document.createElement("h2");
        heading.textContent = "Partida " + game.id;
        gameSection.append(heading);
        const status = document.createElement("p");
        status.textContent = "Estado: " + game.status + " · Mazo: " + game.config.deckMode;
        gameSection.append(status);

        for (const player of game.players) {
          const section = document.createElement("section");
          const title = document.createElement("h3");
          title.textContent = player.name + " (" + player.hand.length + " cartas)";
          const hand = document.createElement("ul");

          for (const card of player.hand) {
            const item = document.createElement("li");
            item.textContent = cardName(card);
            hand.append(item);
          }

          section.append(title, hand);
          gameSection.append(section);
        }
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
          renderGame(result);
        } catch (error) {
          message.textContent = error.message;
        }
      });
    </script>
  </body>
</html>`;

async function readJson(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 65536) throw new RangeError("Request body is too large");
    chunks.push(chunk);
  }

  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function serializeGame(game) {
  return {
    id: game.id,
    status: game.status,
    config: game.config,
    players: game.players.map((player) => ({
      id: player.id,
      name: player.name,
      hand: player.hand
    }))
  };
}

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

export function createApp() {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");

    if (request.method === "GET" && url.pathname === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(page);
      return;
    }

    if (request.method === "GET" && (url.pathname === "/health" || url.pathname === "/api/health")) {
      sendJson(response, 200, { status: "ok", service: "mao" });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/games") {
      try {
        const body = await readJson(request);
        const id = randomUUID();
        const game = createGame({
          id,
          players: body.players,
          config: body.config
        });
        games.set(id, game);
        sendJson(response, 201, serializeGame(game));
      } catch (error) {
        const status = error instanceof SyntaxError ? 400 : 422;
        sendJson(response, status, { error: error.message });
      }
      return;
    }

    const gameMatch = url.pathname.match(/^\\/api\\/games\\/([^/]+)$/);

    if (request.method === "GET" && gameMatch) {
      const game = games.get(gameMatch[1]);

      if (!game) {
        sendJson(response, 404, { error: "Game not found" });
        return;
      }

      sendJson(response, 200, serializeGame(game));
      return;
    }

    sendJson(response, 404, { error: "Not found" });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const port = Number.parseInt(process.env.PORT ?? "10000", 10);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new RangeError("PORT must be a valid TCP port");
  }

  const server = createApp();
  server.listen(port, "0.0.0.0", () => {
    process.stdout.write(`Mao listening on 0.0.0.0:${port}\\n`);
  });
}
