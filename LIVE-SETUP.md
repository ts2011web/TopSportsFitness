# TOP SPORTS – Live-Einrichtung

Ziel: `ts2011web/TopSportsFitness`, Supabase-Projekt `iwsnablrfbtwrtdvkxsi`.
Startmonat: Oktober 2026, Ausgangsstand 30.09.2026, alle Werte 0. Ziele werden vom Admin gesetzt. Die September-Beispielzahlen werden nicht in die Live-Datenbank übernommen.

## Betrieb

GitHub Pages muss unter Settings → Pages → Source auf GitHub Actions stehen. Zieladresse: https://ts2011web.github.io/TopSportsFitness/

Anmeldung ausschließlich mit Nutzername und Passwort. Keine Registrierung und keine E-Mail-Bestätigung oder Passwort-vergessen-Mail. Der Admin legt unter **Verwalten → Zugänge** Name, Nutzername, Passwort (mindestens 8 Zeichen), Rolle und Standorte fest. Bei bestehenden Zugängen kann er ein neues Passwort setzen; bestehende Cockpit-Sitzungen werden dabei gesperrt. Der Nutzername bleibt unveränderlich. Umlaute (ä, ö, ü und ß) sind zulässig; Groß-/Kleinschreibung wird vereinheitlicht.

Supabase Auth verwendet intern einen ASCII-Identifier unter `@users.topsports.invalid`; bei Umlauten wird der normalisierte Nutzername kollisionsfrei als UTF-8-Hex mit reserviertem Präfix `xn--` codiert. Dieser Identifier ist keine Mailbox und keine benötigte Mitarbeiteradresse. Die Datenbank erlaubt neue Auth-Benutzer nur mit serverseitigem `app_metadata.cockpit_managed` und einer vorherigen Adminfreigabe. Selbst gesetzte `user_metadata` genügen nicht. Die öffentliche Registrierung wird dadurch auch bei direktem API-Aufruf abgewiesen.

Der erste Admin **admin** wurde am 7. Dezember 2026 direkt über die privilegierte Datenbankverbindung eingerichtet und die echte Auth-Anmeldung mit Adminrechten geprüft. Sein zufällig erzeugtes Passwort wird dem Eigentümer separat übergeben; es steht nicht im Repository. Weitere Konten und Passwortänderungen laufen über die geschützte Edge Function `cockpit-users` und die reguläre Supabase Auth Admin API. Es existiert kein öffentlicher Bootstrap-Endpunkt.

Bei Neuinstallation nach dem Basisschema und `db/roles-partners-sessions.sql` auch `db/username-accounts.sql` anwenden; den ersten Admin über einen privilegierten Verwaltungszugang anlegen. Die interne Freigabe allein ist noch kein Auth-Konto. Keine realen Passwörter in Migrationen, Logs oder Quellcode speichern.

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

Backups und Wiederherstellung vor dem verbindlichen täglichen Betrieb konfigurieren. SMTP ist für diesen Anmeldeweg nicht erforderlich. Der aktuelle Supabase-Free-Plan zeigte im Projekt-Dashboard keine Backups. Vor einem Planwechsel Kosten mit dem Eigentümer klären.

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

GitHub Pages ist seit 7. Dezember 2026 aktiv. Die Oberfläche ist unter https://ts2011web.github.io/TopSportsFitness/ erreichbar. Der ursprünglich gewählte Oktober-Startmonat bleibt unverändert. Backup- und Wiederherstellungsverfahren sind weiterhin separat festzulegen.

## Nutzername und administrierte Konten (7. Dezember 2026)

`tests/username-accounts.sql` prüft die Kontoanlage mit aktivem Schutz-Trigger, verweigert manipulierte Nutzer-Metadaten und fehlende Freigaben, prüft reine Nutzernamen in der Verwaltung sowie den Sitzungsentzug beim Passwortwechsel. Die bestehenden CÜ- und Rollentests verwenden ebenfalls verwaltete Testkonten und rollen sämtliche Änderungen zurück. `tests/roles-ui.cjs` prüft ohne externe Schreibzugriffe Benutzeranlage, Passwortbestätigung, Passwortänderung und den Erhalt der Rollen- und CÜ-Funktionen. Ein echter Anmeldetest des Admins sowie ein abgewiesener Registrierungsversuch und eine abgewiesene anonyme Kontoanlage wurden zusätzlich ausgeführt.

Die aktuelle Supabase-Sicherheitsprüfung meldet zusätzlich deaktivierte Prüfung gegen bekannte geleakte Passwörter (Pro-Funktion). Es wurde kein kostenpflichtiger Tarif aktiviert. Admins müssen eigenständige starke Passwörter vergeben; der initiale Zugang verwendet ein zufällig erzeugtes Passwort.

## Schichtprotokolle, verspätete CÜ und Kooperationen

Nach `db/username-accounts.sql` die Erweiterungen `db/shift-protocols.sql` und `db/umlaut-usernames.sql` anwenden. Die Benutzer-Edge-Function benötigt jetzt zusätzlich `usernames.ts` (identisch mit `lib/usernames.ts`; ein Test prüft die Übereinstimmung). Passwörter werden ab 8 Zeichen zugelassen; alte Zugänge behalten ihre Identifier und Passwörter.

Die neue Kachel **Schichtprotokoll** wird der vorhandenen Werkzeugkonfiguration hinzugefügt. Jeder Mitarbeiter führt ein Protokoll je Standort und Tag unter seinem eigenen Login. Änderungen sind versioniert und protokolliert. Die Vertragsart **Aktion** zählt zusätzlich zu den bisherigen neun Tarifen. Online bleibt ein Teil der Gesamtsumme. Noch nicht importierte Schichtprotokolle ändern die Vertragszahlen nicht.

Clubleitung und Admin wählen in der CÜ nach Standort und Tag die Protokolle aus. Mehrere Protokolle werden zu den Formularzahlen addiert. Erst das Speichern der Tagesmeldung verknüpft die Protokolle atomar mit der CÜ. Fremde Standorte/Tage, geänderte Versionen und doppelte Imports werden serverseitig abgewiesen. Importierte Protokolle sind gesperrt. Clubleitung und Admin dürfen Tagesmeldungen ihrer freigegebenen Standorte mit Korrekturgrund berichtigen, auch weitere noch nicht übernommene Protokolle hinzufügen. Bei Stornierung werden die Protokolle wieder freigegeben; der Auditverlauf bleibt erhalten.

Nachträgliche Tagesmeldungen sind ab dem ersten eingerichteten Berichtsmonat bis heute möglich. Die Baseline des jeweiligen Monats bleibt maßgeblich; bereits in ihr enthaltene Tage sind gesperrt. Fehlende Zwischenmonate erhalten beim ersten Speichern eine eigene Monatskonfiguration mit 0 Baseline und 0 Zielen. Die aktuelle Monatsauswahl wird dadurch nicht verändert. Jede Tagesmeldung wird einzeln gespeichert und dem richtigen Monat zugerechnet.

Kooperationen öffnen mit **Alle Standorte / Alle Bereiche**; Suche sowie Standort- und Bereichsfilter reduzieren die Ansicht. Die Gesamtansicht umfasst ausschließlich die freigegebenen Standorte. Die Theke erhält weiterhin keine Ansprechpartner oder internen Notizen. Beim Anlegen muss der Abschlussstandort ausgewählt werden; bestehende Standortzuordnungen bleiben fest.

Prüfungen: Transaktionale SQL-Tests prüfen 3 Mitarbeiter, gemeinsame Übernahme, Aktion-Summe, Monatswechsel, Rollen, Standortgrenzen, Wiederholungen, Versionskonflikte, Sperrung und Storno. Alle Testdaten werden zurückgerollt. Isolierte Browserprüfungen decken Protokollanlage, dreifachen Import, Partnerfilter, Umlaut-Nutzername, 8-Zeichen-Passwort, Desktop/Mobil und den bestehenden 60-Minuten-Logout ab. Es werden keine Produktions-Testkonten angelegt.

## Korrektur der Benutzeranlage (8. Dezember 2026)

Nach den bisherigen Erweiterungen `db/managed-user-creation.sql` anwenden. Supabase Auth legt den Datensatz vor dem Schreiben von `app_metadata` an und bestätigt ihn anschließend innerhalb derselben Transaktion. Die bisherige BEFORE-INSERT-Prüfung des Markers blockierte deshalb legitime Admin-Anlagen. Ablaufreferenz: https://github.com/supabase/auth/blob/master/internal/api/admin.go (`adminUserCreate`).

Die bestehende Prüfung verlangt weiterhin sofort einen gültigen internen Identifier und eine gesperrte Admin-Freigabe. Ein zusätzlicher verzögerter Constraint-Trigger prüft vor dem Commit den endgültigen, ausschließlich serverseitig setzbaren Marker. Öffentliche Registrierungen einschließlich gefälschter `user_metadata` rollen damit vollständig zurück, auch bei sofortiger E-Mail-Bestätigung. Direkte Tabellenrechte werden nicht erweitert. Die Edge Function unterscheidet nun echte Namenskonflikte von internen Fehlern; ihre Fehlerprotokolle enthalten nur Fehlercode und Status.

`tests/managed-user-creation.sql` reproduzierte den Fehler vor der Korrektur und besteht danach. Es prüft die tatsächliche Anlage-Reihenfolge, die übertragenen Standortrechte, fehlende Freigaben sowie die vollständige Rücknahme manipulierter Registrierungen. `tests/username-accounts.sql` besteht ebenfalls. Beide Tests verwenden Rollback. Die Sicherheitsprüfung zeigt keine zusätzlichen Befunde; die bereits dokumentierte Warnung zur deaktivierten Prüfung geleakter Passwörter bleibt bestehen.

Die in GitHub ergänzte Cloudflare-Adresse `https://ts-cockpit-pages.pages.dev` wurde am 8. Dezember auch in die aktive Edge Function übernommen. API-Verbindungstests bestätigen für beide erlaubten Origins die Preflight-Freigabe und 401 bei ungültiger Anmeldung; fremde Origins erhalten 403. Die erfolgreiche echte Benutzeranlage auf GitHub Pages wurde vom Eigentümer bestätigt.

## Verkaufserfassung und persönliche Ansicht (9. Dezember 2026)

`db/sales-entry.sql` erweitert die bisherigen Protokolle um unveränderliche Einzelbuchungen. Die Bestandsdaten und CÜ-Verknüpfungen bleiben erhalten. Bei der Live-Installation wurde die neue Spalte zunächst `source` genannt und anschließend wegen eines Namenskonflikts mit der Import-Funktion in `entry_kind` umbenannt; die Datei enthält den endgültigen Stand für Neuinstallationen. Die Standardkachel „Schichtprotokoll“ heißt nun „Verkauf erfassen“. Abweichende, vom Admin vergebene Kachelnamen werden beibehalten.

Ein Mitarbeiter gibt Standort, Verkaufsdatum, Vor- und Nachname sowie Tarifmengen einschließlich Aktion an. Bekannte Namen werden nur innerhalb des gewählten Standorts vorgeschlagen. Mehrere Mitarbeiter können über denselben Club-Zugang erfassen. Der angemeldete Benutzer bleibt als tatsächlicher Ersteller im Prüfverlauf vermerkt. Jede Buchung besitzt eine eindeutige Kennung; identische Wiederholungen zählen nicht erneut. Online ist ein Teil der Tarifsumme. Vergangene Tage ab Erfassungsbeginn sind möglich, soweit sie nicht bereits in der Monats-Baseline enthalten sind.

Die Startseitenübersicht wechselt alle acht Sekunden zwischen Monat und heute. Manueller Wechsel, Pause, Maus-/Tastaturfokus und reduzierte Bewegung werden berücksichtigt. „Abschlüsse heute“ zeigt gespeicherte Verkäufe und bestehende Schichtprotokolle des Berliner Kalendertags, auch nach deren CÜ-Import. Namen werden innerhalb eines Standorts zusammengefasst; gleichnamige Personen verschiedener Standorte bleiben getrennt. Die Detailansicht zeigt Tarife, Online-Anteil und Importstatus. Es werden ausschließlich freigegebene Standorte angezeigt.

Der bisherige CÜ-Import bleibt der verbindliche Abschluss: Erst mit der Übernahme fließen Verkäufe in die Monatszahlen ein. Einzelbuchungen und ältere Protokolle können gemeinsam übernommen werden; Dubletten, falsche Tage/Standorte und veraltete Versionen werden weiter abgewiesen. Die Auswahl ist auf 500 Buchungen begrenzt. Korrekturen erfolgen wie bisher durch Clubleitung/Admin in der CÜ.

„Normal / Einfach“ über den Werkzeugkacheln ist eine lokale Darstellungspräferenz pro Browser, keine zentrale Konfigurationsänderung. Einfach zeigt Symbol und Name. Die Admin-Rechte für die Kachelpflege ändern sich nicht.

Verifikation: `tests/sales.sql` prüft mehrere Mitarbeiter über denselben Zugang, wiederholte Buchungen, Eingabeprüfung, Standort-/Rollengrenzen und unveränderte CÜ-Übernahme mit vollständigem Rollback. `tests/shifts.sql` besteht weiterhin. `tests/sales.cjs` prüft die Gruppierung nach Name und Standort. `tests/roles-ui.cjs` prüft beide Ansichten, Speicherung der Präferenz, zwei Mitarbeiter, Tarifdetails und den bestehenden CÜ-Import im vollständig simulierten Browser. Desktop-/Mobilansichten wurden visuell geprüft; die unabhängige Prüfung gab den begrenzten UI-Umfang frei. Die Supabase-Sicherheitsprüfung enthält keine zusätzlichen Befunde.

## Admin-Tagesübersicht und Verkäufe vor Ort (9. Dezember 2026)

Nach `db/sales-entry.sql` die Erweiterung `db/admin-month.sql` anwenden. Neue Einzelverkäufe müssen `online: 0` übermitteln; die Eingabe wurde aus „Verkauf erfassen“ entfernt. Bestehende Buchungen bleiben unverändert. Online-Mitgliedschaften werden weiterhin in der CÜ erfasst und sind dort ein Teil der Tarifsumme.

Admins finden die „CÜ-Monatsübersicht“ unter Verwalten und im Vertragszahlen-Popup. Die Monatsmatrix zeigt jeden Kalendertag und jeden im Monatsstand eingerichteten Club. Standortfilter, Monatswechsel und „Nur offene CÜs“ dienen der Prüfung. Ein Klick zeigt Tarifzahlen, Erfasser, Erfassungs-/Änderungszeit sowie noch nicht importierte Verkäufe. Die Übersicht verändert keine Daten; „Aktualisieren“ lädt den Stand neu.

Aktive CÜs einschließlich Nullmeldungen zählen als eingetragen. Stornierte CÜs zählen nicht zur Vertragssumme. Vergangene Tage ohne aktive CÜ sind offen, einschließlich Wochenenden; heute und zukünftige Tage sind nicht überfällig. Tage vor dem Erfassungsbeginn und im Ausgangsstand sind gesondert markiert. Es wird kein Schließtagekalender unterstellt. Ohne Einzelmeldungen wird die monatliche Baseline nicht künstlich auf Tage verteilt. CÜ-Summen und Verkaufsprotokolle bleiben getrennt, sodass importierte Abschlüsse nicht doppelt zählen.

Der neue API-Befehl `admin.month` prüft eine aktive Sitzung und die aktuelle Admin-Rolle in der Datenbank. Die Hilfsfunktion ist privat, hat einen festen Suchpfad und keine Ausführungsrechte für öffentliche Clients. Tabellenrechte werden nicht erweitert. Die Monatsabfrage verwendet begrenzte Datumsbereiche und die vorhandenen Tagesindizes. SQL-Tests mit Rollback decken Rollen, Nullmeldungen, Korrekturen, Storno, Standortgrenzen, ausstehende Importe, Monatslängen und Ausgangsstände ab. Der weiterhin dokumentierte Hinweis zur deaktivierten Prüfung geleakter Passwörter ist unverändert.

## Kachelanordnung, Farben und Management-Grafiken (9. Dezember 2026)

Admins können Kacheln am Griff ziehen und an einer anderen Position loslassen. Die bisherigen Pfeile bleiben verfügbar; am fokussierten Griff funktionieren auch Pfeil hoch/runter. Escape oder Abbruch der Zeigerbewegung verwirft den laufenden Zug. Reihenfolge und Farbe bleiben Teil des Entwurfs und werden erst mit „Für alle Clubs speichern“ zentral übernommen.

`db/tile-colors.sql` erweitert die vorhandene Farbvalidierung auf zwölf zulässige Werte: orange, blue, green, purple, slate, red, pink, teal, cyan, yellow, lime und white. Die Bearbeitung zeigt benannte Farbmuster. Andere Konfigurationsprüfungen und Zugriffsrechte bleiben unverändert; beliebige CSS-Werte sind nicht erlaubt.

Unter Vertragszahlen steht Clubleitung und Admin der Reiter „Grafiken“ zur Verfügung. Er verwendet die bestehenden, serverseitig nach Standortrechten gefilterten Statistik- und CÜ-Abfragen. Er zeigt Neuverträge inklusive Ausgangsstand, Restmengen je Standortziel, manuell gepflegte Monatsabgänge, den daraus berechneten Saldo, Tagesbalken sowie einen bedingten Vorjahresvergleich. Standorte ohne Ziel werden ausdrücklich ausgewiesen. Übererfüllung eines Clubs gleicht die Ziellücke eines anderen nicht aus.

Tagesbalken enthalten ausschließlich aktive CÜs: Nullmeldungen sind 0, fehlende Meldungen bleiben Lücken, stornierte Meldungen zählen nicht. Ausgangsstände werden nicht künstlich auf Tage verteilt. Die Texttabelle enthält dieselben Tageswerte. Ein Vorjahresvergleich erfordert dieselben Standorte, vergleichbare Ausgangsstände und vollständige CÜs bis zum gleichen Kalendertag (bei Schaltjahren auf den Monatsletzten begrenzt). Fehlende Monate oder Meldungen werden nicht als 0 interpretiert; bei Vorjahreswert 0 wird keine Prozentänderung berechnet. Der Saldo ist Neuverträge bisher minus gepflegte Monatsabgänge, keine gemessene Wachstumsquote des Mitgliederbestands. Dafür fehlt weiterhin der Anfangsbestand.

„Abschlüsse heute“ und der zugehörige Detaildialog kürzen den Anzeigenamen auf ersten Vornamen plus Anfangsbuchstaben des letzten Namensteils. Gespeicherte Namen und Gruppierung bleiben vollständig, damit gleichlautende Kurzformen nicht zusammengezählt werden. Die Kürzung ist eine Anzeigeoption, keine Anonymisierung der zugänglichen Datensätze.

Prüfungen: `tests/contract-analytics.cjs` deckt Ausgangsstand, Rollen-Standortauswahl der gelieferten Daten, Null-/fehlende/stornierte/zukünftige CÜs, Zielrest, Vorjahresbedingungen, Nullnenner, Schaltjahr, Reihenfolge, Kurz-Namen und Farbvalidierung ab. `tests/tile-colors.sql` prüft alle Farben, Ablehnung unbekannter Werte und unsicherer URLs sowie private Funktionsrechte mit Rollback. Der simulierte Browser prüft echte Zeigerbewegung, Tastaturreihenfolge, zentrales Speichern, zwölf Farbauswahlen, Manager-Grafiken, ausgeblendete Grafiken für Theke, vollständiges/unvollständiges Vorjahr, Desktop/Mobil und weiterhin CÜ-Import und Benutzerverwaltung.
