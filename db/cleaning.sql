create table cockpit_private.cleaning_tasks(
 id uuid primary key default gen_random_uuid(), club_id text not null,
 title text not null check(length(trim(title)) between 1 and 150),
 weekday int check(weekday between 1 and 7), starts date not null, ends date,
 created_by uuid not null, check(ends is null or ends>=starts)
);
create index cleaning_schedule on cockpit_private.cleaning_tasks(club_id,starts,ends);
create table cockpit_private.cleaning_done(
 task_id uuid references cockpit_private.cleaning_tasks(id), day date not null,
 initials text not null check(initials ~ '^[A-ZÄÖÜ]{1,6}$'),
 done_at timestamptz not null default now(),done_by uuid not null,primary key(task_id,day)
);
alter table cockpit_private.cleaning_tasks enable row level security;
alter table cockpit_private.cleaning_done enable row level security;
revoke all on cockpit_private.cleaning_tasks,cockpit_private.cleaning_done from public,anon,authenticated;

create function cockpit_private.cleaning(p jsonb) returns jsonb language plpgsql set search_path='' as $$
declare
 a cockpit_private.access; cid text:=p->>'clubId'; op text:=p->>'op';
 today date:=(now() at time zone 'Europe/Berlin')::date; target date; t cockpit_private.cleaning_tasks;
 label text:=trim(p->>'title'); initials_value text:=upper(trim(p->>'initials'));
 w int; items jsonb;
begin
 perform cockpit_private.api_accounts('session.status','{}');
 select * into a from cockpit_private.access where user_id=auth.uid() and active;
 if not found or a.role not in ('manager','admin','desk') or
 (a.role<>'admin' and not coalesce(cid=any(a.club_ids),false))
 or not exists(select from cockpit_private.settings s,jsonb_array_elements(s.config->'clubs') c where s.id=1 and c->>'id'=cid)
 then raise exception 'Kein Zugriff auf diesen Standort.' using errcode='42501';end if;
 if op is null or op not in ('today','complete','week','add','stop','history') or octet_length(p::text)>4096 then raise exception 'Ungültige Anfrage.';end if;
 if op not in ('today','complete') and a.role not in ('manager','admin') then raise exception 'Nur für Clubleitung und Admin.' using errcode='42501';end if;
 if op='add' then
  if label is null or label !~ '[^[:space:]]' or length(label)>150 then raise exception 'Bitte eine Aufgabe eingeben.';end if;
  if p->>'mode'='once' then
   target:=(p->>'date')::date;
   if target is null or target<today or target>today+3650 then raise exception 'Bitte ein Datum ab heute wählen.';end if;
   insert into cockpit_private.cleaning_tasks(club_id,title,starts,created_by) values(cid,label,target,a.user_id);
  elsif p->>'mode'='weekly' and jsonb_typeof(p->'days')='array' and jsonb_array_length(p->'days') between 1 and 7 then
   for w in select distinct value::int from jsonb_array_elements_text(p->'days') loop
    if w is null or w not between 1 and 7 then raise exception 'Wochentag prüfen.';end if;
    insert into cockpit_private.cleaning_tasks(club_id,title,weekday,starts,created_by) values(cid,label,w,today,a.user_id);
   end loop;
  else raise exception 'Bitte Wochentage auswählen.';end if;
 elsif op in ('stop','complete') then
  select * into t from cockpit_private.cleaning_tasks where id=(p->>'id')::uuid and club_id=cid and ends is null for update;
  if not found then raise exception 'Aufgabe nicht mehr verfügbar. Bitte aktualisieren.';end if;
  if op='stop' then
   update cockpit_private.cleaning_tasks set ends=greatest(today,starts) where id=t.id;
  else
   if (p->>'date')::date is distinct from today or today<t.starts or
    (t.weekday is null and t.starts<>today) or t.weekday<>extract(isodow from today)
    then raise exception 'Die Aufgabe ist heute nicht fällig. Bitte aktualisieren.';end if;
   if initials_value is null or initials_value !~ '^[A-ZÄÖÜ]{1,6}$' then raise exception 'Kürzel mit 1 bis 6 Buchstaben eingeben.';end if;
   insert into cockpit_private.cleaning_done(task_id,day,initials,done_by) values(t.id,today,initials_value,a.user_id) on conflict do nothing;
   if not found then raise exception 'Bereits erledigt. Bitte aktualisieren.';end if;
  end if;
 end if;
 if op in ('week','add','stop') then
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'weekday',x.weekday,'date',x.starts) order by x.weekday,x.starts,x.title),'[]') into items
  from cockpit_private.cleaning_tasks x where x.club_id=cid and x.ends is null and (x.weekday is not null or x.starts>=today);
  return jsonb_build_object('day',today,'items',items);
 end if;
 target:=case when op='history' then (p->>'date')::date else today end;
 if target is null or target>today or target<date '2000-01-01' then raise exception 'Datum prüfen.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'weekday',x.weekday,'done',d.task_id is not null)||
 case when op='history' then jsonb_build_object('initials',d.initials,'time',to_char(d.done_at at time zone 'Europe/Berlin','HH24:MI')) else '{}'::jsonb end
 order by d.done_at nulls first,x.title),'[]') into items
 from cockpit_private.cleaning_tasks x left join cockpit_private.cleaning_done d on d.task_id=x.id and d.day=target
 where x.club_id=cid and x.starts<=target and (x.ends is null or target<x.ends or d.task_id is not null)
 and (x.weekday=extract(isodow from target) or (x.weekday is null and x.starts=target));
 return jsonb_build_object('day',target,'items',items);
end $$;
revoke all on function cockpit_private.cleaning(jsonb) from public,anon,authenticated;
do $$declare f text:=pg_get_functiondef('cockpit_private.api(text,jsonb)'::regprocedure);begin
 if position('if action=''admin.month'' then' in f)=0 then raise exception 'Unexpected API';end if;
 execute replace(f,'if action=''admin.month'' then','if action=''cleaning'' then return cockpit_private.cleaning(payload);end if;
 if action=''admin.month'' then');
end $$;
do $$begin
 perform 1 from cockpit_private.settings where id=1 for update;
 update cockpit_private.management_tiles set tools=tools||'[{"id":"cleaning","kind":"link","url":"","name":"Reinigungsplan","description":"Wochenvorlage, einmalige Aufgaben und Tagesprotokoll","icon":"tasks","color":"teal"}]'::jsonb where singleton and not exists(select from jsonb_array_elements(tools) x where x->>'id'='cleaning');
 perform cockpit_private.validate_config(jsonb_set(s.config,'{tools}',m.tools)) from cockpit_private.settings s cross join cockpit_private.management_tiles m where s.id=1;
 update cockpit_private.settings set revision=revision+1,updated_at=now() where id=1;
end $$;