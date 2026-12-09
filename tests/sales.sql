-- All fixtures, imports, settings and audit entries are rolled back.
begin;
update cockpit_private.settings set config=config||'{"period":"2026-11","asOf":"2026-10-31"}'::jsonb where id=1;
select set_config('qa.sale_counts','{"basic1":0,"basic12":2,"basic24":0,"allIn1":0,"allIn12":0,"allIn24":0,"fifi1":0,"fifi12":0,"fifi24":0,"aktion":1}',true);
do $$declare who text; uid uuid;begin
 foreach who in array array['salesdesk','salesmanager'] loop
  uid:=gen_random_uuid();perform set_config('qa.'||who,uid::text,true);
  insert into cockpit_private.approvals(email,name,role,club_ids) values(who||'@users.topsports.invalid','QA '||who,case when who='salesmanager' then 'manager' else 'desk' end,array['reutlingen']);
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(uid,who||'@users.topsports.invalid',now(),'{"cockpit_managed":true}');
  insert into auth.sessions(id,user_id,created_at,updated_at) values(uid,uid,now(),now());
 end loop;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.salesdesk'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.salesdesk'),'session_id',current_setting('qa.salesdesk'))::text,true);
set local role authenticated;
do $$declare p jsonb;result jsonb; i integer;begin
 for i in 1..3 loop
  p:=jsonb_build_object('id',gen_random_uuid(),'clubId','reutlingen','signedOn','2026-11-09','employeeName',case when i<3 then 'Anna  Beispiel' else 'Tom Muster' end,'counts',current_setting('qa.sale_counts')::jsonb,'online',0);
  perform public.cockpit_api('sale.save',p);
  result:=public.cockpit_api('sale.save',p);if result->>'replayed'<>'true' then raise exception 'FAIL retry duplicated';end if;
 end loop;
 perform set_config('qa.sale_payload',p::text,true);
 result:=public.cockpit_api('sales','{"clubId":"reutlingen","signedOn":"2026-11-09"}');
 if jsonb_array_length(result->'entries')<>3 or not(result->'names' @> '["Anna Beispiel","Tom Muster"]') then raise exception 'FAIL multiple employees/suggestions';end if;
 if (select sum((v->>'total')::integer) from jsonb_array_elements(result->'entries') v)<>9 then raise exception 'FAIL sale sum';end if;
 perform set_config('qa.sale_sources',(select jsonb_agg(jsonb_build_object('id',v->>'id','version',v->'version'))::text from jsonb_array_elements(result->'entries') v),true);
 result:=public.cockpit_api('statistics','{"period":"2026-11"}');
 if coalesce((result->'snapshot'->'entryCounts'->>'reutlingen')::integer,0)<>0 then raise exception 'FAIL sale counted before CÜ';end if;
 begin perform public.cockpit_api('sales','{"clubId":"echterdingen"}');raise exception 'FAIL foreign sales read';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('sale.save',p||'{"clubId":"echterdingen"}');raise exception 'FAIL foreign sales write';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('shift.save',p||'{"version":1}');raise exception 'FAIL legacy overwrite';exception when insufficient_privilege then null;end;
 begin perform public.cockpit_api('sale.save',p||'{"employeeName":"Other Person"}');raise exception 'FAIL changed retry';exception when serialization_failure then null;end;
 begin perform public.cockpit_api('sale.save',p||jsonb_build_object('id',gen_random_uuid(),'online',1));raise exception 'FAIL online subset';exception when raise_exception then if sqlerrm='FAIL online subset' then raise;end if;end;
 begin perform public.cockpit_api('sale.save',p||jsonb_build_object('id',gen_random_uuid(),'signedOn','2099-01-01'));raise exception 'FAIL future sale';exception when raise_exception then if sqlerrm='FAIL future sale' then raise;end if;end;
 begin perform public.cockpit_api('sale.save',p||jsonb_build_object('id',gen_random_uuid(),'employeeName',''));raise exception 'FAIL missing employee';exception when raise_exception then if sqlerrm='FAIL missing employee' then raise;end if;end;
 perform set_config('qa.sale_report',jsonb_build_object('id',gen_random_uuid(),'clubId','reutlingen','signedOn','2026-11-09','counts',current_setting('qa.sale_counts')::jsonb||'{"basic12":6,"aktion":3}','online',0,'firstName','QA','lastName','Manager','confirmed',true,'shiftSources',current_setting('qa.sale_sources')::jsonb)::text,true);
 begin perform public.cockpit_api('report.save',current_setting('qa.sale_report')::jsonb);raise exception 'FAIL desk import';exception when insufficient_privilege then null;end;
 begin perform 1 from cockpit_private.shifts;raise exception 'FAIL direct table read';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.salesmanager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.salesmanager'),'session_id',current_setting('qa.salesmanager'))::text,true);
do $$declare result jsonb; p jsonb:=current_setting('qa.sale_report')::jsonb;begin
 result:=public.cockpit_api('shifts','{"clubId":"reutlingen","signedOn":"2026-11-09"}');if jsonb_array_length(result->'entries')<>3 then raise exception 'FAIL existing import missing sales';end if;
 begin perform public.cockpit_api('report.save',p||'{"signedOn":"2026-11-10"}');raise exception 'FAIL different day';exception when insufficient_privilege then null;end;
 perform public.cockpit_api('report.save',p);perform public.cockpit_api('report.save',p);
 result:=public.cockpit_api('statistics','{"period":"2026-11"}');if (result->'snapshot'->'entryCounts'->>'reutlingen')::integer<>9 then raise exception 'FAIL imported total';end if;
 result:=public.cockpit_api('sales','{"clubId":"reutlingen","signedOn":"2026-11-09"}');if jsonb_array_length(result->'entries')<>3 then raise exception 'FAIL imported sales disappeared';end if;
 begin perform public.cockpit_api('report.save',p||jsonb_build_object('id',gen_random_uuid()));raise exception 'FAIL duplicate import';exception when serialization_failure then null;end;
end $$;
reset role;
set constraints all immediate;
select 'PASS multiple employees on one login, retry protection, locations, dates, validation, admin/manager CÜ import and no double counting' as result;
rollback;
