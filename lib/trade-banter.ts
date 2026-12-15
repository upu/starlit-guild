import type { Run, State } from "./game-types.ts";
import { encounter, questById } from "./game-rules.ts";
import { TRADE_QUEST } from "./prologue.ts";
import { aria as a, leon as l } from "./story-lines.ts";
import type { StoryLine } from "./stories.ts";

const herbs = [
  [
    l("アリア、荷車はこっちだぞ。", "smile"),
    a("分かってるよ。……あっちのも、あと一本だけ。", "mischievous"),
    l("……じゃあ、ここで待ってる。", "smile"),
  ],
  [
    a("レオン、小袋を……", "neutral"),
    l("ほら。口も開けてある。", "smile"),
    a("ふふっ。両手がふさがってるの、よく分かったね。", "smile"),
  ],
];
const memories = [
  [
    a("今日も小袋、三つ余りそう？", "mischievous"),
    l("……今日は二つだ。", "shy"),
    a("余る分まで数えてるんだ。", "smile"),
  ],
  [
    a("雨よけの布、今日も二枚？", "smile"),
    l("ああ。念の……", "neutral"),
    a("念のため、でしょ？　一枚、私が持つね。", "mischievous"),
  ],
];

export const tradeExchanges = { herbs, memories };

// Escort also emits gather events. A road ambush can start on the same node.
function pickingHerbs(run: Run) {
  if (run.phase !== "work") return false;
  const action = run.events.findLast((event) => event.hero === "aria" && event.at > run.phaseAt);
  return action?.kind === "gather";
}

export function tradeBanter(s: State, run: Run): StoryLine[] {
  if (run.phase === "rest")
    return [
      l("荷を下ろそう。木陰なら涼しい。", "neutral"),
      a("うん。水、レオンの分も出すね。", "smile"),
    ];
  const gathering = encounter(questById(run.quest), run.node, run.nodes) === "gather";
  const cleared = s.done[TRADE_QUEST] || 0;
  const read = s.story?.read;
  if (read?.includes(TRADE_QUEST + "-departure")) {
    if (run.node === 0 && cleared > 0 && read.includes(TRADE_QUEST + "-return"))
      return memories[(cleared - 1) % memories.length];
    if (gathering && pickingHerbs(run)) return herbs[cleared % herbs.length];
  }
  return ordinaryTradeBanter(run, gathering);
}

function ordinaryTradeBanter(run: Run, gathering: boolean): StoryLine[] {
  if (run.node === 0)
    return [
      a("荷車の後ろは私が見てるね。", "smile"),
      l("頼んだ。箱がずれたら教えてくれ。", "neutral"),
    ];
  return gathering && (run.phase !== "work" || run.target > 0)
    ? [
        a("あ、頼まれた薬草。任せて！　あの葉なら、すぐ見分けられるから。", "smile"),
        l("包みはここに置くぞ。採れたら入れてくれ。", "neutral"),
      ]
    : [
        l("薬草の包み、荷物の上に置いたか？", "neutral"),
        a("うん。潰れないように、紐も掛け直したよ。", "smile"),
      ];
}
