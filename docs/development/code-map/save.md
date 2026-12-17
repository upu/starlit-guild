# セーブ・復帰・バックアップ

[作業別のコード案内](../code-map.md) に戻る。

- **編集元・主要関数**: [画面との接続](../../../app/use-local-game.ts) の `useLocalGame` → [端末保存・バックアップ](../../../app/local-game-state.ts) の `useLocalPersistence` / `useBackup`、画面を開いている間だけ進める `useLocalAdvance` の `advance` / `resume`（[時間の精算](../../../lib/game-engine.ts) の `settleOnScreen` / `skipTo`）、[復帰・複数タブ](../../../app/local-game-lifecycle.ts) の `useLocalGameLifecycle`。形式は [parseBundle](../../../lib/save-format.ts)、旧状態は [migrate](../../../lib/game-migrations.ts)。
- **仕様**: [セーブシステム](../../gameplay/save-system.md)。既存記録を初期化・置換しない。
- **検証**: [形式・移行](../../../tests/game-v4.test.mjs)、[復帰・複数タブ](../../../tests/mobile-lifecycle.test.mjs)。バックアップAPIは [手動テスト](../development.md#ローカルの手動テスト) の `api-backup.integration.mjs`。

- **消耗品の互換性**: [save-consumables.ts](../../../lib/save-consumables.ts) で在庫・登録・周回効果を検証する。旧v4の欠落項目は空の扱いで、読み込み時に消費しない。[消耗品テスト](../../../tests/consumables.test.mjs) を参照。

- **旅団の実時刻**: `lib/guild-engine.ts` の `settleGuild` を `settle` / `skipTo` / `act` から呼ぶ。`lib/guild-production.ts` が植え付け・仕込み・完了、`lib/guild-actions.ts` が操作、`lib/guild-content.ts` が数値、`lib/save-guild.ts` が保存検証。`tests/guild.test.mjs` で留守中の進行と時計の逆行を確認する。

## 待機中の定期保存（#296）

[端末保存](../../../app/local-game-state.ts) の `publish` で未保存にし、保存成功時に解除する。時計だけの進行では `publish` を呼ばない。定期保存だけが未保存かどうかを判定する。タイミングと再試行は[セーブシステム](../../gameplay/save-system.md)を参照。

### 60秒分の待機の比較

| 端末の記録数 | セーブ本体の書き込み回数 | JSON化の累計時間（ms） |
| ---: | ---: | ---: |
| 1 | 60 → 0 | 0.55 → 0 |
| 6 | 60 → 0 | 3.33 → 0 |
| 12 | 60 → 0 | 6.11 → 0 |

変更前は `ee4ad98`、変更後は0.5.17。WindowsのNode.jsで[端末保存テスト](../../../tests/mobile-lifecycle.test.mjs)と同じ仮想時計とメモリ上のストレージを使用した。各記録に `testState(1000, 37, 40, 100000)` を入れ、初期保存後に200ms刻みで各タイマーを本来の周期で動かした。予備計測1回、計測9回の中央値。対象は `starlit-guild-v4` の書き込みと、その保存データに対する `JSON.stringify`。別タブ用の保存権の更新、画面離脱、クラウド送信は集計外。実機のストレージ書き込み時間は含まない。
