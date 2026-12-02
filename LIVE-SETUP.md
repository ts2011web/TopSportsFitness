# TOP SPORTS – Live-Einrichtung

Ziel: `ts2011web/TopSportsFitness`, Supabase-Projekt `iwsnablrfbtwrtdvkxsi`.
Startmonat: Oktober 2026, Ausgangsstand 30.09.2026, alle Werte 0. Ziele werden vom Admin gesetzt. Die September-Beispielzahlen werden nicht in die Live-Datenbank übernommen.

## Betrieb

GitHub Pages muss unter Settings → Pages → Source auf GitHub Actions stehen. Zieladresse: https://ts2011web.github.io/TopSportsFitness/

In Supabase Authentication → URL Configuration diese Adresse als Site URL und erlaubte Redirect URL setzen. Die Bestätigung von E-Mail-Adressen aktiviert keine beliebigen Zugänge: Der Datenbankzugriff setzt zusätzlich eine ausdrückliche Freigabe voraus. Der anfängliche Admin ist ausschließlich die bestätigte Adresse `ts2011web@gmail.com`.

Erster Start: Auf der Anmeldeseite „Zugang aktivieren“, ein eigenes Passwort setzen und die E-Mail bestätigen. In Verwalten → Zugänge Mitarbeiter und ihre Standorte freigeben. Ein Startpasswort mit mindestens 16 Zeichen ermöglicht dem Admin die direkte Anlage eines Zugangs ohne Einladungs-E-Mail. Mitarbeiter können nach der Anmeldung ihr Passwort ändern. Für zuverlässige Bestätigungs- und Passwort-vergessen-E-Mails an alle Mitarbeiter muss eigener SMTP-Versand in Supabase eingerichtet werden; der Standardversand ist dafür nicht als Produktionslösung vorgesehen.

## CÜ und Korrekturen

Mitarbeiter erfassen nur an ihren freigegebenen Standorten. Pro Standort und Tag ist eine aktive Meldung erlaubt. Online-Abschlüsse sind Teil der Tarifsumme. Ein wiederholter identischer Speicherversuch zählt nicht erneut.

Admins können im CÜ-Dialog den Tag wählen und „Tagesmeldung korrigieren“ öffnen. Standort und Datum bleiben fest. Ein Korrekturgrund ist Pflicht. Alte und neue Werte werden samt Benutzerkennung protokolliert. Veraltete Bearbeitungen werden abgewiesen. Stornierungen behalten den Datensatz und den Verlauf. Bereits in einem Ausgangsstand enthaltene Tage sind gesperrt; deren aggregierte Baseline kann ein Admin in der Verwaltung anpassen.

## Datenzugriff

Alle Tabellen liegen im nicht exponierten Schema `cockpit_private`, haben RLS aktiviert und keinerlei Tabellenrechte für `anon` oder `authenticated`. Die öffentliche RPC-Funktion ist SECURITY INVOKER und delegiert ausschließlich an die kontrollierte API im privaten Schema. Diese validiert die aktuelle Benutzerfreigabe, Rollen, Club-Zuordnung und Daten serverseitig; sie ist bewusst die einzige Schreibschnittstelle. Der RLS-Hinweis „enabled, no policy“ ist hier erwartetes Deny-by-default, kein fehlendes öffentliches Zugriffsrecht. Rollen stammen nie aus `user_metadata`.

Die Edge Function `cockpit-users` prüft den Token mit Auth getUser und die aktuelle Adminrolle über dieselbe Datenbank-API. Ihre Gateway-JWT-Prüfung ist wegen der eigenen Auth-Prüfung deaktiviert. Der Service-Schlüssel bleibt ausschließlich in der Supabase-Laufzeit. Browser und Repository enthalten nur den publishable Key.

`tests/supabase-security.sql` prüft echte Datenbankrechte und CÜ-Operationen in einer zurückgerollten Transaktion. Keine Testmeldungen bleiben zurück. Vor Freigabe zusätzlich die echte Anmelde- und Mitarbeitererfassung im Browser prüfen.

Prüfstand 14.10.2026: Datenbanktests einschließlich Korrektur, Historie, Rechteentzug, fremdem Standort und doppelten Tagen bestanden. Browserbedienung mit vollständig abgefangenen externen Anfragen geprüft (Desktop/Mobil, Anmeldung, CÜ-Erfassung, Korrektur und Zugangsverwaltung). Keine echten Browser-Testmeldungen angelegt; temporäre Auth-Testkonten vollständig entfernt. TypeScript und Pages-Build erfolgreich. Nach gezielten Paketupdates meldet `npm audit --omit=dev` 0 bekannte Schwachstellen. Das ersetzt keine vollständige Sicherheitsgarantie oder den noch ausstehenden echten Anmeldetest des Eigentümers.

## Erhaltene Module und offene Betriebsentscheidungen

Der Design-Editor einschließlich bearbeitbarem Kursplan wird übernommen. Eigene Editorentwürfe bleiben browserlokal. Im Live-Modus verwendet Firmen-/Vereinsfitness seit Dezember die neue zentrale Partnerverwaltung mit Standortzuordnung, Konditionen, Ansprechpartnern, internen Notizen und Aktivstatus. Die bisherige eingebettete Anwendung bleibt im statischen Beispielmodus erhalten; alte Partnerbestände, Angebots- und Archivabläufe wurden nicht automatisch importiert.

Backups, Wiederherstellung und SMTP vor dem verbindlichen täglichen Betrieb konfigurieren. Der aktuelle Supabase-Free-Plan zeigte im Projekt-Dashboard keine Backups. Vor einem Planwechsel Kosten mit dem Eigentümer klären.

## Drei Rollen und Inaktivität (2. Dezember 2026)

Die Erweiterung `db/roles-partners-sessions.sql` wurde nach Prüfung des vorhandenen Schemas als `cockpit_roles_partners_idle_sessions` in Supabase angewendet. Bei einer neuen Installation zuerst das Basisschema und danach diese Erweiterung ausführen. Bestehende `employee`-Freigaben werden zu `desk` (Theke).

| Rolle | Rechte |
| --- | --- |
| Theke (`desk`) | Tools, Vertragszahlen, CÜ sowie aktive Partner und Konditionen der freigegebenen Standorte. Keine Ansprechpartner, internen Notizen oder Partneränderungen. |
| Clubleitung (`manager`) | Zusätzlich erweiterte Partnerdaten lesen, Firmen/Vereine anlegen, bearbeiten und deaktivieren; ausschließlich in freigegebenen Standorten. |
| Admin (`admin`) | Alle Standorte, Benutzerfreigaben, Rollen, Sperrungen, News als Laufschrift oder statischer Text, Kacheln, Monatsziele und CÜ-Korrekturen. |

Die Datenbank entscheidet anhand der aktuellen Freigabe, nicht anhand von Browserfeldern oder selbst änderbaren Benutzer-Metadaten. Partnerdaten werden bei Thekenabfragen bereits serverseitig auf Name, Art, Konditionen und Standort reduziert. Partneränderungen sind versioniert und protokolliert. Die private Kernfunktion ist nicht direkt für Browserrollen aufrufbar.

Die Anmeldung wird nach 60 Minuten ohne Bedienung gesperrt. Ab fünf Minuten vor Ablauf erscheint ein Hinweis mit „Angemeldet bleiben“. Maus-/Tastatur-/Touchbedienung sowie Bedienung im gleichartigen eingebetteten Editor zählen als Aktivität; Datenpolling und Token-Erneuerung nicht. Aktivität wird unter der Auth-Sitzungskennung über Tabs hinweg gespeichert und bei Reload, Sichtbarkeitswechsel und Aufwachen geprüft. Ohne Verbindung werden Inhalte bei Fristablauf trotzdem ausgehängt. Ungespeicherte Eingaben werden verworfen. Aktivitäten in externen Tools wie Outlook zählen nicht zur Cockpit-Sitzung.

Zusätzlich überprüft jede Datenbankanfrage die echte `auth.sessions`-Zeile und die letzte Aktivität in `cockpit_private.sessions`. Nur Aktivitätsmeldungen verlängern die Sitzung, Hintergrundabfragen nie. Ein bereits abgelaufener oder beendeter Zugang kann durch einen Heartbeat nicht wiederbelebt werden; erneute Anmeldung erzeugt eine neue Sitzung. Die Sitzung eines anderen Geräts wird beim lokalen Logout nicht beendet. Netzwerk-/Zeitabweichungen können eine frühere Neuanmeldung notwendig machen.

Verifikation: Die SQL-Tests `tests/supabase-security.sql` und `tests/roles-partners-sessions.sql` laufen mit nur transaktionalen Testkonten und Rollback. Rollen-/Partner-/Timeouttests wurden nach der Installation erneut erfolgreich geprüft; anschließend waren Auth-Benutzer, CÜ, Partner und Cockpit-Sitzungen weiterhin leer. Die Sicherheitsprüfung meldet nur die acht erwarteten INFO-Hinweise für bewusst geschlossene private RLS-Tabellen, keine Warnungen/Fehler. Erläuterung: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy

Der isolierte Browserlauf `tests/roles-ui.cjs` verwendet abgefangene externe Anfragen und ausschließlich simulierte Daten; er ersetzt den noch ausstehenden Anmeldetest mit dem Eigentümer nicht. `tests/idle-session.cjs` prüft die exakte Zeitgrenze. Supabase-Referenz zur Sitzungskennung: https://supabase.com/docs/guides/auth/sessions

Offen bleibt die Veröffentlichung: GitHub meldet am 2. Dezember weiterhin `has_pages: false`. Site-/Redirect-URL, erster Adminzugang, SMTP und Backups müssen vor dem verbindlichen Betrieb abgeschlossen werden. Den ursprünglich gewählten Oktober-Startmonat nicht ohne neue Freigabe ändern.
