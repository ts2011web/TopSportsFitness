-- Add a local-only document tool. No member data, PDFs or signatures are stored.
do $$declare definition text;begin
 definition:=pg_get_functiondef('cockpit_private.validate_config(jsonb)'::regprocedure);
 if position('(''link'',''statistics'',''memberships'',''shifts'',''design-studio'',''partners'',''documents'')' in definition)>0 then return;end if;
 if position('(''link'',''statistics'',''memberships'',''shifts'',''design-studio'',''partners'')' in definition)=0 then raise exception 'Unexpected tool validation; migration stopped.';end if;
 definition:=replace(definition,'(''link'',''statistics'',''memberships'',''shifts'',''design-studio'',''partners'')','(''link'',''statistics'',''memberships'',''shifts'',''design-studio'',''partners'',''documents'')');
 execute definition;
end $$;

-- Preserve every existing setting and tile, including the administrator's order.
do $$declare current_config jsonb;begin
 select config into current_config from cockpit_private.settings where id=1 for update;
 if not exists(select 1 from jsonb_array_elements(current_config->'tools') t where t->>'kind'='documents') then
  if jsonb_array_length(current_config->'tools')>=30 then raise exception 'The tile limit is reached; add the document tile in administration after removing an unused tile.';end if;
  if exists(select 1 from jsonb_array_elements(current_config->'tools') t where t->>'id'='member-documents') then raise exception 'Tile ID already used.';end if;
  current_config:=jsonb_set(current_config,'{tools}',(current_config->'tools')||jsonb_build_array(jsonb_build_object('id','member-documents','name','Dokumente & Anträge','description','Mitgliedsdokumente erstellen, unterschreiben und drucken','url','','icon','contracts','color','orange','kind','documents')));
  perform cockpit_private.validate_config(current_config);
  update cockpit_private.settings set config=current_config,revision=revision+1,updated_at=now() where id=1;
 end if;
end $$;
