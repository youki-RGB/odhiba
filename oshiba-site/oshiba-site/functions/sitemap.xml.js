// Google向けのページ一覧（公開中のVTuberのページを自動でのせる）
import { CONFIG } from '../assets/config.js';

export async function onRequestGet({ request }) {
  const origin = (CONFIG.siteUrl || new URL(request.url).origin).replace(/\/$/, '');
  const fixed = ['/', '/today', '/rank', '/for-vtuber', '/founders', '/terms', '/privacy', '/about', '/contact'];
  let rows = [];
  try {
    const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/vtubers?status=eq.approved&select=id,updated_at&limit=5000`, { headers: { apikey: CONFIG.supabaseKey } });
    if (r.ok) rows = await r.json();
  } catch (e) { }
  const urls = fixed.map(p => `<url><loc>${origin}${p}</loc></url>`)
    .concat(rows.map(v => `<url><loc>${origin}/v/${v.id}</loc><lastmod>${String(v.updated_at).slice(0, 10)}</lastmod></url>`));
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });
}
