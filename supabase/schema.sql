-- 할일 체크: Supabase 데이터베이스 구조
-- Supabase 대시보드 → SQL Editor 에 통째로 붙여 넣고 Run 하세요. 여러 번 실행해도 괜찮아요.

-- 1) 회원별 할일 데이터 (앱의 user 객체 중 동기화하는 부분, JSON 한 덩어리)
create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_data_size check (pg_column_size(data) < 3000000)
);

alter table public.user_data enable row level security;

drop policy if exists "own data select" on public.user_data;
drop policy if exists "own data insert" on public.user_data;
drop policy if exists "own data update" on public.user_data;
drop policy if exists "own data delete" on public.user_data;
create policy "own data select" on public.user_data for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own data insert" on public.user_data for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own data update" on public.user_data for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own data delete" on public.user_data for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 2) 기기별 푸시 알림 구독
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription jsonb not null,
  user_agent text,
  updated_at timestamptz not null default now()
);
-- 진짜 푸시 서버 주소만 (가짜 주소로 서버가 엉뚱한 곳에 요청하지 않도록)
alter table public.push_subscriptions drop constraint if exists push_endpoint_valid;
alter table public.push_subscriptions add constraint push_endpoint_valid check (
  endpoint ~ '^https://(fcm\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)/'
  and subscription->>'endpoint' = endpoint
  and length(endpoint) < 1000
);

-- 회원 한 명당 기기 10대까지
create or replace function public.limit_push_subscriptions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.push_subscriptions where user_id = new.user_id and endpoint <> new.endpoint) >= 10 then
    raise exception 'too many devices';
  end if;
  return new;
end $$;
drop trigger if exists push_subscriptions_limit on public.push_subscriptions;
create trigger push_subscriptions_limit before insert on public.push_subscriptions
  for each row execute function public.limit_push_subscriptions();

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "own subs select" on public.push_subscriptions;
drop policy if exists "own subs insert" on public.push_subscriptions;
drop policy if exists "own subs update" on public.push_subscriptions;
drop policy if exists "own subs delete" on public.push_subscriptions;
create policy "own subs select" on public.push_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own subs insert" on public.push_subscriptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own subs update" on public.push_subscriptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own subs delete" on public.push_subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- 3) 보낸 알림 기록 (같은 알림을 두 번 보내지 않도록). 서버(service role)만 사용
create table if not exists public.alarm_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.alarm_log enable row level security;
-- 정책 없음 = 앱(로그인 사용자)은 읽기/쓰기 불가, 서버 키로만 접근

-- 4) 권한: 로그인한 회원만 자기 표에 접근 (RLS 정책이 행 단위로 한 번 더 막음)
revoke all on public.user_data, public.push_subscriptions, public.alarm_log from anon;
grant select, insert, update, delete on public.user_data to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
revoke all on public.alarm_log from authenticated;
grant all on public.user_data, public.push_subscriptions, public.alarm_log to service_role;
revoke execute on function public.limit_push_subscriptions() from public, anon, authenticated;
