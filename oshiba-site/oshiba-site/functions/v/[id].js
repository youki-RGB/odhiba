// VTuberごとのページ（/v/〇〇）を返すときに、タイトルや説明文をそのVTuberのものに差し替える。
// これでGoogle検索やXでシェアしたときに、名前と画像がちゃんと表示される。
import { CONFIG } from '../../assets/config.js';

const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export async function onRequestGet({ params, request, env }) {
  const page = await env.ASSETS.fetch(new URL('/', request.url));
  const id = String(params.id || '');
  const notFound = () => new Response(page.body, { status: 404, headers: page.headers });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notFound();
  let v = null;
  try {
    const r = await fetch(`${CONFIG.supabaseUrl}/rest/v1/vtubers?id=eq.${id}&status=eq.approved&select=name,catchy,intro,header_url`, {
      headers: { apikey: CONFIG.supabaseKey }
    });
    if (r.ok) v = (await r.json())[0] || null;
  } catch (e) { /* 取れなくても普通のページは返す */ }
  if (!v) return notFound();
  const title = `${v.name}｜OSHIBA（オシバ）`;
  const desc = [v.catchy, (v.intro || '').replace(/\s+/g, ' ')].filter(Boolean).join(' ').slice(0, 120) || `${v.name}のページ。OSHIBAで応援しよう。`;
  const image = /^https:\/\//.test(v.header_url || '') ? v.header_url : new URL('/og-image.png', request.url).href;
  const url = new URL(request.url); url.search = '';
  const set = (sel, val) => ({ element(e) { e.setAttribute('content', val); } });
  return new HTMLRewriter()
    .on('title', { element(e) { e.setInnerContent(title); } })
    .on('meta[name="description"]', set('', desc))
    .on('meta[property="og:title"]', set('', title))
    .on('meta[property="og:description"]', set('', desc))
    .on('meta[property="og:image"]', set('', image))
    .on('meta[property="og:type"]', set('', 'profile'))
    .on('head', { element(e) { e.append(`<link rel="canonical" href="${attr(url.href)}"><meta property="og:url" content="${attr(url.href)}">`, { html: true }); } })
    .transform(new Response(page.body, { status: 200, headers: page.headers }));
}
