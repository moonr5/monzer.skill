create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id),
  total float not null
);
create table public.profiles (id uuid primary key references auth.users (id), role text default 'user');
alter table public.profiles enable row level security;
create policy "anyone updates" on public.profiles for update using (true);
