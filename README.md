# Taskk

Vos tâches et vos idées dans une app rien qu'à vous, sur iPhone et sur ordinateur. Votre IA l'installe sur **votre** compte Cloudflare gratuit, en une commande.

<video src="https://github.com/user-attachments/assets/db59671d-8b06-464b-80e8-855cf7a77ef4" width="300" controls></video>

![Taskk sur iPhone : Aujourd'hui, À venir, Idées et Parcourir, avec des données d'exemple](docs/images/app.png)

## Ce que vous obtenez

| | |
|---|---|
| **Écrire comme on parle** | « Appeler Paul demain 9h p1 #maison » : la date, l'heure, la priorité et le projet sont compris |
| **Dicter** | le micro de l'app transcrit, puis range la tâche ou l'idée |
| **Voir** | aujourd'hui, à venir, par projet, et un calendrier par jour, semaine ou mois |
| **Répéter** | « chaque lundi », « le dernier vendredi du mois », « 3 jours après l'avoir faite » |
| **Être prévenu** | une notification à l'heure de la tâche, même app fermée |
| **Trier ses idées** | une par une, d'un geste : plus tard, en tâche, ou à la corbeille |
| **Illustrer une idée ou une tâche** | jusqu'à 4 images chacune, prises en photo, collées ou glissées |
| **Voir ses rendez-vous** | votre [agenda Google](docs/google-agenda.md) à côté de vos tâches, en lecture seule |
| **Connecter votre IA** | [si vous le voulez](docs/connecter-son-ia.md), elle voit, ajoute, modifie et met à la corbeille vos tâches et vos idées |
| **Sans réseau** | tout marche hors connexion et part au retour du réseau |

Vous utilisez Todoist ? [Vos tâches s'importent](docs/importer-todoist.md), et vous voyez tout avant d'ajouter.

### Sur ordinateur

La liste au centre, le détail à droite, et des touches pour aller vite : `N` pour ajouter, `⌘K` ou `Ctrl K` pour chercher, `?` pour voir les autres touches.

![Taskk sur ordinateur : la liste du jour et le détail d'une tâche, avec des données d'exemple](docs/images/ordinateur.png)

## L'installer

Il vous faut :

- un ordinateur, Mac ou Windows, avec une IA qui peut y lancer des commandes (Claude Code, Codex, Cursor…) ;
- un compte **Cloudflare gratuit**. Vous pouvez [le créer avant](https://dash.cloudflare.com/sign-up), sans carte bancaire ; pensez à confirmer l'e-mail reçu.

Donnez ce message à votre IA :

> Installe-moi Taskk : https://github.com/Mindzup/taskk
> Mets le dossier sur mon ordinateur, lis AGENTS.md et suis-le jusqu'au bout. Je ne suis pas développeur : fais tout toi-même.

Ensuite :

1. Une page Cloudflare s'ouvre. Cliquez sur **Autoriser**. Il n'y a aucune clé à copier.
2. Une page avec un QR code s'ouvre. Scannez-le avec votre téléphone, ou continuez sur l'ordinateur.
3. Choisissez votre code d'accès **dans l'app**, puis ajoutez-la à l'écran d'accueil ou au Dock.

Le Dock, les notifications, le clavier : [iPhone et ordinateur](docs/iphone-et-mac.md).

## Ce que ça coûte

Rien, avec l'offre gratuite de Cloudflare. Sans carte bancaire enregistrée, Cloudflare ne peut rien vous facturer : au-delà d'une limite, l'app s'arrête jusqu'au lendemain.

| Limite gratuite | En clair |
|---|---|
| 100 000 visites par jour | les rappels en prennent 1 440. L'app à l'écran demande s'il y a du neuf : 360 à 1 200 fois par heure et par appareil, rien quand elle est cachée. iPhone et Mac affichés jour et nuit : environ 20 000 |
| 10 000 unités d'IA par jour | environ 3 heures de dictée |
| 500 Mo de données | les tâches ne pèsent presque rien ; comptez environ 1 000 images |
| 5 passages programmés par compte | Taskk en prend un, pour les rappels |
| 10 millisecondes de calcul par action | Taskk en prend 1 à 5 d'habitude, parfois un peu plus de 10. Une demande de votre IA : 1 à 4 |

Ces temps de calcul ont été mesurés sur un compte payant, sans images, et pas sur un compte gratuit ; ceux de l'IA, sur un ordinateur, avec 500 tâches. Recevoir une image en demande un peu plus. Cloudflare laisse passer les dépassements isolés. Si l'app répond par moments « erreur 1102 », c'est cette limite, et [le dépannage](docs/depannage.md) dit quoi faire.

À 450 Mo, l'app n'envoie plus de nouvelles images et garde le reste de la place pour vos tâches et vos idées.

## Bon à savoir

- **Une app pour une personne.** Pas de partage de projets, pas de comptes multiples.
- **Google Agenda se lit, sans se modifier**, et Google met parfois plusieurs heures à donner un changement.
- **En français**, partout dans le monde : l'app prend le fuseau horaire de votre appareil, et vous pouvez en changer.
- **Connecter une IA est facultatif.** Vous coupez son accès quand vous voulez, et vous annulez ce qu'elle a changé. Ce qu'elle lit part chez son fournisseur. Claude Code et Codex ont été essayés pour de vrai, sur Mac ; pour Cursor et pour Windows, seulement la commande à copier.
- **Les notifications demandent iOS 16.4** ou plus récent, et l'app ajoutée à l'écran d'accueil.
- **Rien ne se met à jour sans vous.** Quand une nouvelle version existe, les Réglages le disent et donnent la phrase à dire à votre IA : [nouveautés](docs/nouveautes.md).
- **Vos données restent sur votre compte Cloudflare.** Nous n'en voyons rien : [qui voit quoi](docs/confidentialite.md).

## Documentation

[iPhone et ordinateur](docs/iphone-et-mac.md) · [Importer de Todoist](docs/importer-todoist.md) · [Google Agenda](docs/google-agenda.md) · [Connecter son IA](docs/connecter-son-ia.md) · [Mettre à jour](docs/mettre-a-jour.md) · [Nouveautés](docs/nouveautes.md) · [Dépannage](docs/depannage.md) · [Confidentialité](docs/confidentialite.md) · [Installer à la main](docs/installer.md) · [Une vraie app Apple ?](docs/vraie-app.md) · [Design](DESIGN.md) · [Crédits](CREDITS.md)

## Licence

Copyright 2027 Mindzup. Taskk est gratuite et son code est visible, sous licence [PolyForm Internal Use 1.0.0](https://polyformproject.org/licenses/internal-use/1.0.0). Cette licence vise un usage professionnel : une [autorisation à part](USAGE-PERSONNEL.md) couvre l'usage personnel. En clair :

- **Oui** : l'installer pour vous, pour votre travail ou votre vie personnelle, et la modifier comme vous voulez.
- **Non** : la revendre, la redistribuer ou en publier une copie, même modifiée. Pour la partager, donnez le lien de cette page.

Seuls les textes de [LICENSE](LICENSE) et de [USAGE-PERSONNEL.md](USAGE-PERSONNEL.md) font foi. Les éléments repris d'autres projets gardent leur licence : voir [CREDITS.md](CREDITS.md).

Taskk n'est affiliée ni à Cloudflare, ni à Apple, ni à Google, ni à Todoist, ni à Anthropic, ni à OpenAI, ni à Cursor.
