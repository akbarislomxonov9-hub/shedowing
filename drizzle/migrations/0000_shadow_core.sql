
create table public.profiles (
  id uuid primary key,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_path text,
  level text not null default 'B1' check (level in ('Beginner','A1','A2','A3','B1','B2','B3','C1','C2','C3')),
  created_at timestamptz not null default now()
);
grant select on public.profiles to anon, authenticated;
grant update (username, display_name, avatar_path, level) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Update own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create table public.user_settings (
  user_id uuid primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant select, insert, update on public.user_settings to authenticated;
grant all on public.user_settings to service_role;
alter table public.user_settings enable row level security;
create policy "Own settings" on public.user_settings for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.reels (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  language text not null check (language in ('en','uz','ru','ar','ko')),
  level text not null check (level in ('Beginner','A1','A2','A3','B1','B2','B3','C1','C2','C3')),
  bucket smallint not null check (bucket in (1,5,20)),
  duration numeric not null check (duration > 0),
  video_path text not null,
  poster_path text,
  orientation text not null default 'landscape' check (orientation in ('landscape','portrait')),
  lines jsonb not null default '[]'::jsonb,
  full_text text not null default '',
  like_count integer not null default 0,
  comment_count integer not null default 0,
  created_at timestamptz not null default now()
);
create index reels_author_idx on public.reels (author_id);
create index reels_filter_idx on public.reels (language, level, bucket);
create index reels_created_idx on public.reels (created_at desc);
grant select on public.reels to anon, authenticated;
grant insert (id, author_id, language, level, bucket, duration, video_path, poster_path, orientation, lines, full_text) on public.reels to authenticated;
grant update (language, level, bucket, lines, full_text) on public.reels to authenticated;
grant delete on public.reels to authenticated;
grant all on public.reels to service_role;
alter table public.reels enable row level security;
create policy "Reels are public" on public.reels for select to anon, authenticated using (true);
create policy "Publish own reels" on public.reels for insert to authenticated with check (author_id = auth.uid());
create policy "Edit own reels" on public.reels for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "Delete own reels" on public.reels for delete to authenticated using (author_id = auth.uid());

create table public.reel_likes (
  user_id uuid not null,
  reel_id uuid not null references public.reels(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, reel_id)
);
create index reel_likes_reel_idx on public.reel_likes (reel_id);
grant select, insert, delete on public.reel_likes to authenticated;
grant all on public.reel_likes to service_role;
alter table public.reel_likes enable row level security;
create policy "Own likes" on public.reel_likes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.reel_saves (
  user_id uuid not null,
  reel_id uuid not null references public.reels(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, reel_id)
);
create index reel_saves_reel_idx on public.reel_saves (reel_id);
grant select, insert, delete on public.reel_saves to authenticated;
grant all on public.reel_saves to service_role;
alter table public.reel_saves enable row level security;
create policy "Own saves" on public.reel_saves for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create table public.follows (
  follower_id uuid not null,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);
create index follows_following_idx on public.follows (following_id);
grant select, insert, delete on public.follows to authenticated;
grant all on public.follows to service_role;
alter table public.follows enable row level security;
create policy "Own follows" on public.follows for all to authenticated using (follower_id = auth.uid()) with check (follower_id = auth.uid());

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  reel_id uuid not null references public.reels(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_reel_idx on public.comments (reel_id, created_at);
create index comments_user_idx on public.comments (user_id);
grant select on public.comments to anon, authenticated;
grant insert, delete on public.comments to authenticated;
grant all on public.comments to service_role;
alter table public.comments enable row level security;
create policy "Comments are public" on public.comments for select to anon, authenticated using (true);
create policy "Write own comments" on public.comments for insert to authenticated with check (user_id = auth.uid());
create policy "Delete own comments" on public.comments for delete to authenticated using (user_id = auth.uid());

create table public.practice_sessions (
  user_id uuid not null,
  reel_id uuid not null references public.reels(id) on delete cascade,
  day date not null default current_date,
  seconds integer not null default 0,
  primary key (user_id, reel_id, day)
);
create index practice_user_day_idx on public.practice_sessions (user_id, day);
create index practice_reel_idx on public.practice_sessions (reel_id);
grant select on public.practice_sessions to authenticated;
grant all on public.practice_sessions to service_role;
alter table public.practice_sessions enable row level security;
create policy "Own practice" on public.practice_sessions for select to authenticated using (user_id = auth.uid());

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('like','comment','follow')),
  reel_id uuid references public.reels(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_actor_idx on public.notifications (actor_id);
create index notifications_reel_idx on public.notifications (reel_id);
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Own notifications" on public.notifications for select to authenticated using (user_id = auth.uid());
create policy "Mark own notifications" on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Clear own notifications" on public.notifications for delete to authenticated using (user_id = auth.uid());

-- profile creation
create or replace function public.make_profile(_id uuid, _email text, _name text)
returns void language plpgsql security definer set search_path = public as $$
declare base text; uname text; n int := 0;
begin
  if exists (select 1 from profiles where id = _id) then return; end if;
  base := lower(regexp_replace(split_part(coalesce(_email, 'user'), '@', 1), '[^a-zA-Z0-9_.]', '', 'g'));
  if char_length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 18);
  uname := base;
  while exists (select 1 from profiles where username = uname) and n < 30 loop
    n := n + 1;
    uname := base || floor(random() * 9000 + 1000)::int::text;
  end loop;
  insert into profiles (id, username, display_name)
  values (_id, uname, left(coalesce(nullif(_name, ''), initcap(base)), 40))
  on conflict do nothing;
end $$;
revoke execute on function public.make_profile(uuid, text, text) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.make_profile(new.id, new.email,
      coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  exception when others then null;
  end;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.ensure_profile()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform public.make_profile(auth.uid(), auth.jwt()->>'email',
    coalesce(auth.jwt()->'user_metadata'->>'full_name', auth.jwt()->'user_metadata'->>'name'));
end $$;
revoke execute on function public.ensure_profile() from public, anon;
grant execute on function public.ensure_profile() to authenticated;

-- practice time
create or replace function public.add_practice(_reel uuid, _seconds integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if _seconds is null or _seconds <= 0 then return; end if;
  insert into practice_sessions (user_id, reel_id, day, seconds)
  values (auth.uid(), _reel, current_date, least(_seconds, 300))
  on conflict (user_id, reel_id, day)
  do update set seconds = practice_sessions.seconds + least(excluded.seconds, 300);
end $$;
revoke execute on function public.add_practice(uuid, integer) from public, anon;
grant execute on function public.add_practice(uuid, integer) to authenticated;

create or replace function public.profile_stats(_user uuid)
returns table (streak integer, practised integer, followers integer, reel_count integer)
language sql stable security definer set search_path = public as $$
  with days as (
    select distinct day from practice_sessions where user_id = _user and day <= current_date
  ), ranked as (
    select (current_date - day) as ago, (row_number() over (order by day desc) - 1)::int as rn from days
  ), first as (
    select coalesce(min(ago), 99) as first_ago from ranked
  )
  select
    (select count(*)::int from ranked, first where first.first_ago <= 1 and ranked.ago - ranked.rn = first.first_ago),
    (select count(distinct reel_id)::int from practice_sessions where user_id = _user),
    (select count(*)::int from follows where following_id = _user),
    (select count(*)::int from reels where author_id = _user)
$$;
revoke execute on function public.profile_stats(uuid) from public;
grant execute on function public.profile_stats(uuid) to anon, authenticated;

-- counters + notifications
create or replace function public.on_like_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if tg_op = 'INSERT' then
    update reels set like_count = like_count + 1 where id = new.reel_id returning author_id into author;
    if author is not null and author <> new.user_id then
      insert into notifications (user_id, actor_id, type, reel_id) values (author, new.user_id, 'like', new.reel_id);
    end if;
    return new;
  else
    update reels set like_count = greatest(like_count - 1, 0) where id = old.reel_id;
    delete from notifications where actor_id = old.user_id and reel_id = old.reel_id and type = 'like';
    return old;
  end if;
end $$;
revoke execute on function public.on_like_change() from public, anon, authenticated;
create trigger reel_likes_change after insert or delete on public.reel_likes
  for each row execute function public.on_like_change();

create or replace function public.on_comment_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid;
begin
  if tg_op = 'INSERT' then
    update reels set comment_count = comment_count + 1 where id = new.reel_id returning author_id into author;
    if author is not null and author <> new.user_id then
      insert into notifications (user_id, actor_id, type, reel_id) values (author, new.user_id, 'comment', new.reel_id);
    end if;
    return new;
  else
    update reels set comment_count = greatest(comment_count - 1, 0) where id = old.reel_id;
    return old;
  end if;
end $$;
revoke execute on function public.on_comment_change() from public, anon, authenticated;
create trigger comments_change after insert or delete on public.comments
  for each row execute function public.on_comment_change();

create or replace function public.on_follow_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into notifications (user_id, actor_id, type) values (new.following_id, new.follower_id, 'follow');
    return new;
  else
    delete from notifications where actor_id = old.follower_id and user_id = old.following_id and type = 'follow';
    return old;
  end if;
end $$;
revoke execute on function public.on_follow_change() from public, anon, authenticated;
create trigger follows_change after insert or delete on public.follows
  for each row execute function public.on_follow_change();

-- starter authors
insert into public.profiles (id, username, display_name, level) values
  ('11111111-1111-4111-8111-111111111101', 'lena.speaks', 'Lena Hart', 'C2'),
  ('11111111-1111-4111-8111-111111111102', 'seoul.daily', 'Seoul Daily', 'C1'),
  ('11111111-1111-4111-8111-111111111103', 'misha.slova', 'Misha Orlov', 'C1'),
  ('11111111-1111-4111-8111-111111111104', 'dilnoza.til', 'Dilnoza', 'C1'),
  ('11111111-1111-4111-8111-111111111105', 'yusuf.kalam', 'Yusuf', 'C1');

-- video storage
create policy "Reel files are viewable" on storage.objects for select to anon, authenticated using (bucket_id = 'reels');
create policy "Upload into own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'reels' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Change own files" on storage.objects for update to authenticated
  using (bucket_id = 'reels' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Remove own files" on storage.objects for delete to authenticated
  using (bucket_id = 'reels' and (storage.foldername(name))[1] = auth.uid()::text);
