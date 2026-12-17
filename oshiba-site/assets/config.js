// OSHIBA の設定（公開して大丈夫な値だけを置くファイル）
// ※ secret key / service_role key / データベースのパスワードは絶対にここに書かない
export const CONFIG = {
  siteName: 'OSHIBA',
  siteUrl: '',                       // 独自ドメインを取ったら 'https://〇〇.com' を入れる（空ならいまのアドレス）
  supabaseUrl: 'https://zmyzvuuacvtxrfjjkmie.supabase.co',
  supabaseKey: 'sb_publishable_WccjCa-aVp5uNCFsDvw88g_l_Ny0XX7',
  adsenseClient: '',                 // AdSenseに合格したら 'ca-pub-〇〇〇〇' を入れる（空なら広告は出ない）
  adsenseSlot: '',                   // 広告ユニットのID（AdSenseの管理画面で作る）
  contactEmail: ''                   // お問い合わせ用のメールアドレス（空なら表示しない）
};
