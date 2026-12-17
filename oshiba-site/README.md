# OSHIBA（オシバ）

VTuberの推し活コミュニティサイト。

- 画面：`index.html` と `assets/`（`app.js` が本体、`config.js` が設定）
- サーバー側：`functions/`（VTuberページのタイトル差し替え、サイトマップ、robots.txt）
- データベース：`schema.sql`（最初に1回）→ `schema_add_1.sql`（追加分）

## 設定を変えるとき
`assets/config.js` を書き換える（独自ドメイン、AdSense、連絡先メール）。
ランクの条件やログボのポイント数は、Supabase の Table Editor で
`rank_tiers` / `login_bonus_rules` / `veteran_rules` / `app_settings` を書き換える。

## 公開（Cloudflare Pages）
- フレームワーク：なし（None）
- ビルドコマンド：空欄
- ビルド出力ディレクトリ：`/`
