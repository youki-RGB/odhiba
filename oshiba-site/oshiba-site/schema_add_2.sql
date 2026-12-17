-- =====================================================================
-- OSHIBA 追加分②：創設メンバー制度 ＋ リスナーのアイコン
-- schema.sql と schema_add_1.sql を実行したあとに、SQL Editorでこれを1回だけ実行してください。
-- =====================================================================

-- ---------- 創設メンバー制度 ----------
-- 定員（いまは30名）。設定表で変えられるが、一度配った番号は変わらない
alter table app_settings add column founder_limit int not null default 30 check (founder_limit between 1 and 999);

-- 番号の台帳。番号そのものが主キーなので重複しない。行は消さないので再利用もされない。
-- VTuberが退会しても vtuber_id が空になるだけで、番号は「使用済み」のまま残る。
create table founder_numbers (
  number int primary key check (number > 0),
  vtuber_id uuid unique references vtubers on delete set null,
  vtuber_name text not null,                 -- 付与したときの名前（退会後も台帳に残す）
  granted_at timestamptz not null default now(),
  x_introduced_at timestamptz                -- 公式Xで紹介した日時（運営が手動で記録）
);

-- 番号を付与する（承認されたときに自動で呼ばれる）。
-- 表全体をロックしてから「いまの最大番号＋1」を付けるので、同時に承認しても番号は重ならない。
create function assign_founder_number(p_vtuber uuid) returns int
language plpgsql security definer set search_path = public as $$
declare n int; lim int; nm text;
begin
  lock table founder_numbers in exclusive mode;
  select number into n from founder_numbers where vtuber_id = p_vtuber;
  if found then return n; end if;                          -- すでに持っている人には再発行しない
  select founder_limit into lim from app_settings where id = 1;
  select coalesce(max(number), 0) + 1 into n from founder_numbers;
  if n > lim then return null; end if;                      -- 定員に達したら受付終了
  select name into nm from vtubers where id = p_vtuber;
  insert into founder_numbers (number, vtuber_id, vtuber_name) values (n, p_vtuber, nm);
  return n;
end $$;

-- 初めて「公開中」になったときに番号を付ける
create function on_vtuber_approved() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved' then
    perform assign_founder_number(new.id);
  end if;
  return new;
end $$;
create trigger vtubers_founder after update of status on vtubers
  for each row execute function on_vtuber_approved();

-- すでに承認済みのVTuberにも、承認された順に番号を付ける
do $$
declare r record;
begin
  for r in select id from vtubers where status = 'approved' order by approved_at nulls last, created_at loop
    perform assign_founder_number(r.id);
  end loop;
end $$;

-- 運営：公式Xで紹介したことを記録する・取り消す
create function admin_mark_founder_x(p_number int, p_done boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '運営者だけが使えます'; end if;
  update founder_numbers set x_introduced_at = case when p_done then now() end where number = p_number;
end $$;

-- 表示用：公開中の創設メンバー（プロフィール・特集ページ・一覧に使う）
create view founders_public as
select f.number, f.granted_at, v.id as vtuber_id, v.name, v.catchy, v.icon_url, v.header_url, v.tags
from founder_numbers f
join vtubers v on v.id = f.vtuber_id and v.status = 'approved';

-- 表示用：募集の状況（トップの残り枠）
create view founder_summary as
select s.founder_limit as total,
       (select count(*) from founder_numbers)::int as granted,
       greatest(s.founder_limit - (select count(*) from founder_numbers), 0)::int as remaining
from app_settings s where s.id = 1;

alter table founder_numbers enable row level security;
create policy "運営だけ閲覧" on founder_numbers for select using (is_admin());
-- 番号を付ける処理は、承認のときにデータベースの中からだけ呼べる（サイトから直接は呼べない）
revoke all on founder_numbers from anon, authenticated;
revoke execute on function assign_founder_number(uuid), on_vtuber_approved(), admin_mark_founder_x(int, boolean) from public, anon, authenticated;
grant select on founder_numbers to authenticated;
grant select on founders_public, founder_summary to anon, authenticated;
grant execute on function admin_mark_founder_x(int, boolean) to authenticated;

-- ---------- リスナーのアイコン ----------
-- 画像はOSHIBAの画像置き場（Supabase Storage）のものだけ使える
alter table profiles add column avatar_url text
  check (avatar_url is null or avatar_url like 'https://%.supabase.co/storage/v1/object/public/images/%');
-- VTuberのアイコン・ヘッダーにも同じ制限をかける（外部の画像を勝手に貼れないように）
alter table vtubers add constraint vtubers_icon_url_check
  check (icon_url is null or icon_url like 'https://%.supabase.co/storage/v1/object/public/images/%') not valid;
alter table vtubers add constraint vtubers_header_url_check
  check (header_url is null or header_url like 'https://%.supabase.co/storage/v1/object/public/images/%') not valid;

-- 応援団にアイコンを出す（最後の列に avatar_url を追加）
create or replace view supporters_this_week as
select w.vtuber_id, w.display_name, w.week_points,
       row_number() over (partition by w.vtuber_id order by w.week_points desc, w.last_at asc) as week_rank,
       f.total_points, r.name as rank_name, r.color as rank_color,
       exists (select 1 from endorsements e where e.vtuber_id = w.vtuber_id and e.user_id = w.user_id) as endorsed,
       vb.name as veteran_badge,
       (select l.message from point_logs l
         where l.vtuber_id = w.vtuber_id and l.user_id = w.user_id and l.kind = 'oshi'
           and l.message is not null and not l.hidden
         order by l.created_at desc limit 1) as message,
       pr.avatar_url
from weekly_fan_points w
join fan_stats f on f.user_id = w.user_id and f.vtuber_id = w.vtuber_id
join vtubers v on v.id = w.vtuber_id and v.status = 'approved'
join profiles pr on pr.id = w.user_id
left join lateral (select name, color from rank_tiers where min_points <= f.total_points order by min_points desc limit 1) r on true
left join lateral (
  select vr.name from veteran_rules vr
  where f.support_days >= vr.required_days
    and ((vr.max_subs is not null and f.subs_at_start < vr.max_subs) or (vr.first_n is not null and f.join_order <= vr.first_n))
  order by vr.sort limit 1) vb on true;

-- ダッシュボードにもアイコンを出す（最後の列に avatar_url を追加）
create or replace view my_fans as
select f.user_id, p.display_name, f.total_points, f.support_days,
       r.name as rank_name, r.color as rank_color,
       coalesce(w.week_points, 0) as week_points,
       exists (select 1 from point_logs l where l.user_id = f.user_id and l.vtuber_id = f.vtuber_id and l.kind = 'oshi'
               and l.created_at >= (date_trunc('month', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')) as this_month,
       f.support_days >= s.long_fan_days as long_fan,
       exists (select 1 from endorsements e where e.vtuber_id = f.vtuber_id and e.user_id = f.user_id) as endorsed,
       vb.name as veteran_badge,
       lm.id as last_message_id, lm.message as last_message, lm.hidden as last_message_hidden,
       p.avatar_url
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
