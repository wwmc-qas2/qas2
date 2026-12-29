insert into storage.buckets(id,name,public,file_size_limit) values('qas2-stage-files','qas2-stage-files',false,10485760);
create policy stage_storage_read on storage.objects for select to authenticated
using(bucket_id='qas2-stage-files' and exists(select 1 from public.stage_members where active and auth_user_id=(select auth.uid())));
create policy stage_storage_insert on storage.objects for insert to authenticated
with check(bucket_id='qas2-stage-files' and (storage.foldername(name))[1]=(select auth.uid())::text and exists(select 1 from public.stage_members where active and role in ('admin','supervisor') and auth_user_id=(select auth.uid())));
create policy stage_storage_remove on storage.objects for delete to authenticated
using(bucket_id='qas2-stage-files' and exists(select 1 from public.stage_members where active and role='admin' and auth_user_id=(select auth.uid())));
