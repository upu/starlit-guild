# 戦闘・育成・進行時間

[作業別のコード案内](../code-map.md) に戻る。

- **編集元・主要関数**: [戦闘](../../../lib/combat.ts)、[自動進行](../../../lib/game-engine.ts) の `settle`、[戦力](../../../lib/game-rules.ts) の `stats` / `power`（作業量 `workTarget`・1回の作業量 `actorOutput`・行動間隔 `actorPeriod` は実際の進行と所要時間の見積もりで共用）、[装備](../../../lib/equipment.ts) の `equipmentBonus`。
- **仕様**: [章ごとの戦力と到達時間](../../gameplay/progression-balance.md) → [戦闘の計算と調整](../../gameplay/combat-balance.md)。章をまたぐ状態と実測時間の区別は [共通ルール](../../agent-rules.md#戦闘育成章のバランス)。
- **検証**: [戦闘](../../../tests/combat.test.mjs)、[進行](../../../tests/game-v4.test.mjs)、[通し試走（手動）](../../../tests/chapter-runs.balance.mjs)。章別の測定とテスト開始データは仕様資料に従う。
- **クエストごとの違い**: 区間の種類・名前の繰り返し、作業中の行動の表示文、戦闘の難度（`rank`）・作業の難度、敵の攻撃文、到着の表示は、各クエスト定義の `style`（型は [game-content.ts](../../../lib/game-content.ts) の `QuestStyle`）に書く。エンジン・ルール・戦闘はクエストIDで分岐せず `style` を読む。区間ごとに作業を決める章は [game-rules.ts](../../../lib/game-rules.ts) の `scriptedWork` がまとめて呼ぶ。第三・四章のステージは、見出し・依頼文・背景と、必要戦力 `need`・報酬 `gold`・経験値 `xp`・難度 `rank` を各章の定義に名前付きで書き、[chapter-stages.ts](../../../lib/chapter-stages.ts) がステージ見出しとクエストへ組み立てる。
- **区間数と敵の画像番号**: 標準の区間数 `STANDARD_QUEST_NODES` と短い区間割りの判定 `shortRoute` は [puppet-battles.ts](../../../lib/puppet-battles.ts)、依頼の `enemy` が指す画像番号と単独の強敵判定は [quest-sprites.ts](../../../lib/quest-sprites.ts)。
- **第四章の敵固有行動**: [召喚・回復・麻痺](../../../lib/chapter-four-battles.ts)、[敵側の掛け合い](../../../lib/chapter-four-battle-banter.ts)、[演出への投影](../../../lib/chapter-four-battle-presentation.ts)。[専用テスト](../../../tests/chapter-four-battles.test.mjs)と[第四章仕様](../../gameplay/chapter-four-gameplay.md#リコメリルの対立)を併せて確認する。

- **消耗品の自動使用**: [consumable-effects.ts](../../../lib/consumable-effects.ts) を被弾直後と `makeRun` から呼び、区間経験値へ反映する。[消耗品テスト](../../../tests/consumables.test.mjs)で専用戦闘・更新刻みの一致を確認し、通し試走はアイテムなしで比較する。

## 待機中の更新と計測（#295）

[端末の進行処理](../../../app/local-game-state.ts) は表示中に200msごとに動く。全隊が待機し、旅団の生産開始・再開・完了もなければ、[idleClockUpdate](../../../lib/guild-engine.ts) が保存用の時刻だけを進める。表示用の時計は秒の切り替わり、消耗品の通知終了、操作時に更新する。冒険中と生産の変化時は従来の進行処理を使う。復帰時は常に `skipTo` を通す。

### Chromeでの比較

変更前は `95b73b3`、変更後は0.5.16の実装。表の各値は変更前 → 変更後。処理時間は10秒分の進行・保存・React更新を同期実行した合計。全体コピーはゲーム状態に対する `structuredClone` の回数。装備と思い出の欄はそれぞれの一覧の描画回数。

| 記録と状態 | 処理時間 (ms) | 全体コピー | 親の描画 | 装備・思い出（各） | 単体コピーの平均 (µs) |
| --- | ---: | ---: | ---: | ---: | ---: |
| 新規・待機 | 8.8 → 1.9 | 50 → 0 | 60 → 20 | 60 → 0 | 4.6 → 4.5 |
| 後半・待機 | 21.6 → 2.0 | 50 → 0 | 60 → 20 | 60 → 0 | 15.9 → 15.9 |
| 後半・1-1冒険中 | 22.1 → 22.7 | 50 → 50 | 60 → 60 | 60 → 50 | 27.3 → 27.6 |
| 後半・薬草の栽培中 | 20.5 → 1.6 | 50 → 0 | 60 → 20 | 60 → 0 | 24.7 → 24.4 |

- WindowsのChromeでReactの本番ビルドを使用。新規は `initialState`、後半は `testState(t, 37, 40, 100000)`。冒険は街への交易に出発し、栽培はリンデの第1区画に薬草を植えてアリアを配置。計測中に収穫時刻は来ない。
- 計測用の親で `useLocalGameState`、`useLocalPersistence`、`useLocalAdvance` を使用し、同じ記録の `InventoryPanel` と `StoryLibrary` を同時にマウント。初期描画を除き、200ms刻みの進行50回と1秒刻みの端末保存10回を別々に `flushSync` で実行した。単体コピーは別途、開始時の状態を1,000回複製した平均。各条件で予備計測1回の後、5回の中央値を記載。
- 画像を省いた分離DOMでの局所計測。実際の画面ではReactが更新をまとめる場合がある。スマホ実機のフレーム時間や消費電力は未計測。冒険中の処理時間に改善は見られなかった。
- [時計と生産](../../../tests/idle-clock.test.mjs) と [端末の中断・復帰](../../../tests/mobile-lifecycle.test.mjs) で、進行の境界、保存結果、音のイベントと通知を検証する。複数隊はエンジン上で検証し、保存形式は1隊のまま維持する。
