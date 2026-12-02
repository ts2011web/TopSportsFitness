-- Upgrade after supabase-schema.sql. Apply atomically, once; no example partner data.
begin;
alter table cockpit_private.access drop constraint access_role_check;
alter table cockpit_private.approvals drop constraint approvals_role_check;
update cockpit_private.access set role='desk' where role='employee';
update cockpit_private.approvals set role='desk' where role='employee';
alter table cockpit_private.access add constraint access_role_check check(role in ('desk','manager','admin'));
alter table cockpit_private.approvals add constraint approvals_role_check check(role in ('desk','manager','admin'));

create table cockpit_private.sessions (
 session_id uuid primary key references auth.sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 last_activity timestamptz not null, ended boolean not null default false
);
alter table cockpit_private.sessions enable row level security;
revoke all on cockpit_private.sessions from public,anon,authenticated;

create table cockpit_private.partners (
 id uuid primary key, club_id text not null,
 kind text not null check(kind in ('company','association')),
 name text not null check(length(name) between 1 and 160),
 conditions text not null default '' check(length(conditions)<=3000),
 contact_name text not null default '' check(length(contact_name)<=160),
 contact_email text not null default '' check(length(contact_email)<=254),
 contact_phone text not null default '' check(length(contact_phone)<=80),
 notes text not null default '' check(length(notes)<=4000),
 active boolean not null default true, version integer not null default 1,
 updated_at timestamptz not null default now(), updated_by uuid not null references auth.users(id)
);
create index partners_club_kind on cockpit_private.partners(club_id,kind);
alter table cockpit_private.partners enable row level security;
revoke all on cockpit_private.partners from public,anon,authenticated;

-- Preserve the existing CÜ/config API, with the three roles and explicit role output.
do $upgrade$
declare definition text;
begin
 definition:=pg_get_functiondef('cockpit_private.api(text,jsonb)'::regprocedure);
 if position('api_core' in definition)>0 then raise exception 'Upgrade already applied'; end if;
 definition:=replace(definition,'FUNCTION cockpit_private.api(', 'FUNCTION cockpit_private.api_core(');
 definition:=replace(definition,'''admin'',''employee''','''admin'',''desk'',''manager''');
 definition:=replace(definition,'role_name=''employee''','role_name<>''admin''');
 definition:=replace(definition,'''userName'',a.name','''userName'',a.name,''role'',a.role');
 definition:=replace(definition,chr(92)||chr(92)||'.',chr(92)||'.');
 execute definition;
end $upgrade$;
revoke all on function cockpit_private.api_core(text,jsonb) from public,anon,authenticated;

create or replace function cockpit_private.api(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); sid uuid; started timestamptz; live_session cockpit_private.sessions;
 a cockpit_private.access; cfg jsonb; cid text; rid uuid; oldp cockpit_private.partners; p cockpit_private.partners;
 k text; result jsonb; details boolean; age_ms numeric;
begin
 if uid is null or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null and (banned_until is null or banned_until<now())) then raise exception 'Bitte anmelden.' using errcode='PT401'; end if;
 select * into a from cockpit_private.access where user_id=uid and active;
 if not found then raise exception 'Dein Zugang ist nicht freigegeben.' using errcode='42501'; end if;
 if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>70000 then raise exception 'Ungültige Anfrage.'; end if;
 sid:=nullif(auth.jwt()->>'session_id','')::uuid;
 select created_at into started from auth.sessions where id=sid and user_id=uid;
 if started is null then raise exception 'Bitte erneut anmelden.' using errcode='PT401'; end if;
 insert into cockpit_private.sessions(session_id,user_id,last_activity) values(sid,uid,started) on conflict do nothing;
 select * into live_session from cockpit_private.sessions where session_id=sid and user_id=uid for update;
 if live_session.ended or live_session.last_activity<=clock_timestamp()-interval '60 minutes' then raise exception 'Sitzung nach 60 Minuten Inaktivität abgelaufen. Bitte erneut anmelden.' using errcode='PT401'; end if;
 if action='session.end' then
  update cockpit_private.sessions set ended=true where session_id=sid;
  return jsonb_build_object('ended',true);
 elsif action='session.touch' then
  if jsonb_typeof(payload->'idleMs') is distinct from 'number' then raise exception 'Aktivität fehlt.'; end if;
  age_ms:=(payload->>'idleMs')::numeric;
  if age_ms<0 or age_ms>=3600000 then raise exception 'Aktivität abgelaufen.' using errcode='PT401'; end if;
  update cockpit_private.sessions set last_activity=greatest(last_activity,clock_timestamp()-age_ms*interval '1 millisecond') where session_id=sid;
  return jsonb_build_object('active',true);
 elsif action='session.status' then
  return jsonb_build_object('active',true,'role',a.role);
 end if;

 if action='access.save' then
  if a.role<>'admin' then raise exception 'Nur für Admins.' using errcode='42501'; end if;
  if not(payload ?& array['email','name','role','clubIds','active']) then raise exception 'Zugangsdaten fehlen.'; end if;
  foreach k in array array['email','name','role'] loop
   if jsonb_typeof(payload->k) is distinct from 'string' then raise exception 'Zugangsdaten prüfen.'; end if;
  end loop;
  if jsonb_typeof(payload->'clubIds') is distinct from 'array' or jsonb_typeof(payload->'active') is distinct from 'boolean' then raise exception 'Standorte und Freigabe prüfen.'; end if;
  if exists(select 1 from jsonb_array_elements(payload->'clubIds') v where jsonb_typeof(v)<>'string') then raise exception 'Standortkennungen prüfen.'; end if;
 end if;

 if action not in ('partners','partner.save') then return cockpit_private.api_core(action,payload); end if;
 select config into cfg from cockpit_private.settings where id=1;
 cid:=payload->>'clubId';
 if cid is null or not exists(select 1 from jsonb_array_elements(cfg->'clubs') v where v->>'id'=cid) or (a.role<>'admin' and not(cid=any(a.club_ids))) then raise exception 'Für diesen Standort fehlt die Berechtigung.' using errcode='42501'; end if;
 details:=a.role in ('admin','manager');
 if action='partners' then
  -- Theke never receives contact fields or internal notes, even via direct RPC.
  select coalesce(jsonb_agg(
   jsonb_build_object('id',id,'clubId',club_id,'kind',kind,'name',name,'conditions',conditions,'active',active,'version',version)
   || case when details then jsonb_build_object('contactName',contact_name,'contactEmail',contact_email,'contactPhone',contact_phone,'notes',notes) else '{}'::jsonb end
   order by name,id),'[]') into result from cockpit_private.partners where club_id=cid and (active or details);
  return jsonb_build_object('partners',result,'canManage',details);
 end if;
 if not details then raise exception 'Partnerpflege ist nur für Clubleitung und Admin möglich.' using errcode='42501'; end if;
 foreach k in array array['id','kind','name','conditions','contactName','contactEmail','contactPhone','notes'] loop
  if jsonb_typeof(payload->k) is distinct from 'string' then raise exception 'Partnerangaben fehlen.'; end if;
 end loop;
 if jsonb_typeof(payload->'active') is distinct from 'boolean' or jsonb_typeof(payload->'version') is distinct from 'number' or payload->>'version' !~ '^[0-9]{1,9}$' then raise exception 'Partnerstatus und Version prüfen.'; end if;
 if payload->>'kind' not in ('company','association') or length(trim(payload->>'name')) not between 1 and 160 or length(payload->>'conditions')>3000 or length(payload->>'contactName')>160 or length(payload->>'contactEmail')>254 or length(payload->>'contactPhone')>80 or length(payload->>'notes')>4000 then raise exception 'Partnerangaben prüfen.'; end if;
 if payload->>'contactEmail'<>'' and payload->>'contactEmail' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'E-Mail-Adresse prüfen.'; end if;
 rid:=(payload->>'id')::uuid;
 select * into oldp from cockpit_private.partners where id=rid for update;
 if found then
  if oldp.club_id<>cid then raise exception 'Standort einer Kooperation darf nicht verändert werden.' using errcode='42501'; end if;
  if (payload->>'version')::integer<>oldp.version then raise exception 'Partner wurde zwischenzeitlich geändert. Bitte neu laden.' using errcode='40001'; end if;
 else
  if (payload->>'version')::integer<>0 then raise exception 'Partner nicht gefunden. Bitte neu laden.' using errcode='40001'; end if;
 end if;
 if oldp.id is null then
  insert into cockpit_private.partners(id,club_id,kind,name,conditions,contact_name,contact_email,contact_phone,notes,active,updated_by)
  values(rid,cid,payload->>'kind',trim(payload->>'name'),payload->>'conditions',payload->>'contactName',payload->>'contactEmail',payload->>'contactPhone',payload->>'notes',(payload->>'active')::boolean,uid) returning * into p;
 else
  update cockpit_private.partners set kind=payload->>'kind',name=trim(payload->>'name'),conditions=payload->>'conditions',contact_name=payload->>'contactName',contact_email=payload->>'contactEmail',contact_phone=payload->>'contactPhone',notes=payload->>'notes',active=(payload->>'active')::boolean,version=version+1,updated_at=now(),updated_by=uid where id=rid returning * into p;
 end if;
 insert into cockpit_private.audit(actor,action,before_value,after_value) values(uid,action,case when oldp.id is not null then to_jsonb(oldp) end,to_jsonb(p));
 return jsonb_build_object('saved',true,'version',p.version);
end $$;
revoke all on function cockpit_private.api(text,jsonb) from public,anon;
grant execute on function cockpit_private.api(text,jsonb) to authenticated;
commit;
