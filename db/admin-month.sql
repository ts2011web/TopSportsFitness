-- Read-only admin overview. No additional table access for clients.
create function cockpit_private.admin_month(payload jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 current_cfg jsonb; cfg jsonb; p text; first_period text; start_day date; end_day date;
 today date:=(now() at time zone 'Europe/Berlin')::date; baseline date; result jsonb;
begin
 perform cockpit_private.api_accounts('session.status','{}');
 if not exists(select 1 from cockpit_private.access where user_id=auth.uid() and active and role='admin')
 then raise exception 'Die Monatsübersicht ist nur für Admins verfügbar.' using errcode='42501';end if;
 if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>1000 then raise exception 'Ungültige Anfrage.';end if;
 p:=payload->>'period';
 if p is null or p !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'Bitte einen gültigen Monat auswählen.';end if;
 start_day:=(p||'-01')::date; end_day:=(start_day+interval '1 month')::date;
 select config into current_cfg from cockpit_private.settings where id=1;
 select least(current_cfg->>'period',min(period)) into first_period from cockpit_private.months;
 if p=current_cfg->>'period' then cfg:=current_cfg;
 else select config into cfg from cockpit_private.months where period=p;end if;
 baseline:=coalesce((cfg->>'asOf')::date,start_day-1);
 -- An unconfigured intermediate month follows reporting_config: current clubs, no baseline.
 cfg:=coalesce(cfg,current_cfg);
 with clubs as (
  select v->>'id' id,v->>'name' name,ord from jsonb_array_elements(cfg->'clubs') with ordinality t(v,ord)
 ), calendar as (
  select start_day+i as day from generate_series(0,end_day-start_day-1) i
 ), bookings as (
  select sh.club_id,sh.signed_on,sum(sh.total) as total,count(*) as amount,
   coalesce(sum(sh.total) filter(where sh.report_id is null or linked.cancelled_at is not null),0) as pending
  from cockpit_private.shifts sh left join cockpit_private.reports linked on linked.id=sh.report_id
  where sh.signed_on>=start_day and sh.signed_on<end_day group by sh.club_id,sh.signed_on
 ), cancelled as (
  select club_id,signed_on,count(*) as amount from cockpit_private.reports
  where signed_on>=start_day and signed_on<end_day and cancelled_at is not null group by club_id,signed_on
 ), cells as (
  select d.day,c.ord,jsonb_build_object('clubId',c.id,
   'status',case when r.id is not null then 'entered' when p<first_period then 'not_started'
    when d.day<=baseline then 'baseline' when d.day>today then 'future' when d.day=today then 'today'
    when coalesce(x.amount,0)>0 then 'cancelled' else 'missing' end,
   'report',case when r.id is null then null else jsonb_build_object('id',r.id,'total',r.total,'online',r.online,
    'counts','{"aktion":0}'::jsonb||r.counts,'name',r.first_name||' '||r.last_name,
    'createdAt',r.created_at,'updatedAt',r.updated_at,'version',r.version) end,
   'salesTotal',coalesce(b.total,0),'bookingCount',coalesce(b.amount,0),'pendingTotal',coalesce(b.pending,0),
   'cancelledCount',coalesce(x.amount,0)) as cell
  from calendar d cross join clubs c
  left join cockpit_private.reports r on r.club_id=c.id and r.signed_on=d.day and r.cancelled_at is null
  left join bookings b on b.club_id=c.id and b.signed_on=d.day
  left join cancelled x on x.club_id=c.id and x.signed_on=d.day
 ), days as (
  select day,jsonb_agg(cell order by ord) as cells from cells group by day
 ) select jsonb_build_object('period',p,'today',today,'firstPeriod',first_period,'baseline',baseline,
  'clubs',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) order by ord),'[]') from clubs),
  'days',(select jsonb_agg(jsonb_build_object('date',day,'clubs',cells) order by day) from days)) into result;
 return result;
end $$;
revoke all on function cockpit_private.admin_month(jsonb) from public,anon,authenticated;

-- Extend the current API without replacing its sales/import behavior.
do $$declare definition text;begin
 definition:=pg_get_functiondef('cockpit_private.api(text,jsonb)'::regprocedure);
 if position('if action not in (''sales'',''sale.save'',''shift.save'')' in definition)=0 then
  raise exception 'Unexpected API version; migration stopped.';
 end if;
 definition:=replace(definition,'if action not in (''sales'',''sale.save'',''shift.save'')',
  'if action=''admin.month'' then return cockpit_private.admin_month(payload);end if;
 if action not in (''sales'',''sale.save'',''shift.save'')');
 definition:=replace(definition,'if online_n>n then raise exception ''Online ist bereits in der Gesamtzahl enthalten.'';end if;',
  'if online_n<>0 then raise exception ''Hier werden nur Verkäufe vor Ort erfasst. Online-Verträge bitte in der CÜ angeben. Seite bei Bedarf neu laden.'';end if;');
 execute definition;
end $$;
