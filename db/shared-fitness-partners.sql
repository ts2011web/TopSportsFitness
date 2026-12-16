-- Historical club_id is retained as provenance only. New agreements have no owning club.
alter table cockpit_private.partners alter column club_id drop not null;
do $migration$
declare f text; a int; b int;
begin
 f:=pg_get_functiondef('cockpit_private.api_roles(text,jsonb)'::regprocedure);
 a:=position('select config into cfg from cockpit_private.settings where id=1;' in f);
 b:=position('details:=a.role in (''admin'',''manager'');' in f);
 if a=0 or b<=a or position('if action not in (''partners'',''partner.save'')' in f)>a or position('oldp.club_id<>cid' in f)=0 then raise exception 'Unexpected partner authorization';end if;
 f:=left(f,a-1)||substring(f from b);
 f:=replace(f,'''clubId'',club_id,','');
 f:=replace(f,'from cockpit_private.partners where club_id=cid and (active or details)','from cockpit_private.partners where active or details');
 f:=replace(f,'if oldp.club_id<>cid then raise exception ''Standort einer Kooperation darf nicht verändert werden.'' using errcode=''42501''; end if;','');
 f:=replace(f,'partners(id,club_id,kind','partners(id,kind');
 f:=replace(f,'values(rid,cid,payload->>''kind''','values(rid,payload->>''kind''');
 if position('oldp.club_id' in f)>0 or position('club_id=cid' in f)>0 or position('values(rid,cid' in f)>0 or position('if not details then' in f)=0 then raise exception 'Partner validation mismatch';end if;
 execute f;
 -- Route reads through the same session and role checks used for edits.
 f:=pg_get_functiondef('cockpit_private.api_protocols(text,jsonb)'::regprocedure);
 a:=position('if action=''partners'' then' in f);
 b:=position('if action=''report.history'' then' in f);
 if a=0 or b<=a or position('from cockpit_private.partners' in substring(f from a for b-a))=0 then raise exception 'Unexpected partner lookup';end if;
 f:=left(f,a-1)||'if action=''partners'' then return cockpit_private.api_accounts(action,payload);end if; '||substring(f from b);
 execute f;
end $migration$;
