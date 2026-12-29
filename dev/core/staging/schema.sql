-- Only for a new synthetic CORE workspace. No migration against the station.
do $$begin
 if exists(select from pg_tables where schemaname='public') or
 (select count(*) from auth.users where email ~ '^stage0[1-4]@qas2-staging[.]example[.]org$')<>4
 then raise exception 'Expected an empty staging database with four test identities';end if;
end$$;
create schema if not exists stage_private;
revoke all on schema stage_private from public,anon,authenticated;
create table public.stage_members(
 auth_user_id uuid primary key references auth.users(id),username text unique not null,
 role text not null check(role in ('admin','supervisor','user','viewer')),active boolean not null default true
);
alter table public.stage_members enable row level security;
revoke all on public.stage_members from public,anon,authenticated;
grant select on public.stage_members to authenticated;
create policy own_profile on public.stage_members for select to authenticated using(auth_user_id=(select auth.uid()) and active);
insert into public.stage_members(auth_user_id,username,role)
 select id,split_part(email,'@',1),(array['admin','supervisor','user','viewer'])[substring(email,7,1)::int]
 from auth.users where email ~ '^stage0[1-4]@qas2-staging[.]example[.]org$';
create function public.core_current_profile() returns table(id uuid,auth_user_id uuid,username text,name text,role text,active boolean,must_change_password boolean)
 language sql stable security invoker set search_path='' as $$
 select m.auth_user_id,m.auth_user_id,m.username,'Staging · '||m.role,m.role,m.active,false from public.stage_members m where m.auth_user_id=auth.uid()
$$;
create table public.stage_sets(
 dataset text primary key,payload jsonb not null check(jsonb_typeof(payload)='array'),
 revision bigint not null default 0,modified_at timestamptz default now(),editor uuid
);
alter table public.stage_sets enable row level security;
revoke all on public.stage_sets from public,anon,authenticated;
grant select on public.stage_sets to authenticated;
create role core_stage_writer nologin noinherit nobypassrls;
grant core_stage_writer to postgres;
grant usage on schema public, auth to core_stage_writer;
grant execute on function auth.uid() to core_stage_writer;
grant select on public.stage_members to core_stage_writer;
alter policy own_profile on public.stage_members to authenticated,core_stage_writer;
grant select, update(payload) on public.stage_sets to core_stage_writer;
create policy visible on public.stage_sets for select to authenticated,core_stage_writer using(
 exists(select from public.stage_members m where m.auth_user_id=(select auth.uid()) and
 (m.role<>'viewer' or dataset not in ('qas2_tickets','qas2_ticket_updates','qas2_photos','qas2_daily_reports'))));
create policy writable on public.stage_sets for update to core_stage_writer using(
 exists(select from public.stage_members m where m.auth_user_id=(select auth.uid()) and
 (m.role in ('admin','supervisor') or (m.role='user' and dataset in
 ('qas2_tickets','qas2_ticket_updates','qas2_photos','qas2_daily_reports','qas2_op_events','qas2_op_hours','qas2_op_meter_readings',
 'qas2_op_changeovers','qas2_op_settings','qas2_mr_ops_daily','qas2_mr_cr_cases','qas2_counters','qas2_issues','qas2_issue_updates')))));
create table stage_private.history(dataset text,revision bigint,payload jsonb,changed_by uuid,changed_at timestamptz default now(),primary key(dataset,revision));
alter table stage_private.history enable row level security;
create function stage_private.version_row() returns trigger language plpgsql security definer set search_path='' as $$
declare who text;
begin
 select role into strict who from public.stage_members where auth_user_id=auth.uid() and active;
 if who='viewer' or (who<>'admin' and jsonb_array_length(new.payload)<jsonb_array_length(old.payload)) then raise exception 'Read only';end if;
 if who='user' and new.dataset='qas2_tickets' and
 (not new.payload @> old.payload or exists(select from jsonb_array_elements(new.payload) x where not old.payload @> jsonb_build_array(x) and x->>'status' is distinct from 'OPEN'))
 then raise exception 'Existing ticket cannot be changed';end if;
 insert into stage_private.history values(old.dataset,old.revision,old.payload,auth.uid(),now());
 new.revision=old.revision+1;new.editor=auth.uid();new.modified_at=now();return new;
end$$;
revoke all on function stage_private.version_row() from public,anon,authenticated;
create trigger version_row before update on public.stage_sets for each row execute function stage_private.version_row();
create function public.stage_commit(changes jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare v record; n bigint; revisions jsonb:='{}';
begin
 if jsonb_typeof(changes) is distinct from 'object' or changes='{}'::jsonb then raise exception 'Empty change';end if;
 for v in select * from jsonb_each(changes) order by key loop
  update public.stage_sets set payload=v.value->'rows' where dataset=v.key and revision=(v.value->>'rev')::bigint returning revision into n;
  if not found then raise exception 'Conflict or read-only record. Reload staging.' using errcode='40001';end if;
  revisions=revisions||jsonb_build_object(v.key,n);
 end loop;
 return revisions;
end$$;
revoke all on function public.core_current_profile(),public.stage_commit(jsonb) from public,anon;
grant execute on function public.core_current_profile(),public.stage_commit(jsonb) to authenticated;
grant create on schema public to core_stage_writer;
alter function public.stage_commit(jsonb) owner to core_stage_writer;
revoke create on schema public from core_stage_writer;
