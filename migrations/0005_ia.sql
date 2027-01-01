-- Connecter une IA (version 6.4). Cette migration ajoute, elle n'efface et ne modifie rien.

-- Un accès donné à une IA. La clé n'est montrée qu'une fois, à sa création : seule son empreinte est ici, et elle part quand l'accès est
-- coupé. La ligne, elle, reste : elle dit encore qui a fait les changements passés.
CREATE TABLE acces_ia (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  droit TEXT NOT NULL CHECK (droit IN ('lire', 'modifier')),
  empreinte TEXT UNIQUE,                     -- vide = coupé
  repere TEXT NOT NULL,                      -- dit sous quel code d'accès il a été créé (ou gardé) : quand le code change, l'app propose de tout couper
  cree INTEGER NOT NULL,
  vu INTEGER,                                -- dernière utilisation
  coupe INTEGER,
  n INTEGER NOT NULL DEFAULT 0, fin INTEGER NOT NULL DEFAULT 0,      -- demandes dans la minute en cours, et sa fin
  nj INTEGER NOT NULL DEFAULT 0, finj INTEGER NOT NULL DEFAULT 0     -- demandes dans la journée en cours, et sa fin
);

-- Un geste fait par une IA : quel accès, et quelle demande. « lot » réunit les gestes d'une même demande, pour les annuler ensemble ;
-- « demande » est l'empreinte de ce qui a été demandé, pour ne pas l'ajouter deux fois si l'IA répète. Vides pour tous les autres gestes.
ALTER TABLE journal ADD COLUMN acces TEXT;
ALTER TABLE journal ADD COLUMN lot TEXT;
ALTER TABLE journal ADD COLUMN demande TEXT;
CREATE INDEX journal_ia ON journal (recu) WHERE acces IS NOT NULL;
CREATE INDEX journal_lot ON journal (lot) WHERE lot IS NOT NULL;
CREATE INDEX journal_demande ON journal (demande) WHERE demande IS NOT NULL;

-- « Quelque chose a changé ? » : ce qui ne passe pas par le journal (projets, agendas, images arrivées, accès) se compte ici, dans la table des repères.
INSERT OR IGNORE INTO reperes (cle, valeur) VALUES ('neuf', 0);
