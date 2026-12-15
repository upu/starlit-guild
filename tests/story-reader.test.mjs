import { WALNUT_INTERLUDE } from "../lib/chapter-four.ts";
import { LUNCH_INTERLUDE } from "../lib/chapter-three.ts";
import * as interludes from "../lib/interludes.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import * as jsxRuntime from "react/jsx-runtime";
import * as game from "../lib/game.ts";
import * as stories from "../lib/stories.ts";
import * as prologue from "../lib/prologue.ts";
import * as art from "../lib/story-art.ts";
import * as originals from "../lib/original-characters.ts";
import { loadStoryScenes } from "./helpers/story-scene-modules.mjs";

function harness(name, initialProps, reducedMotion = false) {
  const slots = [],
    timers = new Map(),
    listeners = new Set();
  let cursor = 0,
    effects = [],
    tree,
    props = initialProps,
    serial = 0;
  const document = {
    hidden: false,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  const react = {
    memo: (component) => component,
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [
        slots[i],
        (value) => {
          slots[i] = typeof value === "function" ? value(slots[i]) : value;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (slots[i] ??= { current: initial });
    },
    useMemo(create, deps) {
      const i = cursor++;
      if (!slots[i] || deps.some((value, index) => !Object.is(value, slots[i].deps[index])))
        slots[i] = { deps, value: create() };
      return slots[i].value;
    },
    useImperativeHandle(ref, create) {
      if (ref) ref.current = create();
    },
    useEffect(fn, deps) {
      const i = cursor++,
        old = slots[i];
      if (!old || deps.some((v, j) => !Object.is(v, old.deps[j]))) {
        effects.push(() => {
          old?.cleanup?.();
          slots[i] = { deps, cleanup: fn() };
        });
      }
    },
  };
  const modules = {
    "@/lib/interludes": interludes,
    react,
    "react/jsx-runtime": jsxRuntime,
    "next/image": { __esModule: true, default: "img" },
    "lucide-react": {
      BookOpen: "icon",
      ChevronDown: "icon",
      ChevronRight: "arrow",
      Images: "icon",
    },
    "./portrait": { Portrait: "portrait" },
    "./story-artwork": { StoryArtwork: "StoryArtwork" },
    "@/lib/game": game,
    "@/lib/stories": stories,
    "@/lib/prologue": prologue,
    "@/lib/story-art": art,
    "@/lib/original-characters": originals,
    "@/components/ui/dialog": Object.fromEntries(
      ["Dialog", "DialogContent", "DialogHeader", "DialogTitle", "DialogDescription"].map((key) => [
        key,
        key,
      ]),
    ),
  };
  const exports = loadStoryScenes(modules, {
    document,
    window: { getSelection: () => null, matchMedia: () => ({ matches: reducedMotion }) },
    setTimeout: (fn) => {
      const id = ++serial;
      timers.set(id, fn);
      return id;
    },
    clearTimeout: (id) => timers.delete(id),
  });
  function render(next = props) {
    props = next;
    cursor = 0;
    effects = [];
    tree = exports[name](props);
    for (const effect of effects) effect();
    return tree;
  }
  function nodes(node) {
    if (!node || typeof node !== "object") return [];
    return [node, ...[node.props?.children].flat(Infinity).flatMap((child) => nodes(child))];
  }
  const find = (type) =>
    nodes(tree).find(
      (n) => n.type === type || n.type?.name === type || n.props?.className === type,
    );
  const text = (node) =>
    typeof node === "string" || typeof node === "number"
      ? String(node)
      : !node || typeof node !== "object"
        ? ""
        : [node.props?.children].flat(Infinity).map(text).join("");
  function click(label) {
    const button = nodes(tree).find((n) => n.type === "button" && text(n) === label);
    assert.ok(button, label);
    assert.ok(!button.props.disabled);
    button.props.onClick();
    render();
  }
  render();
  return {
    render,
    find,
    click,
    text: () => text(tree),
    exports,
    tick() {
      const [id, fn] = timers.entries().next().value || [];
      assert.ok(fn, "scheduled dialogue");
      timers.delete(id);
      fn();
      render();
    },
    timerCount: () => timers.size,
    visibility(hidden) {
      document.hidden = hidden;
      for (const fn of listeners) fn();
    },
  };
}

function banterRows(h) {
  return h
    .find("banter-copy")
    .props.children.flat()
    .filter((row) => row?.props?.className === "banter-line");
}

test("a watched moss adventure uses its arrival only on the first page and keeps it stable across clock renders", () => {
  const story = stories.stories.find((s) => s.id === "tower-moss-removal-return");
  const props = {
    story,
    ready: true,
    completedAdventure: "tower-moss-removal",
    onRead: () => true,
    onClose() {},
  };
  const h = harness("StoryReader", props);
  const arrival = h.find("StoryStage").props.cue;
  assert.equal(arrival.background, "tower-foot");
  h.render({ ...props });
  assert.equal(h.find("StoryStage").props.cue, arrival, "clock updates must not restart the walk");
  h.find("story-conversation").props.onClick();
  h.render();
  assert.equal(h.find("StoryStage").props.hasten, true);
  h.find("StoryStage").props.onComplete();
  h.render();
  assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[1]]);
  assert.equal(h.find("StoryStage").props.cue.extras[0].pose, "explain");
  const replay = harness("StoryReader", { ...props, completedAdventure: undefined });
  assert.equal(replay.find("StoryStage").props.cue.background, "drain-cleared");
});

test("early and repeated taps finish a physical handoff before advancing exactly one line", () => {
  const story = stories.stories.find((s) => s.id === "brekka-moss-beds-return");
  const h = harness("StoryReader", { story, ready: true, onRead: () => true, onClose() {} });
  for (let page = 0; page < 52; page++) {
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page]]);
    const required = h.find("StoryStage").props.cue.finishBeforeAdvance;
    h.find("story-conversation").props.onClick();
    h.render();
    if (!required) continue;
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page]]);
    assert.equal(h.find("StoryStage").props.hasten, true);
    for (let tap = 0; tap < 3; tap++) h.find("story-conversation").props.onClick();
    h.render();
    const complete = h.find("StoryStage").props.onComplete;
    complete();
    complete();
    h.render();
    assert.equal(h.find("StoryStage").props.hasten, false);
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page + 1]]);
  }
});

test("the opening stage follows dialogue pages without completing or changing the story", () => {
  const story = stories.stories.find((st) => st.id === "village-trade-departure");
  let read = 0;
  const h = harness("StoryReader", {
    story,
    ready: true,
    onRead: () => {
      read++;
      return true;
    },
    onClose: () => {},
  });
  for (let page = 0; page < story.lines.length; page++) {
    assert.ok(h.find("StoryStage"));
    assert.equal(h.find("StoryStage").props.speaker, story.lines[page].speaker);
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page]]);
    assert.equal(h.find("StoryStage").props.onComplete, undefined);
    assert.equal(read, 0);
    h.find("story-conversation").props.onClick();
    h.render();
  }
  assert.equal(read, 0, "the final tap starts departure before marking read");
  h.find("story-conversation").props.onClick();
  h.render();
  h.find("StoryStage").props.onComplete();
  assert.equal(read, 1);
  h.find("story-conversation").props.onClick();
  assert.equal(read, 1);
});

test("the static handover uses latest-line dialogue and history without a stage exit", () => {
  const story = stories.stories.find((st) => st.id === "village-trade-return");
  let read = 0;
  const h = harness("StoryReader", {
    story,
    ready: true,
    onRead: () => {
      read++;
      return true;
    },
    onClose() {},
  });
  for (let page = 0; page < story.lines.length; page++) {
    assert.equal(h.find("StoryStage"), undefined);
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page]]);
    assert.equal(read, 0);
    if (page === 3) {
      h.click("会話履歴");
      assert.deepEqual(h.find("StoryLines").props.lines, story.lines.slice(0, 4));
      h.find("story-conversation").props.onClick();
      h.render();
      h.click("会話に戻る");
      assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[page]]);
    }
    h.find("story-conversation").props.onClick();
    h.render();
  }
  assert.equal(read, 1);
});

test("both evening scenes wait for the exit animation after the last tap", () => {
  for (const suffix of ["departure", "return"]) {
    const story = stories.stories.find((st) => st.id === `${prologue.RETURN_QUEST}-${suffix}`);
    let read = 0;
    const h = harness("StoryReader", {
      story,
      ready: true,
      onRead: () => {
        read++;
        return true;
      },
      onClose() {},
    });
    for (const [page, line] of story.lines.entries()) {
      assert.deepEqual(h.find("StoryLines").props.lines, [line]);
      const packing = story.id === "evening-trade-road-return" && page === 8;
      if (!packing) assert.equal(h.find("StoryStage").props.onComplete, undefined);
      h.find("story-conversation").props.onClick();
      h.render();
      if (packing) {
        assert.deepEqual(h.find("StoryLines").props.lines, [line]);
        h.find("StoryStage").props.onComplete();
        h.render();
      }
    }
    assert.equal(read, 0);
    h.find("StoryStage").props.onComplete();
    assert.equal(read, 1);
  }
});

test("the founding departure waits for regrouping after the final line", () => {
  const story = stories.stories.find((st) => st.id === "starlit-guild-founding-departure");
  let read = 0;
  const h = harness("StoryReader", {
    story,
    reviewStartPage: story.lines.length - 1,
    departure: true,
    ready: true,
    onRead: () => {
      read++;
      return true;
    },
    onClose() {},
  });
  assert.deepEqual(h.find("StoryLines").props.lines, [story.lines.at(-1)]);
  h.find("story-conversation").props.onClick();
  h.render();
  assert.equal(h.find("story-conversation").props["aria-label"], "出発中");
  assert.equal(read, 0);
  h.find("story-conversation").props.onClick();
  h.find("StoryStage").props.onComplete();
  h.render();
  assert.equal(read, 0);
  assert.equal(h.timerCount(), 1);
  h.tick();
  assert.equal(read, 1);
});

test("reduced motion completes the founding departure without a fade delay", () => {
  const story = stories.stories.find((st) => st.id === "starlit-guild-founding-departure");
  let read = 0;
  const h = harness(
    "StoryReader",
    {
      story,
      reviewStartPage: story.lines.length - 1,
      departure: true,
      ready: true,
      onRead: () => {
        read++;
        return true;
      },
      onClose() {},
    },
    true,
  );
  h.find("story-conversation").props.onClick();
  h.render();
  h.find("StoryStage").props.onComplete();
  assert.equal(read, 1);
  assert.equal(h.timerCount(), 0);
});

test("a rejected founding departure clears the fade and permits another try", () => {
  const story = stories.stories.find((st) => st.id === "starlit-guild-founding-departure");
  let attempts = 0;
  const h = harness("StoryReader", {
    story,
    reviewStartPage: story.lines.length - 1,
    departure: true,
    ready: true,
    onRead: () => ++attempts > 1,
    onClose() {},
  });
  for (let attempt = 1; attempt <= 2; attempt++) {
    h.find("story-conversation").props.onClick();
    h.render();
    h.find("StoryStage").props.onComplete();
    h.render();
    h.tick();
    assert.equal(attempts, attempt);
    if (attempt === 1)
      assert.equal(h.find("story-conversation").props["aria-label"], "冒険を始める");
  }
});

test("automatic conversation completes after the final dwell, pauses, and reports read only once", () => {
  let read = 0;
  const props = {
    lines: [
      { speaker: "aria", text: "最初の発言" },
      { speaker: "leon", text: "最後の返事" },
    ],
    onComplete: () => {
      read++;
    },
  };
  const h = harness("Banter", props);
  h.tick();
  assert.equal(read, 0, "revealing the final line is not completion");
  h.render({ ...props, paused: true });
  assert.equal(h.timerCount(), 0);
  h.render(props);
  h.visibility(true);
  assert.equal(h.timerCount(), 0);
  h.visibility(false);
  h.render({
    ...props,
    onComplete: () => {
      read += 2;
    },
  });
  h.tick();
  assert.equal(read, 2, "uses the latest callback");
  h.visibility(true);
  h.visibility(false);
  h.render({ ...props, paused: true });
  h.render(props);
  assert.equal(h.timerCount(), 0, "visibility and clock updates never mark the same story twice");
});

test("story and banter portraits keep the expression of each individual line", () => {
  const lines = [
    { speaker: "aria", text: "見つけた！", expression: "surprised" },
    { speaker: "aria", text: "よかった。", expression: "smile" },
  ];
  const story = harness("StoryLines", { lines });
  const rows = story.find("story-lines").props.children;
  assert.deepEqual(
    rows.map((row) => row.props.children[0].props.expression),
    ["surprised", "smile"],
  );
  const banter = harness("Banter", { lines });
  banter.tick();
  const history = banterRows(banter);
  assert.deepEqual(
    Array.from(history, (row) => row.props.children[0].props.expression),
    ["surprised", "smile"],
  );
  // Equal words from a different scene can carry a different emotion.
  const next = [{ ...lines[1], expression: "worried" }];
  banter.render({ lines: next });
  banter.tick();
  assert.equal(banterRows(banter).at(-1).props.children[0].props.expression, "worried");
});

test("chapter reader shows the current line, reveals art at its action, and only finishes on the final line", () => {
  const story = stories.stories.find((st) => st.id === "tower-road-return");
  let read = 0,
    closed = 0;
  const h = harness("StoryReader", {
    story,
    ready: true,
    onRead: () => {
      read++;
      return true;
    },
    onClose: () => closed++,
  });
  for (let i = 0; i < story.lines.length; i++) {
    assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[i]]);
    assert.equal(h.find("ArtViewer").props.art, null);
    const hasFigure = !!h.find("figure");
    assert.equal(hasFigure, !!art.storyArtAt(story.id, i));
    assert.equal(read, 0);
    assert.equal(closed, 0);
    if (i + 1 < story.lines.length) {
      h.find("story-conversation").props.onClick();
      h.render();
      if (i === 19) {
        assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[i]]);
        assert.equal(h.find("StoryStage").props.hasten, true);
        h.find("StoryStage").props.onComplete();
        h.render();
      }
    }
  }
  assert.ok(!h.text().includes("前へ"));
  assert.ok(!h.text().includes("次へ"));
  h.find("story-conversation").props.onClick();
  h.render();
  assert.equal(read, 1);
  assert.equal(closed, 1);
  h.find("story-conversation").props.onClick();
  assert.equal(read, 1, "finishing is not dispatched twice");
});

test("dialogue taps advance while drags and scrolls do not; keyboard and final readiness work", () => {
  const story = stories.stories.find((st) => st.id === "village-trade-departure");
  let read = 0,
    closed = 0;
  const props = {
    story,
    ready: false,
    departure: true,
    onRead: () => {
      read++;
      return true;
    },
    onClose: () => closed++,
  };
  const h = harness("StoryReader", props),
    viewport = {
      scrollTop: 0,
      scrollHeight: 300,
      scrollTo({ top }) {
        this.scrollTop = top;
      },
    };
  h.find("dialogue-page dialogue-history").props.ref.current = viewport;
  h.find("story-conversation").props.onPointerDown({ clientX: 30, clientY: 80 });
  h.find("story-conversation").props.onPointerMove({ clientX: 30, clientY: 40 });
  h.find("story-conversation").props.onClick();
  h.render();
  assert.equal(h.find("StoryLines").props.lines.length, 1, "drag does not advance");
  h.find("story-conversation").props.onPointerDown({ clientX: 30, clientY: 80 });
  viewport.scrollTop = 40;
  h.find("story-conversation").props.onClick();
  h.render();
  assert.equal(h.find("StoryLines").props.lines.length, 1, "scroll does not advance");
  h.find("story-conversation").props.onPointerDown({ clientX: 30, clientY: 80 });
  h.find("story-conversation").props.onClick();
  h.render();
  assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[1]]);
  for (let i = 2; i < story.lines.length; i++) {
    h.find("story-conversation").props.onKeyDown({
      key: "Enter",
      repeat: false,
      preventDefault() {},
    });
    h.render();
  }
  h.find("story-conversation").props.onClick();
  assert.equal(read, 0);
  assert.equal(closed, 0);
  h.render({ ...props, ready: true });
  h.find("story-conversation").props.onKeyDown({ key: " ", repeat: false, preventDefault() {} });
  assert.equal(read, 0);
  h.render();
  h.find("StoryStage").props.onComplete();
  assert.equal(read, 1);
  assert.equal(closed, 1);
});

test("staged dialogue puts the current line first and history never advances the story", () => {
  const story = stories.stories.find((st) => st.id === "village-trade-departure");
  const advanceRef = { current: null };
  const h = harness("StoryReader", {
    story,
    ready: true,
    onRead: () => true,
    onClose() {},
    advanceRef,
  });
  advanceRef.current.advance();
  h.render();
  const viewport = {
    scrollTop: 99,
    scrollHeight: 500,
    scrollTo({ top }) {
      this.scrollTop = top;
    },
  };
  h.find("dialogue-page dialogue-history").props.ref.current = viewport;
  advanceRef.current.advance();
  h.render();
  assert.equal(viewport.scrollTop, 0);
  assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[2]]);
  h.click("会話履歴");
  assert.deepEqual(h.find("StoryLines").props.lines, story.lines.slice(0, 3));
  assert.equal(viewport.scrollTop, 500);
  advanceRef.current.advance();
  h.find("story-conversation").props.onClick();
  h.render();
  h.click("会話に戻る");
  assert.deepEqual(h.find("StoryLines").props.lines, [story.lines[2]]);
  assert.equal(viewport.scrollTop, 0);
});

test("a rejected staged departure can retry without marking or closing twice", () => {
  const story = stories.stories.find((st) => st.id === "village-trade-departure");
  let attempts = 0,
    closed = 0;
  const advanceRef = { current: null };
  const h = harness("StoryReader", {
    story,
    ready: true,
    onRead: () => ++attempts > 1,
    onClose: () => closed++,
    advanceRef,
  });
  for (let i = 0; i < story.lines.length; i++) {
    advanceRef.current.advance();
    h.render();
  }
  h.find("StoryStage").props.onComplete();
  h.render();
  assert.equal(attempts, 1);
  assert.equal(closed, 0);
  assert.equal(h.find("StoryStage").props.onComplete, undefined);
  advanceRef.current.advance();
  h.render();
  h.find("StoryStage").props.onComplete();
  h.find("StoryStage").props.onComplete();
  assert.equal(attempts, 2);
  assert.equal(closed, 1);
});

test("banter keeps a complete exchange while the route changes and pauses under dialogs or hidden tabs", () => {
  const lines = [
      { speaker: "aria", text: "最初の発言" },
      { speaker: "leon", text: "その返事" },
    ],
    next = [{ speaker: "leon", text: "次の場所" }];
  const props = { lines };
  const h = harness("Banter", props);
  assert.ok(h.text().includes(lines[0].text));
  assert.ok(!h.text().includes(lines[1].text));
  h.render({ ...props, lines: next });
  h.tick();
  assert.ok(h.text().includes(lines[0].text));
  assert.ok(h.text().includes(lines[1].text));
  assert.ok(!h.text().includes(next[0].text));
  assert.equal(h.find("button"), undefined);
  assert.equal(h.find("journey-banter journey-banter-history").props.onClick, undefined);
  h.render({ ...props, lines: next, paused: true });
  assert.equal(h.timerCount(), 0);
  h.render({ ...props, lines: next, paused: false });
  h.visibility(true);
  assert.equal(h.timerCount(), 0);
  h.visibility(false);
  h.tick();
  assert.ok(h.text().includes(next[0].text));
  assert.ok(h.text().includes(lines[0].text));
  assert.ok(h.text().includes(lines[1].text));
  const later = [{ speaker: "aria", text: "さらに次の発言" }];
  h.render({ ...props, lines: later });
  h.tick();
  assert.ok(h.text().includes(lines[0].text));
  assert.ok(h.text().includes(lines[1].text));
  assert.ok(h.text().includes(next[0].text));
  assert.ok(h.text().includes(later[0].text));
  const viewport = { scrollHeight: 900, clientHeight: 220, scrollTop: 100 };
  h.find("journey-banter journey-banter-history").props.ref.current = viewport;
  h.find("journey-banter journey-banter-history").props.onScroll({ currentTarget: viewport });
  h.render({ ...props, lines: [{ speaker: "leon", text: "歩幅を合わせよう。" }] });
  h.tick();
  assert.equal(viewport.scrollTop, 100, "reading history is not interrupted");
  viewport.scrollTop = 680;
  h.find("journey-banter journey-banter-history").props.onScroll({ currentTarget: viewport });
  viewport.scrollHeight = 1000;
  h.render({ ...props, lines: [{ speaker: "aria", text: "うん、一緒に行こう。" }] });
  h.tick();
  assert.equal(viewport.scrollTop, 1000, "following resumes from the bottom");
});

test("banter completion waits for retained exchanges and starts when a late callback is supplied", () => {
  const opening = [{ speaker: "leon", text: "仕掛けを見る。" }];
  const smoke = [
    { speaker: "mira", text: "支えるわ。" },
    { speaker: "finn", text: "栓を閉めよう。" },
  ];
  let completed = 0;
  const finish = () => {
    completed++;
  };
  const h = harness("Banter", { lines: opening, retain: true });
  h.render({ lines: smoke, retain: true });
  h.render({ lines: [], retain: true, onComplete: finish });
  assert.equal(completed, 0);
  h.tick();
  assert.ok(h.text().includes(smoke[0].text));
  assert.equal(completed, 0);
  h.tick();
  assert.ok(h.text().includes(smoke[1].text));
  assert.equal(completed, 0);
  h.tick();
  assert.equal(completed, 1);
  h.render({ lines: [], retain: true, onComplete: finish });
  assert.equal(h.timerCount(), 0);

  const late = harness("Banter", { lines: opening });
  assert.equal(late.timerCount(), 0);
  late.render({ lines: opening, onComplete: finish });
  assert.equal(late.timerCount(), 1);
  late.tick();
  assert.equal(completed, 2);
});

test("memories interleave departure and ending by stage; album stays separate and returns to the handbook", () => {
  let state = game.initialState(1000);
  // The library test needs cleared stories, independently of combat training requirements.
  for (const hero of state.owned) state.xp[hero] = 30 * 19 ** 2;
  for (const stage of prologue.prologueStages) {
    state = game.act(
      state,
      { type: "start", id: stage.quest, readDeparture: true },
      state.updatedAt,
    );
    state = game.settle(state, state.updatedAt + 3600000);
    state = game.act(state, { type: "readStory", id: stage.quest + "-return" }, state.updatedAt);
  }
  const h = harness("StoryLibrary", { state, onOpen: () => {} });
  const ordered = h.exports
    .memoryGroups(stories.availableStories(state))
    .flatMap((group) => group.items.map((st) => st.id));
  assert.deepEqual(
    Array.from(ordered),
    prologue.prologueStages.flatMap((stage) => [
      stage.quest + "-departure",
      stage.quest + "-return",
    ]),
  );
  assert.equal(h.find("img"), undefined);
  assert.equal(h.find("StoryAlbum"), undefined);
  assert.ok(!h.text().includes("アルバム"));
  let returned = false;
  const album = harness("StoryAlbum", {
    state,
    onBack: () => {
      returned = true;
    },
  });
  assert.ok(album.find("img"));
  album.click("旅の手帳へ戻る");
  assert.ok(returned);
});

test("memories show only the latest available chapter, scope unread, and keep interludes first", () => {
  const state = game.initialState(1000);
  const quests = prologue.storyStages.map((stage) => stage.quest);
  state.done = Object.fromEntries(quests.map((id) => [id, 1]));
  state.story = {
    departed: quests,
    completed: quests,
    read: stories.stories.map((story) => story.id),
  };
  const missing = stories.stories.find((story) => story.id === "glowing-moss-trail-return");
  state.story.read = state.story.read.filter((id) => id !== missing.id);
  let opened;
  const h = harness("StoryLibrary", {
    state,
    onOpen: (story) => {
      opened = story;
    },
  });
  assert.equal(h.find("select").props.value, "four");
  assert.equal(h.find("section").key, WALNUT_INTERLUDE);
  assert.ok(!h.text().includes("1-1 ·"));
  h.click("未読 1");
  assert.equal(h.find("story-entry").key, missing.id);
  h.find("story-entry").props.onClick();
  assert.equal(opened.id, missing.id);
  h.find("select").props.onChange({ currentTarget: { value: "one", closest: () => null } });
  h.render();
  assert.ok(h.text().includes("この章の思い出はすべて読み終えました。"));
  assert.equal(h.find("story-entry"), undefined);
  h.click("すべて");
  assert.equal(h.find("section").key, prologue.prologueStages[0].quest);
  assert.ok(!h.text().includes("4-4 ·"));
  h.find("select").props.onChange({ currentTarget: { value: "three", closest: () => null } });
  h.render();
  assert.equal(h.find("section").key, LUNCH_INTERLUDE);
});

test("empty memories keep the opening hint and hide unavailable chapters", () => {
  const state = game.initialState(1000);
  const h = harness("StoryLibrary", { state, onOpen() {} });
  assert.equal(h.find("select"), undefined);
  assert.ok(h.text().includes("最初の思い出"));
  state.story.departed.push(prologue.prologueStages[0].quest);
  h.render();
  assert.equal(h.find("select").props.value, "one");
  assert.equal(h.find("select").props.children.length, 1);
});

test("banter stops after the idle exchange even with fresh arrays on every clock tick", () => {
  const lines = [
      { speaker: "aria", text: "準備できた？" },
      { speaker: "leon", text: "ああ。アリアを待ってた。" },
    ],
    before = structuredClone(lines);
  const props = { lines };
  const h = harness("Banter", props);
  assert.equal(h.timerCount(), 1);
  for (let i = 0; i < 10; i++) h.render({ ...props, lines: structuredClone(lines) });
  h.tick();
  const completed = h.text();
  assert.equal(h.timerCount(), 0);
  for (let i = 0; i < 10000; i++) {
    h.render({ ...props, lines: structuredClone(lines) });
    assert.equal(h.timerCount(), 0);
    assert.equal(h.text(), completed);
  }
  for (const entry of lines) assert.equal(h.text().split(entry.text).length - 1, 1);
  h.visibility(true);
  h.visibility(false);
  assert.equal(h.timerCount(), 0);
  h.render({ ...props, paused: true });
  h.render({ ...props, paused: false });
  assert.equal(h.timerCount(), 0);
  assert.equal(h.find("button"), undefined);
  assert.equal(h.find("journey-banter journey-banter-history").props.onClick, undefined);
  assert.deepEqual(lines, before);
});

test("each banter line keeps its own speaker portrait, including history and narration", () => {
  const lines = [
    { speaker: "aria", text: "先に行くね。" },
    { speaker: "leon", text: "足元に気をつけて。" },
    { text: "風が吹いた。" },
  ];
  const h = harness("Banter", { lines });
  h.tick();
  h.tick();
  const rows = banterRows(h);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].props.children[0].props.index, 0);
  assert.equal(rows[1].props.children[0].props.index, 1);
  assert.equal(rows[2].props.children[0], undefined);
  for (const line of lines) assert.ok(h.text().includes(line.text));
});

test("banter resumes for new content, finishes the exchange, and stops again", () => {
  const idle = [{ speaker: "aria", text: "準備はできたよ。" }],
    next = [
      { speaker: "leon", text: "出発しよう。" },
      { speaker: "aria", text: "うん、行こう！" },
    ];
  const props = { lines: idle },
    h = harness("Banter", props);
  assert.equal(h.timerCount(), 0);
  h.render({ ...props, lines: next });
  assert.equal(h.timerCount(), 1);
  h.tick();
  assert.ok(h.text().includes(next[0].text));
  assert.ok(!h.text().includes(next[1].text));
  h.tick();
  assert.ok(h.text().includes(next[1].text));
  assert.equal(h.timerCount(), 0);
  // Returning to an earlier exchange (e.g. after a rest) does not replay it.
  h.render(props);
  assert.equal(h.timerCount(), 0);
  assert.equal(h.text().split(idle[0].text).length - 1, 1);
});

test("banter waits for initial dialogue and keeps history when no new lines arrive", () => {
  const props = { lines: [] },
    h = harness("Banter", props);
  assert.equal(h.find("button"), undefined);
  assert.equal(h.timerCount(), 0);
  const lines = [
    { speaker: "aria", text: "お待たせ。" },
    { speaker: "leon", text: "行こうか。" },
  ];
  h.render({ ...props, lines });
  h.tick();
  h.render(props);
  h.tick();
  assert.ok(h.text().includes(lines[0].text));
  assert.ok(h.text().includes(lines[1].text));
  assert.equal(h.timerCount(), 0);
  h.render({ ...props, lines: structuredClone(lines) });
  assert.equal(h.timerCount(), 0);
});

test("banter compares speakers as well as text and bounds genuine new history", () => {
  const text = "分かった。",
    props = { lines: [{ speaker: "aria", text }] },
    h = harness("Banter", props);
  h.render({ ...props, lines: [{ speaker: "leon", text }] });
  h.tick();
  assert.equal(h.text().split(text).length - 1, 2);
  assert.equal(h.timerCount(), 0);
  for (let i = 0; i < 105; i++) {
    h.render({ ...props, lines: [{ speaker: "aria", text: `発言-${i}` }] });
    h.tick();
    assert.equal(h.timerCount(), 0);
  }
  const entries = banterRows(h);
  assert.equal(entries.length, 100);
  assert.ok(h.text().includes("発言-104"));
  assert.ok(!h.text().includes("発言-0"));
});

test("banter uses the latest pending exchange without replaying one that was withdrawn", () => {
  const lines = [{ speaker: "aria", text: "待機中。" }],
    props = { lines },
    h = harness("Banter", props);
  h.render({ ...props, lines: [{ speaker: "leon", text: "一時的な会話。" }] });
  assert.equal(h.timerCount(), 1);
  h.render({ ...props, lines: structuredClone(lines) });
  assert.equal(h.timerCount(), 0);
  const next = [{ speaker: "leon", text: "新しい道へ。" }];
  h.render({ ...props, lines: next, paused: true });
  assert.equal(h.timerCount(), 0);
  h.visibility(true);
  h.render({ ...props, lines: next });
  assert.equal(h.timerCount(), 0);
  h.visibility(false);
  assert.equal(h.timerCount(), 1);
  h.tick();
  assert.equal(h.timerCount(), 0);
  assert.ok(h.text().includes(next[0].text));
  assert.ok(!h.text().includes("一時的な会話。"));
});

test("a stage departure opens on its number and name, and a tap or outside tap starts the conversation", () => {
  const story = stories.stories.find((st) => st.id === prologue.RETURN_QUEST + "-departure"),
    stage = { number: "1-2", name: "帰り道" },
    advanceRef = { current: null },
    props = { story, ready: true, departure: true, onRead: () => true, onClose() {}, advanceRef };
  const h = harness("StageStoryReader", { ...props, stage });
  let tree = h.render();
  assert.equal(tree.type.name, "StageTitleCard");
  const card = tree.type(tree.props),
    button = [card.props.children].flat().find((n) => n.type === "button");
  assert.equal(button.props.className, "stage-title-card");
  assert.equal([button.props.children].flat().length, 2, "only the number and name are shown");
  assert.deepEqual(
    [button.props.children]
      .flat()
      .slice(0, 2)
      .map((n) => n.props.children),
    ["1-2", "帰り道"],
  );
  advanceRef.current.advance();
  tree = h.render();
  assert.equal(tree.type, h.exports.StoryReader);
  assert.equal(tree.props.story, story);
  assert.equal(tree.props.stage, undefined);
  assert.equal(h.render({ ...props }).type, h.exports.StoryReader, "other stories skip the card");
});
test("finishing or inspecting a conversation keeps its motion cue until the next line", () => {
  const story = stories.stories.find((s) => s.id === "moss-transplant-return");
  const h = harness("StoryReader", { story, ready: true, onRead: () => true, onClose() {} });
  const cue = h.find("StoryStage").props.cue;
  h.find("StoryStage").props.onComplete();
  h.render();
  assert.equal(
    h.find("StoryStage").props.cue,
    cue,
    "a completion render must not restart the sequence",
  );
  h.click("会話履歴");
  assert.equal(h.find("StoryStage").props.cue, cue);
  h.click("会話に戻る");
  assert.equal(h.find("StoryStage").props.cue, cue);
  h.find("story-conversation").props.onClick();
  h.render();
  assert.notEqual(h.find("StoryStage").props.cue, cue);
  const pending = harness("StoryReader", { story, ready: true, onRead: () => true, onClose() {} });
  const initial = pending.find("StoryStage").props.cue;
  pending.find("story-conversation").props.onClick();
  pending.render();
  assert.equal(pending.find("StoryStage").props.hasten, true);
  assert.equal(
    pending.find("StoryStage").props.cue,
    initial,
    "speed changes retain the playing sequence",
  );
});
