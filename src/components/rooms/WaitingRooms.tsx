import React from "react";

export function WaitingRooms({ rooms, busy, onRefresh, onJoin, onBack }) {
  return (
    <main className="waiting-page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Encontrá una mesa</p>
          <h1>Partidas disponibles</h1>
          <p>Elegí una sala que todavía no haya comenzado.</p>
        </div>
      </header>
      <div>
        <button type="button" onClick={onBack}>Volver</button>
        <button type="button" onClick={onRefresh} disabled={busy}>Actualizar lista</button>
      </div>
      {rooms.length === 0 ? <p className="panel">No hay partidas esperando jugadores.</p> : (
        <ul className="room-list">
          {rooms.map((room) => (
            <li key={room.id}>
              <strong>{room.code}</strong>
              {" — "}{room.playerCount} {room.playerCount === 1 ? "jugador" : "jugadores"}
              {" — "}{room.config.deckMode === "random" ? "mazo aleatorio" : "sin repetición"}
              <button type="button" disabled={busy} onClick={() => onJoin(room.code)}>Unirse</button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
