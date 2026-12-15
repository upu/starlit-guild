import type { State } from "./game-types.ts";
import type { GuildState } from "./guild-types.ts";
import { guildUnlocked } from "./guild-base.ts";
import {
  guildPlots,
  guildRecipes,
  plotRole,
  GUILD_STOCK_CAP,
  type GuildPlotId,
} from "./guild-content.ts";
import {
  plantableCrop,
  craftableOrder,
  startPlant,
  startWork,
  harvestable,
  harvest,
  finishWork,
} from "./guild-production.ts";

function autoPlants(guild: GuildState, id: GuildPlotId) {
  return guild.roles[plotRole(id)] && guild.plots[id].replant !== false;
}
function restart(s: State, guild: GuildState, at: number) {
  for (const id of guildPlots) if (autoPlants(guild, id)) startPlant(s, guild, id, at);
  startWork(s, guild, at);
}
function nextProduction(s: State, guild: GuildState) {
  const events: { id: GuildPlotId | "workbench"; at: number }[] = [];
  for (const id of guildPlots) {
    const batch = guild.plots[id].batch;
    if (batch && harvestable(s, guild, id)) events.push({ id, at: batch.readyAt });
  }
  const work = guild.work,
    recipe = guildRecipes.find((item) => item.id === work?.recipe);
  if (
    work?.batch &&
    recipe &&
    guild.roles.workbench &&
    work.pausedMs === undefined &&
    (s.consumables?.items[recipe.output] ?? 0) + work.batch.quantity <= GUILD_STOCK_CAP
  ) {
    events.push({ id: "workbench", at: work.batch.readyAt });
  }
  return events.sort((a, b) => a.at - b.at).at(0);
}
// A queued job can restart as soon as supplies or a caretaker become available.
export function idleClockUpdate(s: State, now: number): State | null {
  if (s.squads.some((squad) => squad.run)) return null;
  const updatedAt = Math.max(s.updatedAt, now);
  const guild = s.guild;
  if (!guild || !guildUnlocked(s) || !Number.isFinite(now)) return { ...s, updatedAt };
  const lastAt = Math.max(guild.lastAt, now);
  if (
    guildPlots.some((id) => autoPlants(guild, id) && plantableCrop(s, guild, id)) ||
    craftableOrder(s, guild)
  )
    return null;
  const event = nextProduction(s, guild);
  if (event && event.at <= lastAt) return null;
  return { ...s, updatedAt, guild: { ...guild, lastAt } };
}
// Mutates only the guild and its stock. Adventure clocks are advanced separately.
export function settleGuild(s: State, now: number) {
  const guild = s.guild;
  if (!guild || !guildUnlocked(s) || !Number.isFinite(now)) return;
  const end = Math.max(guild.lastAt, now);
  let at = guild.lastAt;
  restart(s, guild, at);
  for (;;) {
    const event = nextProduction(s, guild);
    if (!event || Math.max(at, event.at) > end) break;
    at = Math.max(at, event.at);
    if (event.id === "workbench") finishWork(s, guild);
    else harvest(s, guild, event.id);
    restart(s, guild, at);
  }
  guild.lastAt = end;
}
