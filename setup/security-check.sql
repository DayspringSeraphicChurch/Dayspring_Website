-- Security check (read-only: changes nothing). Run in Supabase → SQL Editor and send back the results.
-- Each row is something to look at; an empty section is good.
select 'TABLE WITHOUT RLS' as finding, c.relname as name, '' as detail
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'RLS ON BUT NO POLICY (locked; fine if only the server uses it)', c.relname, ''
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
   and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
union all
select 'OPEN WRITE POLICY (anyone can write)', tablename, policyname || ' · ' || cmd
  from pg_policies
 where schemaname = 'public' and cmd in ('INSERT','UPDATE','DELETE','ALL')
   and (coalesce(qual,'') in ('true','') and coalesce(with_check,'true') = 'true')
union all
select 'has_access MISSING TWO-STEP CHECK', 'has_access', 'should contain staff_gate()'
 where position('staff_gate' in pg_get_functiondef('public.has_access(text)'::regprocedure)) = 0
union all
select 'PUBLIC STORAGE BUCKET', id, 'anyone with a link can read files'
  from storage.buckets where public
union all
select 'STAFF WITHOUT TWO-STEP', s.email, s.role
  from public.admin_staff s
 where s.active and not exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified')
order by 1, 2;
