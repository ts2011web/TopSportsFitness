-- Store management links outside ordinary club settings and historical snapshots.
create table cockpit_private.management_tiles (
 singleton boolean primary key default true check(singleton),
 tools jsonb not null check(jsonb_typeof(tools)='array')
);
alter table cockpit_private.management_tiles enable row level security;
revoke all on cockpit_private.management_tiles from public,anon,authenticated;
insert into cockpit_private.management_tiles(tools)
select jsonb_agg(jsonb_build_object('id',id,'name',label,'description',description,'url',
 coalesce((select m.data->>'url' from cockpit_private.management_items m where m.club_id='*' and m.kind=t.id),''),
 'icon',icon,'color',color,'kind','link') order by pos)
from (values
 (1,'invoice','Trainerrechnungen','Rechnungen der Trainer aufrufen','payments','green'),
 (2,'order','Bestelllisten','Bestellungen für den Club vorbereiten','tasks','blue'),
 (3,'campaign','Kampagnenplaner','Termine, Werbematerial und Folgeaktionen planen','appointments','orange'),
 (4,'team','On- & Offboarding','Zugänge, Arbeitskleidung und Schlüssel prüfen','members','purple')
) t(pos,id,label,description,icon,color);

do $migration$
declare f text:=pg_get_functiondef('cockpit_private.api_core(text,jsonb)'::regprocedure);
begin
 if position('c:=payload->''config''; perform cockpit_private.validate_config(c);' in f)=0 or
 position('''config'',c,''revision'',s.revision' in f)=0 then raise exception 'Unexpected configuration API';end if;
 f:=replace(f,'c:=payload->''config''; perform cockpit_private.validate_config(c);',$save$
  c:=(payload->'config')-'managementTools';
  perform cockpit_private.validate_config(c);
  if (payload->'config') ? 'managementTools' then
   perform cockpit_private.validate_config(jsonb_set(c,'{tools}',payload#>'{config,managementTools}'));
   if exists(select from jsonb_array_elements(payload#>'{config,managementTools}') t where t->>'id' in ('campaign','team') and (t->>'kind'<>'link' or t->>'url'<>'')) then raise exception 'Ungültiges Management-Ziel.';end if;
   update cockpit_private.management_tiles set tools=payload#>'{config,managementTools}' where singleton;
  end if;
$save$);
 f:=replace(f,'''config'',c,''revision'',s.revision',$read$'config',case when a.role in ('admin','manager') then c||jsonb_build_object('managementTools',(select tools from cockpit_private.management_tiles where singleton)) else c end,'revision',s.revision$read$);
 execute f;
end $migration$;
-- Prevent outdated clients from overwriting migrated links.
do $$declare f text:=pg_get_functiondef('cockpit_private.management(text,jsonb)'::regprocedure);begin
 if position('cid:=''*'';' in f)=0 then raise exception 'Unexpected link API';end if;
 execute replace(f,'cid:=''*'';',$block$
  if action='management.save' then raise exception 'Bitte das Cockpit neu laden und die Kacheln unter Verwalten bearbeiten.';end if;
  return coalesce((select jsonb_agg(jsonb_build_object('data',jsonb_build_object('url',t->>'url'))) from cockpit_private.management_tiles mt cross join lateral jsonb_array_elements(mt.tools) t where t->>'id'=k and t->>'url'<>''),'[]'::jsonb);
$block$);
end $$;
do $$begin
 perform cockpit_private.validate_config(jsonb_set(s.config,'{tools}',m.tools)) from cockpit_private.settings s cross join cockpit_private.management_tiles m where s.id=1;
end $$;