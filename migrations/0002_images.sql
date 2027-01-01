-- Les images des idées (version 6.1). Cette migration ajoute deux tables, elle n'efface et ne modifie rien.

-- Ce qu'on sait d'une image, lu avec les idées : presque rien.
CREATE TABLE images (
  id TEXT PRIMARY KEY,        -- numéro créé sur l'appareil : un envoi répété ne fait pas de doublon
  idee TEXT NOT NULL,
  l INTEGER NOT NULL,         -- largeur et hauteur, en pixels : sa place est réservée avant qu'elle arrive
  h INTEGER NOT NULL,
  ordre INTEGER NOT NULL,
  cree INTEGER NOT NULL,
  ote INTEGER,                -- retirée à cet instant ; gardée 30 jours, pour « Annuler »
  poids INTEGER,              -- en octets, une fois l'image arrivée ; rien = encore dans l'appareil qui l'a prise
  maj INTEGER NOT NULL
);
CREATE INDEX images_idee ON images (idee);

-- L'image elle-même (JPEG, écrit en base64), à part : jamais lue avec la liste des idées, toujours une par une.
-- La petite d'abord : la lire n'oblige pas la base à parcourir la grande.
CREATE TABLE images_octets (id TEXT PRIMARY KEY, petite TEXT NOT NULL, grande TEXT NOT NULL);
