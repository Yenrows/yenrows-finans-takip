-- Yenrows Finans Takip / Supabase SQL
-- Supabase SQL Editor ekranında tamamını çalıştırın.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'staff' check (role in ('admin','staff')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id,email,role)
  values (new.id,new.email,'staff')
  on conflict (id) do update set email=excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  balance numeric(14,2) not null default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income','expense')),
  date date not null,
  category text not null,
  payment_method text,
  amount numeric(14,2) not null check (amount > 0),
  description text,
  customer_id uuid references public.customers(id) on delete set null,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists transactions_date_idx on public.transactions(date desc);

create table if not exists public.year_settings (
  year integer primary key check (year between 2000 and 2100),
  opening_balance numeric(14,2) not null default 0,
  assets numeric(14,2) not null default 0,
  liabilities numeric(14,2) not null default 0,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.transactions enable row level security;
alter table public.year_settings enable row level security;

-- İlk sürüm: giriş yapmış tüm şirket kullanıcıları ortak kayıtları görebilir ve düzenleyebilir.
create policy "profiles read own" on public.profiles for select to authenticated using (id = auth.uid());
create policy "customers authenticated read" on public.customers for select to authenticated using (true);
create policy "customers authenticated insert" on public.customers for insert to authenticated with check (created_by = auth.uid());
create policy "customers authenticated update" on public.customers for update to authenticated using (true) with check (true);
create policy "customers authenticated delete" on public.customers for delete to authenticated using (true);

create policy "transactions authenticated read" on public.transactions for select to authenticated using (true);
create policy "transactions authenticated insert" on public.transactions for insert to authenticated with check (created_by = auth.uid());
create policy "transactions authenticated update" on public.transactions for update to authenticated using (true) with check (true);
create policy "transactions authenticated delete" on public.transactions for delete to authenticated using (true);

create policy "year settings authenticated read" on public.year_settings for select to authenticated using (true);
create policy "year settings authenticated insert" on public.year_settings for insert to authenticated with check (updated_by = auth.uid());
create policy "year settings authenticated update" on public.year_settings for update to authenticated using (true) with check (true);

-- İLK HESABI ADMIN YAPMA:
-- Önce Supabase Dashboard > Authentication > Users bölümünden kendi hesabınızı oluşturun.
-- Ardından aşağıdaki satırdaki e-posta adresini kendinizinkiyle değiştirip çalıştırın:
-- update public.profiles set role='admin' where email='SIZIN_EPOSTANIZ';
--
-- Çalışan hesapları: Authentication > Users > Add user ile yönetici tarafından oluşturulur.
-- Çalışanlara geçici şifre verin ve ilk girişten sonra şifre değiştirmelerini sağlayın.
