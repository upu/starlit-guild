import assert from "node:assert/strict";
import { test } from "node:test";
import { act, testState, idleClockUpdate, settleOnScreen } from "../lib/game.ts";

test("clock-only updates leave source snapshots intact and never skip another squad", () => {
  const s = testState(1000, 37, 40, 100000);
  const idle = idleClockUpdate(s, 1200);
  assert.equal(idle.squads, s.squads);
  assert.equal(idle.story, s.story);
  assert.equal(s.updatedAt, 1000);
  assert.deepEqual(idle, settleOnScreen(s, 1200));
  const second = act(s, { type: "start", id: "village-trade" }, 1000).squads[0];
  s.squads.push({ ...second, id: "party-2" });
  assert.equal(idleClockUpdate(s, 2000), null);
  s.squads[0] = structuredClone(second);
  for (const now of [1200, 3000, 15000]) {
    assert.equal(idleClockUpdate(s, now), null);
    const { squads } = settleOnScreen(s, now);
    assert.deepEqual(squads[0].run, squads[1].run);
  }
});

test("idle clocks match full settlement across harvest, replanting and workbench deadlines", () => {
  let s = testState(1000, 37, 40, 100000);
  for (const action of [
    { type: "guildBuy", id: "herb-seed", quantity: 10 },
    { type: "guildPlant", id: "linde-1", name: "herb" },
    { type: "guildAssign", id: "linde", hero: "aria" },
    { type: "guildAssign", id: "workbench", hero: "mira" },
    { type: "guildBuy", id: "honey", quantity: 10 },
    { type: "guildCraft", id: "tea", quantity: 1 },
  ])
    s = act(s, action, 1000);
  const deadlines = [s.guild.plots["linde-1"].batch.readyAt, s.guild.work.batch.readyAt].sort(
    (a, b) => a - b,
  );
  for (const deadline of deadlines) {
    const before = structuredClone(s);
    const waiting = idleClockUpdate(s, deadline - 1);
    assert.deepEqual(waiting, settleOnScreen(s, deadline - 1));
    assert.deepEqual(s, before);
    assert.equal(idleClockUpdate(waiting, deadline), null);
    s = settleOnScreen(waiting, deadline);
  }
  assert.ok(s.guild.crafting && s.guild.cultivation);
  assert.ok(s.guild.plots["linde-1"].batch);
  delete s.guild.plots["linde-1"].batch;
  assert.equal(idleClockUpdate(s, s.updatedAt + 200), null);
  s.guild.plots["linde-1"].replant = false;
  s.guild.work = { recipe: "tea", remaining: 1 };
  s.guild.roles.workbench = "mira";
  assert.equal(idleClockUpdate(s, s.updatedAt + 200), null);
});
