// OSHIBA のサービスワーカー（ホーム画面に追加できるようにするための最小限のもの）
// ページは毎回ネットから取る。つながらないときだけ、オフライン用の案内を出す。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>OSHIBA</title><body style="font-family:sans-serif;text-align:center;padding:60px 20px;background:#fed335"><h1>オフラインです</h1><p>電波の良いところで、もう一度開いてください。</p></body>',
    { headers: { 'content-type': 'text/html; charset=utf-8' } })));
});
