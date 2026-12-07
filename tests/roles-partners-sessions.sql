-- Transaction-only fixtures: no users, partner data or sessions remain.
begin;
select set_config('qa.manager',gen_random_uuid()::text,true);
select set_config('qa.desk',gen_random_uuid()::text,true);
select set_config('qa.admin',gen_random_uuid()::text,true);
select set_config('qa.partner',gen_random_uuid()::text,true);
insert into cockpit_private.approvals(email,name,role,club_ids)
select 'qa-'||r||'@users.topsports.invalid','QA','desk',array['reutlingen'] from unnest(array['manager','desk','admin']) r;
insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data)
select current_setting('qa.'||r)::uuid,'qa-'||r||'@users.topsports.invalid','{"cockpit_managed":true}'::jsonb,'{"role":"admin"}'::jsonb from unnest(array['manager','desk','admin']) r;
delete from cockpit_private.approvals where email in ('qa-manager@users.topsports.invalid','qa-desk@users.topsports.invalid','qa-admin@users.topsports.invalid');
update auth.users set email_confirmed_at=now() where id in (current_setting('qa.manager')::uuid,current_setting('qa.desk')::uuid,current_setting('qa.admin')::uuid);
insert into auth.sessions(id,user_id,created_at,updated_at)
select current_setting('qa.'||r)::uuid,current_setting('qa.'||r)::uuid,now(),now() from unnest(array['manager','desk','admin']) r;
insert into cockpit_private.access(user_id,name,role,club_ids)
select current_setting('qa.'||r)::uuid,'QA '||r,r,array['reutlingen'] from unnest(array['manager','desk','admin']) r;
select set_config('qa.payload',jsonb_build_object('id',current_setting('qa.partner'),'clubId','reutlingen','kind','company','name','QA only','conditions','Normal conditions','contactName','Private person','contactEmail','qa@example.invalid','contactPhone','123','notes','Confidential','active',true,'version',0)::text,true);

select set_config('request.jwt.claim.sub',current_setting('qa.manager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.manager'),'session_id',current_setting('qa.manager'))::text,true);
set local role authenticated;
do $$declare response jsonb; p jsonb:=current_setting('qa.payload')::jsonb; begin
 response:=public.cockpit_api('dashboard');
 if response->>'role'<>'manager' or response->>'canEdit'<>'false' then raise exception 'FAIL manager role'; end if;
 begin perform public.cockpit_api('access.list');raise exception 'FAIL manager users';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('config.save','{}');raise exception 'FAIL manager config';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('partner.save',p||'{"clubId":"degerloch"}');raise exception 'FAIL cross-club insert';exception when insufficient_privilege then null;end;
 perform public.cockpit_api('partner.save',p);
 response:=public.cockpit_api('partners','{"clubId":"reutlingen"}');
 if response->'partners'->0->>'contactName'<>'Private person' then raise exception 'FAIL manager contacts'; end if;
 perform public.cockpit_api('partner.save',p||'{"version":1,"name":"QA corrected"}');
 begin perform public.cockpit_api('partner.save',p||'{"version":1}');raise exception 'FAIL stale partner';exception when serialization_failure then null;end;
 begin perform public.cockpit_api('partner.save',p-'notes');raise exception 'FAIL missing field';exception when raise_exception then if sqlerrm='FAIL missing field' then raise;end if;end;
 begin perform cockpit_private.api_core('dashboard','{}');raise exception 'FAIL core bypass';exception when insufficient_privilege then null;end;
end$$;
reset role;

select set_config('request.jwt.claim.sub',current_setting('qa.desk'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.desk'),'session_id',current_setting('qa.desk'))::text,true);
set local role authenticated;
do $$declare response jsonb; before_time jsonb; begin
 response:=public.cockpit_api('partners','{"clubId":"reutlingen"}');
 if response->>'canManage'<>'false' or response->'partners'->0 ?| array['contactName','contactEmail','contactPhone','notes'] then raise exception 'FAIL contact leak'; end if;
 if response->'partners'->0->>'conditions'<>'Normal conditions' then raise exception 'FAIL desk conditions'; end if;
 begin perform public.cockpit_api('partners','{"clubId":"degerloch"}');raise exception 'FAIL cross-club read';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('partner.save',current_setting('qa.payload')::jsonb);raise exception 'FAIL desk write';exception when insufficient_privilege then null;end;
 begin perform 1 from cockpit_private.partners;raise exception 'FAIL direct partner read';exception when insufficient_privilege then null;end;
 begin update cockpit_private.sessions set last_activity=now();raise exception 'FAIL direct session refresh';exception when insufficient_privilege then null;end;
end$$;
reset role;

select set_config('request.jwt.claim.sub',current_setting('qa.admin'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.admin'),'session_id',current_setting('qa.admin'))::text,true);
set local role authenticated;
do $$begin
 perform public.cockpit_api('access.save','{"username":"pending-manager","name":"Pending Manager","role":"manager","clubIds":["reutlingen"],"active":true}');
 perform public.cockpit_api('access.save','{"username":"pending-desk","name":"Pending Desk","role":"desk","clubIds":["reutlingen"],"active":true}');
 begin perform public.cockpit_api('access.save','{"username":"bad","name":"No role","clubIds":["reutlingen"],"active":true}');raise exception 'FAIL missing role';exception when raise_exception then if sqlerrm='FAIL missing role' then raise;end if;end;
 perform public.cockpit_api('partner.save',current_setting('qa.payload')::jsonb||'{"version":2,"active":false}');
end$$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('qa.desk'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.desk'),'session_id',current_setting('qa.desk'))::text,true);
set local role authenticated;
do $$begin if jsonb_array_length(public.cockpit_api('partners','{"clubId":"reutlingen"}')->'partners')<>0 then raise exception 'FAIL inactive partner visible';end if;end$$;
reset role;
update cockpit_private.sessions set last_activity=now()-interval '59 minutes' where session_id=current_setting('qa.desk')::uuid;
set local role authenticated;
select public.cockpit_api('dashboard');
reset role;
do $$begin if (select last_activity>now()-interval '58 minutes' from cockpit_private.sessions where session_id=current_setting('qa.desk')::uuid) then raise exception 'FAIL polling extended session';end if;end$$;
set local role authenticated;
select public.cockpit_api('session.touch','{"idleMs":0}');
reset role;
do $$begin if (select last_activity<now()-interval '1 minute' from cockpit_private.sessions where session_id=current_setting('qa.desk')::uuid) then raise exception 'FAIL activity heartbeat';end if;end$$;
update cockpit_private.sessions set last_activity=clock_timestamp()-interval '60 minutes' where session_id=current_setting('qa.desk')::uuid;
set local role authenticated;
do $$begin
 begin perform public.cockpit_api('dashboard');raise exception 'FAIL expired read';exception when sqlstate 'PT401' then null;end;
 begin perform public.cockpit_api('session.touch','{"idleMs":0}');raise exception 'FAIL revived session';exception when sqlstate 'PT401' then null;end;
end$$;
reset role;
select set_config('request.jwt.claim.sub',current_setting('qa.manager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.manager'),'session_id',current_setting('qa.manager'))::text,true);
set local role authenticated;
select public.cockpit_api('session.end');
do $$begin begin perform public.cockpit_api('dashboard');raise exception 'FAIL ended session usable';exception when sqlstate 'PT401' then null;end;end$$;
reset role;
rollback;
