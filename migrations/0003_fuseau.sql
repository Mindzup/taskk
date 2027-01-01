-- Le fuseau horaire du compte (version 6.2). Cette migration ajoute, elle n'efface et ne modifie rien.

-- Un nom comme « Asia/Dubai » (public/app/fuseau.js) ; rien = Europe/Paris, l'heure des versions d'avant. Le premier écran écrit celui de l'appareil.
ALTER TABLE reglages ADD COLUMN fuseau TEXT;

-- Ce qu'un rappel annonce, tel qu'il est écrit dans la tâche (« 2027-01-15T09:00|0 »), sans l'instant : après un changement de fuseau,
-- la même heure tombe à un autre instant, et le même rappel ne doit pas sonner deux fois. Vidé si l'envoi n'est jamais arrivé.
ALTER TABLE envois ADD COLUMN moment TEXT;
CREATE UNIQUE INDEX envois_moment ON envois (abonnement, tache, moment) WHERE moment IS NOT NULL;
