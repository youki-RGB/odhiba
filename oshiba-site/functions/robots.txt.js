import { CONFIG } from '../assets/config.js';
export function onRequestGet({ request }) {
  const origin = (CONFIG.siteUrl || new URL(request.url).origin).replace(/\/$/, '');
  return new Response(`User-agent: *\nDisallow: /admin\nDisallow: /dash\nDisallow: /edit\nDisallow: /mypage\nDisallow: /reset\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
