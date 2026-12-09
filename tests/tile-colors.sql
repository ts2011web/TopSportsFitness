begin;
do $$declare cfg jsonb;t jsonb;color text;begin
 select config into cfg from cockpit_private.settings where id=1;
 t:=jsonb_build_object('id','qa-color','name','QA color','description','','url','','icon','fitness','kind','link');
 foreach color in array array['orange','blue','green','purple','slate','red','pink','teal','cyan','yellow','lime','white'] loop
  perform cockpit_private.validate_config(jsonb_set(cfg,'{tools}',jsonb_build_array(t||jsonb_build_object('color',color))));
 end loop;
 begin perform cockpit_private.validate_config(jsonb_set(cfg,'{tools}',jsonb_build_array(t||'{"color":"invalid"}')));raise exception 'FAIL unknown color';exception when raise_exception then if sqlerrm='FAIL unknown color' then raise;end if;end;
 begin perform cockpit_private.validate_config(jsonb_set(cfg,'{tools}',jsonb_build_array(t||'{"color":"red","url":"javascript:alert(1)"}')));raise exception 'FAIL unsafe URL';exception when raise_exception then if sqlerrm='FAIL unsafe URL' then raise;end if;end;
 if has_function_privilege('anon','cockpit_private.validate_config(jsonb)','EXECUTE') or has_function_privilege('authenticated','cockpit_private.validate_config(jsonb)','EXECUTE') then raise exception 'FAIL helper exposed';end if;
end $$;
select 'PASS twelve colors, rejected unknown color/unsafe URL and unchanged private helper permissions' as result;
rollback;
