-- Jalankan skrip SQL ini di Supabase Dashboard -> SQL Editor
-- untuk membuat tabel utama: menu, laporan, dan dashboard_stats.

create table if not exists public.menu (
  id text primary key,
  name text not null,
  category text not null,
  price numeric not null default 0,
  remark text not null default '',
  is_custom boolean not null default false,
  is_deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

create index if not exists idx_menu_category on public.menu (category);
create index if not exists idx_menu_updated_at on public.menu (updated_at desc);

create table if not exists public.laporan (
  id text primary key,
  jenis_laporan text not null,
  outlet text not null default '',
  tanggal text not null default '',
  data jsonb not null default '{}'::jsonb,
  ts bigint not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_laporan_jenis on public.laporan (jenis_laporan);
create index if not exists idx_laporan_outlet on public.laporan (outlet);
create index if not exists idx_laporan_tanggal on public.laporan (tanggal);
create index if not exists idx_laporan_jenis_outlet on public.laporan (jenis_laporan, outlet);

create table if not exists public.dashboard_stats (
  id text primary key,
  outlet text not null,
  tanggal text not null,
  today_revenue numeric not null default 0,
  mtd_revenue numeric not null default 0,
  today_cover numeric not null default 0,
  mtd_cover numeric not null default 0,
  today_menu_qty numeric not null default 0,
  today_lost_found numeric not null default 0,
  total_reports integer not null default 0,
  stats_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_dashboard_stats_outlet on public.dashboard_stats (outlet);
create index if not exists idx_dashboard_stats_tanggal on public.dashboard_stats (tanggal);

-- Aktifkan RLS dan izinkan akses baca/tulis untuk aplikasi (publishable/anon key).
-- Catatan: Jika Anda mengaktifkan autentikasi Supabase di masa mendatang,
-- perketat policy ini sesuai role/user Supabase Anda.
alter table public.menu enable row level security;
alter table public.laporan enable row level security;
alter table public.dashboard_stats enable row level security;

drop policy if exists "allow_all_menu" on public.menu;
create policy "allow_all_menu" on public.menu
  for all to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "allow_all_laporan" on public.laporan;
create policy "allow_all_laporan" on public.laporan
  for all to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "allow_all_dashboard_stats" on public.dashboard_stats;
create policy "allow_all_dashboard_stats" on public.dashboard_stats
  for all to anon, authenticated
  using (true)
  with check (true);

-- Wajib di proyek Supabase terbaru agar publishable/anon key tidak terkena error 42501 (permission denied)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.menu to anon, authenticated;
grant select, insert, update, delete on table public.laporan to anon, authenticated;
grant select, insert, update, delete on table public.dashboard_stats to anon, authenticated;

