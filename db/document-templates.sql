-- Shared template text only. Member data, PDFs and signatures stay on the device.
-- Preserve the existing config.save administrator check and revision handling.
do $migration$
declare definition text; validation text;
begin
 definition:=pg_get_functiondef('cockpit_private.validate_config(jsonb)'::regprocedure);
 if position('Ungültige Dokumentvorlagen.' in definition)>0 then return;end if;
 if position(' x:=c->''news'';' in definition)=0 then raise exception 'Unexpected config validator; migration stopped.';end if;
 validation:=$block$
 if c ? 'documentTemplates' then
  if jsonb_typeof(c->'documentTemplates') is distinct from 'object' then raise exception 'Ungültige Dokumentvorlagen.';end if;
  if not(c->'documentTemplates' ?& array['pause','confirmation','epassi','change']) or (select count(*) from jsonb_object_keys(c->'documentTemplates'))<>4 then raise exception 'Vier Dokumentvorlagen sind erforderlich.';end if;
  for x in select value from jsonb_each(c->'documentTemplates') loop
   if jsonb_typeof(x) is distinct from 'object' or jsonb_typeof(x->'title') is distinct from 'string' or jsonb_typeof(x->'body') is distinct from 'string' then raise exception 'Dokumentvorlagen müssen Überschrift und Text enthalten.';end if;
   if length(trim(x->>'title'))<1 or length(x->>'title')>120 or x->>'title' ~ E'[\r\n{}]' or length(trim(x->>'body',E' \r\n\t'))<1 or length(x->>'body')>4000 then raise exception 'Überschrift: maximal 120 Zeichen; Dokumenttext: maximal 4000 Zeichen.';end if;
   if regexp_replace(x->>'body','\{\{(mitglied|vorname|nachname|geburtsdatum|mitgliedsnummer|standort|beginn|ende|zeitraum|empfaenger|ausstellungsdatum|bisherige_mitgliedschaft|neue_mitgliedschaft)\}\}','','g') ~ '[{}]' then raise exception 'Unbekannter Platzhalter in der Dokumentvorlage.';end if;
  end loop;
 end if;
$block$;
 definition:=replace(definition,' x:=c->''news'';',validation||' x:=c->''news'';');
 execute definition;
 -- Check backwards compatibility without changing existing settings.
 perform cockpit_private.validate_config(config) from cockpit_private.settings where id=1;
end $migration$;
