-- Isolated development fixture only. Start from an EMPTY Supabase development database.
-- This transaction refuses any existing CORE installation and rolls back on completion.
begin;
do $guard$
begin
 if exists (select 1 from pg_tables where schemaname='public' and left(tablename,5)='qas2_')
 then raise exception 'Refusing to modify an existing CORE installation'; end if;
end;
$guard$;
create table public.qas2_users (
 id uuid primary key, auth_user_id uuid unique not null,
 username text unique not null, name text not null,
 role text not null check(role in ('admin','supervisor','user','viewer')),
 active boolean not null default true, created_at timestamptz default now()
);
alter table public.qas2_users enable row level security;
revoke all on public.qas2_users from public,anon,authenticated;
grant select on public.qas2_users to authenticated;
create policy own_current_profile on public.qas2_users for select to authenticated
 using (active and auth_user_id=(select auth.uid()));
create function public.core_current_profile()
returns table(id uuid,auth_user_id uuid,username text,name text,role text,active boolean)
language sql stable security invoker set search_path='' as $body$
 select p.id,p.auth_user_id,p.username,p.name,p.role,p.active
 from public.qas2_users p where p.auth_user_id=(select auth.uid()) and p.active
$body$;
revoke all on function public.core_current_profile() from public,anon;
grant execute on function public.core_current_profile() to authenticated;
create table public.qas2_sample_readings(id int primary key, reading int);
alter table public.qas2_sample_readings enable row level security;
revoke all on public.qas2_sample_readings from public,anon,authenticated;
grant select on public.qas2_sample_readings to authenticated;
create policy current_members_only on public.qas2_sample_readings for select to authenticated
 using (exists (select 1 from public.core_current_profile()));
insert into public.qas2_users(id,auth_user_id,username,name,role,active)
 select gen_random_uuid(),('00000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,'fixture'||i,'Sample '||i,
 (array['admin','supervisor','user','viewer','viewer'])[i], i<5 from generate_series(1,5) as g(i);
insert into public.qas2_sample_readings values (1,180);
-- Models only. No storage bucket, employee role or application table is altered.
create table public.qas2_sample_files(id int primary key, owner_id uuid not null, payload bytea not null);
alter table public.qas2_sample_files enable row level security;
revoke all on public.qas2_sample_files from public,anon,authenticated;
grant select,insert,update,delete on public.qas2_sample_files to authenticated;
create policy own_sample_files on public.qas2_sample_files to authenticated
 using(owner_id=(select auth.uid()) and exists(select 1 from public.core_current_profile()))
 with check(owner_id=(select auth.uid()) and exists(select 1 from public.core_current_profile()));
insert into public.qas2_sample_files
 select i,('00000000-0000-0000-0000-'||lpad(i::text,12,'0'))::uuid,convert_to('demo-'||i,'UTF8')
 from generate_series(1,6) g(i);
do $test$
begin
 if has_table_privilege('anon','public.qas2_sample_files','select,insert,update,delete')
 or has_table_privilege('authenticated','public.qas2_users','insert,update,delete')
 or has_table_privilege('anon','public.qas2_sample_readings','select')
 or has_function_privilege('anon','public.core_current_profile()','execute')
 then raise exception 'Anonymous grant'; end if;
end;
$test$;
set local role authenticated;
do $test$
declare i int; expected int;
begin
 for i in 1..6 loop
   perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-'||lpad(i::text,12,'0'),true);
   expected:=case when i<=4 then 1 else 0 end;
   if (select count(*) from public.qas2_users)<>expected
   or (select count(*) from public.qas2_sample_files)<>expected
   or exists (select 1 from public.qas2_sample_files where id<>i)
   or (select count(*) from public.core_current_profile())<>expected
   or (select count(*) from public.qas2_sample_readings)<>expected
   then raise exception 'Fixture % failed',i; end if;
   update public.qas2_sample_files set payload='test' where id<>i;
   if found then raise exception 'Unexpected cross-account update'; end if;
   delete from public.qas2_sample_files where id<>i;
   if found then raise exception 'Unexpected cross-account delete'; end if;
   begin
     insert into public.qas2_sample_files values(100+i,gen_random_uuid(),'test');
     raise exception 'Unexpected foreign insert';
   exception when insufficient_privilege then null;
   end;
   if expected=1 then
     insert into public.qas2_sample_files values(100+i,auth.uid(),'sample');
     update public.qas2_sample_files set payload='updated' where id=100+i;
     if not found then raise exception 'Own update failed'; end if;
     begin
       update public.qas2_sample_files set owner_id=gen_random_uuid() where id=100+i;
       raise exception 'Unexpected ownership transfer';
     exception when insufficient_privilege then null;
     end;
     delete from public.qas2_sample_files where id=100+i;
     if not found then raise exception 'Own delete failed'; end if;
   else
     begin
       insert into public.qas2_sample_files values(100+i,auth.uid(),'sample');
       raise exception 'Inactive write';
     exception when insufficient_privilege then null;
     end;
   end if;
 end loop;
end;
$test$;
rollback;
