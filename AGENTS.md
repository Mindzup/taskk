# Instructions pour l'IA qui installe Taskk

Taskk est une app de tâches et d'idées pour **une seule personne**, sur son propre compte Cloudflare. Ton travail : la mettre en ligne telle quelle, en demandant le moins possible. La personne n'est souvent pas développeuse. Parle sa langue, sans jargon.

## Installer

1. **Un dossier durable.** Clone ce dépôt dans son dossier personnel (par exemple `~/taskk`) : les mises à jour partiront de là. S'il y est déjà, Taskk a déjà été installée d'ici : garde ce dossier et passe à l'étape 2. Évite Documents et le Bureau, souvent copiés par iCloud ou OneDrive, et les dossiers provisoires. Sans Git, télécharge l'archive : `https://codeload.github.com/Mindzup/taskk/tar.gz/refs/heads/main`.
2. **Node 22.19 ou plus récent** (`node --version`). S'il manque, installe-le : voir « Node manque » plus bas. Ne lance pas `npm install`, l'outil s'en charge.
3. **Préviens la personne**, sans attendre de réponse : « Une page Cloudflare va s'ouvrir : connectez-vous, puis cliquez sur Autoriser dans les deux minutes. Pas encore de compte ? Créez-le, c'est gratuit, et confirmez l'e-mail reçu : je relancerai. Ensuite, une seconde page s'ouvrira avec un QR code : gardez-la. » Si cet ordinateur est déjà connecté à Cloudflare, la première page ne s'ouvre pas et la commande prend ce compte.
4. **Lance, depuis le dossier, avec un délai de 10 minutes** (la commande attend son clic) :

   ```
   node outils/taskk.mjs installer
   ```

   Elle crée la base et les clés, met l'app en ligne, vérifie, puis ouvre une page avec un QR code.
5. **Vérifie**, quand la commande est sortie avec le code 0 : `node outils/taskk.mjs etat` doit afficher « Vérifié : l'app répond, et rien ne sort sans code ». Sinon, suis la « Prochaine étape » qu'elle affiche. Si cette étape est de scanner le QR code, c'est à la personne de la faire.
6. **Dis-lui la suite** :

   > C'est en ligne, sur votre compte Cloudflare <nom du compte>. Une page avec un QR code s'est ouverte ; si vous ne la voyez pas, dites-le-moi. Scannez-le avec l'appareil photo de votre téléphone, ou cliquez sur « Ouvrir sur cet ordinateur ». Choisissez votre code dans l'app, puis suivez l'écran pour l'ajouter à l'écran d'accueil ou au Dock ; votre code y sera redemandé une fois. Le QR code marche 24 heures, jusqu'à ce que le code soit choisi.
   >
   > Pour recevoir les rappels, ouvrez Taskk depuis son icône, puis Réglages (dans Parcourir sur téléphone), « Activer les rappels », et « Envoyer un essai ».
   >
   > Votre autorisation Cloudflare reste sur cet ordinateur, pour les mises à jour. Une IA à qui vous ouvrez le dossier de Taskk pourrait s'en servir pour lire vos données. Dites-le-moi si vous voulez la retirer un jour : l'app continuera de marcher.
   >
   > Une fois votre code choisi, l'app s'ouvre aussi sur vos autres appareils, à cette adresse et avec le même code : <adresse de l'app>
   >
   > Si vous voulez, je pourrai aussi voir et ranger vos tâches : dans l'app, Réglages, « Connecter une IA ». C'est facultatif.

Si la commande a écrit, même sur une ligne « ✓ », que l'Union européenne n'est pas garantie, ajoute avant le dernier paragraphe : « Si vous vivez dans l'Union européenne : vos données n'y sont pas forcément gardées, car l'horloge de votre ordinateur est réglée sur un autre pays. »

« Connecter une IA » se propose une seule fois : n'insiste pas, et ne crée pas l'accès toi-même. Si la personne accepte, elle suit `docs/connecter-son-ia.md` : elle copie la commande dans l'app et la colle dans son terminal, pas ici. Dis-lui quelle IA choisir dans la liste : toi.

Ton travail s'arrête là, sans attendre que la personne ait choisi son code. Ne dis pas que les notifications marchent : elle le saura en touchant « Envoyer un essai » dans l'app.

| Code de sortie | Ce qui s'est passé | Quoi faire |
|---|---|---|
| 0 | c'est fini. Lis tout de même la sortie : une ligne qui commence par « ! » dit ce qui manque (pas de réponse, pas de notifications) | les étapes 5 et 6, en disant ce qui manque. Code déjà choisi ? Il n'y a pas de QR code : donne seulement l'adresse |
| 2 | plusieurs comptes Cloudflare | demande lequel, puis relance avec `--compte <numéro>`. La personne hésite ? Conseille le sien, pas celui d'un employeur ou d'un client |
| 3 | l'autorisation n'est pas arrivée en 2 minutes | dis-le et relance : c'est la dernière page ouverte qui compte. La personne crée son compte, ou c'est la deuxième fois ? Attends qu'elle te dise qu'elle est connectée |
| 4 | l'app est en ligne mais ne répond pas encore, c'est courant sur un compte neuf | attends deux minutes, relance |
| autre | le message dit quoi faire | suis-le, puis relance la même commande |

Relancer `installer` n'efface rien et reprend où elle s'est arrêtée. Seul effet, tant que le code n'est pas choisi : un nouveau QR code remplace l'ancien, qui s'éteint.

## Mettre à jour

La personne te dit « Mets Taskk à jour », souvent avec la phrase donnée par les Réglages de l'app. L'app ne sait pas où est son dossier : à toi de le trouver.

1. **Trouve le dossier** : `~/taskk` d'habitude. Sinon, cherche dans son dossier personnel celui qui contient `outils/taskk.mjs`. S'il y en a plusieurs, le bon contient aussi `.taskk/etat.json`. Introuvable (autre ordinateur, dossier effacé) ? Reprends-le comme aux étapes 1 et 2 d'« Installer », puis continue ici : la commande retrouve l'app et ses données sur le compte Cloudflare.
2. **Lance, depuis ce dossier, avec un délai de 10 minutes** : `node outils/taskk.mjs mettre-a-jour`. Elle sauvegarde, teste, met en ligne et vérifie. Si une page Cloudflare s'ouvre, la personne clique sur **Autoriser**. Les codes de sortie sont ceux du tableau plus haut.
3. **Dis-lui** la version en ligne et, en deux ou trois lignes, ce qui change (`docs/nouveautes.md`). Ses appareils la prennent à leur prochaine ouverture.

- « Taskk n'est pas encore sur ce compte » : **ne lance pas `installer`**, il créerait une deuxième app, vide. Demande-lui avec quel compte Cloudflare elle l'avait installée.
- Des fichiers ont été modifiés dans le dossier : suis `docs/mettre-a-jour.md`, sans rien écraser.

## La seule question permise

« Quel compte Cloudflare ? », et seulement si la commande sort avec le code 2. Tout le reste a une valeur par défaut, ou se choisit dans l'app : code d'accès, prénom, couleur, projets, fuseau horaire (celui de l'appareil est déjà proposé). Ne propose ni nom, ni adresse, ni option.

## Ce que tu ne fais pas

1. **Ne redessine pas et ne réécris pas l'app pendant l'installation.** Aucun fichier du dossier n'est à modifier. L'interface est voulue telle qu'elle est.
2. **Ne demande jamais un code ou une clé dans la conversation**, et n'en affiche pas. Il n'y a aucune clé à copier pour installer. Si la personne t'écrit son code d'accès, dis-lui d'en choisir un autre. Si elle colle la commande ou la clé de « Connecter une IA », ne t'en sers pas : dis-lui de couper cet accès dans l'app et d'en créer un autre.
3. **Ne lis pas `.taskk/ouvrir.html` et n'affiche pas son lien** : il permet de choisir le code. Page fermée trop tôt ? `node outils/taskk.mjs code-oublie` en ouvre une neuve. `--afficher-lien` ne sert que si rien ne peut s'ouvrir, et à sa demande.
4. **N'efface jamais la base** (`wrangler d1 delete`, `DROP`, `DELETE`) et ne supprime rien sur son compte Cloudflare. Ses tâches et ses idées n'existent que là.
5. **Ne publie pas ce dossier** : `.taskk/`, `wrangler.compte.json` et `sauvegardes/` sont personnels. Ils sont déjà dans `.gitignore`.
6. Ne lance pas `npm audit fix` : il changerait la version de l'outil de Cloudflare.

## Pannes connues

**Node manque.**
- Windows : `winget install OpenJS.NodeJS.LTS`, puis ouvre un nouveau terminal.
- Mac avec Homebrew : `brew install node`.
- Mac sans Homebrew, sans mot de passe d'administrateur :

  ```
  V=https://nodejs.org/dist/latest-v24.x; A=$(uname -m | sed s/x86_64/x64/)
  F=$(curl -fsSL $V/ | grep -o "node-v[0-9.]*-darwin-$A.tar.gz" | head -1)
  mkdir -p ~/.local/node && curl -fsSL $V/$F | tar -xz -C ~/.local/node --strip-components=1
  ```

  Commence ensuite **chaque** commande par `export PATH="$HOME/.local/node/bin:$PATH";` et ajoute cette même ligne à `~/.zshrc`, pour la suite.

**Git manque.** Il n'est pas nécessaire : prends l'archive (étape 1). N'installe pas les outils d'Apple pour cela.

**Rien ne s'ouvre, ou tu travailles à distance.** `--sans-ouvrir` affiche les adresses à ouvrir. L'autorisation Cloudflare revient sur `localhost:8976` : le navigateur doit être sur l'ordinateur où tourne la commande.

**Cloudflare demande de confirmer l'adresse e-mail.** La personne clique sur le lien reçu, puis tu relances.

**Cloudflare refuse une demande faute de droits** (`Authentication error`, code 10000). Relance la même commande avec `--autorisation-complete` : elle redemande l'autorisation, avec tous les droits habituels de l'outil de Cloudflare.

**La personne demande à quoi sert l'autorisation.** À mettre en ligne un programme et sa base sur son compte. Elle reste ensuite sur l'ordinateur, et qui s'en sert peut lire la base : dis-le, et propose de la retirer (commande dans `docs/confidentialite.md`).

Le reste est dans `docs/depannage.md`.

## Après l'installation

| La personne veut | Commande ou guide |
|---|---|
| mettre à jour | « Mettre à jour », plus haut. Rien de nouveau ? La commande le dit et s'arrête |
| revenir à la version d'avant | `node outils/taskk.mjs revenir` ; `docs/mettre-a-jour.md` |
| un mode d'emploi : Dock, clavier, images, fuseau horaire, notifications | `docs/iphone-et-mac.md` : réponds avec |
| « un nouveau lien Taskk », la page du QR code fermée, un code oublié ou connu de quelqu'un | `node outils/taskk.mjs code-oublie`. Si `etat` dit que le code est déjà choisi et que la personne le connaît, l'adresse de l'app suffit |
| une copie de ses données | dans l'app, Réglages (dans Parcourir sur iPhone) : « Exporter idées et tâches », lisible, sans les images ; « Sauvegarde complète », avec elles. Copie de secours technique : `node outils/taskk.mjs sauvegarde`, un fichier `.sql`, images comprises. Aucun n'est protégé, et tous contiennent ses notes, ses tâches terminées et sa corbeille : à garder pour elle. Un ami veut l'app ? Donne-lui le lien GitHub |
| voir son agenda Google | `docs/google-agenda.md` : elle colle l'adresse secrète elle-même dans l'app. Ne la demande jamais, et n'en veux pas si elle la propose |
| que son IA voie et range ses tâches | `docs/connecter-son-ia.md` : elle crée l'accès dans l'app et colle elle-même la commande dans son terminal. Ne demande jamais la clé. Dis-lui que ce que l'IA lit part chez son fournisseur |
| ses tâches de Todoist | `docs/importer-todoist.md` : elle le fait dans l'app, pas toi |
| changer l'app elle-même | lis `DESIGN.md`, modifie, `npm test`, essaie avec `npm run essai`, puis `node outils/taskk.mjs publier` |

Préviens-la avant une modification : les mises à jour suivantes demanderont de la remettre à la main.

## Où sont les choses

```
public/        l'app : index.html, app/ (écrans, règles), sw.js (hors connexion)
src/           le Worker : accès, tâches et idées, images, dictée, rappels, IA connectées, premier écran
migrations/    la base, dans l'ordre ; une migration publiée ne change plus
outils/        taskk.mjs (toutes les commandes), essai sur l'ordinateur
test/          les tests : npm test
docs/          les guides pour la personne
```
