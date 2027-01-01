# Mettre à jour, revenir en arrière

## Mettre à jour

Quand une nouvelle version existe, une ligne apparaît en haut des Réglages, avec [ce qui change](nouveautes.md) et la phrase à dire à votre IA. L'app regarde une fois par jour au plus, quand vous l'ouvrez. Elle ne se met jamais à jour seule.

Demandez à votre IA, sur l'ordinateur : « Mets Taskk à jour : trouve son dossier (souvent ~/taskk), lis AGENTS.md et lance mettre-a-jour. » Ou tapez :

```
node outils/taskk.mjs mettre-a-jour
```

Dans l'ordre, la commande :

1. récupère la nouvelle version, et s'arrête là s'il n'y en a pas ;
2. copie toute votre base dans `sauvegardes/`, images comprises ;
3. lance les tests, et s'arrête là s'ils ne passent pas ;
4. prépare la base, met en ligne et vérifie.

Vos appareils prennent la nouvelle version à leur prochaine ouverture. Vous n'avez rien à réinstaller.

Si une étape échoue, l'app en place continue de marcher. Pendant la copie, elle peut ne pas répondre : quelques secondes d'habitude, plus longtemps avec des centaines d'images. Ce que vous notez à ce moment-là attend sur l'appareil et part ensuite.

## Revenir en arrière

```
node outils/taskk.mjs revenir
```

La version d'avant revient en quelques secondes. Vos tâches et vos idées ne bougent pas.

## Si vous avez modifié l'app

La mise à jour s'arrête avant d'écraser vos changements et donne la liste des fichiers. Votre IA peut alors :

1. mettre vos changements de côté (`git stash`, ou une copie des fichiers) ;
2. lancer `mettre-a-jour` ;
3. remettre vos changements, puis lancer `npm test` et `node outils/taskk.mjs publier`.

## Les sauvegardes

`node outils/taskk.mjs sauvegarde` écrit un fichier `.sql` dans `sauvegardes/`. Il contient toutes vos tâches, vos idées et vos images, en clair : gardez-le pour vous. On y trouve aussi votre prénom, les empreintes de votre code et des clés de vos IA (jamais les clés), et les adresses de vos notifications. L'adresse secrète de vos agendas Google, elle, n'y est pas : il faudrait les brancher de nouveau. Git ne le prend pas. Une image qui attend encore sur un appareil n'y est pas : regardez « À jour » en bas des Réglages avant. Avec beaucoup d'images, il peut peser plusieurs centaines de Mo. Aucune sauvegarde n'est effacée automatiquement ; faites le tri vous-même.

Dans l'app, **Réglages** propose aussi un export en texte, sans les images, et une sauvegarde complète en JSON, avec elles. Les deux contiennent aussi les tâches terminées et la corbeille : relisez-les avant de les donner à quelqu'un.

### Remettre la base comme avant

Cloudflare garde l'histoire de la base pendant 7 jours avec l'offre gratuite. C'est le moyen le plus sûr après une fausse manœuvre, et il remet aussi les images et les agendas. Le fichier `.sql` est une copie de secours, pour après ces 7 jours. Il ne se remet pas d'un clic : il faut une base neuve, jamais celle en place, et l'aide de votre IA, car les images y sont des lignes trop longues pour l'import habituel de Cloudflare. Demandez à votre IA, en lui donnant le jour et l'heure voulus :

```
node outils/taskk.mjs sauvegarde
node node_modules/wrangler/bin/wrangler.js d1 time-travel restore BASE -c wrangler.compte.json --timestamp=2027-01-15T08:00:00+01:00
```

`BASE` désigne la base de Taskk, quel que soit son nom sur votre compte : ne le remplacez pas. Tout ce qui a été écrit après cette heure est perdu, d'où la sauvegarde juste avant.

Si vous aviez changé de code d'accès entre-temps, l'ancien remarche : lancez `code-oublie` juste après. Une IA dont vous aviez coupé l'accès entre-temps le retrouve aussi : coupez-la de nouveau dans Réglages, **Connecter une IA**.
