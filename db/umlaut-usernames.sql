create function cockpit_private.login_identifier(value text) returns text language plpgsql immutable set search_path='' as $$
declare username text:=normalize(lower(trim(value)),NFC);
begin
 if username is null or username !~ '^[a-z0-9äöüß][a-z0-9äöüß._-]{2,39}$' or username like 'xn--%' then raise exception 'Nutzername: 3–40 Zeichen, Buchstaben einschließlich Umlauten, Zahlen, Punkt, Bindestrich oder Unterstrich.';end if;
 return case when octet_length(username)<>length(username) then 'xn--'||encode(convert_to(username,'UTF8'),'hex') else username end||'@users.topsports.invalid';
end $$;
create function cockpit_private.display_username(email text) returns text language sql immutable set search_path='' as $$
 select case when split_part(email,'@',1) like 'xn--%' then convert_from(decode(substr(split_part(email,'@',1),5),'hex'),'UTF8') else split_part(email,'@',1) end;
$$;
revoke all on function cockpit_private.login_identifier(text),cockpit_private.display_username(text) from public,anon,authenticated;
do $$declare definition text;begin
 definition:=pg_get_functiondef('cockpit_private.api_accounts(text,jsonb)'::regprocedure);
 definition:=replace(definition,'split_part(v->>''email'',''@'',1)','cockpit_private.display_username(v->>''email'')');
 definition:=replace(definition,'username:=lower(trim(payload->>''username''));','username:=normalize(lower(trim(payload->>''username'')),NFC);');
 definition:=replace(definition,'''^[a-z0-9][a-z0-9._-]{2,39}$''','''^[a-z0-9äöüß][a-z0-9äöüß._-]{2,39}$''');
 definition:=replace(definition,'username||''@users.topsports.invalid''','cockpit_private.login_identifier(username)');
 execute definition;
 definition:=pg_get_functiondef('cockpit_private.require_managed_user()'::regprocedure);
 definition:=replace(definition,'{2,39}@users','{2,199}@users');execute definition;
end $$;
