-- Privileged test runner; fixtures, reports, config and audit changes all roll back.
begin;
update cockpit_private.settings set config=config||'{"period":"2026-12","asOf":"2026-11-30"}'::jsonb where id=1;
select set_config('qa.report',gen_random_uuid()::text,true);
select set_config('qa.counts','{"basic1":0,"basic12":2,"basic24":0,"allIn1":0,"allIn12":0,"allIn24":0,"fifi1":0,"fifi12":0,"fifi24":0,"aktion":1}',true);
do $$declare who text; uid uuid;begin
 foreach who in array array['shift1','shift2','shift3','shiftmanager'] loop
  uid:=gen_random_uuid();perform set_config('qa.'||who,uid::text,true);
  insert into cockpit_private.approvals(email,name,role,club_ids) values(who||'@users.topsports.invalid','QA '||who,case when who='shiftmanager' then 'manager' else 'desk' end,array['reutlingen']);
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(uid,who||'@users.topsports.invalid',now(),'{"cockpit_managed":true}');
  insert into auth.sessions(id,user_id,created_at,updated_at) values(uid,uid,now(),now());
 end loop;
end $$;
set local role authenticated;
do $$declare who text; uid text; result jsonb;begin
 foreach who in array array['shift1','shift2','shift3'] loop
  uid:=current_setting('qa.'||who);perform set_config('request.jwt.claim.sub',uid,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'session_id',uid)::text,true);
  perform public.cockpit_api('shift.save',jsonb_build_object('id',uid,'clubId','reutlingen','signedOn','2026-11-02','counts',current_setting('qa.counts')::jsonb,'online',1,'version',0));
  result:=public.cockpit_api('shifts','{"clubId":"reutlingen","signedOn":"2026-11-02"}');
  if jsonb_array_length(result->'entries')<>1 then raise exception 'FAIL staff sees other employees';end if;
  begin perform public.cockpit_api('shifts','{"clubId":"echterdingen","signedOn":"2026-11-02"}');raise exception 'FAIL foreign club';exception when insufficient_privilege then null;end;
 end loop;
 result:=public.cockpit_api('statistics','{"period":"2026-11"}');
 if coalesce((result->'snapshot'->'entryCounts'->>'reutlingen')::integer,0)<>0 then raise exception 'FAIL protocols affect statistics before import';end if;
end $$;
reset role;
select set_config('qa.sources',(select jsonb_agg(jsonb_build_object('id',id,'version',version))::text from cockpit_private.shifts where user_id in (current_setting('qa.shift1')::uuid,current_setting('qa.shift2')::uuid,current_setting('qa.shift3')::uuid)),true);
select set_config('qa.report_payload',jsonb_build_object('id',current_setting('qa.report'),'clubId','reutlingen','signedOn','2026-11-02','counts',current_setting('qa.counts')::jsonb||'{"basic12":6,"aktion":3}'::jsonb,'online',3,'firstName','QA','lastName','Manager','confirmed',true,'shiftSources',current_setting('qa.sources')::jsonb)::text,true);
set local role authenticated;
do $$begin
 begin perform public.cockpit_api('report.save',current_setting('qa.report_payload')::jsonb);raise exception 'FAIL desk imports';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.shiftmanager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.shiftmanager'),'session_id',current_setting('qa.shiftmanager'))::text,true);
do $$declare result jsonb;p jsonb:=current_setting('qa.report_payload')::jsonb;begin
 result:=public.cockpit_api('shifts','{"clubId":"reutlingen","signedOn":"2026-11-02"}');if jsonb_array_length(result->'entries')<>3 then raise exception 'FAIL manager missing protocols';end if;
 begin perform public.cockpit_api('report.save',p||jsonb_build_object('shiftSources',jsonb_build_array((p->'shiftSources'->0)||'{"version":99}'::jsonb)));raise exception 'FAIL stale import';exception when serialization_failure then null;end;
 begin perform public.cockpit_api('report.save',p||'{"signedOn":"2026-11-03"}');raise exception 'FAIL wrong day import';exception when insufficient_privilege then null;end;
 perform public.cockpit_api('report.save',p);
 result:=public.cockpit_api('report.save',p);if result->>'replayed'<>'true' then raise exception 'FAIL retry duplicated';end if;
 result:=public.cockpit_api('statistics','{"period":"2026-11"}');if (result->'snapshot'->'entryCounts'->>'reutlingen')::integer<>9 then raise exception 'FAIL 3 protocols and Aktion count';end if;
 begin perform public.cockpit_api('report.save',p||jsonb_build_object('id',gen_random_uuid()));raise exception 'FAIL second import';exception when serialization_failure then null;end;
 perform public.cockpit_api('report.correct',p||'{"version":1,"reason":"QA correction of daily total","counts":{"basic1":0,"basic12":5,"basic24":0,"allIn1":0,"allIn12":0,"allIn24":0,"fifi1":0,"fifi12":0,"fifi24":0,"aktion":3}}');
 result:=public.cockpit_api('statistics','{"period":"2026-11"}');if (result->'snapshot'->'entryCounts'->>'reutlingen')::integer<>8 then raise exception 'FAIL manager correction';end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.shift1'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.shift1'),'session_id',current_setting('qa.shift1'))::text,true);
do $$begin
 begin perform public.cockpit_api('shift.save',jsonb_build_object('id',current_setting('qa.shift1'),'clubId','reutlingen','signedOn','2026-11-02','counts',current_setting('qa.counts')::jsonb,'online',1,'version',1));raise exception 'FAIL imported protocol editable';exception when raise_exception then if sqlerrm='FAIL imported protocol editable' then raise;end if;end;
 begin perform 1 from cockpit_private.shifts;raise exception 'FAIL direct table read';exception when insufficient_privilege then null;end;
 begin perform cockpit_private.api_accounts('access.list','{}');raise exception 'FAIL account guard bypass';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.shiftmanager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.shiftmanager'),'session_id',current_setting('qa.shiftmanager'))::text,true);
do $$declare result jsonb;begin
 perform public.cockpit_api('report.cancel',jsonb_build_object('id',current_setting('qa.report'),'version',2,'reason','QA cancellation'));
 result:=public.cockpit_api('shifts','{"clubId":"reutlingen","signedOn":"2026-11-02"}');if exists(select 1 from jsonb_array_elements(result->'entries') v where v->>'reportId' is not null) then raise exception 'FAIL cancellation does not release protocols';end if;
end $$;
reset role;
do $$begin
 if cockpit_private.login_identifier('Nürtingen')<>'xn--6ec3bc7274696e67656e@users.topsports.invalid' then raise exception 'FAIL umlaut mapping';end if;
 if cockpit_private.display_username(cockpit_private.login_identifier('NÜRTINGEN'))<>'nürtingen' then raise exception 'FAIL umlaut roundtrip';end if;
 if cockpit_private.login_identifier('admin')<>'admin@users.topsports.invalid' then raise exception 'FAIL existing login';end if;
end $$;
rollback;
