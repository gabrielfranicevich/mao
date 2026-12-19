import React from "react";

export function WaitingRooms({ rooms, busy, onRefresh, onJoin, onBack }) {
  return (
    <main>
      <header>
        <h1>Partidas disponibles</h1>
        <p>Elegí una sala que todavía no haya comenzado.</p>
      </header>
      <button type="button" onClick={onBack}>Volver</button>
      <button type="button" onClick={onRefresh} disabled={busy}>
        Actualizar lista
      </button>
      {rooms.length === 0 ? <p>No hay partidas esperando jugadores.</p> : (
        <ul>
          {rooms.map((room) => (
            <li key={room.id}>
              <strong>{room.code}</strong>
              {" — "}{room.playerCount} {room.playerCount === 1 ? "jugador" : "jugadores"}
              {" — "}{room.config.deckMode === "random" ? "mazo aleatorio" : "sin repetición"}
              <button type="button" disabled={busy} onClick={() => onJoin(room.code)}>
                Unirse
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
