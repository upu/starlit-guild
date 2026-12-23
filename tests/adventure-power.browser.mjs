import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { act, testState } from "../lib/game.ts";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const id = crypto.randomUUID();
  const record = {
    format: 4,
    deviceId: id,
    active: id,
    profiles: [{ id, name: "描画確認", test: true, state: testState(Date.now(), 37, 40, 100000) }],
    serial: 0,
    sound: false,
    cloudAt: 0,
  };
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((data) => {
    if (!localStorage.getItem("starlit-guild-v4"))
      localStorage.setItem("starlit-guild-v4", JSON.stringify(data));
    window.framesDrawn = [];
    for (const [proto, name] of [
      [WebGLRenderingContext.prototype, "drawElements"],
      [WebGL2RenderingContext.prototype, "drawElements"],
      [CanvasRenderingContext2D.prototype, "drawImage"],
    ]) {
      const draw = proto[name];
      proto[name] = function (...args) {
        const time = document.timeline.currentTime;
        if (time !== window.framesDrawn.at(-1) && this.canvas.closest?.(".phaser-canvas"))
          window.framesDrawn.push(time);
        return draw.apply(this, args);
      };
    }
  }, record);
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const toggle = page.getByRole("switch", { name: "冒険の省電力モード" });
  async function settings() {
    await click("旅の手帳：ヒント・思い出・アルバム・設定");
    await click("セーブ・設定");
    await page.getByRole("tab", { name: "設定" }).click();
    await toggle.waitFor();
  }
  async function closeSettings() {
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "セーブ・設定", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  async function sample(label, ms = 5000) {
    await page.waitForTimeout(800);
    await page.evaluate(() => (window.framesDrawn = []));
    await page.waitForTimeout(ms);
    const times = await page.evaluate(() => window.framesDrawn);
    const interval = (times.at(-1) - times[0]) / (times.length - 1);
    console.log(label, times.length, times.length > 1 ? interval : "-");
    return times;
  }
  await page.goto(process.env.TEST_ROOT || "http://localhost:5173");
  const ready = async () => {
    await click("冒険を始める");
    await page.locator('.phaser-canvas[data-status="ready"]').waitFor({ timeout: 60000 });
  };
  await ready();
  const normal = await sample("normal");
  await settings();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  await toggle.click();
  assert.equal((await sample("menu", 1200)).length, 0);
  await closeSettings();
  const saving = await sample("saving");
  assert.ok(saving.length > 1 && saving.length <= 155);
  async function visibility(hidden) {
    await page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: hidden ? "hidden" : "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  }
  await visibility(true);
  assert.equal((await sample("hidden", 1200)).length, 0);
  await visibility(false);
  await page.waitForFunction(() => window.framesDrawn.length >= 2, null, { timeout: 2000 });
  await page.reload();
  await ready();
  await settings();
  assert.equal(await toggle.getAttribute("aria-checked"), "true");
  await toggle.click();
  await closeSettings();
  await page.waitForFunction(() => window.framesDrawn.length >= 10);
  const restored = await sample("restored");
  assert.ok(restored.length > 1 && normal.length > 1);
  if (normal.length > 200)
    assert.ok(saving.length < normal.length * 0.8 && restored.length > saving.length * 1.2);
  const now = Date.now();
  record.profiles[0].state = act(
    testState(now, 1, 12, 1000),
    { type: "start", id: "village-trade", readDeparture: true, value: false },
    now,
  );
  async function journey(enabled) {
    const tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
    tab.on("pageerror", (e) => errors.push(e.message));
    await tab.clock.setFixedTime(new Date(now));
    await tab.addInitScript(
      ({ record, enabled }) => {
        localStorage.setItem("starlit-guild-v4", JSON.stringify(record));
        localStorage.setItem("starlit-guild-adventure-power-saving", enabled ? "1" : "0");
      },
      { record, enabled },
    );
    await tab.goto(process.env.TEST_ROOT || "http://localhost:5173");
    await tab.getByRole("button", { name: "冒険を始める", exact: true }).click();
    const canvas = tab.locator('.phaser-canvas[data-status="ready"] canvas');
    await canvas.waitFor();
    await tab.waitForTimeout(500);
    await canvas.click();
    const read = () =>
      tab.evaluate(() => JSON.parse(localStorage.getItem("starlit-guild-v4")).profiles[0].state);
    await tab.waitForTimeout(500);
    const tapped = await read();
    console.log("tap", enabled, tapped.squads[0].run?.hits);
    assert.equal(tapped.squads[0].run.hits, 1);
    const states = [];
    for (let seconds = 5; seconds <= 120; seconds += 5) {
      const time = now + seconds * 1000;
      await tab.clock.setFixedTime(new Date(time));
      await tab.waitForTimeout(350);
      if (![20, 60, 120].includes(seconds)) continue;
      await tab.waitForFunction(
        ({ time, seconds }) => {
          const state = JSON.parse(localStorage.getItem("starlit-guild-v4")).profiles[0].state;
          return seconds === 120 ? state.clears === 2 : state.updatedAt >= time;
        },
        { time, seconds },
        { timeout: 6000 },
      );
      const state = await read();
      console.log(enabled, seconds, state.gold, state.clears, state.squads[0].run?.node);
      states.push(state);
    }
    assert.equal(states.at(-1).clears, 2);
    await tab.close();
    return states;
  }
  await page.close();
  assert.deepEqual(await journey(true), await journey(false));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
