import { test } from "node:test";
import assert from "node:assert/strict";
import { act, settle, testState } from "../lib/game.ts";
import { TRADE_QUEST } from "../lib/prologue.ts";
import { journeyBanter } from "../lib/stories.ts";
import { tradeExchanges } from "../lib/trade-banter.ts";
import { startBanter, retainBanter, nextBanter } from "../lib/banter-exchange.ts";

function depart(clears) {
  const s = testState(1000, clears ? 1 : 0, 1, 0);
  s.done[TRADE_QUEST] = clears;
  return act(s, { type: "start", id: TRADE_QUEST, readDeparture: true, value: true }, s.updatedAt);
}
const lines = (s) => journeyBanter(s, s.squads[0], s.updatedAt);
function firstGather(clears) {
  let s = depart(clears);
  for (let i = 0; i < 500; i++) {
    const r = s.squads[0].run;
    if (r.events.some((e) => e.kind === "gather" && e.hero === "aria")) return s;
    s = settle(s, r.nextAt);
  }
  assert.fail("no gathering action");
}

test("only the travelling pair can recall a completed, read trade on arrival", () => {
  const { memories } = tradeExchanges;
  assert.ok(!memories.includes(lines(depart(0))));
  const s = depart(1);
  assert.deepEqual(lines(s), memories[0]);
  assert.deepEqual(lines(depart(2)), memories[1]);
  assert.notDeepEqual(memories[0], memories[1]);
  s.squads[0].members = ["leon"];
  assert.deepEqual(lines(s), []);
  s.squads[0].members = ["aria", "leon"];
  s.story.read = [TRADE_QUEST + "-departure"];
  assert.ok(!memories.includes(lines(s)));
});

test("a current Aria gather on the herb stretch is distinct from escort, past actions and rest", () => {
  const { herbs } = tradeExchanges;
  const s = firstGather(0);
  const r = s.squads[0].run;
  assert.deepEqual(lines(s), herbs[0]);
  assert.deepEqual(lines(firstGather(1)), herbs[1]);
  assert.notDeepEqual(herbs[0], herbs[1]);
  for (const change of [
    { node: 0 },
    { phase: "rest" },
    { phaseAt: s.updatedAt },
    { events: [] },
    { events: r.events.map((e) => ({ ...e, hero: "leon" })) },
  ]) {
    const copy = structuredClone(s);
    Object.assign(copy.squads[0].run, change);
    assert.ok(!herbs.includes(lines(copy)));
  }
  const ambush = structuredClone(s);
  const after = ambush.squads[0].run;
  after.target = 0;
  after.events.push({ kind: "hit", hero: "aria", at: s.updatedAt + 1 });
  assert.ok(!herbs.includes(lines(ambush)));
  assert.doesNotMatch(lines(ambush)[0].text, /頼まれた薬草/);
  s.story.read = [];
  assert.ok(!herbs.includes(lines(s)));
});

test("a brief harvest waits for the reply and retains its own faces once across laps", () => {
  const opening = lines(depart(1)),
    gather = lines(firstGather(1)),
    revisit = lines(depart(2));
  let chat = startBanter(opening);
  for (let tick = 0; tick < 4; tick++) chat = retainBanter(chat, gather);
  for (const line of [...opening.slice(1), ...gather, ...revisit]) {
    chat = nextBanter(chat, revisit);
    assert.deepEqual(chat.history.at(-1), line);
    assert.ok(line.expression);
  }
  assert.equal(nextBanter(retainBanter(chat, gather), opening), chat);
});
