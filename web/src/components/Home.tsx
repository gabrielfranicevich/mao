import React, { useState } from "react";

export function Home({ onCreate, onJoin, busy }) {
  const [name, setName] = useState("");
  const [deckMode, setDeckMode] = useState("non-repeating");
  const [initialHandSize, setInitialHandSize] = useState(5);
  const [code, setCode] = useState("");
  const [joinName, setJoinName] = useState("");

  function create(event) {
    event.preventDefault();
    onCreate({
      name: name.trim(),
      config: { deckMode, initialHandSize: Number(initialHandSize) }
    });
  }

  function join(event) {
    event.preventDefault();
    onJoin(code.trim().toUpperCase(), joinName.trim());
  }

  return (
    <main>
      <header>
        <h1>Mao</h1>
        <p>Partidas multijugador con baraja española.</p>
      </header>
      <section aria-labelledby="create-room-heading">
        <h2 id="create-room-heading">Crear una sala</h2>
        <form onSubmit={create}>
          <p>
            <label>
              Tu nombre
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} required />
            </label>
          </p>
          <p>
            <label>
              Modo de mazo
              <select value={deckMode} onChange={(event) => setDeckMode(event.target.value)}>
                <option value="non-repeating">Sin repetición</option>
                <option value="random">Aleatorio</option>
              </select>
            </label>
          </p>
          <p>
            <label>
              Cartas iniciales por jugador
              <input type="number" min="0" max="1000" value={initialHandSize} onChange={(event) => setInitialHandSize(event.target.value)} required />
            </label>
          </p>
          <button type="submit" disabled={busy}>Crear sala</button>
        </form>
      </section>
      <section aria-labelledby="join-room-heading">
        <h2 id="join-room-heading">Unirse a una sala</h2>
        <form onSubmit={join}>
          <p>
            <label>
              Código de sala
              <input value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} maxLength={8} minLength={8} required />
            </label>
          </p>
          <p>
            <label>
              Tu nombre
              <input value={joinName} onChange={(event) => setJoinName(event.target.value)} maxLength={64} required />
            </label>
          </p>
          <button type="submit" disabled={busy}>Unirse</button>
        </form>
      </section>
    </main>
  );
}
