-- BSC Textiles Mall database foundation. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.floors (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 sort_order int not null default 0,
 created_at timestamptz not null default now()
);
create table if not exists public.sections (
 id uuid primary key default gen_random_uuid(),
 name text not null unique,
 floor_id uuid references public.floors(id) on delete set null,
 is_brand boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null,
 role text not null check(role in ('master_admin','floor_manager','section_supervisor')),
 floor_id uuid references public.floors(id),
 section_id uuid references public.sections(id),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 constraint profile_scope_check check (
  (role='master_admin') or
  (role='floor_manager' and floor_id is not null and section_id is null) or
  (role='section_supervisor' and section_id is not null)
 )
);
create table if not exists public.employees (
 id uuid primary key default gen_random_uuid(),
 emp_code text unique,
 full_name text not null,
 phone text,
 designation text,
 department text,
 floor_id uuid references public.floors(id),
 section_id uuid references public.sections(id),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.attendance (
 id uuid primary key default gen_random_uuid(),
 employee_id uuid references public.employees(id) on delete set null,
 employee_name text not null,
 work_date date not null default current_date,
 check_in time,
 check_out time,
 status text not null default 'Present',
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.checklist_templates (
 id uuid primary key default gen_random_uuid(),
 title text not null,
 floor_id uuid references public.floors(id),
 section_id uuid references public.sections(id),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table if not exists public.checklist_tasks (
 id uuid primary key default gen_random_uuid(),
 template_id uuid references public.checklist_templates(id) on delete cascade,
 task_text text not null,
 sort_order int not null default 0
);
create table if not exists public.checklist_runs (
 id uuid primary key default gen_random_uuid(),
 template_id uuid references public.checklist_templates(id),
 task_id uuid references public.checklist_tasks(id),
 completed boolean not null default false,
 note text,
 completed_by uuid references auth.users(id),
 completed_at timestamptz,
 work_date date not null default current_date
);
create table if not exists public.stock_entries (
 id uuid primary key default gen_random_uuid(),
 section_name text,
 item_name text not null,
 quantity numeric not null default 0,
 stock_value numeric not null default 0,
 entry_date date not null default current_date,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.sales_entries (
 id uuid primary key default gen_random_uuid(),
 section_name text,
 brand text,
 quantity numeric not null default 0,
 amount numeric not null default 0,
 entry_date date not null default current_date,
 created_by uuid references auth.users(id),
 created_at timestamptz not null default now()
);
create table if not exists public.audit_log (
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references auth.users(id),
 action text not null,
 table_name text not null,
 record_id uuid,
 created_at timestamptz not null default now()
);

create or replace function public.my_profile()
returns public.profiles language sql stable security definer set search_path=public
as $$ select * from public.profiles where id=auth.uid() and active=true $$;

create or replace function public.can_access_scope(p_floor uuid,p_section uuid)
returns boolean language sql stable security definer set search_path=public
as $$
 select exists(
  select 1 from public.profiles p
  where p.id=auth.uid() and p.active=true and (
   p.role='master_admin'
   or (p.role='floor_manager' and p.floor_id=p_floor)
   or (p.role='section_supervisor' and p.section_id=p_section)
  )
 )
$$;

alter table public.floors enable row level security;
alter table public.sections enable row level security;
alter table public.profiles enable row level security;
alter table public.employees enable row level security;
alter table public.attendance enable row level security;
alter table public.checklist_templates enable row level security;
alter table public.checklist_tasks enable row level security;
alter table public.checklist_runs enable row level security;
alter table public.stock_entries enable row level security;
alter table public.sales_entries enable row level security;
alter table public.audit_log enable row level security;

-- Read access is limited to active authenticated profiles; employee/operational data is scoped.
create policy "profiles read self or admin" on public.profiles for select to authenticated
using (id=auth.uid() or exists(select 1 from public.profiles me where me.id=auth.uid() and me.role='master_admin' and me.active));
create policy "master admin manages profiles" on public.profiles for all to authenticated
using (exists(select 1 from public.profiles me where me.id=auth.uid() and me.role='master_admin' and me.active))
with check (exists(select 1 from public.profiles me where me.id=auth.uid() and me.role='master_admin' and me.active));

create policy "authenticated read floors" on public.floors for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.active));
create policy "admin manages floors" on public.floors for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));
create policy "authenticated read sections" on public.sections for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.active));
create policy "admin manages sections" on public.sections for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));

create policy "scoped employee access" on public.employees for select to authenticated using (public.can_access_scope(floor_id,section_id));
create policy "admin manages employees" on public.employees for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));

create policy "scoped attendance read" on public.attendance for select to authenticated using (
 exists(select 1 from public.employees e where e.id=employee_id and public.can_access_scope(e.floor_id,e.section_id))
 or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
);
create policy "scoped attendance insert" on public.attendance for insert to authenticated with check (
 created_by=auth.uid() and (
  exists(select 1 from public.employees e where e.id=employee_id and public.can_access_scope(e.floor_id,e.section_id))
  or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
 )
);
create policy "scoped attendance update" on public.attendance for update to authenticated using (
 exists(select 1 from public.employees e where e.id=employee_id and public.can_access_scope(e.floor_id,e.section_id))
 or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
) with check (created_by=auth.uid() or exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));

create policy "scoped stock read" on public.stock_entries for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
 or exists(select 1 from public.sections s where s.name=section_name and public.can_access_scope(s.floor_id,s.id))
);
create policy "scoped stock insert" on public.stock_entries for insert to authenticated with check (
 created_by=auth.uid() and (
  exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
  or exists(select 1 from public.sections s where s.name=section_name and public.can_access_scope(s.floor_id,s.id))
 )
);
create policy "scoped sales read" on public.sales_entries for select to authenticated using (
 exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
 or exists(select 1 from public.sections s where s.name=section_name and public.can_access_scope(s.floor_id,s.id))
);
create policy "scoped sales insert" on public.sales_entries for insert to authenticated with check (
 created_by=auth.uid() and (
  exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active)
  or exists(select 1 from public.sections s where s.name=section_name and public.can_access_scope(s.floor_id,s.id))
 )
);
create policy "scoped checklist templates" on public.checklist_templates for select to authenticated using (public.can_access_scope(floor_id,section_id));
create policy "admin manages checklist templates" on public.checklist_templates for all to authenticated
using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active))
with check (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));
create policy "checklist tasks visible" on public.checklist_tasks for select to authenticated using (
 exists(select 1 from public.checklist_templates t where t.id=template_id and public.can_access_scope(t.floor_id,t.section_id))
);
create policy "checklist run visible" on public.checklist_runs for select to authenticated using (
 exists(select 1 from public.checklist_templates t where t.id=template_id and public.can_access_scope(t.floor_id,t.section_id))
);
create policy "checklist run insert" on public.checklist_runs for insert to authenticated with check (
 completed_by=auth.uid() and exists(select 1 from public.checklist_templates t where t.id=template_id and public.can_access_scope(t.floor_id,t.section_id))
);
create policy "audit read admin" on public.audit_log for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='master_admin' and p.active));

-- Seed floor master. STORE is deliberately separate; blank-floor employees remain unassigned.
insert into public.floors(name,sort_order) values
 ('Ground Floor',0),('1F',1),('2F',2),('3F',3),('STORE',4)
on conflict(name) do nothing;
