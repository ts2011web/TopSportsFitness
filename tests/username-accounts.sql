-- All fixtures roll back. Test the registration boundary with the real trigger enabled.
begin;
insert into cockpit_private.approvals(email,name,role,club_ids) values('qa-account@users.topsports.invalid','QA','admin','{}');
do $$begin
 begin
  insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),'qa-account@users.topsports.invalid','{"cockpit_managed":true,"role":"admin"}');
  set constraints all immediate;
  raise exception 'FAIL public signup with forged user metadata';
 exception when insufficient_privilege then null;end;
 begin
  insert into auth.users(id,email,raw_app_meta_data) values(gen_random_uuid(),'qa-unapproved@users.topsports.invalid','{"cockpit_managed":true}');
  raise exception 'FAIL unapproved admin creation';
 exception when insufficient_privilege then null;end;
end$$;
select set_config('qa.account',gen_random_uuid()::text,true);
insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data)
values(current_setting('qa.account')::uuid,'qa-account@users.topsports.invalid',now(),'{"cockpit_managed":true}');
insert into auth.sessions(id,user_id,created_at,updated_at) values(current_setting('qa.account')::uuid,current_setting('qa.account')::uuid,now(),now());
select set_config('request.jwt.claim.sub',current_setting('qa.account'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.account'),'session_id',current_setting('qa.account'))::text,true);
set local role authenticated;
do $$declare response jsonb;begin
 response:=public.cockpit_api('access.list');
 if not exists(select 1 from jsonb_array_elements(response->'users') v where v->>'username'='qa-account' and not(v?'email')) then raise exception 'FAIL username list';end if;
 perform public.cockpit_api('access.save','{"username":"qa-staff","name":"QA staff","role":"desk","clubIds":["reutlingen"],"active":true}');
 begin perform public.cockpit_api('access.save','{"username":"bad@example.com","name":"Bad","role":"admin","clubIds":[],"active":true}');raise exception 'FAIL invalid username';exception when raise_exception then if sqlerrm='FAIL invalid username' then raise;end if;end;
 begin perform cockpit_private.api_roles('access.list','{}');raise exception 'FAIL roles bypass';exception when insufficient_privilege then null;end;
 perform public.cockpit_api('access.revoke_sessions',jsonb_build_object('id',current_setting('qa.account')));
 begin perform public.cockpit_api('session.status');raise exception 'FAIL reset session still active';exception when sqlstate 'PT401' then null;end;
end$$;
reset role;
rollback;
