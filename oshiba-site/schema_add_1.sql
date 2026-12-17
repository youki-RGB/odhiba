-- =====================================================================
-- OSHIBA 追加分①：お問い合わせ・削除依頼の受付
-- schema.sql を実行したあとに、SQL Editorでこれを1回だけ実行してください。
-- =====================================================================
create table inquiries (
  id bigserial primary key,
  kind text not null check (kind in ('削除依頼', '不具合の報告', '掲載について', 'その他')),
  email text not null check (char_length(email) between 3 and 200 and email like '%@%'),
  url text check (char_length(url) <= 300),
  body text not null check (char_length(body) between 1 and 2000),
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table inquiries enable row level security;
create policy "誰でも送信できる" on inquiries for insert with check (user_id is not distinct from auth.uid());
create policy "運営だけ閲覧" on inquiries for select using (is_admin());
grant insert on inquiries to anon, authenticated;
grant select on inquiries to authenticated;
grant usage on sequence inquiries_id_seq to anon, authenticated;
