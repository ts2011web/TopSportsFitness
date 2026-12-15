create table cockpit_private.management_items(
 id uuid primary key, club_id text not null, kind text not null, data jsonb not null,
 version int not null default 1, updated_at timestamptz not null default now(), updated_by uuid not null
);
alter table cockpit_private.management_items enable row level security;
revoke all on cockpit_private.management_items from public,anon,authenticated;
create index management_by_club on cockpit_private.management_items(club_id,kind,updated_at desc);
create unique index management_single_link on cockpit_private.management_items(kind) where club_id='*';
create function cockpit_private.management(action text,p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare a cockpit_private.access; cid text:=p->>'clubId'; k text:=p->>'kind'; d jsonb:=p->'data'; r uuid; result jsonb;
begin
 perform cockpit_private.api_accounts('session.status','{}');
 select * into a from cockpit_private.access where user_id=auth.uid() and active;
 if not found or a.role not in ('manager','admin') or (k not in ('invoice','order') and a.role<>'admin' and not coalesce(cid=any(a.club_ids),false))
 or (k not in ('invoice','order') and not exists(select from cockpit_private.settings s,jsonb_array_elements(s.config->'clubs') c where s.id=1 and c->>'id'=cid))
 then raise exception 'Kein Zugriff auf diesen Standort.' using errcode='42501';end if;
 if k is null or k not in ('invoice','order','campaign','team') then raise exception 'Unbekannter Bereich.';end if;
 if k in ('invoice','order') then
  cid:='*';
  if action='management.save' and (a.role<>'admin' or coalesce(d->>'url','') !~ '^https://[^/@[:space:]]+([/?#]|$)' or length(d->>'url')>2048 or jsonb_typeof(d->'url') is distinct from 'string') then raise exception 'Nur Admins können gültige HTTPS-Links speichern.';end if;
 end if;
 if action='management.list' then
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'version',version,'data',data) order by updated_at desc),'[]') into result from cockpit_private.management_items where club_id=cid and kind=k;
 return result;
 end if;
 if action<>'management.save' or jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>10000 then raise exception 'Ungültige Eingabe.';end if;
 if k in ('team','campaign') then
 if exists(select from jsonb_each(d) where jsonb_typeof(value)<>'string') or coalesce(length(trim(d->>'name')),0) not between 1 and 120
 or coalesce(d->>'date','') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then raise exception 'Name und Datum prüfen.';end if;
 perform (d->>'date')::date;
 if k='campaign' and (coalesce(d->>'weeks','') !~ '^([1-9]|[1-4][0-9]|5[0-2])$' or exists(select from unnest(array['flyer','poster','banner','rollup']) m where coalesce(d->>m,'') !~ '^[0-9]{1,7}$')) then raise exception 'Dauer und Materialmengen prüfen.';end if;
 if k='team' and (coalesce(d->>'mode','') not in ('Onboarding','Offboarding') or coalesce(d->>'checks','') !~ '^[01]{6}$') then raise exception 'Checkliste prüfen.';end if;
 else d:=jsonb_build_object('url',d->>'url');end if;
 r:=(p->>'id')::uuid;
 if (p->>'version')::int=0 then
 insert into cockpit_private.management_items(id,club_id,kind,data,updated_by) values(r,cid,k,d,a.user_id);
 else
 update cockpit_private.management_items set data=d,version=version+1,updated_at=now(),updated_by=a.user_id where id=r and club_id=cid and kind=k and version=(p->>'version')::int;
 if not found then raise exception 'Eintrag wurde geändert. Bitte neu öffnen.' using errcode='40001';end if;
 end if;
 return jsonb_build_object('saved',true);
end $$;
revoke all on function cockpit_private.management(text,jsonb) from public,anon,authenticated;
do $$declare f text:=pg_get_functiondef('cockpit_private.api(text,jsonb)'::regprocedure);begin
 if position('if action=''admin.month'' then' in f)=0 then raise exception 'Unexpected API';end if;
 execute replace(f,'if action=''admin.month'' then','if action in (''management.list'',''management.save'') then return cockpit_private.management(action,payload);end if;
 if action=''admin.month'' then');
end $$;
