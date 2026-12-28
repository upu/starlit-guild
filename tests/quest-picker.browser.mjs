// npm run build, then node tests/quest-picker.browser.mjs (Playwright + Chromium).
// Component fixture on an isolated port/context; never touches the player's save.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = fileURLToPath(new URL("../", import.meta.url)),
  dir = path.join(root, "work/quest-picker-browser");
mkdirSync(dir, { recursive: true });
const bundle = await build({
  stdin: {
    contents: `
 import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
 import {QuestPicker} from './app/quest-picker';import {SavePanel} from './app/save-panel';
 import {initialState,testState,act} from './lib/game';import {storyStages} from './lib/prologue';
 const latest=location.search.includes('latest');
 const initial=latest?testState(1000,37,40,10000):initialState(1000);
 if(!latest&&!location.search.includes('first'))for(const {quest} of storyStages.slice(0,14)){initial.done[quest]=1;initial.story.completed.push(quest);initial.story.read.push(quest+'-return');}
 function App(){
  const [state,setState]=useState(initial),[selected,setSelected]=useState(latest?storyStages.at(-1).quest:storyStages[14].quest),[confirmed,setConfirmed]=useState('');
  const dispatch=a=>{setState(s=>act(s,a,s.updatedAt));return true;};
  const profile={id:'fixture',name:'表示確認',test:false,state};
  const game={s:state,ready:true,otherTab:false,profile,bundle:{sound:false,profiles:[profile],active:profile.id},dispatch,copies:[],toggleSound:()=>{}};
  const music={preferences:{enabled:false,volume:50},scene:'camp',setEnabled:()=>{},setVolume:()=>{}};
  return <main className="phone-game"><div className="phone-dialog quest-dialog fixture" data-slot="dialog-content"><div data-slot="dialog-header"><h2>クエスト</h2></div><SavePanel game={game} music={music}/>{confirmed?<button onClick={()=>setConfirmed('')}>選び直す</button>:<QuestPicker state={state} selected={selected} onSelect={setSelected} onConfirm={setConfirmed} ready={!location.search.includes('disabled')} onAutoNextChange={value=>dispatch({type:'autoNextQuest',value})}/>}<output>{confirmed}</output></div></main>;
 }
 createRoot(document.getElementById('root')).render(<App/>);
 `,
    resolveDir: root,
    loader: "tsx",
  },
  // Styles come from the built app below, including CSS imported by SavePanel.
  loader: { ".css": "empty" },
  bundle: true,
  write: false,
  platform: "browser",
  format: "esm",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "image-shim",
      setup(b) {
        b.onResolve({ filter: /^next\/image$/ }, () => ({ path: "image", namespace: "shim" }));
        b.onLoad({ filter: /.*/, namespace: "shim" }, () => ({
          contents:
            'import React from "react"; export default function Image({unoptimized,...props}){return React.createElement("img",props)}',
          loader: "js",
          resolveDir: root,
        }));
      },
    },
  ],
});
const css = readdirSync(path.join(root, "dist/client"), { recursive: true })
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(path.join(root, "dist/client", f), "utf8"))
  .join("\n");
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/test.js") {
    res.setHeader("Content-Type", "text/javascript");
    res.end(bundle.outputFiles[0].contents);
    return;
  }
  if (url.pathname === "/style.css") {
    res.setHeader("Content-Type", "text/css");
    res.end(
      css +
        "\n.fixture{position:relative;inset:auto;transform:none;width:100%;max-height:100dvh;margin:0 auto;border-radius:0}",
    );
    return;
  }
  if (url.pathname === "/") {
    res.setHeader("Content-Type", "text/html");
    res.end(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="root"></div><script type="module" src="/test.js"></script>',
    );
    return;
  }
  const local = path.resolve(root, "public", `.${decodeURIComponent(url.pathname)}`);
  if (!local.startsWith(path.join(root, "public") + path.sep)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    res.setHeader("Content-Type", local.endsWith(".webp") ? "image/webp" : "image/png");
    res.end(readFileSync(local));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
});
async function checkThumb(switchControl) {
  const bounds = await switchControl.evaluate(async (element) => {
    await Promise.all(
      element.getAnimations({ subtree: true }).map((animation) => animation.finished),
    );
    const root = element.getBoundingClientRect(),
      track = getComputedStyle(element, "::before");
    const thumb = element.querySelector('[data-slot="switch-thumb"]').getBoundingClientRect();
    const x = root.left + parseFloat(track.left),
      y = root.top + parseFloat(track.top);
    return {
      track: { x, y, right: x + parseFloat(track.width), bottom: y + parseFloat(track.height) },
      thumb: { x: thumb.x, y: thumb.y, right: thumb.right, bottom: thumb.bottom },
    };
  });
  assert.ok(
    bounds.thumb.x >= bounds.track.x &&
      bounds.thumb.right <= bounds.track.right &&
      bounds.thumb.y >= bounds.track.y &&
      bounds.thumb.bottom <= bounds.track.bottom,
    JSON.stringify(bounds),
  );
}
try {
  const results = [];
  for (const [width, height] of [
    [320, 568],
    [360, 844],
    [375, 720],
    [390, 844],
    [768, 844],
    [1364, 844],
    [844, 390],
  ]) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
    const page = await context.newPage(),
      errors = [],
      requests = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("request", (req) => requests.push(new URL(req.url()).pathname));
    if (width === 375 || width === 390) {
      await page.goto(`http://127.0.0.1:${server.address().port}/?first`);
      const confirm = page.getByRole("button", { name: "この行き先に決める" });
      await confirm.waitFor();
      const intro = page.locator(".quest-intro");
      assert.equal(await page.locator(".quest-option").count(), 0);
      assert.match(await intro.innerText(), /第一章.*1-1/);
      assert.match(await intro.innerText(), /アリア・レオン/);
      await intro.locator("img").evaluate((img) => img.decode());
      const box = await confirm.boundingBox();
      const toggle = await intro.getByRole("switch").boundingBox();
      assert.ok(
        box.height >= 44 && box.y + box.height <= toggle.y && toggle.y + toggle.height <= height,
      );
      await page.screenshot({ path: path.join(dir, `first-${width}.png`) });
      await intro.locator(".quest-brief p").tap();
      await page.mouse.move(box.x + 30, box.y + 10);
      await page.mouse.down();
      await page.mouse.move(box.x + 60, box.y + 10, { steps: 5 });
      await page.mouse.up();
      assert.equal(await page.locator("output").innerText(), "");
      await confirm.tap();
      assert.equal(await page.locator("output").innerText(), "village-trade");
    }
    if (width === 390) {
      await page.goto(`http://127.0.0.1:${server.address().port}/?disabled`);
      const disabled = page.locator(".quest-option").first();
      await disabled.waitFor();
      assert.ok(await disabled.isDisabled());
      assert.equal(await disabled.evaluate((el) => getComputedStyle(el).borderStyle), "dashed");
      await page.screenshot({ path: path.join(dir, "disabled.png") });
    }
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.locator(".quest-options .quest-option").first().waitFor();
    assert.equal(await page.locator(".quest-option").count(), 6);
    assert.equal(
      await page.locator('.quest-option[aria-pressed="true"] .quest-bookmark').count(),
      1,
    );
    assert.equal(
      await page.locator('.quest-option[aria-pressed="false"] .quest-bookmark').count(),
      0,
    );
    const chapter = page.getByRole("combobox", { name: "クエストの章" });
    assert.equal(await chapter.inputValue(), "two");
    assert.deepEqual(
      await chapter.locator("option").evaluateAll((options) => options.map((o) => o.value)),
      ["one", "two"],
    );
    const chapterHeight = (await page.locator(".quest-chapters").boundingBox()).height;
    assert.ok(chapterHeight >= 44 && chapterHeight <= 48);
    const preference = page.getByRole("switch", { name: /自動で次へ/ });
    assert.equal(await preference.getAttribute("aria-checked"), "false");
    await checkThumb(preference);
    await preference.click();
    await checkThumb(preference);
    await page.screenshot({ path: path.join(dir, `chapter-two-${width}.png`) });
    await chapter.selectOption("one");
    assert.equal(await page.locator(".quest-option").count(), 9);
    await page.screenshot({ path: path.join(dir, `chapter-one-${width}.png`) });
    const detail = page.locator(".quest-summary");
    const before = await detail.boundingBox();
    assert.ok(before.y >= 0 && before.y + before.height <= height);
    const list = page.locator(".quest-list-scroll");
    await list.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    const after = await detail.boundingBox();
    assert.equal(after.y, before.y);
    const last = await page.locator(".quest-option").last().boundingBox();
    assert.ok(last.y + last.height <= after.y);
    const cards = await page.locator(".quest-option").evaluateAll((elements) =>
      elements.map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, height: r.height };
      }),
    );
    assert.ok(
      cards.every(
        (card, i) =>
          card.height >= 64 &&
          card.x === cards[0].x &&
          (!i || card.y >= cards[i - 1].y + cards[i - 1].height),
      ),
    );
    assert.equal(await page.locator(".quest-clear-badge").count(), 9);
    await page.screenshot({ path: path.join(dir, `detail-${width}.png`) });
    await detail.hover();
    assert.equal(
      await detail.evaluate((element) => getComputedStyle(element).backgroundColor),
      "rgb(44, 66, 50)",
    );
    const detailBox = await detail.boundingBox();
    await page.mouse.move(detailBox.x + 30, detailBox.y + 10);
    await page.mouse.down();
    await page.mouse.move(detailBox.x + 30, detailBox.y + 35, { steps: 6 });
    await page.mouse.up();
    assert.equal(await page.locator("output").innerText(), "");
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    await detail.locator(".quest-summary-title").tap();
    assert.equal(await page.locator("output").innerText(), "village-trade");
    await page.getByRole("button", { name: "選び直す" }).click();
    await page.getByRole("button", { name: "セーブ・設定" }).click();
    await page.getByRole("tab", { name: "設定", exact: true }).click();
    const savedPreference = page.getByRole("dialog").getByRole("switch", { name: /自動で次へ/ });
    assert.equal(await savedPreference.getAttribute("aria-checked"), "true");
    await checkThumb(savedPreference);
    await savedPreference.click();
    await checkThumb(savedPreference);
    await page.keyboard.press("Escape");
    assert.equal(await preference.getAttribute("aria-checked"), "false");
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
    );
    const sceneryRequests = [...new Set(requests.filter((p) => p.startsWith("/scenery/")))];
    assert.ok(sceneryRequests.length > 0);
    assert.ok(sceneryRequests.every((path) => path.endsWith("-thumbnail.webp")));
    await page.goto(`http://127.0.0.1:${server.address().port}/?latest`);
    await chapter.waitFor();
    assert.equal(await chapter.inputValue(), "four");
    assert.equal(await page.locator(".quest-option").count(), 10);
    assert.equal((await page.locator(".quest-chapters").boundingBox()).height, chapterHeight);
    await page.screenshot({ path: path.join(dir, `chapter-four-${width}.png`) });
    await chapter.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    assert.equal(await chapter.inputValue(), "one");
    assert.equal(await page.locator(".quest-option").count(), 9);
    assert.equal(await page.locator("output").innerText(), "");
    assert.deepEqual(errors, []);
    results.push({ width, sceneryRequests, errors });
    await context.close();
  }
  writeFileSync(path.join(dir, "results.json"), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
