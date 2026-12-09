-- Extend only the allowed icon palette; retain all config validation and permissions.
do $$declare definition text;begin
 definition:=pg_get_functiondef('cockpit_private.validate_config(jsonb)'::regprocedure);
 if position('(''orange'',''blue'',''green'',''purple'',''slate'')' in definition)=0 then
  raise exception 'Unexpected color validation; migration stopped.';
 end if;
 definition:=replace(definition,'(''orange'',''blue'',''green'',''purple'',''slate'')',
  '(''orange'',''blue'',''green'',''purple'',''slate'',''red'',''pink'',''teal'',''cyan'',''yellow'',''lime'',''white'')');
 execute definition;
end $$;
