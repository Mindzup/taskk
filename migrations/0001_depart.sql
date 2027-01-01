-- La base de départ : vide. Aucun projet, aucune tâche, aucune idée. Une mise à jour de l'app ajoute ses changements dans de nouveaux
-- fichiers, à la suite (0002, 0003…) : elle n'efface rien.

-- « attend » est l'instant depuis lequel l'idée attend d'être revue : sa création, ou le matin (minuit, dans le fuseau du compte)
-- du jour où son délai finit. Discover montre les idées actives dont « attend » est passé, la plus ancienne d'abord.
CREATE TABLE idees (
  id TEXT PRIMARY KEY,                       -- numéro unique créé sur le téléphone : un envoi répété ne fait pas de doublon
  texte TEXT NOT NULL,
  cree INTEGER NOT NULL,
  projet TEXT,                               -- id d'un projet, ou vide = « Sans projet »
  par TEXT,                                  -- qui a choisi le projet : mot (mot-clé) | main
  attend INTEGER NOT NULL,
  passages INTEGER NOT NULL DEFAULT 0,       -- « Passer » de suite sans améliorer le texte : repos de 7, 14 puis 30 jours
  etat TEXT NOT NULL DEFAULT 'active' CHECK (etat IN ('active', 'corbeille', 'tache')),
  source TEXT NOT NULL DEFAULT 'clavier',    -- clavier | voix
  maj INTEGER NOT NULL,
  tache TEXT                                 -- une idée devenue tâche garde le numéro de sa tâche
);

-- « mots » : des mots-clés, en JSON ; une idée ou une tâche qui en contient un est rangée là toute seule. « parent » : sous-projet de ce
-- projet (un seul niveau). « favori » : montré en tête de Parcourir.
CREATE TABLE projets (id TEXT PRIMARY KEY, nom TEXT NOT NULL, mots TEXT NOT NULL DEFAULT '[]', ordre INTEGER NOT NULL, actif INTEGER NOT NULL DEFAULT 1, parent TEXT, favori INTEGER NOT NULL DEFAULT 0);

-- Chaque geste, avec l'état d'avant : sert à « Annuler » et à ne jamais appliquer deux fois le même geste.
CREATE TABLE journal (op TEXT PRIMARY KEY, idee TEXT NOT NULL, type TEXT NOT NULL, t INTEGER NOT NULL, avant TEXT, recu INTEGER NOT NULL, annule INTEGER NOT NULL DEFAULT 0);
CREATE INDEX journal_idee ON journal (idee);

CREATE TABLE essais (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, fin INTEGER NOT NULL);  -- codes refusés, par connexion internet

-- « jour » ("2027-01-15") et « heure » ("14:30") sont ceux qu'on a écrits, dans le fuseau du compte : aucun instant n'est gardé,
-- un changement d'heure ne déplace donc aucune tâche. « repete » et « etiquettes » sont du JSON (voir public/app/taches.js).
CREATE TABLE taches (
  id TEXT PRIMARY KEY,                       -- numéro unique créé sur le téléphone
  titre TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  projet TEXT,                               -- id d'un projet, ou vide = boîte de réception
  parent TEXT,                               -- sous-tâche de cette tâche
  jour TEXT,
  heure TEXT,
  repete TEXT,
  priorite INTEGER NOT NULL DEFAULT 4,       -- 1 (la plus haute) à 4 (aucune)
  etiquettes TEXT NOT NULL DEFAULT '[]',
  ordre REAL NOT NULL,                       -- rangement à la main
  etat TEXT NOT NULL DEFAULT 'active' CHECK (etat IN ('active', 'faite', 'supprimee')),
  faite INTEGER,                             -- quand elle a été cochée la dernière fois
  fois INTEGER NOT NULL DEFAULT 0,           -- tâche répétée : nombre de fois cochée
  tour INTEGER NOT NULL DEFAULT 0,           -- sous-tâche : le « fois » de sa mère quand elle a été cochée
  idee TEXT,                                 -- l'idée d'origine
  cree INTEGER NOT NULL,
  maj INTEGER NOT NULL,
  section TEXT,                              -- la section du projet où la tâche est rangée (vide = hors section)
  rj REAL,                                   -- rang dans la journée (Aujourd'hui, À venir), quand elle a été rangée à la main
  duree INTEGER,                             -- en minutes, facultative ; sans durée, la tâche occupe 30 minutes à l'affichage
  prec TEXT,                                 -- où en était une tâche répétée avant sa dernière coche : { jour, faite, rj }
  rappels TEXT                               -- quand elle prévient, en JSON : rien = le rappel par défaut des réglages ; [] = aucun ; sinon des minutes avant la tâche, ou des instants précis
);
CREATE INDEX taches_parent ON taches (parent);
-- Chaque minute, lire seulement les tâches qui peuvent prévenir.
CREATE INDEX taches_jour ON taches (jour);
CREATE INDEX taches_rappels ON taches (rappels) WHERE rappels IS NOT NULL;

CREATE TABLE filtres (id TEXT PRIMARY KEY, nom TEXT NOT NULL, regle TEXT NOT NULL, ordre REAL NOT NULL, maj INTEGER NOT NULL);

-- « replie » : la section est repliée à l'écran. Retirer une section laisse ses tâches dans le projet.
CREATE TABLE sections (id TEXT PRIMARY KEY, projet TEXT NOT NULL, nom TEXT NOT NULL, ordre REAL NOT NULL, replie INTEGER NOT NULL DEFAULT 0, maj INTEGER NOT NULL);
CREATE INDEX sections_projet ON sections (projet);

-- Les réglages du compte, sur une seule ligne (id fixe, voir public/app/couleur.js) : ils suivent d'un appareil à l'autre. « couleur » : le
-- nom d'une pastille (« rouge ») ou une couleur libre (« #rrggbb »). « rappels » : le rappel par défaut, rien = à l'heure de la tâche.
-- « icone » : rien = celle d'office. « mode » : auto (suit l'appareil), clair ou sombre, rien = auto.
CREATE TABLE reglages (id TEXT PRIMARY KEY, couleur TEXT, maj INTEGER NOT NULL, rappels TEXT, icone TEXT, mode TEXT);

-- Un appareil où les rappels sont activés. `endpoint`, `p256dh`, `auth` : l'adresse d'envoi donnée par Apple (ou Google) et ses clés ;
-- elles ne sortent jamais dans l'export. `site` : l'adresse de l'app. `acces` : l'empreinte de l'accès ; le code changé, l'appareil ne
-- reçoit plus rien. `etat` : actif, arrete (à la main), expire (l'adresse d'envoi est morte).
CREATE TABLE abonnements (id TEXT PRIMARY KEY, endpoint TEXT NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, site TEXT NOT NULL, acces TEXT NOT NULL, appareil TEXT NOT NULL,
  etat TEXT NOT NULL DEFAULT 'actif', raison TEXT, cree INTEGER NOT NULL, vu INTEGER NOT NULL);

-- Une notification à envoyer à un appareil à une heure (`du`). `etat` : attend, part (prise par un passage, jamais reprise par un autre),
-- envoye, expire, refuse, perime (trop tard), remplace. `ouvert` : l'heure où elle a été touchée. Née d'une tâche, elle en garde le numéro
-- (jamais le texte) et une clé unique « appareil | tâche | instant » : jamais deux fois la même.
CREATE TABLE envois (id TEXT PRIMARY KEY, abonnement TEXT NOT NULL, sorte TEXT NOT NULL, du INTEGER NOT NULL, etat TEXT NOT NULL DEFAULT 'attend', tours INTEGER NOT NULL DEFAULT 0, parti INTEGER, statut INTEGER, ouvert INTEGER, tache TEXT, cle TEXT);
CREATE INDEX envois_du ON envois (etat, du);
CREATE UNIQUE INDEX envois_cle ON envois (cle);

-- La signature présentée à Apple ou Google, gardée quelques heures : Apple demande de ne pas la refaire plus d'une fois par heure.
CREATE TABLE jetons (origine TEXT PRIMARY KEY, jeton TEXT NOT NULL, fin INTEGER NOT NULL);
-- Jusqu'où le passage de chaque minute est allé : ce qui a manqué (panne courte) est rattrapé, ce qui était déjà passé ne l'est pas.
CREATE TABLE reperes (cle TEXT PRIMARY KEY, valeur INTEGER NOT NULL);

-- L'accès (src/code.js). Le code choisi au premier écran n'est pas gardé : seulement son empreinte, mêlée à un sel et à un secret qui
-- n'est pas dans la base (CLE). « prenom » : facultatif, pour la dictée et l'export.
CREATE TABLE acces (id TEXT PRIMARY KEY CHECK (id = 'code'), sel TEXT NOT NULL, empreinte TEXT NOT NULL, prenom TEXT, maj INTEGER NOT NULL);
-- Les liens du premier écran et du code oublié : un seul usage, et une fin. La base ne garde que l'empreinte du lien.
CREATE TABLE liens (jeton TEXT PRIMARY KEY, cree INTEGER NOT NULL, fin INTEGER NOT NULL, servi INTEGER);
