-- All users, settings and records below are isolated fixtures and roll back.
begin;
do $$declare who text; uid uuid;begin
 foreach who in array array['monthadmin','monthmanager','monthdesk'] loop
  uid:=gen_random_uuid();perform set_config('qa.'||who,uid::text,true);
  insert into cockpit_private.approvals(email,name,role,club_ids) values(who||'@users.topsports.invalid','QA '||who,
   case when who='monthadmin' then 'admin' when who='monthmanager' then 'manager' else 'desk' end,array['qa-month-one']);
  insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(uid,who||'@users.topsports.invalid',now(),'{"cockpit_managed":true}');
  insert into auth.sessions(id,user_id,created_at,updated_at) values(uid,uid,now(),now());
 end loop;
end $$;
update cockpit_private.settings set config=jsonb_set(config,'{clubs}','[{"id":"qa-month-one","name":"QA Club One","contracts":0,"target":0,"departures":0},{"id":"qa-month-two","name":"QA Club Two","contracts":0,"target":0,"departures":0}]') where id=1;
insert into cockpit_private.months(period,config) select '2026-11',config||'{"period":"2026-11","asOf":"2026-11-02"}' from cockpit_private.settings where id=1
 on conflict(period) do update set config=excluded.config;
select set_config('qa.month_counts','{"basic1":0,"basic12":0,"basic24":0,"allIn1":0,"allIn12":0,"allIn24":0,"fifi1":0,"fifi12":0,"fifi24":0,"aktion":0}',true);
do $$declare rid uuid:=gen_random_uuid();uid uuid:=current_setting('qa.monthadmin')::uuid;cs jsonb:=current_setting('qa.month_counts')::jsonb;begin
 insert into cockpit_private.reports(id,club_id,signed_on,counts,online,total,first_name,last_name,created_by,version)
 values(gen_random_uuid(),'qa-month-one','2026-11-03',cs,0,0,'QA','Zero',uid,1),
 (rid,'qa-month-one','2026-11-04',cs||'{"basic12":12}',2,12,'QA','Corrected',uid,2),
 (gen_random_uuid(),'qa-month-two','2026-11-04',cs||'{"aktion":7}',0,7,'QA','Other Club',uid,1);
 insert into cockpit_private.reports(id,club_id,signed_on,counts,online,total,first_name,last_name,created_by,cancelled_at)
 values(gen_random_uuid(),'qa-month-one','2026-11-05',cs||'{"basic12":9}',0,9,'QA','Cancelled',uid,now());
 insert into cockpit_private.shifts(id,club_id,signed_on,user_id,employee_name,counts,online,total,report_id,entry_kind)
 values(gen_random_uuid(),'qa-month-one','2026-11-04',uid,'QA Imported',cs||'{"basic12":4}',0,4,rid,'sale'),
 (gen_random_uuid(),'qa-month-one','2026-11-04',uid,'QA Pending',cs||'{"basic12":2}',0,2,null,'sale');
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.monthadmin'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.monthadmin'),'session_id',current_setting('qa.monthadmin'))::text,true);
set local role authenticated;
do $$declare r jsonb;c jsonb;begin
 r:=public.cockpit_api('admin.month','{"period":"2026-11"}');
 if jsonb_array_length(r->'days')<>30 or jsonb_array_length(r->'clubs')<>2 then raise exception 'FAIL full month/clubs';end if;
 c:=r->'days'->0->'clubs'->0;if c->>'status'<>'baseline' then raise exception 'FAIL baseline';end if;
 c:=r->'days'->2->'clubs'->0;if c->>'status'<>'entered' or (c->'report'->>'total')::int<>0 then raise exception 'FAIL zero report';end if;
 c:=r->'days'->3->'clubs'->0;
 if (c->'report'->>'total')::int<>12 or (c->'report'->>'version')::int<>2 or (c->>'salesTotal')::int<>6 or (c->>'pendingTotal')::int<>2 then raise exception 'FAIL corrected report/pending/double count';end if;
 if (r->'days'->3->'clubs'->1->'report'->>'total')::int<>7 then raise exception 'FAIL second club';end if;
 c:=r->'days'->4->'clubs'->0;if c->>'status'<>'cancelled' or c->'report'<>'null'::jsonb then raise exception 'FAIL cancelled report';end if;
 c:=r->'days'->5->'clubs'->0;if c->>'status'<>'missing' or c->'report'<>'null'::jsonb then raise exception 'FAIL missing report';end if;
 r:=public.cockpit_api('admin.month',jsonb_build_object('period',to_char(now() at time zone 'Europe/Berlin','YYYY-MM')));
 select cell into c from jsonb_array_elements(r->'days') d cross join lateral jsonb_array_elements(d->'clubs') cell where d->>'date'=r->>'today' limit 1;
 if c->>'status'<>'today' then raise exception 'FAIL today not overdue';end if;
 r:=public.cockpit_api('admin.month','{"period":"2099-12"}');if r->'days'->0->'clubs'->0->>'status'<>'future' then raise exception 'FAIL future';end if;
 r:=public.cockpit_api('admin.month','{"period":"2024-02"}');if jsonb_array_length(r->'days')<>29 or r->'days'->0->'clubs'->0->>'status'<>'not_started' then raise exception 'FAIL leap month or prelaunch';end if;
 begin perform public.cockpit_api('admin.month','{"period":"2026-13"}');raise exception 'FAIL invalid month';exception when raise_exception then if sqlerrm='FAIL invalid month' then raise;end if;end;
 begin perform cockpit_private.admin_month('{"period":"2026-11"}');raise exception 'FAIL direct helper access';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.monthdesk'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.monthdesk'),'session_id',current_setting('qa.monthdesk'))::text,true);
do $$begin
 begin perform public.cockpit_api('admin.month','{"period":"2026-11"}');raise exception 'FAIL desk authorization';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('qa.monthmanager'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.monthmanager'),'session_id',current_setting('qa.monthmanager'))::text,true);
do $$begin
 begin perform public.cockpit_api('admin.month','{"period":"2026-11"}');raise exception 'FAIL manager authorization';exception when insufficient_privilege then null;end;
end $$;
reset role;
update cockpit_private.access set active=false where user_id=current_setting('qa.monthadmin')::uuid;
select set_config('request.jwt.claim.sub',current_setting('qa.monthadmin'),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('qa.monthadmin'),'session_id',current_setting('qa.monthadmin'))::text,true);
set local role authenticated;
do $$begin
 begin perform public.cockpit_api('admin.month','{"period":"2026-11"}');raise exception 'FAIL inactive admin';exception when sqlstate 'PT401' or insufficient_privilege then null;end;
end $$;
reset role;
set constraints all immediate;
select 'PASS full calendar, zero/corrected/cancelled/missing CÜ, pending sales, club isolation, baseline, today/future, leap month and admin-only access' as result;
rollback;
