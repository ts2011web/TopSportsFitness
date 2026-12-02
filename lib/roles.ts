export type CockpitRole = 'desk' | 'manager' | 'admin';
export const roleNames: Record<CockpitRole, string> = {desk: 'Theke', manager: 'Clubleitung', admin: 'Admin'};
export const roleDescriptions: Record<CockpitRole, string> = {
 desk: 'Tools und Partnerkonditionen nutzen, Vertragszahlen ansehen und CÜ für freigegebene Standorte erfassen.',
 manager: 'Zusätzlich Ansprechpartner und interne Partnerinformationen ansehen sowie Firmen und Vereine für freigegebene Standorte anlegen und bearbeiten.',
 admin: 'Alle Standorte verwalten, Benutzerrechte vergeben, News und Kacheln pflegen sowie Tagesmeldungen korrigieren.'
};
