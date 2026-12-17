-- =====================================================================
-- OSHIBA（オシバ）データベース設計 v3
-- Supabase の「SQL Editor」に全文を貼って、1回だけ「Run」してください。
-- 数値（ランクの条件・ログボ・古参の日数など）は「設定表」に入っていて、
-- Supabase の「Table Editor」から書き換えるだけでサイト全体に反映されます。
-- =====================================================================

-- ---------- 設定表 ----------
create table app_settings (
  id int primary key default 1 check (id = 1),
  day_start_hour int not null default 5 check (day_start_hour between 0 and 23), -- 1日の区切り（日本時間）
  week_start_dow int not null default 1 check (week_start_dow between 1 and 7),  -- 週の区切り（1=月曜）
  oshi_per_day int not null default 1 check (oshi_per_day > 0),                  -- 推し応援ポイント（通常の日）
  discover_per_day int not null default 1 check (discover_per_day > 0),          -- 新規発掘ポイント
  ranking_delay_days int not null default 7 check (ranking_delay_days >= 0),     -- 登録から何日で週間ランキングに入るか
  long_fan_days int not null default 30 check (long_fan_days > 0)                -- ダッシュボードの「長く応援してくれている人」
);
insert into app_settings default values;

create table rank_tiers (
  id serial primary key,
  name text not null unique,
  min_points int not null unique check (min_points > 0),
  color text not null default '#fed335'
);
insert into rank_tiers (name, min_points, color) values
  ('ブロンズ', 7, '#e8b98a'), ('シルバー', 30, '#dfe3e8'), ('ゴールド', 90, '#fed335'),
  ('プラチナ', 180, '#c9f1ee'), ('ダイヤモンド', 365, '#bfe3ff'), ('レジェンド', 730, '#ffb3c7');

create table login_bonus_rules (
  login_day int primary key check (login_day > 0),     -- 累計ログイン日数
  oshi_points int not null check (oshi_points > 0)     -- その日の推し応援ポイント
);
insert into login_bonus_rules values (7,2),(14,2),(21,2),(30,3),(100,5),(365,10);

create table veteran_rules (
  id serial primary key,
  name text not null,
  max_subs int,                                -- 応援開始時の登録者数がこれ未満
  first_n int,                                 -- このサービスで最初のN人
  required_days int not null default 30,       -- 正式に付くまでの累計応援日数
  sort int not null default 0,                 -- 小さいほど優先（1人に表示するのは1つだけ）
  check ((max_subs is null) <> (first_n is null))
);
insert into veteran_rules (name, max_subs, first_n, sort) values
  ('100人未満から', 100, null, 1), ('1,000人未満から', 1000, null, 2),
  ('1万人未満から', 10000, null, 3), ('最初の10人', null, 10, 4);

create table ng_words (word text primary key);
insert into ng_words values ('死ね'),('しね'),('殺す'),('きもい'),('キモい'),('ブス'),('消えろ');

-- 設定を変えた記録（いつ・何を変えたか）
create table config_changes (
  id bigserial primary key,
  table_name text not null,
  old_row jsonb,
  new_row jsonb,
  changed_at timestamptz not null default now()
);
create function log_config_change() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into config_changes (table_name, old_row, new_row)
  values (tg_table_name,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
create trigger log_app_settings after insert or update or delete on app_settings for each row execute function log_config_change();
create trigger log_rank_tiers after insert or update or delete on rank_tiers for each row execute function log_config_change();
create trigger log_login_bonus after insert or update or delete on login_bonus_rules for each row execute function log_config_change();
create trigger log_veteran_rules after insert or update or delete on veteran_rules for each row execute function log_config_change();

-- ---------- 日付の決まり ----------
-- 今日（日本時間・朝5時区切り）
create function today_jp() returns date language sql stable set search_path = public as $$
  select ((now() at time zone 'Asia/Tokyo') - make_interval(hours => s.day_start_hour))::date
  from app_settings s where s.id = 1
$$;
-- その日が属する週の初日
create function week_of(d date) returns date language sql stable set search_path = public as $$
  select d - ((extract(isodow from d)::int - s.week_start_dow + 7) % 7)
  from app_settings s where s.id = 1
$$;
-- サイトの利用者（ログイン中・未ログイン）からの直接の操作かどうか。
-- 運営がSupabaseの管理画面から直す場合と、決まったサーバー処理の中では制限しない。
create function internal() returns boolean language sql stable as $$
  select current_user not in ('anon', 'authenticated')
$$;

-- ---------- ユーザー ----------
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 20),
  role text not null default 'fan' check (role in ('fan', 'vtuber')),
  login_days int not null default 0,
  created_at timestamptz not null default now()
);

create table admins (
  user_id uuid primary key references profiles on delete cascade
);
create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- 登録したらプロフィールを自動で作る（表示名と種類は登録フォームから受け取る）
create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, display_name, role) values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'user'), 20),
    case when new.raw_user_meta_data ->> 'role' = 'vtuber' then 'vtuber' else 'fan' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- 本人が変えられるのは表示名だけ
create function guard_profile() returns trigger language plpgsql set search_path = public as $$
begin
  if not (internal() or is_admin()) then
    new.role := old.role; new.login_days := old.login_days; new.created_at := old.created_at; new.id := old.id;
  end if;
  return new;
end $$;
create trigger profiles_guard before update on profiles for each row execute function guard_profile();

-- ---------- VTuberの掲載 ----------
create table vtubers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references profiles on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  catchy text not null default '' check (char_length(catchy) <= 40),
  intro text not null default '' check (char_length(intro) <= 1000),
  icon_url text,
  header_url text,
  tags text[] not null default '{}' check (cardinality(tags) <= 5),
  youtube_url text,
  youtube_channel_id text,
  x_url text,
  subscribers bigint,                            -- YouTubeから毎日取得（非公開なら空）
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'hidden')),
  reject_reason text,
  verified boolean not null default false,       -- YouTube概要欄のコードで本人確認済みか
  applied_at timestamptz not null default now(),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index vtubers_status on vtubers (status);

-- 本人確認用のコード（本人と運営だけが見られる）
create table vtuber_verifications (
  vtuber_id uuid primary key references vtubers on delete cascade,
  code text not null default ('OSB-' || upper(substr(md5(random()::text), 1, 6))),
  checked_at timestamptz
);

-- 審査状態・本人確認・登録者数は、運営とサーバーの処理だけが変えられる。
-- 見送られた掲載を本人が直すと、自動で「審査中」に戻る。
create function guard_vtuber() returns trigger language plpgsql set search_path = public as $$
begin
  if internal() or is_admin() then
    new.updated_at := now();
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.verified := false; new.subscribers := null;
    new.reject_reason := null; new.approved_at := null; new.applied_at := now(); new.created_at := now();
  else
    new.owner_id := old.owner_id; new.verified := old.verified; new.subscribers := old.subscribers;
    new.approved_at := old.approved_at; new.created_at := old.created_at; new.youtube_channel_id := old.youtube_channel_id;
    if old.status = 'rejected' then
      new.status := 'pending'; new.reject_reason := old.reject_reason; new.applied_at := now();
    else
      new.status := old.status; new.reject_reason := old.reject_reason; new.applied_at := old.applied_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger vtubers_guard before insert or update on vtubers for each row execute function guard_vtuber();

create function create_verification() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into vtuber_verifications (vtuber_id) values (new.id);
  return new;
end $$;
create trigger vtubers_verification after insert on vtubers for each row execute function create_verification();

create table videos (
  id uuid primary key default gen_random_uuid(),
  vtuber_id uuid not null references vtubers on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  url text,
  sort int not null default 0
);
create index videos_vtuber on videos (vtuber_id);

create table schedules (
  id uuid primary key default gen_random_uuid(),
  vtuber_id uuid not null references vtubers on delete cascade,
  starts_at timestamptz not null,
  title text not null check (char_length(title) between 1 and 40)
);
create index schedules_time on schedules (starts_at);

create table favorites (
  user_id uuid references profiles on delete cascade,
  vtuber_id uuid references vtubers on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, vtuber_id)
);

-- 登録者数などの毎日の記録（勢い・推しの成長記録用。公開初日から記録する）
create table vtuber_stats_daily (
  vtuber_id uuid references vtubers on delete cascade,
  day date not null,
  subscribers bigint,
  total_views bigint,
  primary key (vtuber_id, day)
);

-- ---------- ポイント ----------
-- 1人1日1行。この行があることで「1日1回」をデータベースが保証する
create table daily_grants (
  user_id uuid references profiles on delete cascade,
  day date not null,
  login_day int not null,
  oshi_granted int not null,
  discover_granted int not null,
  oshi_used int not null default 0,
  discover_used int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, day),
  check (oshi_used between 0 and oshi_granted),
  check (discover_used between 0 and discover_granted)
);

-- ポイントを送った記録
create table point_logs (
  id bigserial primary key,
  user_id uuid not null references profiles on delete cascade,
  vtuber_id uuid not null references vtubers on delete cascade,
  kind text not null check (kind in ('oshi', 'discover')),
  points int not null check (points > 0),
  day date not null,
  week date not null,
  message text check (char_length(message) <= 30),
  hidden boolean not null default false,       -- VTuberか運営がメッセージを非表示にした
  created_at timestamptz not null default now()
);
create unique index one_discover_per_vtuber on point_logs (user_id, vtuber_id) where kind = 'discover';
create index point_logs_vtuber_week on point_logs (vtuber_id, week, kind);
create index point_logs_user on point_logs (user_id);

-- リスナーとVTuberの組ごとの集計
create table fan_stats (
  user_id uuid references profiles on delete cascade,
  vtuber_id uuid references vtubers on delete cascade,
  total_points int not null default 0,
  support_days int not null default 0,         -- 何ポイント送っても1日は1日
  last_day date,                               -- 応援日数の数え方にだけ使う。誰にも表示しない
  first_supported_at timestamptz not null default now(),
  subs_at_start bigint,                        -- 応援を始めた時の登録者数（古参バッジの判定用）
  join_order int not null,                     -- このサービスで何人目の応援者か
  primary key (user_id, vtuber_id)
);
create index fan_stats_vtuber on fan_stats (vtuber_id);

-- VTuberが付ける公認バッジ
create table endorsements (
  vtuber_id uuid references vtubers on delete cascade,
  user_id uuid references profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (vtuber_id, user_id)
);

-- ---------- サイトから呼ぶ処理（ポイントは必ずここを通す） ----------

-- その日最初に開いたときにポイントを受け取る（何度呼んでも1日1回だけ）
create function claim_daily() returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  d date := today_jp();
  g daily_grants;
  ld int;
  s app_settings;
  is_new boolean := false;
begin
  if uid is null then raise exception 'ログインが必要です'; end if;
  perform 1 from profiles where id = uid for update;   -- 同時に押されても1回だけにする
  select * into g from daily_grants where user_id = uid and day = d;
  if not found then
    select * into s from app_settings where id = 1;
    update profiles set login_days = login_days + 1 where id = uid returning login_days into ld;
    insert into daily_grants (user_id, day, login_day, oshi_granted, discover_granted)
    values (uid, d, ld,
            coalesce((select oshi_points from login_bonus_rules where login_day = ld), s.oshi_per_day),
            s.discover_per_day)
    returning * into g;
    is_new := true;
  end if;
  return json_build_object(
    'day', g.day, 'login_days', g.login_day, 'is_new', is_new,
    'oshi_granted', g.oshi_granted, 'oshi_left', g.oshi_granted - g.oshi_used,
    'discover_left', g.discover_granted - g.discover_used,
    'bonus', exists (select 1 from login_bonus_rules where login_day = g.login_day),
    'next_bonus_day', (select min(login_day) from login_bonus_rules where login_day > g.login_day),
    'next_bonus_points', (select oshi_points from login_bonus_rules where login_day > g.login_day order by login_day limit 1));
end $$;

-- 推し応援ポイントを送る
create function send_oshi(p_vtuber uuid, p_points int, p_message text default null) returns json
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  d date;
  g daily_grants;
  v vtubers;
  f fan_stats;
  msg text := nullif(trim(coalesce(p_message, '')), '');
begin
  if uid is null then raise exception 'ログインが必要です'; end if;
  perform claim_daily();
  d := today_jp();
  select * into v from vtubers where id = p_vtuber for update;
  if not found or v.status <> 'approved' then raise exception 'このVTuberには送れません'; end if;
  if v.owner_id = uid then raise exception '自分には応援できません'; end if;
  select * into g from daily_grants where user_id = uid and day = d for update;
  if p_points is null or p_points < 1 or g.oshi_used + p_points > g.oshi_granted then
    raise exception '今日の推し応援ポイントが足りません';
  end if;
  if msg is not null and (char_length(msg) > 30 or exists (select 1 from ng_words where position(word in msg) > 0)) then
    raise exception 'そのメッセージは送れません';
  end if;
  update daily_grants set oshi_used = oshi_used + p_points where user_id = uid and day = d;
  insert into point_logs (user_id, vtuber_id, kind, points, day, week, message)
  values (uid, p_vtuber, 'oshi', p_points, d, week_of(d), msg);
  insert into fan_stats (user_id, vtuber_id, total_points, support_days, last_day, subs_at_start, join_order)
  values (uid, p_vtuber, p_points, 1, d, v.subscribers, (select count(*) + 1 from fan_stats where vtuber_id = p_vtuber))
  on conflict (user_id, vtuber_id) do update set
    total_points = fan_stats.total_points + excluded.total_points,
    support_days = fan_stats.support_days + case when fan_stats.last_day is distinct from excluded.last_day then 1 else 0 end,
    last_day = excluded.last_day
  returning * into f;
  return json_build_object('total_points', f.total_points, 'support_days', f.support_days,
                           'oshi_left', g.oshi_granted - g.oshi_used - p_points);
end $$;

-- 新規発掘ポイントを使う（1人のVTuberに1回まで、推し応援中の相手は不可）
create function discover_vtuber(p_vtuber uuid) returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  d date;
  g daily_grants;
  v vtubers;
begin
  if uid is null then raise exception 'ログインが必要です'; end if;
  perform claim_daily();
  d := today_jp();
  select * into v from vtubers where id = p_vtuber;
  if not found or v.status <> 'approved' then raise exception 'このVTuberは発掘できません'; end if;
  if v.owner_id = uid then raise exception '自分は発掘できません'; end if;
  if exists (select 1 from fan_stats where user_id = uid and vtuber_id = p_vtuber) then
    raise exception '推し応援中の人は発掘できません';
  end if;
  if exists (select 1 from point_logs where user_id = uid and vtuber_id = p_vtuber and kind = 'discover') then
    raise exception 'この人はもう発掘済みです';
  end if;
  select * into g from daily_grants where user_id = uid and day = d for update;
  if g.discover_used >= g.discover_granted then raise exception '今日の発掘ポイントは使い切りました'; end if;
  update daily_grants set discover_used = discover_used + 1 where user_id = uid and day = d;
  insert into point_logs (user_id, vtuber_id, kind, points, day, week) values (uid, p_vtuber, 'discover', 1, d, week_of(d));
  return json_build_object('discover_left', g.discover_granted - g.discover_used - 1);
end $$;

-- VTuber（か運営）が応援メッセージを非表示にする・戻す
create function set_message_hidden(p_log bigint, p_hidden boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_admin() or exists (
    select 1 from point_logs l join vtubers v on v.id = l.vtuber_id where l.id = p_log and v.owner_id = auth.uid())) then
    raise exception '権限がありません';
  end if;
  update point_logs set hidden = p_hidden where id = p_log;
end $$;

-- VTuberがリスナーに公認バッジを付ける・外す
create function set_endorsement(p_user uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare vid uuid;
begin
  select id into vid from vtubers where owner_id = auth.uid() and status = 'approved';
  if vid is null then raise exception '公開中の掲載がありません'; end if;
  if p_on then
    if not exists (select 1 from fan_stats where vtuber_id = vid and user_id = p_user) then
      raise exception '応援してくれた人にだけ付けられます';
    end if;
    insert into endorsements (vtuber_id, user_id) values (vid, p_user) on conflict do nothing;
  else
    delete from endorsements where vtuber_id = vid and user_id = p_user;
  end if;
end $$;

-- 運営：審査（承認 approved / 拒否 rejected / 非公開 hidden / 審査中に戻す pending）
create function admin_set_status(p_vtuber uuid, p_status text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '運営者だけが使えます'; end if;
  if p_status not in ('pending', 'approved', 'rejected', 'hidden') then raise exception '状態が正しくありません'; end if;
  update vtubers set
    status = p_status,
    reject_reason = case when p_status = 'rejected' then p_reason else null end,
    approved_at = case when p_status = 'approved' then coalesce(approved_at, now()) else approved_at end
  where id = p_vtuber;
end $$;

-- 運営：本人確認済みにする（のちにYouTubeの自動確認でも使う）
create function admin_set_verified(p_vtuber uuid, p_verified boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '運営者だけが使えます'; end if;
  update vtubers set verified = p_verified where id = p_vtuber;
  update vtuber_verifications set checked_at = case when p_verified then now() end where vtuber_id = p_vtuber;
end $$;

-- ---------- 画面に出すための表示用ビュー ----------
-- （最終応援日など、見せない項目はここに含めない）

-- 今週の応援（登録して日が浅いアカウントは入れない）
create view weekly_fan_points as
select l.vtuber_id, l.user_id, p.display_name, sum(l.points)::int as week_points, max(l.created_at) as last_at
from point_logs l
join profiles p on p.id = l.user_id
cross join app_settings s
where l.kind = 'oshi'
  and l.week = week_of(today_jp())
  and p.created_at <= now() - make_interval(days => s.ranking_delay_days)
group by l.vtuber_id, l.user_id, p.display_name;

-- VTuberページの「今週の応援団」
create view supporters_this_week as
select w.vtuber_id, w.display_name, w.week_points,
       row_number() over (partition by w.vtuber_id order by w.week_points desc, w.last_at asc) as week_rank,
       f.total_points, r.name as rank_name, r.color as rank_color,
       exists (select 1 from endorsements e where e.vtuber_id = w.vtuber_id and e.user_id = w.user_id) as endorsed,
       vb.name as veteran_badge,
       (select l.message from point_logs l
         where l.vtuber_id = w.vtuber_id and l.user_id = w.user_id and l.kind = 'oshi'
           and l.message is not null and not l.hidden
         order by l.created_at desc limit 1) as message
from weekly_fan_points w
join fan_stats f on f.user_id = w.user_id and f.vtuber_id = w.vtuber_id
join vtubers v on v.id = w.vtuber_id and v.status = 'approved'
left join lateral (select name, color from rank_tiers where min_points <= f.total_points order by min_points desc limit 1) r on true
left join lateral (
  select vr.name from veteran_rules vr
  where f.support_days >= vr.required_days
    and ((vr.max_subs is not null and f.subs_at_start < vr.max_subs) or (vr.first_n is not null and f.join_order <= vr.first_n))
  order by vr.sort limit 1) vb on true;

-- VTuberごとの今週の合計（応援ランキング・発掘ランキング用）
create view vtuber_week_stats as
select v.id as vtuber_id,
       coalesce((select sum(w.week_points) from weekly_fan_points w where w.vtuber_id = v.id), 0)::int as week_points,
       (select count(*) from point_logs l join profiles p on p.id = l.user_id cross join app_settings s
         where l.vtuber_id = v.id and l.kind = 'discover' and l.week = week_of(today_jp())
           and p.created_at <= now() - make_interval(days => s.ranking_delay_days))::int as week_discovers
from vtubers v
where v.status = 'approved';

-- 歴代の応援王（終わった週の1位。同点なら先にその点に届いた人）
create view weekly_kings as
select vtuber_id, week, display_name, points from (
  select l.vtuber_id, l.week, p.display_name, sum(l.points)::int as points,
         row_number() over (partition by l.vtuber_id, l.week order by sum(l.points) desc, max(l.created_at) asc) as rn
  from point_logs l join profiles p on p.id = l.user_id
  where l.kind = 'oshi' and l.week < week_of(today_jp())
  group by l.vtuber_id, l.week, l.user_id, p.display_name
) t where rn = 1;

-- マイページ：自分の推しごとの応援ランク
create view my_supports as
select f.vtuber_id, v.name as vtuber_name, v.icon_url, f.total_points, f.support_days,
       r.name as rank_name, r.color as rank_color,
       nr.name as next_rank_name, nr.min_points as next_rank_points,
       vb.name as veteran_badge, vb.required_days as veteran_required_days,
       (vb.name is not null and f.support_days >= vb.required_days) as veteran_official,
       exists (select 1 from endorsements e where e.vtuber_id = f.vtuber_id and e.user_id = f.user_id) as endorsed
from fan_stats f
join vtubers v on v.id = f.vtuber_id
left join lateral (select name, color from rank_tiers where min_points <= f.total_points order by min_points desc limit 1) r on true
left join lateral (select name, min_points from rank_tiers where min_points > f.total_points order by min_points limit 1) nr on true
left join lateral (
  select vr.name, vr.required_days from veteran_rules vr
  where (vr.max_subs is not null and f.subs_at_start < vr.max_subs) or (vr.first_n is not null and f.join_order <= vr.first_n)
  order by vr.sort limit 1) vb on true
where f.user_id = auth.uid();

-- ダッシュボード：自分の掲載を応援してくれている人（最終応援日は出さない）
create view my_fans as
select f.user_id, p.display_name, f.total_points, f.support_days,
       r.name as rank_name, r.color as rank_color,
       coalesce(w.week_points, 0) as week_points,
       exists (select 1 from point_logs l where l.user_id = f.user_id and l.vtuber_id = f.vtuber_id and l.kind = 'oshi'
               and l.created_at >= (date_trunc('month', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')) as this_month,
       f.support_days >= s.long_fan_days as long_fan,
       exists (select 1 from endorsements e where e.vtuber_id = f.vtuber_id and e.user_id = f.user_id) as endorsed,
       vb.name as veteran_badge,
       lm.id as last_message_id, lm.message as last_message, lm.hidden as last_message_hidden
from fan_stats f
join vtubers v on v.id = f.vtuber_id and v.owner_id = auth.uid()
join profiles p on p.id = f.user_id
cross join app_settings s
left join weekly_fan_points w on w.vtuber_id = f.vtuber_id and w.user_id = f.user_id
left join lateral (select name, color from rank_tiers where min_points <= f.total_points order by min_points desc limit 1) r on true
left join lateral (
  select vr.name from veteran_rules vr
  where f.support_days >= vr.required_days
    and ((vr.max_subs is not null and f.subs_at_start < vr.max_subs) or (vr.first_n is not null and f.join_order <= vr.first_n))
  order by vr.sort limit 1) vb on true
left join lateral (
  select l.id, l.message, l.hidden from point_logs l
  where l.vtuber_id = f.vtuber_id and l.user_id = f.user_id and l.kind = 'oshi' and l.message is not null
  order by l.created_at desc limit 1) lm on true;

-- ---------- アクセス権（RLS） ----------
alter table app_settings enable row level security;
alter table rank_tiers enable row level security;
alter table login_bonus_rules enable row level security;
alter table veteran_rules enable row level security;
alter table ng_words enable row level security;
alter table config_changes enable row level security;
alter table profiles enable row level security;
alter table admins enable row level security;
alter table vtubers enable row level security;
alter table vtuber_verifications enable row level security;
alter table videos enable row level security;
alter table schedules enable row level security;
alter table favorites enable row level security;
alter table vtuber_stats_daily enable row level security;
alter table daily_grants enable row level security;
alter table point_logs enable row level security;
alter table fan_stats enable row level security;
alter table endorsements enable row level security;

create policy "誰でも閲覧" on app_settings for select using (true);
create policy "誰でも閲覧" on rank_tiers for select using (true);
create policy "誰でも閲覧" on login_bonus_rules for select using (true);
create policy "誰でも閲覧" on veteran_rules for select using (true);
create policy "運営だけ閲覧" on config_changes for select using (is_admin());
create policy "運営だけ閲覧" on admins for select using (is_admin());

create policy "本人か運営が閲覧" on profiles for select using (id = auth.uid() or is_admin());
create policy "本人が更新" on profiles for update using (id = auth.uid());

create policy "公開中は誰でも閲覧" on vtubers for select using (status = 'approved' or owner_id = auth.uid() or is_admin());
create policy "配信者本人が申請" on vtubers for insert with check (
  owner_id = auth.uid() and exists (select 1 from profiles where id = auth.uid() and role = 'vtuber'));
create policy "本人か運営が更新" on vtubers for update using (owner_id = auth.uid() or is_admin());
create policy "本人か運営が削除" on vtubers for delete using (owner_id = auth.uid() or is_admin());

create policy "本人か運営が閲覧" on vtuber_verifications for select using (
  is_admin() or exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));

create policy "掲載が見えるなら閲覧" on videos for select using (exists (select 1 from vtubers v where v.id = vtuber_id));
create policy "本人が追加" on videos for insert with check (exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));
create policy "本人が更新" on videos for update using (exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));
create policy "本人か運営が削除" on videos for delete using (is_admin() or exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));

create policy "掲載が見えるなら閲覧" on schedules for select using (exists (select 1 from vtubers v where v.id = vtuber_id));
create policy "本人が追加" on schedules for insert with check (exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));
create policy "本人が更新" on schedules for update using (exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));
create policy "本人か運営が削除" on schedules for delete using (is_admin() or exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));

create policy "自分の推しだけ" on favorites for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "掲載が見えるなら閲覧" on vtuber_stats_daily for select using (exists (select 1 from vtubers v where v.id = vtuber_id));

create policy "自分の分だけ閲覧" on daily_grants for select using (user_id = auth.uid());
create policy "本人・相手のVTuber・運営が閲覧" on point_logs for select using (
  user_id = auth.uid() or is_admin() or exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));
create policy "自分の分か運営が閲覧" on fan_stats for select using (user_id = auth.uid() or is_admin());
create policy "本人・相手のVTuber・運営が閲覧" on endorsements for select using (
  user_id = auth.uid() or is_admin() or exists (select 1 from vtubers v where v.id = vtuber_id and v.owner_id = auth.uid()));

-- ---------- サイトに許可する操作 ----------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on app_settings, rank_tiers, login_bonus_rules, veteran_rules to anon, authenticated;
grant select on vtubers, videos, schedules, vtuber_stats_daily to anon, authenticated;
grant select on supporters_this_week, vtuber_week_stats, weekly_kings to anon, authenticated;
grant select, update on profiles to authenticated;
grant insert, update, delete on vtubers, videos, schedules to authenticated;
grant select, insert, delete on favorites to authenticated;
grant select on vtuber_verifications, daily_grants, point_logs, fan_stats, endorsements, admins, config_changes to authenticated;
grant select on my_supports, my_fans to authenticated;

grant execute on function today_jp(), week_of(date), internal(), is_admin() to anon, authenticated;
grant execute on function claim_daily(), send_oshi(uuid, int, text), discover_vtuber(uuid),
  set_message_hidden(bigint, boolean), set_endorsement(uuid, boolean),
  admin_set_status(uuid, text, text), admin_set_verified(uuid, boolean) to authenticated;

-- ---------- 画像の置き場所（アイコン・ヘッダー） ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "自分のフォルダにだけアップロード" on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "自分の画像だけ差し替え" on storage.objects for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "自分の画像だけ削除" on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);
