-- Central shift protocols. Only approved daily reports affect statistics.
create table cockpit_private.shifts(
 id uuid primary key, club_id text not null, signed_on date not null,
 user_id uuid not null references auth.users(id), employee_name text not null,
 counts jsonb not null, online integer not null check(online>=0), total integer not null check(total>=online),
 version integer not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 report_id uuid references cockpit_private.reports(id), imported_at timestamptz,
 unique(club_id,signed_on,user_id)
);
create index shifts_day on cockpit_private.shifts(club_id,signed_on);
create index shifts_owner on cockpit_private.shifts(user_id,signed_on);
create index shifts_report on cockpit_private.shifts(report_id) where report_id is not null;
alter table cockpit_private.shifts enable row level security;
revoke all on cockpit_private.shifts from public,anon,authenticated;

create function cockpit_private.validate_counts(cs jsonb) returns integer language plpgsql set search_path='' as $$
declare k text; n integer:=0;
begin
 if jsonb_typeof(cs) is distinct from 'object' then raise exception 'Tarifzahlen fehlen.';end if;
 if (select count(*) from jsonb_object_keys(cs))<>10 then raise exception 'Alle zehn Vertragsarten angeben.';end if;
 foreach k in array array['basic1','basic12','basic24','allIn1','allIn12','allIn24','fifi1','fifi12','fifi24','aktion'] loop
  if jsonb_typeof(cs->k) is distinct from 'number' or cs->>k !~ '^[0-9]{1,4}$' then raise exception 'Tarifzahlen müssen ganze Zahlen von 0 bis 9999 sein.';end if;
  n:=n+(cs->>k)::integer;
 end loop;
 return n;
end $$;

create function cockpit_private.reporting_config(day date) returns jsonb language plpgsql set search_path='' as $$
declare cfg jsonb; current_cfg jsonb; earliest date;
begin
 select config into current_cfg from cockpit_private.settings where id=1;
 select least((current_cfg->>'period'||'-01')::date,min((period||'-01')::date)) into earliest from cockpit_private.months;
 if day is null or day<earliest or day>(now() at time zone 'Europe/Berlin')::date then raise exception 'Bitte einen gültigen Tag seit Beginn der Cockpit-Erfassung wählen. Zukünftige Tage sind nicht erlaubt.';end if;
 if to_char(day,'YYYY-MM')=current_cfg->>'period' then cfg:=current_cfg;
 else select config into cfg from cockpit_private.months where period=to_char(day,'YYYY-MM');end if;
 if cfg is null then
  cfg:=current_cfg||jsonb_build_object('period',to_char(day,'YYYY-MM'),'asOf',to_char(date_trunc('month',day)-interval '1 day','YYYY-MM-DD'),
   'clubs',(select jsonb_agg(v||'{"contracts":0,"target":0,"departures":0}'::jsonb) from jsonb_array_elements(current_cfg->'clubs') v));
 end if;
 if day<=(cfg->>'asOf')::date then raise exception 'Dieser Tag ist bereits im Ausgangsstand des Monats enthalten.';end if;
 return cfg;
end $$;

alter function cockpit_private.api(text,jsonb) rename to api_accounts;
revoke all on function cockpit_private.api_accounts(text,jsonb) from public,anon,authenticated;
create function cockpit_private.api(action text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); a cockpit_private.access; s cockpit_private.settings; cfg jsonb; state jsonb; result jsonb;
 cid text; day date; rid uuid; n integer; online_n integer; cs jsonb; reason text; k text; period text;
 sh cockpit_private.shifts; oldsh cockpit_private.shifts; r cockpit_private.reports; oldr cockpit_private.reports;
 sources jsonb; source jsonb; source_ids uuid[]:='{}'; details boolean;
begin
 if action not in ('partners','shifts','shift.save','report.save','report.correct','report.cancel','reports','report.history') then return cockpit_private.api_accounts(action,payload);end if;
 state:=cockpit_private.api_accounts('session.status','{}');
 select * into a from cockpit_private.access where user_id=uid and active;
 if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>70000 then raise exception 'Ungültige Anfrage.';end if;
 select * into s from cockpit_private.settings where id=1;
 details:=a.role in ('admin','manager');
 if action='partners' then
  cid:=nullif(payload->>'clubId','');
  if cid is not null and (not exists(select 1 from jsonb_array_elements(s.config->'clubs') v where v->>'id'=cid) or (a.role<>'admin' and not(cid=any(a.club_ids)))) then raise exception 'Für diesen Standort fehlt die Berechtigung.' using errcode='42501';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'clubId',club_id,'kind',kind,'name',name,'conditions',conditions,'active',active,'version',version)
   ||case when details then jsonb_build_object('contactName',contact_name,'contactEmail',contact_email,'contactPhone',contact_phone,'notes',notes) else '{}'::jsonb end order by name,id),'[]') into result
  from cockpit_private.partners where (cid is null or club_id=cid) and (a.role='admin' or club_id=any(a.club_ids)) and (active or details);
  return jsonb_build_object('partners',result,'canManage',details);
 end if;
 if action='report.history' then
  select * into oldr from cockpit_private.reports where id=(payload->>'id')::uuid;
  if not details or oldr.id is null or (a.role<>'admin' and not(oldr.club_id=any(a.club_ids))) then raise exception 'Keine Berechtigung für diesen Verlauf.' using errcode='42501';end if;
  return jsonb_build_object('history',(select coalesce(jsonb_agg(to_jsonb(v) order by v.created_at desc),'[]') from cockpit_private.audit v where report_id=oldr.id));
 end if;
 cid:=payload->>'clubId';
 if action='report.cancel' then select club_id into cid from cockpit_private.reports where id=(payload->>'id')::uuid;end if;
 if cid is null or not exists(select 1 from jsonb_array_elements(s.config->'clubs') v where v->>'id'=cid) or (a.role<>'admin' and not(cid=any(a.club_ids))) then raise exception 'Für diesen Standort fehlt die Berechtigung.' using errcode='42501';end if;
 if action='reports' then
  period:=coalesce(payload->>'period',s.config->>'period');
  if period !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'Ungültiger Monat.';end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'signedOn',signed_on,'total',total,'online',online,'cancelledAt',cancelled_at,'version',version,'counts',case when details then '{"aktion":0}'::jsonb||counts end,'firstName',case when details then first_name end,'lastName',case when details then last_name end) order by signed_on desc,created_at desc),'[]') into result
  from cockpit_private.reports where club_id=cid and signed_on>=(period||'-01')::date and signed_on<((period||'-01')::date+interval '1 month');
  return jsonb_build_object('entries',result);
 end if;
 day:=(payload->>'signedOn')::date;
 if action='report.cancel' then select signed_on into day from cockpit_private.reports where id=(payload->>'id')::uuid;end if;
 if day is null then raise exception 'Tag fehlt.';end if;
 if action='shifts' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'clubId',club_id,'signedOn',signed_on,'employeeName',employee_name,'counts',counts,'online',online,'total',total,'version',version,'reportId',report_id,'updatedAt',updated_at,'own',user_id=uid) order by employee_name,id),'[]') into result
  from cockpit_private.shifts where club_id=cid and signed_on=day and (details or user_id=uid);
  return jsonb_build_object('entries',result,'canImport',details);
 end if;
 select * into s from cockpit_private.settings where id=1 for update;
 -- One deterministic date lock serializes protocol edits, imports and cancellations.
 perform pg_advisory_xact_lock(hashtextextended('cockpit-day:'||cid||':'||day::text,0));
 cfg:=cockpit_private.reporting_config(day);
 if action='shift.save' then
  rid:=(payload->>'id')::uuid;cs:=payload->'counts';n:=cockpit_private.validate_counts(cs);
  if rid is null or jsonb_typeof(payload->'online') is distinct from 'number' or payload->>'online' !~ '^[0-9]{1,5}$' or jsonb_typeof(payload->'version') is distinct from 'number' or payload->>'version' !~ '^[0-9]{1,9}$' then raise exception 'Protokollangaben prüfen.';end if;
  online_n:=(payload->>'online')::integer;if online_n>n then raise exception 'Online ist ein Anteil der Gesamtzahl.';end if;
  select * into oldsh from cockpit_private.shifts where id=rid for update;
  if oldsh.id is not null then
   if oldsh.user_id<>uid or oldsh.club_id<>cid or oldsh.signed_on<>day then raise exception 'Nur das eigene Protokoll am ursprünglichen Standort und Tag kann bearbeitet werden.' using errcode='42501';end if;
   if oldsh.report_id is not null then raise exception 'Dieses Protokoll wurde bereits in eine CÜ übernommen. Korrekturen erfolgen über die Clubleitung in der CÜ.';end if;
   if oldsh.counts=cs and oldsh.online=online_n and oldsh.version=(payload->>'version')::integer+1 then return jsonb_build_object('saved',true,'version',oldsh.version,'replayed',true);end if;
   if oldsh.version<>(payload->>'version')::integer then raise exception 'Protokoll wurde zwischenzeitlich geändert. Bitte neu laden.' using errcode='40001';end if;
   update cockpit_private.shifts set counts=cs,total=n,online=online_n,version=version+1,updated_at=now() where id=rid returning * into sh;
  else
   if (payload->>'version')::integer<>0 then raise exception 'Protokoll nicht gefunden.' using errcode='40001';end if;
   insert into cockpit_private.shifts(id,club_id,signed_on,user_id,employee_name,counts,online,total) values(rid,cid,day,uid,a.name,cs,online_n,n) returning * into sh;
  end if;
  insert into cockpit_private.audit(actor,action,before_value,after_value) values(uid,action,case when oldsh.id is not null then to_jsonb(oldsh) end,to_jsonb(sh));
  return jsonb_build_object('saved',true,'version',sh.version);
 end if;
 select * into s from cockpit_private.settings where id=1 for update;
 rid:=(payload->>'id')::uuid;if rid is null then raise exception 'Meldungskennung fehlt.';end if;
 select * into oldr from cockpit_private.reports where id=rid for update;
 if action<>'report.save' then
  if not details then raise exception 'Korrekturen sind nur für Clubleitung und Admin möglich.' using errcode='42501';end if;
  if oldr.id is null or oldr.cancelled_at is not null then raise exception 'Aktive Tagesmeldung nicht gefunden.';end if;
  if oldr.club_id<>cid or oldr.signed_on<>day then raise exception 'Standort und Tag dürfen nicht verändert werden.';end if;
  if (payload->>'version')::integer is distinct from oldr.version then raise exception 'Tagesmeldung wurde zwischenzeitlich geändert. Bitte neu laden.' using errcode='40001';end if;
  reason:=trim(payload->>'reason');if reason is null or length(reason) not between 5 and 500 then raise exception 'Bitte einen Korrekturgrund mit mindestens 5 Zeichen angeben.';end if;
 end if;
 if action='report.cancel' then
  update cockpit_private.reports set cancelled_at=now(),updated_at=now(),version=version+1 where id=rid returning * into r;
  update cockpit_private.shifts set report_id=null,imported_at=null,version=version+1,updated_at=now() where report_id=rid;
 else
  cs:='{"aktion":0}'::jsonb||(payload->'counts');n:=cockpit_private.validate_counts(cs);
  if payload->>'confirmed' is distinct from 'true' or payload->>'firstName' is null or payload->>'lastName' is null or length(trim(payload->>'firstName')) not between 1 and 80 or length(trim(payload->>'lastName')) not between 1 and 80 then raise exception 'Gesamtzahl bestätigen und Vor- und Nachnamen angeben.';end if;
  if jsonb_typeof(payload->'online') is distinct from 'number' or payload->>'online' !~ '^[0-9]{1,5}$' then raise exception 'Online-Anteil prüfen.';end if;
  online_n:=(payload->>'online')::integer;if online_n>n then raise exception 'Online ist bereits in der Gesamtzahl enthalten.';end if;
  sources:=coalesce(payload->'shiftSources','[]');
  if jsonb_typeof(sources) is distinct from 'array' or jsonb_array_length(sources)>100 then raise exception 'Ungültige Protokollauswahl.';end if;
  if jsonb_array_length(sources)>0 and not details then raise exception 'Nur Clubleitung und Admin können Schichtprotokolle übernehmen.' using errcode='42501';end if;
  for source in select * from jsonb_array_elements(sources) loop
   if (source->>'id')::uuid=any(source_ids) then raise exception 'Protokoll doppelt ausgewählt.';end if;
   source_ids:=array_append(source_ids,(source->>'id')::uuid);
   select * into sh from cockpit_private.shifts where id=(source->>'id')::uuid for update;
   if sh.id is null or sh.club_id<>cid or sh.signed_on<>day then raise exception 'Protokolle müssen zum selben Standort und Tag gehören.' using errcode='42501';end if;
   if sh.report_id is not null and sh.report_id<>rid then raise exception 'Protokoll wurde bereits übernommen.' using errcode='40001';end if;
   if (source->>'version')::integer is distinct from sh.version then raise exception 'Ein Protokoll wurde geändert. Bitte die Auswahl neu laden.' using errcode='40001';end if;
  end loop;
  if action='report.save' and oldr.id is not null then
   if oldr.created_by=uid and oldr.club_id=cid and oldr.signed_on=day and ('{"aktion":0}'::jsonb||oldr.counts)=cs and oldr.online=online_n and oldr.first_name=trim(payload->>'firstName') and oldr.last_name=trim(payload->>'lastName') and oldr.cancelled_at is null and not exists(select 1 from cockpit_private.shifts where id=any(source_ids) and report_id is distinct from rid) then return jsonb_build_object('snapshot',cockpit_private.api_accounts('dashboard','{}'),'replayed',true);end if;
   raise exception 'Meldungskennung bereits verwendet.' using errcode='23505';
  end if;
  if action='report.save' and cardinality(source_ids)>0 then
   foreach k in array array['basic1','basic12','basic24','allIn1','allIn12','allIn24','fifi1','fifi12','fifi24','aktion'] loop
    if (cs->>k)::integer<(select coalesce(sum((counts->>k)::integer),0) from cockpit_private.shifts where id=any(source_ids)) then raise exception 'Tarifzahlen dürfen die importierten Protokolle nicht unterschreiten.';end if;
   end loop;
   if online_n<(select coalesce(sum(online),0) from cockpit_private.shifts where id=any(source_ids)) then raise exception 'Online-Anteil unterschreitet die importierten Protokolle.';end if;
  end if;
  if action='report.save' then
   insert into cockpit_private.reports(id,club_id,signed_on,counts,online,total,first_name,last_name,created_by) values(rid,cid,day,cs,online_n,n,trim(payload->>'firstName'),trim(payload->>'lastName'),uid) returning * into r;
  else update cockpit_private.reports set counts=cs,online=online_n,total=n,first_name=trim(payload->>'firstName'),last_name=trim(payload->>'lastName'),version=version+1,updated_at=now() where id=rid returning * into r;end if;
  update cockpit_private.shifts set report_id=rid,imported_at=now() where id=any(source_ids) and report_id is null;
 end if;
 insert into cockpit_private.months(period,config) values(cfg->>'period',cfg) on conflict do nothing;
 insert into cockpit_private.audit(actor,action,report_id,reason,before_value,after_value) values(uid,action,rid,reason,case when oldr.id is not null then to_jsonb(oldr) end,to_jsonb(r)||jsonb_build_object('importedShiftIds',source_ids));
 update cockpit_private.settings set revision=revision+1,updated_at=now() where id=1;
 return jsonb_build_object('snapshot',cockpit_private.api_accounts('dashboard','{}'));
end $$;
revoke all on function cockpit_private.validate_counts(jsonb),cockpit_private.reporting_config(date),cockpit_private.api(text,jsonb) from public,anon,authenticated;
grant execute on function cockpit_private.api(text,jsonb) to authenticated;

-- Expose the protocol as an editable tool without replacing existing club configuration.
do $$declare definition text;cfg jsonb;begin
 definition:=pg_get_functiondef('cockpit_private.validate_config(jsonb)'::regprocedure);
 definition:=replace(definition,'(''link'',''statistics'',''memberships'',''design-studio'',''partners'')','(''link'',''statistics'',''memberships'',''shifts'',''design-studio'',''partners'')');execute definition;
 select config into cfg from cockpit_private.settings where id=1 for update;
 if not exists(select 1 from jsonb_array_elements(cfg->'tools') t where t->>'kind'='shifts') then
  cfg:=jsonb_set(cfg,'{tools}',(cfg->'tools')||jsonb_build_array(jsonb_build_object('id','shift-protocol','name','Schichtprotokoll','description','Eigene Abschlüsse während der Schicht erfassen','url','','icon','tasks','color','orange','kind','shifts')));
  perform cockpit_private.validate_config(cfg);
  update cockpit_private.settings set config=cfg,revision=revision+1,updated_at=now() where id=1;
 end if;
end $$;
