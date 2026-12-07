-- Apply after roles-partners-sessions.sql. No real email addresses are used for login.
-- The internal Auth identifier is deterministic, never a mailbox.
create or replace function cockpit_private.require_managed_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.raw_app_meta_data->>'cockpit_managed' is distinct from 'true'
    or new.email is null or new.email !~ '^[a-z0-9][a-z0-9._-]{2,39}@users[.]topsports[.]invalid$'
    or not exists(select 1 from cockpit_private.approvals where email=new.email for update)
 then raise exception 'Zugänge werden ausschließlich durch die Verwaltung angelegt.' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function cockpit_private.require_managed_user() from public,anon,authenticated;
create trigger cockpit_require_managed_user before insert on auth.users
for each row execute function cockpit_private.require_managed_user();

alter function cockpit_private.api(text,jsonb) rename to api_roles;
revoke all on function cockpit_private.api_roles(text,jsonb) from public,anon,authenticated;
create function cockpit_private.api(action text,payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; username text; target uuid; status jsonb;
begin
 if action not in ('access.list','access.save','access.revoke_sessions') then
  return cockpit_private.api_roles(action,payload);
 end if;
 status:=cockpit_private.api_roles('session.status','{}');
 if status->>'role'<>'admin' then raise exception 'Nur für Admins.' using errcode='42501'; end if;
 if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>70000 then raise exception 'Ungültige Anfrage.'; end if;
 if action='access.list' then
  result:=cockpit_private.api_roles(action,payload);
  return jsonb_build_object(
   'users',(select coalesce(jsonb_agg((v-'email')||jsonb_build_object('username',split_part(v->>'email','@',1))),'[]') from jsonb_array_elements(result->'users') v),
   'pending',(select coalesce(jsonb_agg((v-'email')||jsonb_build_object('username',split_part(v->>'email','@',1))),'[]') from jsonb_array_elements(result->'pending') v));
 end if;
 if action='access.revoke_sessions' then
  target:=(payload->>'id')::uuid;
  if not exists(select 1 from cockpit_private.access where user_id=target) then raise exception 'Zugang nicht gefunden.'; end if;
  insert into cockpit_private.sessions(session_id,user_id,last_activity,ended)
  select id,user_id,created_at,true from auth.sessions where user_id=target
  on conflict(session_id) do update set ended=true;
  insert into cockpit_private.audit(actor,action,after_value) values(auth.uid(),'access.password_reset',jsonb_build_object('userId',target));
  return jsonb_build_object('saved',true);
 end if;
 username:=lower(trim(payload->>'username'));
 if username is null or username !~ '^[a-z0-9][a-z0-9._-]{2,39}$' then raise exception 'Nutzername: 3–40 Zeichen, Buchstaben a–z, Zahlen, Punkt, Bindestrich oder Unterstrich.'; end if;
 if payload ? 'id' and not exists(select 1 from auth.users where id=(payload->>'id')::uuid and email=username||'@users.topsports.invalid') then raise exception 'Der Nutzername eines bestehenden Zugangs kann nicht verändert werden.'; end if;
 return cockpit_private.api_roles(action,(payload-'username'-'password')||jsonb_build_object('email',username||'@users.topsports.invalid'));
end $$;
revoke all on function cockpit_private.api(text,jsonb) from public,anon;
grant execute on function cockpit_private.api(text,jsonb) to authenticated;
-- Replace the unused email bootstrap approval; no accounts existed at migration time.
delete from cockpit_private.approvals where email='ts2011web@gmail.com';
insert into cockpit_private.approvals(email,name,role,club_ids)
values('admin@users.topsports.invalid','TOP SPORTS Verwaltung','admin','{}') on conflict do nothing;
