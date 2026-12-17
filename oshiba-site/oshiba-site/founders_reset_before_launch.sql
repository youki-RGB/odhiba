-- =====================================================================
-- 【一般公開の前に1回だけ】テスト中に付いた創設メンバー番号を消して、付け直す
-- ・テスト用のVTuberアカウントを先に消してから（Authentication → Users）実行してください
-- ・公開後は絶対に実行しないでください（番号は再利用しない約束のため）
-- =====================================================================
delete from founder_numbers;
do $$
declare r record;
begin
  for r in select id from vtubers where status = 'approved' order by approved_at nulls last, created_at loop
    perform assign_founder_number(r.id);
  end loop;
end $$;
select number, vtuber_name from founder_numbers order by number;
