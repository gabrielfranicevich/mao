import { node } from "./dom.ts";

export function playerSelect(players, name) {
  const select = node("select");
  select.name = name;
  for (const player of players) {
    const option = node("option", player.name);
    option.value = player.id;
    select.append(option);
  }
  return select;
}
