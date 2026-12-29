-- Apply only in a separate staging database with synthetic accounts.
-- Transitional request handler for the existing account schema.
-- No role changes. No privileged access. Does not issue sessions or enforce row policies.
create function public.core_verify_v1(account_name text, account_secret text)
returns table(id uuid, name text, username text, role text, active boolean, must_change_password boolean)
language sql volatile security invoker set search_path='' as $body$
 select u.id, u.name::text, u.username::text, u.role::text, u.active,
 coalesce((to_jsonb(u)->>'must_change_password')::boolean,false)
 from public.qas2_users u
 where u.username=account_name and u.password=account_secret
   and length(account_name)>0 and length(account_secret)>0 and u.active is true
 limit 2
$body$;
