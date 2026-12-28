# 下部ナビ・共通ダイアログの枠

制作向けの動きの比較は `/sprite-lab`（`app/sprite-lab/layout.tsx` / `page.tsx` / `studies.ts`）が入口。`walk` / `tea` / `work` / `garden` で共通見本と本編の素材を比較し、公開はテスト機能ONだけ。旧 `/guild-lab/*-study` は転送のみ。部屋・家具配置の試作 `/guild-lab` とは分け、どちらも本編セーブを書き換えない。

見た目の枠を変えるときは、まず次の2ファイルを見る。`app/layout.tsx` は両方を他の画面別 CSS の後に読み込む。

タイトルの星座は `app/game.tsx` が渡す選択中の記録（`game.profile?.state`）だけを `app/start-screen.tsx` で確認する。第一章の全9ステージを達成し、各帰還会話を読んだら、次にタイトルを表示したときにランタンの星座を重ねる。読み込み中や記録エラー時は元の絵を保つ。別の記録や総クリア数を参照せず、星座用の保存項目と外部画像は追加しない。

表示条件は `tests/test-tools.test.mjs` で確認する。ブラウザーでは新規・1-9帰還会話の前後・別の記録だけ読了の各ケースで、縦横のロゴと開始操作を確認する。#289 との比較では、新しいブラウザーコンテキストごとに開始前の画像・音声等の `encodedBodySize` を合計する。JSやCSSのサイズは分けて扱う。

Discord導線は `app/discord-link.tsx` / `app/discord-link.css`。タイトルの `app/start-screen.tsx` と設定の `app/save-panel-tabs.tsx` で共用する。`app/page.tsx` が実行時の `DISCORD_INVITE_URL` を `lib/community-links.ts` で検査して渡す。設定方法は [Discordコミュニティへの導線](../development.md#discordコミュニティへの導線)、検証は `tests/community-links.test.mjs`。

旅団タブの入口は `app/phone-game-frame.tsx` → `app/guild-panel.tsx`。下部の施設操作は `app/guild-toolbar.tsx`、植え付け・作業台・購入は `app/guild-garden.tsx` / `app/guild-workbench.tsx` / `app/guild-shop.tsx`。ホームは `app/guild-scene.tsx`、栽培地の切替は `app/guild-garden-scene.tsx`。ショップ専用Phaserの入口は `app/phaser-guild.tsx` → `app/phaser/guild-game.ts`。床は `app/phaser/guild-painter.ts`、棚・商品は `app/phaser/guild-menu-painter.ts`、画像の共通処理は `app/phaser/guild-sprites.ts`。`lib/guild-stage-model.ts` の在室・加工状態は現行ホームでも使用する。現地の担当アイコンは `app/guild-duty-marker.tsx`、レシピの操作は `app/guild-recipe-menu.tsx`、商品座標は `lib/guild-menu-model.ts`、素材は `lib/guild-room-art.ts`、Reactの画像は `app/guild-prop-image.tsx` / `app/guild-room-image.tsx`、プランターと成長表示は `app/guild-plot-view.tsx`、商品画像は `app/guild-item-icon.tsx`。日常チャットは `app/guild-chat.tsx` と `lib/guild-presence.ts`。表示は `app/guild.css` / `app/guild-stage.css` / `app/guild-controls.css` / `app/guild-menu.css`。描画方針は [旅団画面の素材](../../art/guild-scenes.md)、仕様は [旅団の拠点機能](../../gameplay/guild-base.md)、検証は `tests/guild.test.mjs` / `tests/guild-stage.test.mjs` / `tests/guild.browser.mjs`。

旅団の床・家具・住人は `app/home-room.tsx` → `app/phaser/home-room-game.ts` / `home-room-art.ts`。5人の全身コマは `lib/home-actor.ts`、経路と席の予約は `lib/home-room-life.ts`、茶席の挨拶と返事の間は `lib/home-room-social.ts`、マス配置は `lib/home-room-layout.ts`、保存時の検査は `lib/home-room-schema.ts`。`/guild-lab` は全員がいる独立した試作で、ゲームのセーブへ書き込まない。家具配置は本編では未開放で試作に残す。施設の状態表示は `lib/guild-ui-status.ts`、作る品の選択は `app/guild-recipe-menu.tsx`、共通の見た目は `app/guild-production.css`。[制作と確認](../../art/guild-lab.md) を参照。

| 対象 | 正本 | 画面別の例外 |
| --- | --- | --- |
| 下部ナビの位置・高さ・余白・タブの見た目 | `app/phone-navigation.css` | 序章の列数も同ファイル。画面の中身は `app/navigation.css`、`app/prologue.css`、`app/equipment.css`、`app/adventure-actions.css`。 |
| 通常/セーブのダイアログ枠・閉じるボタン・安全領域 | `app/dialog-shell.css` | 物語は `app/stories.css`、クエストは `app/quest-picker.css`、ショップは `app/shop.css`。セーブ内容の表示は `app/globals.css` と `app/phone.css`。 |

下部ナビの最終的な高さは `--game-nav-height` に従う。固定配置と画面下部の予約領域は同じ変数を参照する。短い画面の画像サイズやラベル調整は残し、高さ指定だけは複数ファイルで競合させない。通常ダイアログと物語ダイアログでは配置が異なるため、物語のルールを共通枠へ移さない。

関連検証は `tests/game-viewport.test.mjs`、`tests/dialog-position.test.mjs`、`tests/story-dialog.test.mjs` と、ビルド済み CSS を使う `tests/dialog-layout.browser.py`。ブラウザーの幅・高さ・安全領域を変えて確認する。スマホ実機の確認とは区別する。

旅団本編の施設＋・担当アイコンは `app/home-room-markers.tsx`、座標は `lib/home-room-markers.ts`。`app/home-room.tsx` の虫眼鏡は本編・試作共通で、停止・動きを減らすボタンは試作の `studyControls` だけに表示する。

## 星とランタンの使い分け

深緑の画面に、選択や節目を示す夜紺（`--journey-night`）と淡い金（`--journey-gold`）を合わせる。見出しと印の間は12pxを目安とし、装飾は読み上げやタップの対象に含めない。

- 行先一覧では選択中の右上だけに星の栞を付け、下の「選択中」と `aria-pressed` を併用する。クリア済みはチェック、無効な行は破線と `disabled` で示す。行の高さは64px以上を保つ。
- [星とランタン](../../../app/journey-light.tsx) は読み込み中だけランタンを灯し、失敗時は説明と再読み込みボタンに切り替える。クエスト達成時は星が一度だけ灯る。「クエストクリア」、依頼名、「次へ」は最初から表示し、演出中も押せる。動きを減らす設定では最初から点灯した静止画にする。
- 旅の手帳の「!」は確認が必要な印。未確認のヒントは手帳内に「未確認」と表示し、セーブエラーはボタンの説明で区別する。思い出は従来の「未読」と件数を残す。

ほかの画面へ広げる場合の例（未実装）

| 場面 | 印と静止表示 |
| --- | --- |
| レベルアップ | 名前の横に小さな星を一度灯し、変更前後のレベルを併記する。 |
| 仲間加入 | 顔と名前を主役にし、「仲間になった」の脇に星を添える。 |
| 思い出 | 未読の行に小さな栞を添え、「未読」は読了まで残す。 |
| 通知 | 「!」の横に対象と必要な操作を表示し、点滅させない。 |
