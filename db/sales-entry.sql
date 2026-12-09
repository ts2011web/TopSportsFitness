-- Each sale is an immutable, independently importable shift record.
-- Existing employee/day protocols and their report links remain intact.
alter table cockpit_private.shifts add column entry_kind text not null default 'shift'
 check(entry_kind in ('shift','sale'));
alter table cockpit_private.shifts drop constraint shifts_club_id_signed_on_user_id_key;
create unique index shifts_legacy_employee_day on cockpit_private.shifts(club_id,signed_on,user_id) where entry_kind='shift';

alter function cockpit_private.api(text,jsonb) rename to api_protocols;
revoke all on function cockpit_private.api_protocols(text,jsonb) from public,anon,authenticated;
create function cockpit_private.api(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); a cockpit_private.access; s cockpit_private.settings;
 cid text; day date; rid uuid; employee text; cs jsonb; n integer; online_n integer;
 result jsonb; suggestions jsonb; existing cockpit_private.shifts; saved cockpit_private.shifts;
begin
 if action not in ('sales','sale.save','shift.save') then return cockpit_private.api_protocols(action,payload); end if;
 perform cockpit_private.api_accounts('session.status','{}');
 select * into a from cockpit_private.access where user_id=uid and active;
 if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>70000 then raise exception 'Ungültige Anfrage.'; end if;
 if action='shift.save' then
  if exists(select 1 from cockpit_private.shifts where id=(payload->>'id')::uuid and entry_kind='sale')
  then raise exception 'Einzelverkäufe können nicht als Schichtprotokoll überschrieben werden.' using errcode='42501';end if;
  return cockpit_private.api_protocols(action,payload);
 end if;
 select * into s from cockpit_private.settings where id=1;
 cid:=nullif(payload->>'clubId','');
 if cid is not null and (not exists(select 1 from jsonb_array_elements(s.config->'clubs') v where v->>'id'=cid)
    or (a.role<>'admin' and not(cid=any(a.club_ids)))) then raise exception 'Für diesen Standort fehlt die Berechtigung.' using errcode='42501';end if;
 day:=coalesce((payload->>'signedOn')::date,(now() at time zone 'Europe/Berlin')::date);
 if action='sales' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'clubId',club_id,'signedOn',signed_on,
   'employeeName',employee_name,'counts','{"aktion":0}'::jsonb||counts,'online',online,'total',total,
   'version',version,'reportId',report_id,'updatedAt',updated_at,'own',user_id=uid) order by created_at,id),'[]') into result
  from cockpit_private.shifts where signed_on=day and (cid is null or club_id=cid) and (a.role='admin' or club_id=any(a.club_ids));
  -- Name suggestions are scoped to one explicitly selected club.
  select coalesce(jsonb_agg(employee_name order by employee_name),'[]') into suggestions from
   (select distinct on(lower(employee_name)) employee_name from cockpit_private.shifts
    where club_id=cid and (a.role='admin' or club_id=any(a.club_ids))
    order by lower(employee_name),updated_at desc limit 200) names;
  return jsonb_build_object('entries',result,'names',suggestions,'signedOn',day);
 end if;
 if cid is null then raise exception 'Bitte zuerst einen Standort auswählen.';end if;
 rid:=(payload->>'id')::uuid;
 employee:=regexp_replace(trim(normalize(payload->>'employeeName')),'\s+',' ','g');
 cs:=payload->'counts'; n:=cockpit_private.validate_counts(cs);
 if rid is null or employee is null or length(employee) not between 3 and 160 or employee !~ '\S+ \S+'
    or n=0 or jsonb_typeof(payload->'online') is distinct from 'number' or payload->>'online' !~ '^[0-9]{1,5}$'
 then raise exception 'Vor- und Nachnamen, mindestens einen Verkauf und gültige Zahlen angeben.';end if;
 online_n:=(payload->>'online')::integer;
 if online_n>n then raise exception 'Online ist bereits in der Gesamtzahl enthalten.';end if;
 -- Use the same lock order as CÜ imports. A retry never adds a second sale.
 select * into s from cockpit_private.settings where id=1 for update;
 perform pg_advisory_xact_lock(hashtextextended('cockpit-day:'||cid||':'||day::text,0));
 select * into existing from cockpit_private.shifts where id=rid;
 if existing.id is not null then
  if existing.entry_kind='sale' and existing.user_id=uid and existing.club_id=cid and existing.signed_on=day
     and existing.employee_name=employee and existing.counts=cs and existing.online=online_n
  then return jsonb_build_object('saved',true,'replayed',true,'id',rid);end if;
  raise exception 'Diese Buchung wurde bereits mit anderen Angaben gespeichert.' using errcode='40001';
 end if;
 perform cockpit_private.reporting_config(day);
 insert into cockpit_private.shifts(id,club_id,signed_on,user_id,employee_name,counts,online,total,entry_kind)
 values(rid,cid,day,uid,employee,cs,online_n,n,'sale') returning * into saved;
 insert into cockpit_private.audit(actor,action,after_value) values(uid,action,to_jsonb(saved));
 return jsonb_build_object('saved',true,'id',rid);
end $$;
revoke all on function cockpit_private.api(text,jsonb) from public,anon;
grant execute on function cockpit_private.api(text,jsonb) to authenticated;

-- Preserve the existing import flow, with capacity for individual sales.
do $$declare definition text;cfg jsonb;begin
 definition:=pg_get_functiondef('cockpit_private.api_protocols(text,jsonb)'::regprocedure);
 definition:=replace(definition,'jsonb_array_length(sources)>100','jsonb_array_length(sources)>500');
 execute definition;
 select config into cfg from cockpit_private.settings where id=1 for update;
 cfg:=jsonb_set(cfg,'{tools}',(select jsonb_agg(case when v->>'kind'='shifts' and v->>'name'='Schichtprotokoll'
  then v||jsonb_build_object('name','Verkauf erfassen','description','Mitgliedschaften schnell für Mitarbeiter buchen','icon','contracts') else v end order by ord)
  from jsonb_array_elements(cfg->'tools') with ordinality t(v,ord)));
 update cockpit_private.settings set config=cfg,revision=revision+1,updated_at=now() where id=1;
end $$;
