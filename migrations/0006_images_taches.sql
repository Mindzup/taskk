-- Les images des tâches (version 6.6). Cette migration ajoute une table, elle n'efface et ne modifie rien.
-- Une table à part, de la même forme que `images` : le ménage de chaque jour des versions 6.1 à 6.5 efface de `images` tout ce qui n'a pas
-- d'idée. Revenir à l'une d'elles ne touche donc pas aux images des tâches. Les images elles-mêmes vont dans `images_octets`, comme les autres.
CREATE TABLE images_taches (
  id TEXT PRIMARY KEY,
  tache TEXT NOT NULL,
  l INTEGER NOT NULL,
  h INTEGER NOT NULL,
  ordre INTEGER NOT NULL,
  cree INTEGER NOT NULL,
  ote INTEGER,
  poids INTEGER,
  maj INTEGER NOT NULL
);
CREATE INDEX images_taches_tache ON images_taches (tache);
