-- One tiny function that needs no login. The page calls it to show whether the
-- backend answers, and a daily job calls it so the free plan does not pause the
-- backend after 7 idle days. It reads no table and takes no input.
create function public.service_ping()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'ok', true,
    'seoul_time', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI:SS')
  );
$$;

-- New functions have no execute grant for the Data API roles, so name them.
grant execute on function public.service_ping() to anon, authenticated;
