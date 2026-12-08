-- Exercise the real GoTrue admin order and the deferred registration boundary.
-- No persisted accounts, passwords or sessions: the entire test rolls back.
begin;
insert into cockpit_private.approvals(email,name,role,club_ids)
values('qa-create-order@users.topsports.invalid','QA order','desk',array['nuertingen']),
      ('qa-create-forged@users.topsports.invalid','QA forged','desk',array['nuertingen']);
do $$
declare test_id uuid:=gen_random_uuid();
begin
 -- This is the order in Supabase Auth adminUserCreate, including confirmation.
 insert into auth.users(id,email,raw_app_meta_data)
 values(test_id,'qa-create-order@users.topsports.invalid','{"provider":"email","providers":["email"]}');
 update auth.users set raw_app_meta_data=raw_app_meta_data||'{"cockpit_managed":true}'::jsonb where id=test_id;
 update auth.users set email_confirmed_at=now() where id=test_id;
 set constraints all immediate;
 if not exists(select 1 from cockpit_private.access where user_id=test_id and role='desk' and club_ids=array['nuertingen'])
 then raise exception 'FAIL admin order did not activate approved access'; end if;
 if exists(select 1 from cockpit_private.approvals where email='qa-create-order@users.topsports.invalid')
 then raise exception 'FAIL approval not consumed'; end if;
 set constraints all deferred;
 begin
  insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
  values(gen_random_uuid(),'qa-create-forged@users.topsports.invalid',now(),'{"cockpit_managed":true,"role":"admin"}');
  -- Even if signup confirms immediately, it cannot COMMIT access without the
  -- server-only marker. An exception rolls back the activation and approval.
  set constraints all immediate;
  raise exception 'FAIL forged signup committed';
 exception when insufficient_privilege then null; end;
 if not exists(select 1 from cockpit_private.approvals where email='qa-create-forged@users.topsports.invalid')
 or exists(select 1 from auth.users where email='qa-create-forged@users.topsports.invalid')
 then raise exception 'FAIL forged signup was not rolled back'; end if;
 begin
  insert into auth.users(id,email,raw_app_meta_data)
  values(gen_random_uuid(),'qa-no-approval@users.topsports.invalid','{"cockpit_managed":true}');
  raise exception 'FAIL missing approval accepted';
 exception when insufficient_privilege then null; end;
 set constraints all immediate;
end $$;
select 'PASS: admin create order, approved scope, forged signup rollback and missing approval rejection' as result;
rollback;
