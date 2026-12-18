import { node, cardName } from "./components/dom.ts";
import { playerSelect } from "./components/player-select.ts";
import { getSessionToken, getRoomId, saveSession, clearSession } from "./hooks/useSession.ts";
import { apiFetch } from "./utils/api.ts";

const form = document.querySelector("#game-form");
      const roomCreateForm = document.querySelector("#room-create-form");
      const roomJoinForm = document.querySelector("#room-join-form");
      const roomSection = document.querySelector("#room");
      const gameSection = document.querySelector("#game");
      const message = document.querySelector("#message");
      let currentGame = null;
      let currentRoom = null;
      let currentPlayer = null;
      let sessionToken = getSessionToken();

      async function act(action) {
        if (!currentGame) return;
        message.textContent = "";

        try {
          const response = await apiFetch("/api/games/" + currentGame.id + "/actions", {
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

      async function refreshRoom() {
        if (!currentRoom || !sessionToken) return;
        const response = await apiFetch("/api/rooms/" + currentRoom.id, {
          token: sessionToken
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
              const response = await apiFetch("/api/rooms/" + room.id + "/start", {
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
        saveSession(sessionToken, currentRoom.id);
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


      const savedRoomId = getRoomId();
      if (sessionToken && savedRoomId) {
        refreshRoom().catch(() => {
          clearSession();
          sessionToken = null;
        });
      }

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";

        const players = form.elements.players.value
          .split("\n")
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
