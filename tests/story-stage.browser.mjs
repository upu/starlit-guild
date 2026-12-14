// Isolated contexts only: create a new adventure without reading a player's save.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { RPG_CAMERA_SCALE } from "../lib/rpg-camera.ts";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = process.env.TEST_ROOT || "http://localhost:5173";
const output = "work/story-stage-browser";
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const errors = [],
  results = [];

async function openMeeting(page) {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (
      response.status() >= 400 &&
      /home-pixel|adventure-pixel|story-stage|scenery|portraits/.test(response.url())
    )
      errors.push(`${response.status()} ${response.url()}`);
  });
  await page.goto(root);
  await page.getByRole("button", { name: "冒険を始める", exact: true }).click();
  await page.getByRole("button", { name: "クエストを開く", exact: true }).click();
  await page.getByRole("button", { name: "この行き先に決める" }).click();
  await page.clock.install();
  // Screenshots must not consume the short pause between arriving and closing.
  await page.clock.pauseAt(new Date(Date.now() + 10000));
  await page.getByRole("button", { name: "出発", exact: true }).click();
  await page.locator(".stage-title-card").click();
  await page.locator(".story-stage").waitFor();
  const overlay = page.locator('[data-slot="dialog-overlay"]:has(+ .story-dialog)');
  assert.ok(
    await overlay.evaluate((el) =>
      getComputedStyle(el).backgroundImage.includes("radial-gradient"),
    ),
  );
  assert.ok(
    await page
      .locator(".story-dialog")
      .evaluate((el) => el.contains(document.elementFromPoint(innerWidth - 30, 30))),
  );
  await page.clock.runFor(1200);
}

const positions = (page) =>
  page.locator(".story-stage-actor").evaluateAll((els) =>
    els.map((el) => ({
      x: parseFloat(el.style.left),
      transform: el.querySelector(".story-stage-sprite").style.transform,
      frame: el.querySelector(".story-stage-sprite").style.backgroundPosition,
      atlas: el.querySelector(".story-stage-sprite").dataset.atlas,
      visible: el.style.visibility,
    })),
  );
async function advance(page) {
  await page.locator(".story-conversation").press("Enter");
  await page.clock.runFor(32);
}
async function layout(page, name) {
  const stage = await page.locator(".storybook-painted-stage").first().boundingBox();
  const talk = await page.locator(".story-conversation").boundingBox();
  const view = page.viewportSize();
  assert.ok(stage.width > 250 && stage.height > 65);
  assert.ok(stage.y + stage.height <= talk.y + 1);
  assert.ok(talk.y + talk.height <= view.height + 1);
  if (view.height > 500) {
    assert.ok(talk.height < view.height * 0.36, "one line does not reserve half the screen");
    assert.ok(
      (stage.y + stage.height / 2) / view.height < 0.6,
      "stage stays around the screen center",
    );
  }
  const latest = await page.locator(".story-lines").boundingBox();
  assert.ok(latest.y - (stage.y + stage.height) < 40, "latest dialogue stays next to the stage");
  assert.equal(await page.locator(".story-lines > *").count(), 1);
  const plane = await page.locator(".story-stage-ground").boundingBox();
  const actor = await page.locator('[data-actor="leon"]').boundingBox();
  const cart = await page.locator(".story-stage-cart").boundingBox();
  assert.ok(Math.abs(plane.width / plane.height - 1.5) < 0.01);
  assert.ok(Math.abs(actor.width / plane.width - 0.24 * RPG_CAMERA_SCALE) < 0.01);
  assert.ok(Math.abs(cart.width / plane.width - 0.44 * RPG_CAMERA_SCALE) < 0.01);
  assert.equal(
    await page.locator(".story-line .face-portrait").count(),
    await page.locator(".story-line").count(),
    "every spoken line keeps its portrait",
  );
  await page.screenshot({ path: `${output}/${name}.png` });
  results.push({ name, stage, talk, actors: await positions(page) });
}

try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  await openMeeting(page);
  assert.deepEqual(
    (await positions(page)).map((actor) => actor.x),
    [-50, 56],
  );
  assert.equal((await positions(page))[0].visible, "hidden");
  assert.equal((await positions(page))[1].atlas, "conversation");
  await page.screenshot({ path: `${output}/390-leon-waiting.png` });
  assert.equal(await page.locator(".story-stage").getAttribute("data-luggage"), "hidden");
  await advance(page);
  await page.clock.runFor(850);
  assert.equal(await page.locator(".story-stage").getAttribute("data-luggage"), "carried");
  assert.equal(await page.locator(".story-stage-bundle").isVisible(), false);
  const carried = await page.locator(".story-stage-carried-bundle").boundingBox();
  const arriving = await page.locator('[data-actor="aria"]').boundingBox();
  assert.ok(carried.x >= arriving.x - arriving.width * 0.1);
  assert.ok(
    carried.x + carried.width <= arriving.x + arriving.width * 0.6,
    "luggage follows behind Aria instead of appearing ahead of her",
  );
  await page.screenshot({ path: `${output}/390-arrival.png` });
  await page.clock.runFor(2200);
  assert.equal((await positions(page))[0].x, 28);
  assert.equal(await page.locator(".story-stage").getAttribute("data-luggage"), "ground");
  await advance(page);
  await page.clock.runFor(5000);
  const greeting = (await positions(page))[0];
  assert.equal(greeting.atlas, "conversation");
  assert.equal(greeting.frame, "33.3333% 0%");
  await page.screenshot({ path: `${output}/390-greeting.png` });
  for (let i = 2; i < 4; i++) await advance(page);
  await page.clock.runFor(220);
  assert.equal(await page.locator(".story-stage-reaction").first().textContent(), "！");
  assert.match(await page.locator(".story-lines").innerText(), /ずいぶん多くない/);
  await layout(page, "390-surprise");
  await page.getByRole("button", { name: "会話履歴", exact: true }).click();
  assert.equal(await page.locator(".story-lines > *").count(), 5);
  assert.ok((await page.locator(".story-conversation").boundingBox()).height > 500);
  await page.locator(".story-conversation").press("Enter");
  assert.equal(await page.locator(".story-lines > *").count(), 5);
  await page.getByRole("button", { name: "会話に戻る", exact: true }).click();
  assert.match(await page.locator(".story-lines").innerText(), /ずいぶん多くない/);
  for (const [width, height] of [
    [320, 568],
    [844, 390],
    [1280, 960],
  ]) {
    await page.setViewportSize({ width, height });
    await page.clock.runFor(32);
    await layout(page, `${width}-surprise`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (let i = 4; i < 8; i++) await advance(page);
  const mid = (await positions(page))[0].x;
  assert.ok(mid > 28 && mid < 40);
  await advance(page);
  assert.ok(Math.abs((await positions(page))[0].x - mid) < 3, "no jump on rapid advance");
  await page.clock.runFor(1300);
  assert.equal((await positions(page))[0].x, 40);
  await layout(page, "390-close");
  for (let i = 9; i < 12; i++) await advance(page);
  await page.clock.runFor(4000);
  assert.deepEqual(
    (await positions(page)).map((actor) => actor.x),
    [32, 89],
  );
  assert.match(await page.locator(".story-lines").innerText(), /もう子供じゃない/);
  assert.equal(
    await page.locator(".story-stage-cart").evaluate((el) => parseFloat(el.style.left)),
    64,
  );
  await layout(page, "390-last-line");
  await page.locator(".story-conversation").click();
  await page.clock.runFor(500);
  assert.ok((await positions(page))[0].x > 32);
  assert.ok((await positions(page))[1].x > 89);
  await layout(page, "390-departure");
  // Repeated input cannot bypass the walk or dispatch departure twice.
  await page.locator(".story-conversation").press(" ");
  await page.clock.runFor(3200);
  const departed = await page.locator(".story-stage").evaluate((stage) => {
    const edge = stage.getBoundingClientRect().right;
    return [...stage.querySelectorAll(".story-stage-actor, .story-stage-cart")].every(
      (el) => el.getBoundingClientRect().left >= edge,
    );
  });
  assert.ok(departed, "people and cart leave the wider frame before the scene closes");
  assert.ok((await positions(page)).every((actor) => actor.transform.endsWith("scaleX(1)")));
  assert.equal(await page.locator(".story-stage").count(), 1);
  await page.clock.runFor(500);
  assert.equal(await page.locator(".story-stage").count(), 0);
  await page.getByRole("button", { name: "旅の手帳：ヒント・思い出・アルバム・設定" }).click();
  await page.getByRole("button", { name: /思い出/ }).click();
  await page.getByRole("button", { name: /いつもの待ち合わせ/ }).click();
  await page.clock.runFor(1500);
  assert.deepEqual(
    (await positions(page)).map((actor) => actor.x),
    [-50, 56],
  );
  await context.close();

  const reduced = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const still = await reduced.newPage();
  await openMeeting(still);
  for (let i = 0; i < 4; i++) await advance(still);
  const before = await positions(still);
  await still.clock.runFor(2000);
  assert.deepEqual(await positions(still), before);
  assert.equal(await still.locator(".story-stage-reaction").first().textContent(), "！");
  await layout(still, "390-reduced");
  for (let i = 4; i < 12; i++) await advance(still);
  await still.clock.runFor(4000);
  assert.deepEqual(
    (await positions(still)).map((actor) => actor.x),
    [32, 89],
  );
  await advance(still);
  await still.locator(".story-stage").waitFor({ state: "hidden" });
  assert.equal(
    await still.locator(".story-stage").count(),
    0,
    "reduced motion completes on the final tap",
  );
  await reduced.close();
  assert.deepEqual(errors, []);
  writeFileSync(
    `${output}/results.json`,
    JSON.stringify({ results, errors, realDevice: "not-run" }, null, 2),
  );
  console.log(
    `PASS: ${results.length} screenshots; rapid advance, portraits, departure, replay, reduced motion`,
  );
} finally {
  await browser.close();
}
