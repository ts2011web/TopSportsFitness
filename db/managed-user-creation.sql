-- Apply after umlaut-usernames.sql.
-- Auth's admin endpoint INSERTs first, then writes app_metadata and confirms
-- the user in the SAME transaction. Validate the server-only marker at commit.
create or replace function cockpit_private.require_managed_user()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.email is null or new.email !~ '^[a-z0-9][a-z0-9._-]{2,199}@users[.]topsports[.]invalid$'
    or not exists(select 1 from cockpit_private.approvals where email=new.email for update)
 then raise exception 'Zugänge werden ausschließlich durch die Verwaltung angelegt.' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function cockpit_private.require_managed_user() from public,anon,authenticated;

create or replace function cockpit_private.verify_managed_user_creation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 -- Read the final row, not NEW: deferred trigger events retain the INSERT image.
 if exists(select 1 from auth.users where id=new.id
           and raw_app_meta_data->>'cockpit_managed' is distinct from 'true')
 then raise exception 'Zugänge werden ausschließlich durch die Verwaltung angelegt.' using errcode='42501'; end if;
 return new;
end $$;
revoke all on function cockpit_private.verify_managed_user_creation() from public,anon,authenticated;
create constraint trigger cockpit_verify_managed_user_creation
after insert on auth.users deferrable initially deferred
for each row execute function cockpit_private.verify_managed_user_creation();
