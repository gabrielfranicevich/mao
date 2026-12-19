import React, { useEffect, useState } from "react";

export function Home({ name, onNameChange, onCreate, onJoin, onShowList, busy, inviteCode }) {
  const [draftName, setDraftName] = useState(name);
  const [deckMode, setDeckMode] = useState("non-repeating");
  const [initialHandSize, setInitialHandSize] = useState(5);
  const [code, setCode] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [editingName, setEditingName] = useState(false);

  useEffect(() => {
    setDraftName(name);
  }, [name]);

  function confirmName(event) {
    event.preventDefault();
    const nextName = draftName.trim();
    if (!nextName) return;
    onNameChange(nextName);
  }

  function saveName(event) {
    event.preventDefault();
    const nextName = draftName.trim();
    if (!nextName) return;
    onNameChange(nextName);
    setEditingName(false);
  }

  function create() {
    onCreate({
      config: { deckMode, initialHandSize: Number(initialHandSize) }
    });
  }

  function join() {
    const roomCode = code.trim().toUpperCase();
    if (!roomCode) {
      onShowList();
      return;
    }
    onJoin(roomCode);
  }

  if (!name) {
    return (
      <main className="home-page name-page">
        <header className="page-header">
          <p className="eyebrow">Juego de cartas multijugador</p>
          <h1>Mao</h1>
        </header>
        <form onSubmit={confirmName}>
          <label>
            Nombre
            <input
              autoComplete="nickname"
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              maxLength={64}
              required
              autoFocus
            />
          </label>
          <button type="submit" disabled={busy || !draftName.trim()}>
            Continuar
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="home-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Juego de cartas multijugador</p>
          <h1>Mao</h1>
        </div>
        {editingName ? (
          <form onSubmit={saveName}>
            <label>
              Nombre
              <input
                autoComplete="nickname"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                maxLength={64}
                required
                autoFocus
              />
            </label>
            <button type="submit" disabled={busy || !draftName.trim()}>Guardar</button>
            <button type="button" onClick={() => {
              setDraftName(name);
              setEditingName(false);
            }}>Cancelar</button>
          </form>
        ) : (
          <p>
            Jugando como {name}{" "}
            <button type="button" onClick={() => setEditingName(true)} disabled={busy}>
              Editar nombre
            </button>
          </p>
        )}
      </header>
      <section className="panel" aria-labelledby="create-room-heading">
        <h2 id="create-room-heading">Crear partida</h2>
        <div>
          <button type="button" onClick={create} disabled={busy}>Crear</button>
          <button
            type="button"
            aria-label="Configuración de creación"
            aria-expanded={showSettings}
            onClick={() => setShowSettings((value) => !value)}
            disabled={busy}
          >
            ⚙
          </button>
        </div>
        {showSettings && (
          <form onSubmit={(event) => { event.preventDefault(); setShowSettings(false); }}>
            <label>
              Modo de mazo
              <select value={deckMode} onChange={(event) => setDeckMode(event.target.value)}>
                <option value="non-repeating">Sin repetición</option>
                <option value="random">Aleatorio</option>
              </select>
            </label>
            <label>
              Cartas iniciales por jugador
              <input
                type="number"
                min="0"
                max="1000"
                value={initialHandSize}
                onChange={(event) => setInitialHandSize(event.target.value)}
                required
              />
            </label>
            <button type="submit">Guardar configuración</button>
          </form>
        )}
      </section>
      <section className="panel" aria-labelledby="join-room-heading">
        <h2 id="join-room-heading">Unirse a partida</h2>
        <form onSubmit={(event) => { event.preventDefault(); join(); }}>
          <input
            aria-label="Código de partida"
            name="room-code"
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            maxLength={8}
            placeholder="Código de partida"
          />
          <button type="submit" disabled={busy}>Unirse</button>
        </form>
      </section>
    </main>
  );
}
