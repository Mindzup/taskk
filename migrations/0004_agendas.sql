-- Google Agenda en lecture seule (version 6.3). Cette migration ajoute, elle n'efface et ne modifie rien.

-- L'adresse secrète d'un agenda ouvre tout l'agenda : elle ne sort jamais d'ici. Ni envoyée à un appareil, ni dans le journal, ni dans un
-- export. Retirer un agenda efface sa ligne. Les rendez-vous, eux, ne sont pas gardés par le serveur : chaque appareil en a sa copie.
CREATE TABLE agendas (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  adresse TEXT NOT NULL UNIQUE,
  cree INTEGER NOT NULL
);

-- « cache » : les rendez-vous ne se montrent pas dans Aujourd'hui ; rien ou « auj » = ils s'y montrent.
ALTER TABLE reglages ADD COLUMN agenda TEXT;
