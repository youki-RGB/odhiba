// OSHIBA（オシバ）本番版
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/+esm';
import { CONFIG } from './config.js';

const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);
const $ = s => document.querySelector(s);
const app = $('#app');
const TAGS = ['ゲーム実況','FPS','ホラー','歌枠','雑談','ASMR','お絵描き','料理','低音ボイス','高音ボイス','深夜配信','朝配信','個人勢','企業勢','新人','男性','女性','英語OK'];
const STATUS = { pending: '審査中', approved: '公開中', rejected: '見送り', hidden: '非公開' };
const NG_HINT = 'そのメッセージは送れません';

// ---------- 小道具 ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isUrl = u => /^https:\/\/[^\s"'<>]+$/i.test(u || '');
const fmt = n => n == null ? '—' : n >= 10000 ? (n / 10000).toFixed(1).replace(/\.0$/, '') + '万' : Number(n).toLocaleString('ja-JP');
const tFmt = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' });
const dFmt = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const hm = ts => tFmt.format(new Date(ts));
const mdhm = ts => dFmt.format(new Date(ts));
const siteUrl = () => (CONFIG.siteUrl || location.origin).replace(/\/$/, '');
const hash = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const PALETTE = [['#ff8fab', '#5b8def'], ['#ff6b35', '#1e1a12'], ['#ffd166', '#ff4f7b'], ['#14b89c', '#3a86ff'], ['#a7c957', '#f4a259'], ['#00b4d8', '#ff4f7b'], ['#f7b2d9', '#b8c0ff'], ['#3d405b', '#e07a5f']];
const svgUri = s => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const initialIcon = (name, id) => { const [a, b] = PALETTE[hash(id) % PALETTE.length]; return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="120" height="120" fill="url(#g)"/><text x="60" y="78" font-size="52" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="800">${esc([...(name || '？')][0])}</text></svg>`); };
const initialHeader = id => { const [a, b] = PALETTE[hash(id) % PALETTE.length]; return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="300" fill="url(#h)"/></svg>`); };
const iconOf = v => isUrl(v.icon_url) ? v.icon_url : initialIcon(v.name, v.id);
const headerOf = v => isUrl(v.header_url) ? v.header_url : initialHeader(v.id);
const ytId = u => { const m = String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/))([\w-]{11})/); return m ? m[1] : null; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 今日（日本時間・朝5時区切り）の文字列。日替わりの3人に使う
const todayKey = () => new Date(Date.now() + 9 * 3600e3 - 5 * 3600e3).toISOString().slice(0, 10);
const seeded = (arr, seed) => { let h = hash(seed); const a = [...arr], out = []; while (a.length) { h = (h * 1103515245 + 12345) >>> 0; out.push(a.splice(h % a.length, 1)[0]); } return out; };
const errMsg = e => {
  const m = e?.message || String(e || '');
  if (/Invalid login credentials/i.test(m)) return 'メールアドレスかパスワードが違います';
  if (/Email not confirmed/i.test(m)) return '確認メールのリンクを押してから、ログインしてください';
  if (/User already registered/i.test(m)) return 'このメールアドレスはもう登録されています';
  if (/Password should be/i.test(m)) return 'パスワードは8文字以上にしてください';
  if (/rate limit/i.test(m)) return '短い時間に何度も送られました。少し待ってからお試しください';
  if (/Failed to fetch|NetworkError/i.test(m)) return '通信できませんでした。電波の良いところで、もう一度お試しください';
  return m || 'うまくいきませんでした';
};

function toast(t) { const e = $('#toast'); e.textContent = t; e.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => e.style.display = 'none', 3000); }
function modal(html) { $('#md').innerHTML = html; $('#ov').classList.add('open'); const f = $('#md').querySelector('input:not([type=radio]),textarea,button'); f && f.focus(); }
function closeModal() { $('#ov').classList.remove('open'); }
$('#ov').addEventListener('click', e => { if (e.target.id === 'ov' || e.target.closest('[data-close]')) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeDrawer(); } });
const loading = () => { app.innerHTML = '<div class="loading">読み込み中…</div>'; };
const empty = (t, extra = '') => `<div class="empty">${t}${extra}</div>`;
const page = (h, body) => `<div class="wrap"><section class="sect">${h ? `<h2>${h}</h2>` : ''}${body}</section></div>`;

// ---------- ログイン状態 ----------
const S = { session: null, me: null, myV: null, admin: false, daily: null };
async function loadMe() {
  const { data: { session } } = await sb.auth.getSession();
  S.session = session;
  if (!session) return;
  const uid = session.user.id;
  const [p, a] = await Promise.all([
    sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
    sb.from('admins').select('user_id').eq('user_id', uid).maybeSingle()
  ]);
  S.me = p.data; S.admin = !!a.data;
  if (S.me?.role === 'vtuber') S.myV = (await sb.from('vtubers').select('*').eq('owner_id', uid).maybeSingle()).data;
  const d = await sb.rpc('claim_daily');
  if (!d.error) { S.daily = d.data; if (d.data.is_new) setTimeout(() => showStamp(d.data), 400); }
}
const uid = () => S.session?.user?.id;

function showStamp(d) {
  const from = Math.max(1, d.login_days - 3);
  modal(`<h2>ログイン${d.login_days}日目</h2>
  <div class="stamps">${Array.from({ length: 7 }, (_, k) => { const n = from + k; return `<div class="st ${n <= d.login_days ? 'on' : ''}">${n}</div>`; }).join('')}</div>
  <p style="margin:0">${d.bonus ? `<strong>ボーナス！</strong> 今日の推し応援ポイントは <strong>${d.oshi_granted}</strong> です。` : `今日の推し応援ポイント <strong>${d.oshi_granted}</strong>、新規発掘ポイント <strong>${d.discover_left}</strong> を受け取りました。`}</p>
  ${d.next_bonus_day ? `<p class="note" style="margin:0">次のボーナスは累計${d.next_bonus_day}日目（推し応援ポイント${d.next_bonus_points}）。ログインを休んでも日数は減りません。</p>` : ''}
  <button class="pri" data-close type="button">受け取る</button>`);
}

function renderMe() {
  $('#me').innerHTML = S.session
    ? (S.daily ? `<a class="pill" href="/mypage" title="今日の残りポイント">推し ${S.daily.oshi_left} / 発掘 ${S.daily.discover_left}</a>` : '<a class="pill" href="/mypage">マイページ</a>')
    : `<button class="ghost" id="login" type="button">ログイン</button><button class="yel" id="join" type="button">無料登録</button>`;
  document.querySelectorAll('#nav>a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === location.pathname));
}

// ---------- メニュー ----------
function renderDrawer() {
  const p = location.pathname;
  const L = (href, t) => `<a href="${href}" class="${p === href ? 'on' : ''}">${t}</a>`;
  $('#drp').innerHTML = `<div class="dh2"><a href="/" class="logo" style="padding:0;min-height:auto"><img src="/logo.png" alt="OSHIBA" width="122" height="32"></a><button class="hb" type="button" id="drx" aria-label="メニューを閉じる" aria-expanded="true"><span></span><span></span><span></span></button></div>
  ${S.me ? `<div class="who"><img class="uav" src="${userIcon(S.me.avatar_url, S.me.display_name, S.me.id)}" alt=""><strong>${esc(S.me.display_name)}</strong> <span class="tag">${S.me.role === 'vtuber' ? '配信者' : 'リスナー'}</span>${S.daily ? `<div class="note">今日の残り：推し ${S.daily.oshi_left} / 発掘 ${S.daily.discover_left}</div>` : ''}</div>` : ''}
  ${L('/', '探す')}${L('/today', '今日の配信')}${L('/rank', 'ランキング')}${L('/mypage', 'マイページ')}${L('/founders', '創設メンバー')}
  ${S.me?.role === 'vtuber' ? L('/dash', 'ダッシュボード') + L('/edit', '掲載編集') : ''}
  ${S.admin ? L('/admin', '審査画面') : ''}
  <hr>${L('/for-vtuber', '配信者の方へ')}<a href="#" id="drA2hs">ホーム画面に追加</a>
  <hr>${L('/terms', '利用規約')}${L('/privacy', 'プライバシーポリシー')}${L('/contact', 'お問い合わせ・削除依頼')}
  <hr>${S.session ? '<button class="ghost" id="out" type="button">ログアウト</button>' : '<button class="yel" id="join" type="button">無料登録</button><button class="ghost" id="login" type="button" style="margin-top:6px">ログイン</button>'}`;
}
function openDrawer() { renderDrawer(); $('#dr').hidden = false; $('#hb').setAttribute('aria-expanded', 'true'); const f = $('#drp a:not(.logo)'); f && f.focus(); }
function closeDrawer() { if ($('#dr').hidden) return; $('#dr').hidden = true; $('#hb').setAttribute('aria-expanded', 'false'); }
$('#hb').addEventListener('click', () => $('#dr').hidden ? openDrawer() : closeDrawer());
$('#dr').addEventListener('click', e => { if (e.target.id === 'dr' || e.target.closest('#drx') || e.target.closest('a') || e.target.closest('button')) setTimeout(closeDrawer, 0); });

// ---------- 登録・ログイン ----------
function openAuth(mode = 'join', role = 'fan') {
  const join = mode === 'join';
  modal(`<h2>${join ? '無料で登録' : 'ログイン'}</h2>
  <form id="auth" class="f">
  ${join ? `<p style="margin:0;font-weight:700">どちらで登録しますか？</p><div class="roles">
    <label><input type="radio" name="role" value="fan" ${role === 'fan' ? 'checked' : ''}><b>リスナーとして登録</b>推しを探す・ポイントで応援する。ほとんどの人はこちら</label>
    <label><input type="radio" name="role" value="vtuber" ${role === 'vtuber' ? 'checked' : ''}><b>VTuber本人として登録</b>自分のページを掲載する<em>VTuber本人の方のみ。掲載には運営の審査があります</em></label>
  </div><label>表示名<input type="text" name="name" required maxlength="20" autocomplete="nickname"><small>ほかの人にも見える名前です（20文字まで）</small></label>` : ''}
  <label>メールアドレス<input type="email" name="email" required autocomplete="email"></label>
  <label>パスワード<input type="password" name="pw" required minlength="8" autocomplete="${join ? 'new-password' : 'current-password'}"><small>${join ? '8文字以上' : ''}</small></label>
  ${join ? '<p class="note" style="margin:0">登録すると<a href="/terms" target="_blank">利用規約</a>と<a href="/privacy" target="_blank">プライバシーポリシー</a>に同意したことになります。</p>' : ''}
  <p class="err" id="aerr" role="alert"></p>
  <button class="pri" type="submit">${join ? '登録する' : 'ログイン'}</button>
  ${join ? '<button class="linkbtn" type="button" data-auth="login">アカウントをお持ちの方はログイン</button>' : '<button class="linkbtn" type="button" data-auth="join">はじめての方は無料登録</button><button class="linkbtn" type="button" id="forgot">パスワードを忘れた</button>'}
  </form>`);
  $('#auth').addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(e.target), btn = e.target.querySelector('[type=submit]');
    btn.disabled = true; $('#aerr').textContent = '';
    try {
      if (join) {
        const { data, error } = await sb.auth.signUp({
          email: d.get('email'), password: d.get('pw'),
          options: { data: { display_name: d.get('name').trim(), role: d.get('role') }, emailRedirectTo: siteUrl() + (d.get('role') === 'vtuber' ? '/edit' : '/') }
        });
        if (error) throw error;
        if (data.session) { location.href = d.get('role') === 'vtuber' ? '/edit' : '/'; return; }
        modal(`<h2>確認メールを送りました</h2><p style="margin:0">${esc(d.get('email'))} に届いたメールのリンクを押すと、登録が完了します。</p><p class="note" style="margin:0">届かないときは、迷惑メールのフォルダも確認してください。</p><button class="pri" data-close type="button">わかった</button>`);
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: d.get('email'), password: d.get('pw') });
        if (error) throw error;
        location.reload();
      }
    } catch (err) { $('#aerr').textContent = errMsg(err); btn.disabled = false; }
  });
  const fg = $('#forgot');
  fg && fg.addEventListener('click', async () => {
    const email = $('#auth [name=email]').value.trim();
    if (!email) { $('#aerr').textContent = 'メールアドレスを入れてから押してください'; return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: siteUrl() + '/reset' });
    $('#aerr').textContent = error ? errMsg(error) : 'パスワード再設定のメールを送りました';
  });
}
function needLogin(msg) { if (S.session) return false; openAuth('join'); toast(msg); return true; }

// ---------- 共通の部品 ----------
function adSlot() {
  if (!CONFIG.adsenseClient || !CONFIG.adsenseSlot) return '';
  return `<div class="ad"><span class="adl">広告</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(CONFIG.adsenseClient)}" data-ad-slot="${esc(CONFIG.adsenseSlot)}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`;
}
function fillAds() {
  if (!CONFIG.adsenseClient) return;
  document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])').forEach(() => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { } });
}
if (CONFIG.adsenseClient) { const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous'; s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(CONFIG.adsenseClient); document.head.appendChild(s); }

const card = (v, wp, fno) => `<a class="card" href="/v/${v.id}">
  <div class="hd" style="background-image:url('${headerOf(v)}')"></div>
  <div class="bd"><img class="av" src="${iconOf(v)}" alt="" loading="lazy">
  <h3>${esc(v.name)}</h3>${fno ? fBadgeSm(fno) : ''}<div class="c">${esc(v.catchy)}</div>
  <div class="tg">${(v.tags || []).slice(0, 4).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
  <div class="ft"><span>登録者 ${fmt(v.subscribers)}</span><span>今週 ${wp || 0}pt</span></div></div></a>`;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 16.8l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" fill="#1e1a12"/></svg>';
const no3 = n => String(n).padStart(3, '0');
const fBadge = (n, size = '') => n ? `<a class="fb ${size}" href="/founders" title="OSHIBA創設メンバー No.${no3(n)}"><span class="ic">${STAR}</span>創設メンバー <b>No.${no3(n)}</b></a>` : '';
const fBadgeSm = n => n ? `<span class="fb sm" title="OSHIBA創設メンバー No.${no3(n)}"><span class="ic">${STAR}</span><b>No.${no3(n)}</b></span>` : '';
async function founders() {
  const [f, s] = await Promise.all([sb.from('founders_public').select('*').order('number'), sb.from('founder_summary').select('*').maybeSingle()]);
  const list = f.data || [];
  return { list, map: new Map(list.map(x => [x.vtuber_id, x.number])), sum: s.data || { total: 30, granted: 0, remaining: 30 } };
}
const userIcon = (url, name, id) => isUrl(url) ? url : initialIcon(name, id || name);
const rankChip = (name, color) => name ? `<span class="rk" style="background:${esc(color)}">${esc(name)}</span>` : '';
const CROWN = '<svg class="cr" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18h18l-1.5-10-4.5 4-3-7-3 7-4.5-4z" fill="#fed335" stroke="#1e1a12" stroke-width="1.6" stroke-linejoin="round"/></svg>';
const scrollBtns = id => `<span class="sbtn s-${id}"><button type="button" class="ghost" data-scroll="${id}" data-dir="-1" aria-label="前へ">←</button><button type="button" class="ghost" data-scroll="${id}" data-dir="1" aria-label="次へ">→</button></span>`;
function rows(list, val, label) {
  const top = list.filter(v => val(v) > 0).sort((a, b) => val(b) - val(a));
  if (!top.length) return empty('今週はまだ動きがありません');
  const mx = val(top[0]) || 1;
  return `<div class="rows">${top.slice(0, 10).map((v, i) => `<a class="row" href="/v/${v.id}"><span class="n">${i + 1}</span><img src="${iconOf(v)}" alt="" loading="lazy"><strong>${esc(v.name)}</strong><span class="bar"><i style="width:${Math.max(6, val(v) / mx * 100)}%"></i></span><span class="v">${label(v)}</span></a>`).join('')}</div>`;
}
const vidCard = (x, v, cls = 'vc') => {
  const id = ytId(x.url);
  const th = id ? `<img class="thi" src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy">` : `<div class="th" style="background-image:url('${headerOf(v)}')">▶</div>`;
  const inner = `${th}<p><strong>${esc(x.title)}</strong>${cls === 'vc' ? `<small>${esc(v.name)}</small>` : ''}</p>`;
  return isUrl(x.url) ? `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener">${inner}</a>` : `<a class="${cls}" href="/v/${v.id}">${inner}</a>`;
};
const evRow = (e, v, favs) => {
  const st = new Date(e.starts_at).getTime(), live = Date.now() >= st && Date.now() < st + 90 * 60e3, fav = favs && favs.has(v.id);
  return `<a class="ev ${live ? 'live' : ''} ${fav ? 'fav' : ''}" href="/v/${v.id}"><time>${hm(e.starts_at)}</time><img src="${iconOf(v)}" alt="" loading="lazy"><span>${live ? '<span class="lv">LIVE</span>' : ''}${fav ? '♥ ' : ''}<strong>${esc(e.title)}</strong><small>${esc(v.name)}</small></span></a>`;
};

// データの読み込み
const LIST_COLS = 'id,name,catchy,intro,icon_url,header_url,tags,subscribers,approved_at';
async function approvedList() {
  const { data } = await sb.from('vtubers').select(LIST_COLS).eq('status', 'approved').order('approved_at', { ascending: false }).limit(1000);
  return data || [];
}
async function weekStats() {
  const { data } = await sb.from('vtuber_week_stats').select('*');
  return new Map((data || []).map(r => [r.vtuber_id, r]));
}
async function myRelations() {
  if (!S.session) return { favs: new Set(), supporting: new Set(), discovered: new Set() };
  const [f, s, d] = await Promise.all([
    sb.from('favorites').select('vtuber_id'),
    sb.from('my_supports').select('vtuber_id'),
    sb.from('point_logs').select('vtuber_id').eq('kind', 'discover').eq('user_id', uid())
  ]);
  return { favs: new Set((f.data || []).map(r => r.vtuber_id)), supporting: new Set((s.data || []).map(r => r.vtuber_id)), discovered: new Set((d.data || []).map(r => r.vtuber_id)) };
}
const canDisc = (v, rel) => !S.session || (!rel.discovered.has(v.id) && !rel.supporting.has(v.id) && S.myV?.id !== v.id);

// ---------- トップ ----------
const st = { q: '', tags: new Set(), sort: 'cheer' };
async function home() {
  const now = Date.now();
  const [list, stats, rel, sch, vids, fd] = await Promise.all([
    approvedList(), weekStats(), myRelations(),
    sb.from('schedules').select('id,vtuber_id,starts_at,title').gte('starts_at', new Date(now - 90 * 60e3).toISOString()).lte('starts_at', new Date(now + 24 * 3600e3).toISOString()).order('starts_at').limit(300),
    sb.from('videos').select('id,vtuber_id,title,url').limit(300),
    founders()
  ]);
  const byId = new Map(list.map(v => [v.id, v]));
  const wp = v => stats.get(v.id)?.week_points || 0, wd = v => stats.get(v.id)?.week_discovers || 0;
  const picks = seeded(list, todayKey()).slice(0, 3);
  const schs = (sch.data || []).filter(e => byId.has(e.vtuber_id));
  const onAir = shuffle(schs.filter(e => { const s = new Date(e.starts_at).getTime(); return now >= s && now < s + 90 * 60e3; }));
  const soon = schs.filter(e => new Date(e.starts_at).getTime() > now).slice(0, 8);
  const vv = shuffle((vids.data || []).filter(x => byId.has(x.vtuber_id))).slice(0, 10);
  app.innerHTML = `<section class="hero2"><div class="wrap">
    <h1 class="vh">OSHIBA（オシバ）推せるときに、推そう。</h1>
    <img class="banner" src="/banner.png" alt="" width="1176" height="421">
    <p>毎日届く応援ポイントで推しを応援。まだ知らない新人も、ここで見つかる。</p>
  </div></section>
  <div class="wrap">
  ${founderBand(fd)}
  ${list.length ? `
  <section class="sect"><h2>今日の3人${scrollBtns('t3')}</h2><p class="sub">毎日3人、VTuberを紹介します。気になったら発掘しよう。</p>
    <div class="today3" id="t3">${picks.map(v => `<article class="sq"><a class="h" href="/v/${v.id}" style="background-image:url('${headerOf(v)}')" aria-label="${esc(v.name)}のページ"></a>
      <div class="b"><img src="${iconOf(v)}" alt=""><h3><a href="/v/${v.id}">${esc(v.name)}</a></h3>${fBadgeSm(fd.map.get(v.id))}<p class="c">${esc(v.catchy)}</p><p class="in">${esc((v.intro || '').replace(/\n/g, ' '))}</p>
      <div class="tg">${(v.tags || []).slice(0, 3).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
      <div class="acts">${canDisc(v, rel) ? `<button class="yel" data-disc="${v.id}" type="button">発掘する</button>` : '<span class="note">発掘済み・応援中</span>'}<a class="pill" href="/v/${v.id}">ページを見る</a></div></div></article>`).join('')}</div></section>
  <section class="sect"><h2>いま配信してる人${onAir.length > 2 ? scrollBtns('la') : ''}</h2><p class="sub">配信予定の時刻から、配信中の人を表示しています。</p>
    ${onAir.length ? `<div class="strip" id="la">${onAir.map(e => { const v = byId.get(e.vtuber_id); return `<a class="lvc" href="/v/${v.id}"><img src="${iconOf(v)}" alt=""><span><span class="lv">LIVE</span><strong>${esc(e.title)}</strong><small>${esc(v.name)}</small></span></a>`; }).join('')}</div>`
      : soon.length ? `<p class="note" style="margin:0 0 8px">いま配信中の人はいません。このあとの配信：</p><div class="feed">${soon.slice(0, 3).map(e => evRow(e, byId.get(e.vtuber_id), rel.favs)).join('')}</div>` : empty('いま配信中の人はいません')}</section>
  ${vv.length ? `<section class="sect"><h2>動画${scrollBtns('vd')}</h2><p class="sub">掲載されている動画をランダムに表示しています。</p>
    <div class="strip" id="vd">${vv.map(x => vidCard(x, byId.get(x.vtuber_id))).join('')}</div></section>` : ''}
  ${adSlot()}
  <section class="sect two"><div><h2>今週の応援ランキング<a href="/rank">もっと見る</a></h2><p class="sub">リスナーが送った推し応援ポイントの合計。毎週月曜にリセット。</p>${rows(list, wp, v => wp(v) + 'pt')}</div>
    <div><h2>今週の発掘ランキング</h2><p class="sub">今週たくさん発掘された、これから来るVTuber。</p>${rows(list, wd, v => wd(v) + '人')}</div></section>
  <section class="sect"><h2>VTuberを探す</h2>
  <form class="srch" id="sf" style="margin-bottom:16px"><input type="text" id="q" placeholder="名前・ジャンル・キーワードで探す" value="${esc(st.q)}" aria-label="検索"><button class="pri" type="submit">探す</button></form>
  <div class="layout"><aside class="side"><h3>タグで絞り込む</h3><div class="chips">${TAGS.map(t => `<button class="chip ${st.tags.has(t) ? 'on' : ''}" data-t="${t}" type="button">${t}</button>`).join('')}</div></aside>
  <div><div class="tools"><select id="sort" aria-label="並び順"><option value="cheer">今週の応援が多い順</option><option value="disc">今週の発掘が多い順</option><option value="new">新しく掲載された順</option><option value="subs">登録者が多い順</option></select>
  <select id="tg2" class="mobsel" aria-label="タグで絞り込み"><option value="">タグで絞り込む</option>${TAGS.map(t => `<option>${t}</option>`).join('')}</select>
  <span class="note" id="cnt"></span></div>
  <div class="grid" id="grid"></div></div></div></section>`
  : `<section class="sect">${empty('まだ掲載されているVTuberはいません。', '<br><br><a class="pill" href="/for-vtuber">VTuber本人の方は、こちらから掲載できます</a>')}</section>`}
  <section class="sect"><div class="band">
  <div><h2 style="margin:0 0 6px">VTuber本人の方へ</h2><p style="margin:0">無料で掲載できます。コメントしないリスナーの応援も、ダッシュボードで見えるようになります。</p></div>
  <a class="pill" href="/for-vtuber">掲載について見る</a></div></section></div>`;
  if (!list.length) return;
  const grid = () => {
    const q = st.q.toLowerCase();
    let l = list.filter(v => (!q || (v.name + v.catchy + v.intro + (v.tags || []).join()).toLowerCase().includes(q)) && [...st.tags].every(t => (v.tags || []).includes(t)));
    l.sort({ cheer: (a, b) => wp(b) - wp(a), disc: (a, b) => wd(b) - wd(a), subs: (a, b) => (b.subscribers || 0) - (a.subscribers || 0), new: () => 0 }[st.sort]);
    $('#cnt').textContent = `${l.length}人${st.tags.size ? '（' + [...st.tags].join('・') + '）' : ''}`;
    $('#grid').innerHTML = l.length ? l.map((v, i) => card(v, wp(v), fd.map.get(v.id)) + ((i + 1) % 8 === 0 && i + 1 < l.length && CONFIG.adsenseClient ? `<div style="grid-column:1/-1">${adSlot()}</div>` : '')).join('') : empty('条件に合うVTuberが見つかりませんでした。タグを減らしてみてください。');
    fillAds();
  };
  $('#sort').value = st.sort;
  $('#sf').addEventListener('submit', e => { e.preventDefault(); st.q = $('#q').value.trim(); grid(); $('#grid').scrollIntoView({ behavior: 'smooth' }); });
  $('#q').addEventListener('input', e => { st.q = e.target.value.trim(); grid(); });
  $('#sort').addEventListener('change', e => { st.sort = e.target.value; grid(); });
  $('#tg2').addEventListener('change', e => { if (e.target.value) { st.tags.add(e.target.value); e.target.value = ''; grid(); } });
  app.addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; const g = c.dataset.t; st.tags.has(g) ? st.tags.delete(g) : st.tags.add(g); document.querySelectorAll(`.chip[data-t="${g}"]`).forEach(x => x.classList.toggle('on', st.tags.has(g))); grid(); });
  grid();
}

function founderBand(fd) {
  const s = fd.sum;
  if (s.remaining > 0) return `<a class="fband" href="/founders"><div class="left"><span class="fb"><span class="ic">${STAR}</span>創設メンバー募集中</span><h2>先着${s.total}名だけの「創設メンバー」</h2><p>No.001〜No.${no3(s.total)}の番号入り限定バッジ。承認された順に番号が付きます。</p><div class="meter" aria-label="埋まった枠"><i style="width:${Math.round(s.granted / s.total * 100)}%"></i></div></div><div class="num"><small>残り</small><b>${s.remaining}</b><small>/ ${s.total}枠</small></div></a>`;
  return fd.list.length ? `<a class="fband" href="/founders"><div class="left"><span class="fb"><span class="ic">${STAR}</span>創設メンバー特集</span><h2>OSHIBAを最初に盛り上げた${fd.list.length}人</h2><p>No.001〜No.${no3(s.total)}の創設メンバーを紹介しています。</p></div><div class="num"><b>→</b></div></a>` : '';
}

// ---------- VTuberページ ----------
async function detail(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notFound();
  const { data: v } = await sb.from('vtubers').select('*').eq('id', id).maybeSingle();
  if (!v) return notFound('このページは公開されていません。');
  const owner = uid() && v.owner_id === uid();
  const now = new Date();
  const [vids, sch, sup, kings, ws, rel, mine, list, fnum] = await Promise.all([
    sb.from('videos').select('*').eq('vtuber_id', id).order('sort'),
    sb.from('schedules').select('*').eq('vtuber_id', id).gte('starts_at', new Date(now - 90 * 60e3).toISOString()).order('starts_at').limit(10),
    sb.from('supporters_this_week').select('*').eq('vtuber_id', id).order('week_rank').limit(10),
    sb.from('weekly_kings').select('*').eq('vtuber_id', id).order('week', { ascending: false }).limit(3),
    sb.from('vtuber_week_stats').select('*').eq('vtuber_id', id).maybeSingle(),
    myRelations(),
    S.session ? sb.from('my_supports').select('*').eq('vtuber_id', id).maybeSingle() : Promise.resolve({ data: null }),
    approvedList(),
    sb.from('founders_public').select('number').eq('vtuber_id', id).maybeSingle()
  ]);
  document.title = `${v.name}｜OSHIBA（オシバ）`;
  const m = mine.data, w = ws.data || { week_points: 0, week_discovers: 0 };
  const sim = list.filter(o => o.id !== v.id).map(o => ({ o, s: (o.tags || []).filter(t => (v.tags || []).includes(t)).length })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
  const mineBox = () => {
    if (!S.session || owner) return '';
    if (!m) return `<div class="mine"><div class="top"><span>まだ応援していません</span><span class="note">推し応援ポイントを送ると、応援ランクが上がっていきます</span></div></div>`;
    const lo = m.rank_name ? m.total_points : 0;
    const pct = m.next_rank_points ? Math.round(m.total_points / m.next_rank_points * 100) : 100;
    return `<div class="mine"><div class="top"><span>あなたの応援 ${rankChip(m.rank_name, m.rank_color)}${m.endorsed ? '<span class="ok">公認</span>' : ''}</span><span>累計 ${m.total_points}pt ・ ${m.support_days}日</span></div>
    ${m.next_rank_name ? `<div class="prog" aria-label="次のランクまで"><i style="width:${pct}%"></i></div><span class="note">次の「${esc(m.next_rank_name)}」まで あと${m.next_rank_points - m.total_points}pt</span>` : '<span class="note">最高ランクです</span>'}
    ${m.veteran_badge ? (m.veteran_official ? `<span class="note">古参バッジ「${esc(m.veteran_badge)}」が付いています</span>` : `<span class="note">古参バッジ「${esc(m.veteran_badge)}」の候補です。あと${m.veteran_required_days - m.support_days}日応援すると正式に付きます</span>`) : ''}</div>`;
  };
  app.innerHTML = `<div class="dh" style="background-image:url('${headerOf(v)}')"></div><div class="wrap">
  ${owner && v.status !== 'approved' ? `<div class="stbn wait" style="margin-top:16px">このページは「${STATUS[v.status]}」のため、まだ他の人には見えていません。</div>` : ''}
  <div class="dtop"><img class="av" src="${iconOf(v)}" alt=""><div><h1>${esc(v.name)}</h1><div class="note">${esc(v.catchy)}</div>${fnum.data ? `<div style="margin-top:8px">${fBadge(fnum.data.number)}</div>` : ''}</div>
  <div class="dacts">${owner ? '<a class="pill" href="/dash">ダッシュボードを見る</a><a class="pill" href="/edit">編集する</a>' : `<button class="yel" data-send="${v.id}" type="button">ポイントを送る</button><button class="${rel.favs.has(v.id) ? 'pri' : 'sec'}" data-fav="${v.id}" type="button">${rel.favs.has(v.id) ? '♥ 推し登録中' : '♡ 推しに追加'}</button>${canDisc(v, rel) ? `<button class="ghost" data-disc="${v.id}" type="button">発掘する</button>` : ''}`}</div></div>
  <div class="stats"><div class="stat"><b>${w.week_points}pt</b><span>今週の応援</span></div><div class="stat"><b>${fmt(v.subscribers)}</b><span>チャンネル登録者</span></div><div class="stat"><b>${w.week_discovers}人</b><span>今週の発掘</span></div><div class="stat"><b>${(sup.data || []).length}人</b><span>今週の応援団</span></div></div>
  ${mineBox()}
  <div class="dcols"><div><h2>自己紹介</h2><p class="intro">${esc(v.intro) || '—'}</p>
  <h2>動画</h2>${(vids.data || []).length ? `<div class="strip vstrip">${vids.data.map(x => vidCard(x, v, 'vid')).join('')}</div>` : empty('まだ動画が登録されていません')}
  <h2>配信予定</h2><div class="feed">${(sch.data || []).length ? sch.data.map(e => `<div class="ev ${Date.now() >= new Date(e.starts_at) && Date.now() < new Date(e.starts_at).getTime() + 90 * 60e3 ? 'live' : ''}"><time style="font-size:15px">${mdhm(e.starts_at)}</time><img src="${iconOf(v)}" alt=""><span><strong>${esc(e.title)}</strong></span></div>`).join('') : empty('予定はまだありません')}</div>
  <h2>タグ</h2><div style="display:flex;flex-wrap:wrap;gap:8px">${(v.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join('') || '—'}</div>
  <h2>リンク</h2><div class="links">${isUrl(v.youtube_url) ? `<a href="${esc(v.youtube_url)}" target="_blank" rel="noopener">YouTube</a>` : ''}${isUrl(v.x_url) ? `<a href="${esc(v.x_url)}" target="_blank" rel="noopener">X</a>` : ''}${!isUrl(v.youtube_url) && !isUrl(v.x_url) ? '<span class="note">リンクはありません</span>' : ''}</div></div>
  <div><h2>今週の応援団</h2><p class="note" style="margin:-4px 0 10px">今週送られたポイントの順。毎週月曜にリセットされ、1位が「今週の応援王」になります。</p>
  ${(sup.data || []).length ? `<div class="fans">${sup.data.map((f, i) => `<div class="fan ${i === 0 ? 'king' : ''}"><span class="fr">${i === 0 ? CROWN : i + 1}</span><div><img class="uav" src="${userIcon(f.avatar_url, f.display_name)}" alt=""><strong>${esc(f.display_name)}</strong>${rankChip(f.rank_name, f.rank_color)}${f.endorsed ? '<span class="ok">公認</span>' : ''}${f.veteran_badge ? `<span class="vet">古参・${esc(f.veteran_badge)}</span>` : ''}${i === 0 ? '<span class="kb">今週の応援王</span>' : ''}<small>${esc(f.message || '')}</small></div><span class="fn">${f.week_points}pt</span></div>`).join('')}</div>` : empty('今週の応援はまだありません。最初の応援団になろう！')}
  ${(kings.data || []).length ? `<h2>歴代の応援王</h2><div class="kings">${kings.data.map(k => `<span class="tag">${esc(k.week.slice(5).replace('-', '/'))}の週：${esc(k.display_name)}</span>`).join('')}</div>` : ''}
  ${sim.length ? `<h2>この人が好きならこちらも</h2><div class="rows">${sim.map(({ o }) => `<a class="row" style="grid-template-columns:48px minmax(0,1fr)" href="/v/${o.id}"><img src="${iconOf(o)}" alt=""><strong>${esc(o.name)}</strong></a>`).join('')}</div>` : ''}
  </div></div>${adSlot()}</div>`;
}

// ポイント・推し・発掘の操作
async function refreshDaily() { const d = await sb.rpc('claim_daily'); if (!d.error) { S.daily = d.data; renderMe(); } }
function sendPoints(id) {
  if (needLogin('応援にはログインが必要です')) return;
  if (S.myV?.id === id) { toast('自分には応援できません'); return; }
  const left = S.daily?.oshi_left || 0;
  if (left < 1) { toast('今日の推し応援ポイントは使い切りました。また明日！'); return; }
  modal(`<h2>ポイントを送る</h2><form id="sf2" class="f">
  <div><b>送るポイント</b> <small class="note">今日の残り ${left}</small><div class="amt" style="margin-top:8px">${Array.from({ length: left }, (_, k) => `<label><input type="radio" name="n" value="${k + 1}" ${k === left - 1 ? 'checked' : ''}>${k + 1}</label>`).join('')}</div></div>
  <label>ひとことメッセージ（任意）<input type="text" name="m" maxlength="30" placeholder="例：今日も配信ありがとう！"><small>30文字まで。応援団に載ります</small></label>
  <p class="err" id="serr" role="alert"></p>
  <button class="yel" type="submit">送る</button><button class="ghost" type="button" data-close>やめる</button></form>`);
  $('#sf2').addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(e.target), btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    const before = (await sb.from('my_supports').select('rank_name').eq('vtuber_id', id).maybeSingle()).data?.rank_name;
    const { error } = await sb.rpc('send_oshi', { p_vtuber: id, p_points: +d.get('n'), p_message: d.get('m') });
    if (error) { $('#serr').textContent = errMsg(error); btn.disabled = false; return; }
    closeModal();
    const after = (await sb.from('my_supports').select('rank_name').eq('vtuber_id', id).maybeSingle()).data?.rank_name;
    await refreshDaily();
    toast(after && after !== before ? `応援ランクが「${after}」に上がりました！` : `${d.get('n')}ポイント送りました`);
    route();
  });
}
async function toggleFav(id, btn) {
  if (needLogin('推し登録にはログインが必要です')) return;
  const on = btn.classList.contains('pri');
  const { error } = on ? await sb.from('favorites').delete().eq('vtuber_id', id).eq('user_id', uid()) : await sb.from('favorites').insert({ user_id: uid(), vtuber_id: id });
  if (error) { toast(errMsg(error)); return; }
  btn.classList.toggle('pri', !on); btn.classList.toggle('sec', on); btn.textContent = on ? '♡ 推しに追加' : '♥ 推し登録中';
  toast(on ? '推しリストから外しました' : '推しリストに追加しました');
}
async function discover(id, btn) {
  if (needLogin('発掘にはログインが必要です')) return;
  btn.disabled = true;
  const { error } = await sb.rpc('discover_vtuber', { p_vtuber: id });
  if (error) { toast(errMsg(error)); btn.disabled = false; return; }
  await refreshDaily();
  btn.replaceWith(Object.assign(document.createElement('span'), { className: 'note', textContent: '発掘しました！' }));
  toast('発掘しました！');
}

// ---------- 今日の配信・ランキング ----------
async function today() {
  const now = Date.now();
  const [list, rel, sch] = await Promise.all([approvedList(), myRelations(),
    sb.from('schedules').select('*').gte('starts_at', new Date(now - 90 * 60e3).toISOString()).lte('starts_at', new Date(now + 24 * 3600e3).toISOString()).order('starts_at').limit(500)]);
  const byId = new Map(list.map(v => [v.id, v]));
  const ev = (sch.data || []).filter(e => byId.has(e.vtuber_id));
  const fav = ev.filter(e => rel.favs.has(e.vtuber_id));
  app.innerHTML = page('今日の配信予定', `<p class="sub">配信者が自分で投稿した、これから24時間の予定です。推しの予定は黄色で目立ちます。</p>
  <div class="two"><div class="feed">${ev.length ? ev.map(e => evRow(e, byId.get(e.vtuber_id), rel.favs)).join('') : empty('予定はまだありません')}</div>
  <div><h2 style="font-size:22px">推しの予定</h2>${!S.session ? empty('ログインして推しを登録すると、推しの予定だけをまとめて見られます。') : fav.length ? `<div class="feed">${fav.map(e => evRow(e, byId.get(e.vtuber_id), rel.favs)).join('')}</div>` : empty('推しの予定はありません。')}</div></div>${adSlot()}`);
}
async function rank() {
  const [list, stats] = await Promise.all([approvedList(), weekStats()]);
  const tab = new URLSearchParams(location.search).get('t') || 'cheer';
  const T = { cheer: ['応援（今週）', v => stats.get(v.id)?.week_points || 0, v => (stats.get(v.id)?.week_points || 0) + 'pt'], disc: ['発掘（今週）', v => stats.get(v.id)?.week_discovers || 0, v => (stats.get(v.id)?.week_discovers || 0) + '人'], subs: ['登録者数', v => v.subscribers || 0, v => fmt(v.subscribers)] };
  const [, f, l] = T[T[tab] ? tab : 'cheer'];
  app.innerHTML = page('ランキング', `<p class="sub">応援と発掘は今週の合計で、毎週月曜にリセットされます。登録して7日以内のアカウントの分は、まだ数えていません。</p>
  <div class="tools">${Object.entries(T).map(([k, [n]]) => `<a class="pill" style="${k === tab ? 'background:var(--ink);color:#fff' : ''}" href="/rank?t=${k}">${n}</a>`).join('')}</div>${rows(list, f, l)}${adSlot()}`);
}

// ---------- マイページ ----------
async function mypage() {
  if (!S.session) { app.innerHTML = page('マイページ', empty('ログインすると、推しごとの応援ランクやログインスタンプを見られます。', '<br><br><button class="yel" id="join" type="button">無料登録</button> <button class="ghost" id="login" type="button">ログイン</button>')); return; }
  const [ms, fv] = await Promise.all([sb.from('my_supports').select('*').order('total_points', { ascending: false }), sb.from('favorites').select('vtuber_id, vtubers(' + LIST_COLS + ')')]);
  const d = S.daily || {};
  const favs = (fv.data || []).map(r => r.vtubers).filter(Boolean);
  app.innerHTML = `<div class="wrap"><section class="sect"><h2>マイページ</h2><p class="sub">ここはあなただけに見えるページです。</p>
  <div class="tiles"><div class="stat"><b>${d.oshi_left ?? '—'}</b><span>今日の推し応援ポイント</span></div><div class="stat"><b>${d.discover_left ?? '—'}</b><span>今日の新規発掘ポイント</span></div><div class="stat"><b>${d.login_days ?? '—'}日</b><span>累計ログイン</span></div><div class="stat"><b>${d.next_bonus_day ? d.next_bonus_day + '日目' : '—'}</b><span>次のボーナス</span></div></div></section>
  <section class="sect"><h2>推しごとの応援ランク</h2>
  ${(ms.data || []).length ? `<div class="rows">${ms.data.map(m => `<a class="row" style="grid-template-columns:48px minmax(0,1fr) minmax(0,1fr) 90px" href="/v/${m.vtuber_id}"><img src="${isUrl(m.icon_url) ? m.icon_url : initialIcon(m.vtuber_name, m.vtuber_id)}" alt=""><span><strong>${esc(m.vtuber_name)}</strong>${rankChip(m.rank_name, m.rank_color)}${m.veteran_official ? `<span class="vet">古参・${esc(m.veteran_badge)}</span>` : ''}</span><span class="prog"><i style="width:${m.next_rank_points ? Math.round(m.total_points / m.next_rank_points * 100) : 100}%"></i></span><span class="v">${m.total_points}pt</span></a>`).join('')}</div>` : empty('まだ誰にもポイントを送っていません。VTuberのページから送れます。')}</section>
  <section class="sect"><h2>推しリスト</h2>${favs.length ? `<div class="grid">${favs.map(v => card(v)).join('')}</div>` : empty('まだ推しがいません。', ' <a href="/">VTuberを探す</a>')}</section>
  <section class="sect"><h2>アカウント</h2>
  <div class="avset" style="margin-bottom:16px"><img id="avp" src="${userIcon(S.me?.avatar_url, S.me?.display_name, S.me?.id)}" alt="あなたのアイコン"><label class="pill" style="cursor:pointer">アイコンを変える<input type="file" id="avf" accept="image/png,image/jpeg,image/webp" hidden></label><span class="note" style="flex-basis:100%">応援団やVTuberのダッシュボードに表示されます。</span></div>
  <form class="f" id="pf"><label>表示名<input type="text" name="name" maxlength="20" required value="${esc(S.me?.display_name)}"></label><button class="sec" type="submit">表示名を変える</button></form>
  <p style="margin-top:16px"><button class="ghost" id="out" type="button">ログアウト</button></p></section></div>`;
  $('#avf').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 15e6) { toast('画像が大きすぎます（15MBまで）'); return; }
    try {
      const blob = await resizeImage(f, 256, 256), path = `${uid()}/avatar-${Date.now()}.jpg`;
      const up = await sb.storage.from('images').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error;
      const url = sb.storage.from('images').getPublicUrl(path).data.publicUrl;
      const { error } = await sb.from('profiles').update({ avatar_url: url }).eq('id', uid()); if (error) throw error;
      S.me.avatar_url = url; $('#avp').src = url; toast('アイコンを変えました');
    } catch (err) { toast(errMsg(err)); }
  });
  $('#pf').addEventListener('submit', async e => {
    e.preventDefault();
    const name = new FormData(e.target).get('name').trim();
    const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', uid());
    toast(error ? errMsg(error) : '表示名を変えました');
  });
}

// ---------- ダッシュボード（配信者） ----------
async function dash() {
  if (!S.session || S.me?.role !== 'vtuber') { app.innerHTML = page('', empty('ダッシュボードは、VTuber本人として登録した人だけが見られます。')); return; }
  const v = S.myV;
  if (!v) { app.innerHTML = page('ダッシュボード', empty('まだ掲載がありません。', '<br><br><a class="pill" href="/edit">掲載プロフィールを書く</a>')); return; }
  const [fans, ver, ws, sup] = await Promise.all([
    sb.from('my_fans').select('*').order('total_points', { ascending: false }),
    sb.from('vtuber_verifications').select('code').eq('vtuber_id', v.id).maybeSingle(),
    sb.from('vtuber_week_stats').select('*').eq('vtuber_id', v.id).maybeSingle(),
    sb.from('supporters_this_week').select('display_name').eq('vtuber_id', v.id).eq('week_rank', 1).maybeSingle()
  ]);
  const fs = fans.data || [];
  app.innerHTML = `<div class="wrap"><section class="sect"><h2>ダッシュボード</h2><p class="sub">あなただけに見えるページです。コメントしないリスナーの応援もここに届きます。</p>
  ${v.status === 'pending' ? `<div class="stbn wait"><div><strong>審査中です</strong><p class="note" style="margin:4px 0 0">運営がVTuber本人の掲載かどうか確認しています。公開されるまで、一覧や検索には表示されません。</p></div></div>`
    : v.status === 'rejected' ? `<div class="stbn ng"><div><strong>掲載が見送られました</strong><p class="note" style="margin:4px 0 0">理由：${esc(v.reject_reason || '—')}。内容を直して保存すると、もう一度審査されます。</p></div><a class="pill" href="/edit">直して再申請</a></div>`
    : v.status === 'hidden' ? `<div class="stbn ng"><strong>運営により非公開になっています。お問い合わせください。</strong></div>` : ''}
  ${v.verified ? '' : `<div class="band" style="margin-bottom:16px"><div><strong>本人確認のお願い</strong><p class="note" style="margin:4px 0 8px">YouTubeチャンネルの概要欄に、次の確認コードを一時的に書いてください。運営が確認したら、消して大丈夫です。</p><span class="code">${esc(ver.data?.code || '')}</span></div></div>`}
  <div class="tiles"><div class="stat"><b>${fs.filter(f => f.this_month).length}人</b><span>今月応援してくれた人</span></div><div class="stat"><b>${fs.filter(f => f.long_fan).length}人</b><span>長く応援してくれている人</span></div><div class="stat"><b>${ws.data?.week_points || 0}pt</b><span>今週の応援</span></div><div class="stat"><b>${esc(sup.data?.display_name || '—')}</b><span>今週の応援王</span></div></div>
  <h2 style="font-size:22px;margin-bottom:8px">応援してくれている人</h2>
  ${fs.length ? `<div class="scroll"><table class="t"><thead><tr><th>リスナー</th><th>ランク</th><th>累計pt</th><th>応援日数</th><th>今週</th><th>公認バッジ</th><th>最新メッセージ</th></tr></thead><tbody>
  ${fs.map(f => `<tr><td><img class="uav" src="${userIcon(f.avatar_url, f.display_name, f.user_id)}" alt=""><strong>${esc(f.display_name)}</strong>${f.veteran_badge ? `<span class="vet">古参・${esc(f.veteran_badge)}</span>` : ''}</td><td>${rankChip(f.rank_name, f.rank_color) || '—'}</td><td class="n">${f.total_points}</td><td class="n">${f.support_days}日</td><td class="n">${f.week_points}</td>
  <td><button class="${f.endorsed ? 'pri' : 'sec'}" data-endorse="${f.user_id}" data-on="${f.endorsed ? 0 : 1}" type="button">${f.endorsed ? '公認中' : '公認する'}</button></td>
  <td>${f.last_message_id ? `<small>${f.last_message_hidden ? '（非表示中）' : esc(f.last_message)}</small><br><button class="ghost" data-hidemsg="${f.last_message_id}" data-on="${f.last_message_hidden ? 0 : 1}" type="button">${f.last_message_hidden ? '表示する' : '非表示'}</button>` : '—'}</td></tr>`).join('')}
  </tbody></table></div>` : empty('まだ応援はありません。XなどでOSHIBAのページを紹介してみましょう。', `<br><br><button class="sec" type="button" data-copy="${siteUrl()}/v/${v.id}">自分のページのURLをコピー</button>`)}
  <p class="note">最終応援日や「最近来ていない人」は、リスナーが休みにくくならないよう表示しません。</p>
  <p><a class="pill" href="/v/${v.id}">自分のページを見る</a> <a class="pill" href="/edit">掲載を編集する</a></p></section></div>`;
}

// ---------- 掲載編集（配信者） ----------
async function resizeImage(file, w, h) {
  const bmp = await createImageBitmap(file);
  const sc = Math.max(w / bmp.width, h / bmp.height), cw = w / sc, ch = h / sc;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, (bmp.width - cw) / 2, (bmp.height - ch) / 2, cw, ch, 0, 0, w, h);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
}
async function upload(file, kind) {
  const blob = kind === 'icon' ? await resizeImage(file, 400, 400) : await resizeImage(file, 1500, 500);
  const path = `${uid()}/${kind}-${Date.now()}.jpg`;
  const { error } = await sb.storage.from('images').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return sb.storage.from('images').getPublicUrl(path).data.publicUrl;
}
async function edit() {
  if (!S.session || S.me?.role !== 'vtuber') { app.innerHTML = page('', empty('掲載には、VTuber本人としての登録が必要です。', '<br><br><a class="pill" href="/for-vtuber">掲載について見る</a>')); return; }
  const v = S.myV || { name: S.me.display_name, catchy: '', intro: '', tags: [], youtube_url: '', x_url: '' };
  const [vids, sch] = S.myV ? await Promise.all([
    sb.from('videos').select('*').eq('vtuber_id', v.id).order('sort'),
    sb.from('schedules').select('*').eq('vtuber_id', v.id).gte('starts_at', new Date(Date.now() - 90 * 60e3).toISOString()).order('starts_at')
  ]) : [{ data: [] }, { data: [] }];
  app.innerHTML = `<div class="wrap"><section class="sect"><h2>掲載プロフィール</h2><p class="sub">ここで書いた内容が、そのままあなたのページになります。${S.myV ? '' : '保存すると、運営の審査に回ります。'}</p>
  <form class="f" id="ef">
  <div class="pv"><div class="a" id="pa" style="background-image:url('${S.myV ? iconOf(v) : ''}')"></div><div class="h" id="ph" style="background-image:url('${S.myV ? headerOf(v) : ''}')"></div></div>
  <label>アイコン画像<input type="file" accept="image/png,image/jpeg,image/webp" id="fi"><small>正方形がおすすめ。自動で400×400に縮小されます</small></label>
  <label>ヘッダー画像<input type="file" accept="image/png,image/jpeg,image/webp" id="fh"><small>横長がおすすめ。自動で1500×500に切り抜かれます</small></label>
  <label>VTuber名<input type="text" name="name" required maxlength="30" value="${esc(v.name)}"></label>
  <label>ひとこと（一覧に出ます）<input type="text" name="catchy" maxlength="40" value="${esc(v.catchy)}"></label>
  <label>自己紹介<textarea name="intro" rows="6" maxlength="1000">${esc(v.intro)}</textarea></label>
  <div><b>タグ</b> <small class="note">5個まで</small><div class="tagpick" id="tp">${TAGS.map(t => `<label><input type="checkbox" name="tags" value="${t}" ${(v.tags || []).includes(t) ? 'checked' : ''}>${t}</label>`).join('')}</div></div>
  <label>YouTubeチャンネルのURL<input type="url" name="yt" placeholder="https://www.youtube.com/@..." value="${esc(v.youtube_url)}"><small>本人確認と登録者数の表示に使います</small></label>
  <label>X（旧Twitter）のURL<input type="url" name="x" placeholder="https://x.com/..." value="${esc(v.x_url)}"></label>
  <label>載せたい動画<textarea name="videos" rows="4" placeholder="タイトル | https://www.youtube.com/watch?v=...">${esc((vids.data || []).map(d => d.url ? d.title + ' | ' + d.url : d.title).join('\n'))}</textarea><small>1行に1本。「タイトル | 動画のURL」の形で貼ってください（10本まで）</small></label>
  <p class="err" id="eerr" role="alert"></p>
  <button class="pri" type="submit">${S.myV ? '保存する' : '掲載を申請する'}</button></form></section>
  ${S.myV ? `<section class="sect"><h2>配信予定</h2><p class="sub">トップの「いま配信してる人」「今日の配信予定」に載ります。開始から90分は「配信中」になります。</p>
  <div class="schl" id="schl">${(sch.data || []).map(e => `<div class="it"><b>${mdhm(e.starts_at)}</b><span>${esc(e.title)}</span><button class="ghost" data-delsch="${e.id}" type="button">削除</button></div>`).join('') || '<p class="note">予定はまだありません</p>'}</div>
  <form class="f" id="schf" style="margin-top:12px"><div class="sch"><label>日時<input type="datetime-local" name="at" required></label><label>内容<input type="text" name="title" maxlength="40" required placeholder="例：初見ホラー"></label><button class="sec" type="submit">追加</button></div></form></section>` : ''}</div>`;
  const files = { fi: null, fh: null };
  ['fi', 'fh'].forEach(k => $('#' + k).addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; if (f.size > 15e6) { toast('画像が大きすぎます（15MBまで）'); e.target.value = ''; return; } files[k] = f; $(k === 'fi' ? '#pa' : '#ph').style.backgroundImage = `url('${URL.createObjectURL(f)}')`; }));
  $('#tp').addEventListener('change', e => { if ($('#tp').querySelectorAll('input:checked').length > 5) { e.target.checked = false; toast('タグは5個までです'); } });
  $('#ef').addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(e.target), btn = e.target.querySelector('[type=submit]'); btn.disabled = true; $('#eerr').textContent = '';
    try {
      const yt = d.get('yt').trim(), x = d.get('x').trim();
      if (yt && !isUrl(yt)) throw new Error('YouTubeのURLは https:// から始まる形で入れてください');
      if (x && !isUrl(x)) throw new Error('XのURLは https:// から始まる形で入れてください');
      const row = { name: d.get('name').trim(), catchy: d.get('catchy').trim(), intro: d.get('intro'), tags: d.getAll('tags'), youtube_url: yt || null, x_url: x || null };
      if (files.fi) row.icon_url = await upload(files.fi, 'icon');
      if (files.fh) row.header_url = await upload(files.fh, 'header');
      let vid = S.myV?.id;
      if (vid) { const { error } = await sb.from('vtubers').update(row).eq('id', vid); if (error) throw error; }
      else { const { data, error } = await sb.from('vtubers').insert({ ...row, owner_id: uid() }).select('id').single(); if (error) throw error; vid = data.id; }
      const lines = d.get('videos').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 10).map((s, i) => { const [t, u] = s.split('|').map(z => z.trim()); return isUrl(t) && !u ? { vtuber_id: vid, title: '動画', url: t, sort: i } : { vtuber_id: vid, title: (t || '動画').slice(0, 100), url: isUrl(u) ? u : null, sort: i }; });
      await sb.from('videos').delete().eq('vtuber_id', vid);
      if (lines.length) { const { error } = await sb.from('videos').insert(lines); if (error) throw error; }
      location.href = S.myV ? '/v/' + vid + '?saved=1' : '/dash?applied=1';
    } catch (err) { $('#eerr').textContent = errMsg(err); btn.disabled = false; }
  });
  const sf = $('#schf');
  sf && sf.addEventListener('submit', async e => {
    e.preventDefault();
    const d = new FormData(e.target);
    const { error } = await sb.from('schedules').insert({ vtuber_id: S.myV.id, starts_at: new Date(d.get('at')).toISOString(), title: d.get('title').trim() });
    if (error) { toast(errMsg(error)); return; }
    toast('予定を追加しました'); route();
  });
}

// ---------- 審査画面（運営） ----------
const adm = { tab: 'pending', sel: null };
async function admin() {
  if (!S.admin) { app.innerHTML = page('', empty('このページは運営者だけが使えます。')); return; }
  const tabs = { pending: '審査待ち', approved: '承認済み', rejected: '拒否', hidden: '非公開', founders: '創設メンバー', inq: 'お問い合わせ' };
  if (adm.tab === 'inq') return adminInq(tabs);
  if (adm.tab === 'founders') return adminFounders(tabs);
  const [vs, codes] = await Promise.all([sb.from('vtubers').select('*').order('applied_at', { ascending: true }), sb.from('vtuber_verifications').select('*')]);
  const all = vs.data || [], codeOf = new Map((codes.data || []).map(c => [c.vtuber_id, c.code]));
  const list = all.filter(v => v.status === adm.tab);
  if (!list.some(v => v.id === adm.sel)) adm.sel = list[0]?.id || null;
  const v = all.find(x => x.id === adm.sel);
  const link = u => isUrl(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>` : '<span class="warn">未入力</span>';
  const acts = !v ? '' : v.status === 'pending' ? `<button class="pri big" data-approve="${v.id}" type="button">承認して公開 <kbd>A</kbd></button><button class="ngb big" data-reject="${v.id}" type="button">拒否する <kbd>R</kbd></button>`
    : v.status === 'approved' ? `<button class="ghost big" data-setst="${v.id}" data-st="hidden" type="button">非公開にする</button>`
    : v.status === 'hidden' ? `<button class="pri big" data-setst="${v.id}" data-st="approved" type="button">再公開する</button>`
    : `<button class="pri big" data-approve="${v.id}" type="button">やっぱり承認する</button>`;
  app.innerHTML = `<div class="wrap"><section class="sect"><h2>審査画面</h2><p class="sub">キーボードの <kbd>A</kbd> で承認、<kbd>R</kbd> で拒否、<kbd>↑</kbd><kbd>↓</kbd> で申請を移動できます。</p>
  <div class="tools">${Object.entries(tabs).map(([k, n]) => `<button class="${adm.tab === k ? 'pri' : 'sec'}" data-admtab="${k}" type="button">${n}${STATUS[k] ? `（${all.filter(x => x.status === k).length}）` : ''}</button>`).join('')}</div>
  <div class="admwrap"><div class="admlist">${list.length ? list.map(x => `<button class="admit ${x.id === adm.sel ? 'on' : ''}" data-admsel="${x.id}" type="button"><img src="${iconOf(x)}" alt=""><span><strong>${esc(x.name)}</strong><small>${mdhm(x.applied_at)}${x.verified ? ' ・本人確認済み' : ' ・本人確認まだ'}</small></span></button>`).join('') : `<div class="empty" style="border:0">${tabs[adm.tab]}はありません</div>`}</div>
  ${v ? `<div class="admdet"><div class="dh" style="height:140px;border-radius:18px 18px 0 0;background-image:url('${headerOf(v)}')"></div>
  <div style="padding:0 20px 20px"><div style="display:flex;gap:14px;align-items:flex-end;margin-top:-40px;flex-wrap:wrap"><img src="${iconOf(v)}" alt="" style="width:88px;height:88px;border-radius:50%;border:3px solid var(--ink);background:#fff"><div style="padding-top:44px"><h3 style="font-size:24px">${esc(v.name)}</h3><span class="tag">${STATUS[v.status]}</span></div></div>
  <div class="admacts">${acts}<button class="ghost big" data-verify="${v.id}" data-on="${v.verified ? 0 : 1}" type="button">${v.verified ? '本人確認を取り消す' : '本人確認済みにする'}</button></div>
  ${v.status === 'rejected' ? `<p class="warn" style="margin:0 0 12px">拒否の理由：${esc(v.reject_reason || '—')}</p>` : ''}
  <div class="admcols"><div><h4>確認すること</h4><dl class="chk">
  <dt>YouTube</dt><dd>${link(v.youtube_url)}</dd>
  <dt>確認コード</dt><dd><span class="code" style="font-size:16px">${esc(codeOf.get(v.id) || '')}</span><br><small class="note">YouTubeの概要欄にこのコードがあれば本人です</small></dd>
  <dt>本人確認</dt><dd>${v.verified ? '<span class="good">済み</span>' : '<span class="warn">まだ</span>'}</dd>
  <dt>X</dt><dd>${link(v.x_url)}</dd>
  <dt>申請日時</dt><dd>${mdhm(v.applied_at)}</dd></dl>
  <h4>ひとこと</h4><p>${esc(v.catchy) || '—'}</p>
  <h4>自己紹介</h4><p style="white-space:pre-wrap">${esc(v.intro) || '—'}</p>
  <h4>タグ</h4><p>${(v.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join(' ') || '—'}</p></div>
  <div><h4>一覧での見え方</h4><div style="pointer-events:none">${card(v)}</div></div></div></div></div>`
    : '<div class="admdet"><div class="empty" style="border:0">左の一覧から申請を選んでください</div></div>'}</div></section></div>`;
}
async function adminFounders(tabs) {
  const [f, s, vs] = await Promise.all([sb.from('founder_numbers').select('*').order('number'), sb.from('founder_summary').select('*').maybeSingle(), sb.from('vtubers').select('id,status')]);
  const st = new Map((vs.data || []).map(v => [v.id, v.status])), sum = s.data || {};
  app.innerHTML = page('審査画面', `<div class="tools">${Object.entries(tabs).map(([k, n]) => `<button class="${adm.tab === k ? 'pri' : 'sec'}" data-admtab="${k}" type="button">${n}</button>`).join('')}</div>
  <p><b>付与済み ${sum.granted ?? '—'} / ${sum.total ?? '—'}</b>　残り ${sum.remaining ?? '—'}枠　${sum.remaining === 0 ? '（受付終了）' : '（募集中）'}</p>
  <p class="note">番号は承認された順に自動で付きます。退会した人の番号は欠番になり、再利用されません。定員は Supabase の app_settings の founder_limit で変えられます（配った番号は変わりません）。</p>
  ${(f.data || []).length ? `<div class="scroll"><table class="t"><thead><tr><th>番号</th><th>VTuber</th><th>いまの状態</th><th>付与日</th><th>公式Xで紹介</th></tr></thead><tbody>
  ${f.data.map(r => `<tr><td><span class="fb sm"><span class="ic">${STAR}</span><b>No.${no3(r.number)}</b></span></td><td>${r.vtuber_id ? `<a href="/v/${r.vtuber_id}">${esc(r.vtuber_name)}</a>` : `${esc(r.vtuber_name)}`}</td><td>${r.vtuber_id ? STATUS[st.get(r.vtuber_id)] || '—' : '退会（欠番）'}</td><td>${mdhm(r.granted_at)}</td><td><button class="${r.x_introduced_at ? 'pri' : 'sec'}" type="button" data-fx="${r.number}" data-on="${r.x_introduced_at ? 0 : 1}">${r.x_introduced_at ? '紹介済み ' + mdhm(r.x_introduced_at) : 'まだ（押すと紹介済み）'}</button></td></tr>`).join('')}
  </tbody></table></div>` : empty('まだ創設メンバーはいません')}`);
}
async function adminInq(tabs) {
  const { data } = await sb.from('inquiries').select('*').order('created_at', { ascending: false }).limit(100);
  app.innerHTML = page('審査画面', `<div class="tools">${Object.entries(tabs).map(([k, n]) => `<button class="${adm.tab === k ? 'pri' : 'sec'}" data-admtab="${k}" type="button">${n}</button>`).join('')}</div>
  ${(data || []).length ? `<div style="display:grid;gap:10px">${data.map(q => `<div class="inq"><strong>${esc(q.kind)}</strong> <small>${mdhm(q.created_at)}・${esc(q.email)}</small>${q.url ? `<br><small>対象：${esc(q.url)}</small>` : ''}<p style="white-space:pre-wrap;margin:6px 0 0">${esc(q.body)}</p></div>`).join('')}</div>` : empty('お問い合わせはまだありません')}`);
}
function openReject(id) {
  modal(`<h2>拒否する</h2><p class="note" style="margin:0">理由は申請者のダッシュボードに「掲載が見送られました」として表示されます。</p><form id="rj" class="f">
  ${['VTuberの掲載ではない', '本人確認ができない', '宣伝・スパム目的', '内容が利用規約に違反している'].map((r, i) => `<label style="display:flex;gap:8px;font-weight:500"><input type="radio" name="r" value="${r}" ${i ? '' : 'checked'}>${r}</label>`).join('')}
  <label>補足（任意）<input type="text" name="d" maxlength="60"></label>
  <button class="ngb" type="submit">拒否する</button><button class="ghost" type="button" data-close>キャンセル</button></form>`);
  $('#rj').addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(e.target);
    const reason = d.get('r') + (d.get('d').trim() ? `（${d.get('d').trim()}）` : '');
    const { error } = await sb.rpc('admin_set_status', { p_vtuber: id, p_status: 'rejected', p_reason: reason });
    closeModal(); toast(error ? errMsg(error) : '拒否しました'); admin();
  });
}
async function setStatus(id, s) { const { error } = await sb.rpc('admin_set_status', { p_vtuber: id, p_status: s }); toast(error ? errMsg(error) : s === 'approved' ? '承認して公開しました' : s === 'hidden' ? '非公開にしました' : '変更しました'); admin(); }

// ---------- 創設メンバー特集 ----------
async function foundersPage() {
  const fd = await founders(), s = fd.sum, byNo = new Map(fd.list.map(x => [x.number, x]));
  document.title = '創設メンバー｜OSHIBA（オシバ）';
  const slots = Array.from({ length: s.total }, (_, i) => {
    const n = i + 1, x = byNo.get(n);
    if (x) return `<a class="fslot" href="/v/${x.vtuber_id}"><span class="no">No.${no3(n)}</span><img src="${iconOf({ id: x.vtuber_id, name: x.name, icon_url: x.icon_url })}" alt=""><strong>${esc(x.name)}</strong><small class="note">${esc(x.catchy || '')}</small></a>`;
    if (n <= s.granted) return `<div class="fslot gone"><span class="no">No.${no3(n)}</span><div class="ph">—</div><small class="note">欠番</small></div>`;
    return `<div class="fslot open"><span class="no">No.${no3(n)}</span><div class="ph">？</div><small>募集中</small></div>`;
  }).join('');
  app.innerHTML = `<section class="fhero"><div class="wrap"><span class="fb lg"><span class="ic">${STAR}</span>OSHIBA FOUNDING MEMBERS</span>
  <h1>創設メンバー</h1><p>OSHIBAのはじまりを一緒につくってくれた、先着${s.total}名のVTuber。番号は承認された順に付いた、その人だけのものです。</p></div></section>
  <div class="wrap">
  <section class="sect"><h2>${s.remaining > 0 ? `いま募集中：残り${s.remaining}枠` : '募集は終了しました'}</h2>
  ${s.remaining > 0 ? `<div class="fband" style="margin:8px 0 20px"><div class="left"><div class="meter"><i style="width:${Math.round(s.granted / s.total * 100)}%"></i></div><p>${s.granted}人が参加中。掲載申請が承認された順に、次の番号が付きます。</p></div><div class="num"><small>残り</small><b>${s.remaining}</b><small>/ ${s.total}枠</small></div></div>` : ''}
  <div class="perks"><div class="perk"><b>永久の限定バッジ</b>プロフィールに「創設メンバー」バッジがずっと表示されます。</div><div class="perk"><b>No.001〜No.${no3(s.total)}</b>承認された順の固有番号。重複も再発行もありません。</div><div class="perk"><b>特集ページに掲載</b>このページで、創設メンバー全員を紹介します。</div><div class="perk"><b>公式Xで紹介</b>運営がOSHIBA公式Xで、活動を紹介します。</div></div>
  <p class="note">創設メンバーでも、ランキングや応援ポイントの優遇はありません。ほかのVTuberと同じ条件で応援されます。</p>
  ${s.remaining > 0 ? `<p>${S.me?.role === 'vtuber' ? (S.myV ? '' : '<a class="pill" href="/edit">掲載を申請する</a>') : '<a class="pill" href="/for-vtuber">VTuber本人の方はこちら</a>'}</p>` : ''}</section>
  <section class="sect"><h2>メンバー</h2><div class="fgrid">${slots}</div></section></div>`;
}

// ---------- 説明ページ ----------
async function forVtuber() {
  const fd = await founders();
  app.innerHTML = page('VTuber本人の方へ', `<p class="sub">無料で自分のページを掲載できます。リスナーの方は、この手順は不要です。</p>
  ${fd.sum.remaining > 0 ? `<div class="perk" style="margin-bottom:20px"><span class="fb"><span class="ic">${STAR}</span>先着${fd.sum.total}名 残り${fd.sum.remaining}枠</span><p style="margin:8px 0 0">いま掲載すると「創設メンバー」になれます。No.001〜No.${no3(fd.sum.total)}の番号入り限定バッジ、創設メンバー特集への掲載、公式Xでの活動紹介が付きます。<a href="/founders">くわしく見る</a></p></div>` : ''}
  <ol class="steps2"><li><strong>「VTuber本人として登録」を選んで登録</strong><br><span class="note">リスナー登録とは別です。間違えないようご注意ください。</span></li>
  <li><strong>プロフィールを書いて掲載を申請</strong><br><span class="note">アイコン、ヘッダー、自己紹介、タグ、YouTubeのURL、動画。</span></li>
  <li><strong>YouTubeで本人確認</strong><br><span class="note">ダッシュボードに出る確認コードを、チャンネルの概要欄に一時的に書いてもらいます。</span></li>
  <li><strong>運営の審査</strong><br><span class="note">VTuber本人の掲載かを運営が確認します。通常1〜2日ほどです。</span></li>
  <li><strong>公開</strong><br><span class="note">一覧や検索に載り、リスナーから応援ポイントが届くようになります。誰が応援してくれているかはダッシュボードで見られます。</span></li></ol>
  <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:20px">${S.session ? (S.me?.role === 'vtuber' ? '<a class="pill" href="/edit">掲載プロフィールを書く</a>' : '<p class="note">いまリスナーとしてログイン中です。配信者として掲載するには、ログアウトしてから、別のメールアドレスでVTuber本人として登録してください。</p>') : '<button class="pri" id="joinV" type="button">VTuber本人として登録する</button><a class="pill" href="/">リスナーとして探す</a>'}</div>`);
}
const DOCS = {
  terms: ['利用規約', `<p>この利用規約は、OSHIBA（以下「本サービス」）の利用条件を定めるものです。登録した時点で、この規約に同意したものとみなします。</p>
  <h3>1. 登録</h3><p>リスナーは誰でも登録できます。VTuberとしての掲載は、VTuber本人に限ります。運営は、掲載内容を確認したうえで公開するかどうかを決めます。</p>
  <h3>2. 禁止していること</h3><ul><li>他人への誹謗中傷、嫌がらせ、差別</li><li>応援ランクやバッジを理由に、他のリスナーを見下したり排除したりすること</li><li>他人やほかのVTuberになりすますこと</li><li>複数のアカウントを使って応援ポイントを増やすこと、自動のプログラムで操作すること</li><li>他人の著作権・肖像権などの権利を侵害すること</li><li>宣伝・勧誘・スパムを目的とした利用</li><li>法令や公序良俗に反すること</li></ul>
  <h3>3. 応援ポイント・ランク・バッジ</h3><p>応援ポイント、応援ランク、各種バッジは、本サービスの中だけで使えるもので、お金との交換、譲渡、売買はできません。内容や条件は、予告なく変更することがあります。</p>
  <h3>4. 認知について</h3><p>応援王の表示や公認バッジは、VTuber本人からの認知や反応を保証するものではありません。</p>
  <h3>5. 掲載の停止・削除</h3><p>この規約に反する投稿や掲載は、運営の判断で非公開・削除することがあります。権利者やご本人からの削除依頼は、お問い合わせページから受け付けます。</p>
  <h3>6. 免責</h3><p>本サービスは、内容の正確さや、サービスが止まらないことを保証しません。本サービスの利用で生じた損害について、運営に故意または重大な過失がある場合を除き、責任を負いません。</p>
  <h3>7. 変更</h3><p>この規約は、必要に応じて変更することがあります。変更後の規約は、このページに掲載した時点から効力を持ちます。</p>`],
  privacy: ['プライバシーポリシー', `<p>OSHIBA（以下「本サービス」）は、利用者の情報を次のとおり取り扱います。</p>
  <h3>1. 取得する情報</h3><ul><li>登録時のメールアドレス、表示名</li><li>掲載プロフィール、応援ポイントの記録、推しリストなど、本サービスの中での利用の記録</li><li>お問い合わせの内容</li><li>アクセスした日時やブラウザの種類などの情報（Cookieなどを含む）</li></ul>
  <h3>2. 使う目的</h3><p>本サービスの提供、ログインの管理、不正利用の防止、お問い合わせへの対応、サービスの改善のために使います。</p>
  <h3>3. 第三者への提供</h3><p>法令に基づく場合を除き、本人の同意なく第三者に提供しません。データの保管には、外部のサービス（Supabase、Cloudflare）を利用しています。</p>
  <h3>4. 広告について</h3><p>本サービスでは、第三者配信の広告サービス「Google AdSense」を利用することがあります。広告配信事業者は、利用者の興味に合わせた広告を表示するためにCookieを使うことがあります。Cookieを無効にする方法や、Googleの広告に関する詳細は、<a href="https://policies.google.com/technologies/ads?hl=ja" target="_blank" rel="noopener">Googleのポリシーと規約</a>をご覧ください。利用者は、<a href="https://adssettings.google.com/" target="_blank" rel="noopener">広告設定</a>でパーソナライズ広告を無効にできます。</p>
  <h3>5. 開示・削除</h3><p>ご自身の情報の確認や削除を希望する場合は、お問い合わせページからご連絡ください。</p>
  <h3>6. 変更</h3><p>このポリシーは、必要に応じて変更することがあります。</p>`],
  about: ['運営者情報', `<dl class="chk" style="max-width:600px"><dt>サービス名</dt><dd>OSHIBA（オシバ）</dd><dt>運営者</dt><dd>OSHIBA運営事務局</dd><dt>お問い合わせ</dt><dd><a href="/contact">お問い合わせフォーム</a>${CONFIG.contactEmail ? `<br>${esc(CONFIG.contactEmail)}` : ''}</dd></dl>`]
};
function docPage(k) { const [t, b] = DOCS[k]; document.title = `${t}｜OSHIBA`; app.innerHTML = `<div class="wrap info"><h1>${t}</h1>${b}</div>`; }
function contact() {
  app.innerHTML = page('お問い合わせ・削除依頼', `<p class="sub">ご本人や権利者からの削除依頼、不具合の報告、その他のお問い合わせはこちらから。返信はメールで行います。</p>
  ${CONFIG.contactEmail ? `<p class="note">メールでも受け付けています：${esc(CONFIG.contactEmail)}</p>` : ''}
  <form class="f" id="cf"><label>種類<select name="kind"><option>削除依頼</option><option>不具合の報告</option><option>掲載について</option><option>その他</option></select></label>
  <label>返信先のメールアドレス<input type="email" name="email" required maxlength="200" value="${esc(S.session?.user?.email || '')}"></label>
  <label>対象のページのURL（削除依頼の場合）<input type="url" name="url" maxlength="300" placeholder="https://..."></label>
  <label>内容<textarea name="body" rows="6" required maxlength="2000"></textarea></label>
  <p class="err" id="cerr" role="alert"></p><button class="pri" type="submit">送信する</button></form>`);
  $('#cf').addEventListener('submit', async e => {
    e.preventDefault(); const d = new FormData(e.target), btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    const { error } = await sb.from('inquiries').insert({ kind: d.get('kind'), email: d.get('email').trim(), url: d.get('url').trim() || null, body: d.get('body').trim() });
    if (error) { $('#cerr').textContent = errMsg(error); btn.disabled = false; return; }
    app.innerHTML = page('送信しました', empty('お問い合わせを受け付けました。内容を確認して、メールで返信します。', '<br><br><a class="pill" href="/">トップへ戻る</a>'));
  });
}
async function resetPw() {
  app.innerHTML = page('新しいパスワード', `<form class="f" id="rf"><label>新しいパスワード<input type="password" name="pw" required minlength="8" autocomplete="new-password"><small>8文字以上</small></label><p class="err" id="rerr" role="alert"></p><button class="pri" type="submit">変更する</button></form>`);
  $('#rf').addEventListener('submit', async e => {
    e.preventDefault();
    const { error } = await sb.auth.updateUser({ password: new FormData(e.target).get('pw') });
    if (error) { $('#rerr').textContent = errMsg(error); return; }
    toast('パスワードを変更しました'); setTimeout(() => location.href = '/mypage', 800);
  });
}
function notFound(msg = 'ページが見つかりませんでした。') { app.innerHTML = page('', empty(msg, '<br><br><a class="pill" href="/">トップへ戻る</a>')); }

// ---------- 画面の切り替え ----------
async function route() {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  renderMe();
  try {
    if (p === '/') await home();
    else if (p.startsWith('/v/')) await detail(p.slice(3));
    else if (p === '/today') await today();
    else if (p === '/rank') await rank();
    else if (p === '/mypage') await mypage();
    else if (p === '/dash') await dash();
    else if (p === '/edit') await edit();
    else if (p === '/admin') await admin();
    else if (p === '/for-vtuber') await forVtuber();
    else if (p === '/founders') await foundersPage();
    else if (p === '/contact') contact();
    else if (p === '/reset') await resetPw();
    else if (DOCS[p.slice(1)]) docPage(p.slice(1));
    else notFound();
  } catch (e) {
    console.error(e);
    app.innerHTML = page('', empty('読み込みに失敗しました。', `<br><small>${esc(errMsg(e))}</small><br><br><button class="pri" type="button" onclick="location.reload()">もう一度読み込む</button>`));
  }
  fillAds();
  const q = new URLSearchParams(location.search);
  if (q.get('saved')) toast('保存しました');
  if (q.get('applied')) toast('申請しました。運営の審査が終わると公開されます');
}

// ---------- ボタンの動き（まとめて受け取る） ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('button,[data-auth]'); if (!t) return;
  const D = t.dataset;
  if (t.id === 'login') openAuth('login');
  else if (t.id === 'join') openAuth('join');
  else if (t.id === 'joinV') openAuth('join', 'vtuber');
  else if (D.auth) openAuth(D.auth);
  else if (t.id === 'out') { await sb.auth.signOut(); location.href = '/'; }
  else if (D.send) sendPoints(D.send);
  else if (D.fav) toggleFav(D.fav, t);
  else if (D.disc) discover(D.disc, t);
  else if (D.scroll) { const el = document.getElementById(D.scroll); el && el.scrollBy({ left: +D.dir * el.clientWidth * .8, behavior: 'smooth' }); }
  else if (D.copy) { try { await navigator.clipboard.writeText(D.copy); toast('コピーしました'); } catch { toast(D.copy); } }
  else if (D.endorse) { const { error } = await sb.rpc('set_endorsement', { p_user: D.endorse, p_on: D.on === '1' }); toast(error ? errMsg(error) : D.on === '1' ? '公認バッジを付けました' : '公認バッジを外しました'); dash(); }
  else if (D.hidemsg) { const { error } = await sb.rpc('set_message_hidden', { p_log: +D.hidemsg, p_hidden: D.on === '1' }); toast(error ? errMsg(error) : D.on === '1' ? 'メッセージを非表示にしました' : 'メッセージを表示に戻しました'); dash(); }
  else if (D.delsch) { const { error } = await sb.from('schedules').delete().eq('id', D.delsch); toast(error ? errMsg(error) : '予定を削除しました'); route(); }
  else if (D.admtab) { adm.tab = D.admtab; adm.sel = null; admin(); }
  else if (D.admsel) { adm.sel = D.admsel; admin(); }
  else if (D.approve) setStatus(D.approve, 'approved');
  else if (D.setst) setStatus(D.setst, D.st);
  else if (D.reject) openReject(D.reject);
  else if (D.fx) { const { error } = await sb.rpc('admin_mark_founder_x', { p_number: +D.fx, p_done: D.on === '1' }); toast(error ? errMsg(error) : '更新しました'); admin(); }
  else if (D.verify) { const { error } = await sb.rpc('admin_set_verified', { p_vtuber: D.verify, p_verified: D.on === '1' }); toast(error ? errMsg(error) : '更新しました'); admin(); }
});
document.addEventListener('keydown', e => {
  if (location.pathname !== '/admin' || !S.admin || $('#ov').classList.contains('open') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || adm.tab === 'inq') return;
  const k = e.key.toLowerCase();
  if (k === 'a' && adm.tab === 'pending' && adm.sel) setStatus(adm.sel, 'approved');
  if (k === 'r' && adm.tab === 'pending' && adm.sel) openReject(adm.sel);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const items = [...document.querySelectorAll('.admit')]; const i = items.findIndex(x => x.dataset.admsel === adm.sel); const n = items[i + (e.key === 'ArrowDown' ? 1 : -1)];
    if (n) { e.preventDefault(); adm.sel = n.dataset.admsel; admin(); }
  }
});

// ---------- ホーム画面に追加の案内（端末とブラウザごとに案内を変える） ----------
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const inApp = /Line\/|Instagram|FBAN|FBAV|FB_IAB|Twitter|TikTok|BytedanceWebview|musical_ly|YJApp/i.test(ua); // LINE・Instagram・Facebook・X・TikTok・Yahoo!アプリの中のブラウザ
const isIOSChrome = isIOS && /CriOS/.test(ua), isIOSOther = isIOS && /FxiOS|EdgiOS|OPiOS/.test(ua);
const isSamsung = /SamsungBrowser/.test(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ICON = {
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="#1e7cf2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="共有"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>',
  more: '<svg viewBox="0 0 24 24" aria-label="その他"><circle cx="5" cy="12" r="2" fill="#1e7cf2"/><circle cx="12" cy="12" r="2" fill="#1e7cf2"/><circle cx="19" cy="12" r="2" fill="#1e7cf2"/></svg>',
  dots: '<svg viewBox="0 0 24 24" aria-label="メニュー"><circle cx="12" cy="5" r="2" fill="#444"/><circle cx="12" cy="12" r="2" fill="#444"/><circle cx="12" cy="19" r="2" fill="#444"/></svg>'
};
let installEv = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; });
window.addEventListener('appinstalled', () => { $('#a2hs').hidden = true; toast('ホーム画面に追加しました！'); });
function guide() {
  if (standalone()) return `<p style="margin:0">もうホーム画面から開いています。ありがとうございます！</p>`;
  if (inApp) return `<p style="margin:0">いま、LINEやXなどのアプリの中でページを開いています。この画面からはホーム画面に追加できません。</p>
    <ol class="steps"><li>画面の右上か右下にある ${ICON.dots} や「…」のメニューを押す</li><li>「<b>${isIOS ? 'Safari' : 'ブラウザ'}で開く</b>」を選ぶ</li><li>開いたページで、もう一度このボタンを押す</li></ol>
    <button class="sec" type="button" data-copy="${siteUrl()}">アドレスをコピーする</button>`;
  if (isIOS && (isIOSChrome || isIOSOther)) return `<ol class="steps"><li>アドレス欄の右の共有ボタン ${ICON.share} を押す</li><li>「<b>ホーム画面に追加</b>」を押す（見つからないときは「その他」の中）</li><li>右上の「<b>追加</b>」を押す</li></ol>
    <p class="note" style="margin:0">うまくいかないときは、Safariで開いてから追加してください。</p>`;
  if (isIOS) return `<ol class="steps"><li>画面右下の ${ICON.more}（その他）を押す<br><small class="note">画面の下か上に共有ボタン ${ICON.share} があるときは、それを押して②へ</small></li><li>「<b>共有</b>」を押す</li><li>下の段の「<b>その他</b>」を押して、「<b>ホーム画面に追加</b>」を押す</li><li>「Webアプリとして開く」はオンのまま、右上の「<b>追加</b>」を押す</li></ol>`;
  if (isAndroid && isSamsung) return `<ol class="steps"><li>画面下の「≡」メニューを押す</li><li>「<b>ページを追加</b>」→「<b>ホーム画面</b>」を押す</li></ol>`;
  if (isAndroid) return `<ol class="steps"><li>右上の ${ICON.dots} メニューを押す</li><li>「<b>アプリをインストール</b>」か「<b>ホーム画面に追加</b>」を押す</li><li>「<b>インストール</b>」（または「追加」）を押す</li></ol>`;
  return `<p style="margin:0">スマホで <b>${esc(siteUrl())}</b> を開くと、ホーム画面に追加できます。</p><p class="note" style="margin:0">パソコンのChromeやEdgeなら、アドレス欄の右のインストールのマークから、アプリとして入れることもできます。</p>`;
}
async function howTo() {
  if (installEv && !inApp) {           // Androidなど、ボタン1つで追加できるとき
    installEv.prompt();
    const r = await installEv.userChoice.catch(() => null);
    installEv = null;
    if (r && r.outcome === 'accepted') { $('#a2hs').hidden = true; return; }
  }
  modal(`<h2>ホーム画面に追加</h2><p style="margin:0">追加すると、アプリみたいにワンタップで開けます。</p>${guide()}<button class="pri" type="button" data-close>わかった</button>`);
}
let hideUntil = 0; try { hideUntil = +localStorage.getItem('a2hsUntil') || 0; } catch (e) { }
if (!standalone() && (isIOS || isAndroid) && Date.now() > hideUntil) setTimeout(() => { $('#a2hs').hidden = false; }, 4000);
$('#a2hsHow').addEventListener('click', howTo);
$('#howLink').addEventListener('click', e => { e.preventDefault(); howTo(); });
document.addEventListener('click', e => { if (e.target.closest('#drA2hs')) { e.preventDefault(); setTimeout(howTo, 10); } });
$('#a2hsX').addEventListener('click', () => { $('#a2hs').hidden = true; try { localStorage.setItem('a2hsUntil', String(Date.now() + 7 * 864e5)); } catch (e) { } }); // ×で7日間は出さない
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => { });

// ---------- 起動 ----------
sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY' && location.pathname !== '/reset') location.href = '/reset'; });
(async () => {
  try { await loadMe(); } catch (e) { console.error(e); }
  route();
})();
