import { loginIdentifier, validUsername } from './usernames.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.102.0';

const allowedOrigins = new Set([
  'https://ts2011web.github.io',
  'https://ts-cockpit-pages.pages.dev',
]);

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get('origin') || '';
  const originAllowed = allowedOrigins.has(requestOrigin);

  const headers = {
    'Access-Control-Allow-Origin': originAllowed ? requestOrigin : 'null',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };

  const reply = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), { status, headers });

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== 'POST') {
    return reply({ error: 'Methode nicht erlaubt.' }, 405);
  }

  if (requestOrigin && !originAllowed) {
    return reply({ error: 'Zugriff nicht erlaubt.' }, 403);
  }

  const authorization = req.headers.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) {
    return reply({ error: 'Bitte anmelden.' }, 401);
  }

  const url = Deno.env.get('SUPABASE_URL')!;
  const client = createClient(
    url,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  const { data: { user }, error: authError } =
    await client.auth.getUser(authorization.slice(7));

  if (authError || !user) {
    return reply({ error: 'Bitte erneut anmelden.' }, 401);
  }

  // The RPC checks the current database role, including immediate revocation.
  const { data: accounts, error: roleError } = await client.rpc(
    'cockpit_api',
    { action: 'access.list', payload: {} },
  );

  if (roleError) {
    return reply({ error: 'Nur Admins dürfen Zugänge anlegen.' }, 403);
  }

  try {
    const body = await req.text();

    if (body.length > 2048) {
      return reply({ error: 'Anfrage zu groß.' }, 413);
    }

    const { username, password, operation } = JSON.parse(body);

    if (
      typeof username !== 'string' ||
      !validUsername(username) ||
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128 ||
      !['create', 'reset'].includes(operation)
    ) {
      return reply(
        { error: 'Nutzername und Passwort mit mindestens 8 Zeichen prüfen.' },
        400,
      );
    }

    const admin = createClient(
      url,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );

    if (operation === 'reset') {
      const target = accounts.users.find(
        (a: { username: string }) => a.username === username,
      );

      if (!target) {
        return reply({ error: 'Zugang nicht gefunden.' }, 404);
      }

      const { error: revokeError } = await client.rpc(
        'cockpit_api',
        { action: 'access.revoke_sessions', payload: { id: target.id } },
      );

      if (revokeError) {
        return reply(
          { error: 'Sitzungen konnten nicht beendet werden. Passwort wurde nicht geändert.' },
          409,
        );
      }

      const { error } = await admin.auth.admin.updateUserById(
        target.id,
        { password },
      );

      if (error) {
        return reply(
          { error: 'Passwort konnte nicht gesetzt werden. Bitte erneut versuchen.' },
          400,
        );
      }

      return reply({ saved: true, reauthenticate: target.id === user.id });
    }

    const approved = accounts.pending.find(
      (a: { username: string }) => a.username === username,
    );

    if (!approved) {
      return reply(
        { error: 'Zuerst Rolle und Standorte speichern. Bestehende Zugänge können nur bearbeitet werden.' },
        409,
      );
    }

    const { error } = await admin.auth.admin.createUser({
      email: loginIdentifier(username),
      password,
      email_confirm: true,
      app_metadata: { cockpit_managed: true },
    });

    if (error) {
      // Never log credentials, request bodies or raw Auth error messages.
      console.error('cockpit-users create failed', { code: error.code, status: error.status });
      if (['email_exists', 'user_already_exists'].includes(error.code || '')) {
        return reply({ error: 'Dieser Nutzername ist bereits vergeben. Bitte den bestehenden Zugang bearbeiten.' }, 409);
      }
      if (error.code === 'weak_password') {
        return reply({ error: 'Das Passwort erfüllt die Passwortregeln nicht. Bitte ein anderes Passwort wählen.' }, 400);
      }
      return reply({ error: 'Die Benutzerverwaltung konnte den Zugang wegen eines internen Fehlers nicht anlegen. Bitte die Administration informieren.' }, 500);
    }

    return reply({ created: true });
  } catch {
    return reply({ error: 'Ungültige Anfrage.' }, 400);
  }
});
