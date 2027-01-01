# Dépannage

Commencez par `node outils/taskk.mjs etat` : la commande dit ce qui manque et la prochaine étape.

## Pendant l'installation

| Ce que vous voyez | Ce qu'il faut faire |
|---|---|
| « Cloudflare n'a pas reçu l'autorisation à temps » | Relancez la même commande et cliquez sur **Autoriser** dans les deux minutes. |
| La page d'autorisation affiche une erreur `localhost` | Le navigateur doit être sur l'ordinateur où tourne la commande. Fermez un ancien terminal où elle attendrait encore, puis relancez. |
| « Plusieurs comptes Cloudflare » | Relancez avec `--compte` et le numéro affiché. |
| « Confirmez votre adresse e-mail » | Cliquez sur le lien envoyé par Cloudflare, puis relancez. |
| « Node … est trop ancien » | Installez la version LTS depuis [nodejs.org](https://nodejs.org), rouvrez le terminal. |
| « Ce compte a déjà ses 5 passages programmés » | Taskk marche, sans notifications. Supprimez un passage programmé d'un autre programme dans Cloudflare, puis relancez `installer`. |
| « L'app est en ligne mais ne répond pas encore » | Une adresse neuve met parfois quelques minutes à s'activer. Attendez deux minutes, puis relancez. Si rien ne change, votre réseau bloque peut-être les adresses `workers.dev` : essayez depuis le téléphone, sans le Wi-Fi. |
| La page du QR code est fermée | `node outils/taskk.mjs code-oublie` en ouvre une autre. Le QR code d'avant ne marche plus. |
| `npm` refusé par Windows (« exécution de scripts désactivée ») | Lancez les commandes `node outils/taskk.mjs …`, qui n'en ont pas besoin. |

## Le code d'accès

**Oublié.** `node outils/taskk.mjs code-oublie` ouvre une page avec un nouveau QR code. Vous choisissez un autre code dans l'app. Vos données ne bougent pas ; chaque appareil redemande le code.

**Le lien ne marche plus.** Il s'éteint dès qu'un code est choisi, et au bout de 24 heures. `code-oublie` en donne un autre, même si aucun code n'a encore été choisi.

**« Trop d'essais ».** Attendez 15 minutes. Si vous n'y êtes pour rien, quelqu'un essaie des codes : `code-oublie` débloque tout de suite, et les appareils déjà connectés n'ont jamais été gênés.

**« Trop facile à deviner ».** L'app refuse un mot seul, une date ou un numéro de téléphone. Deux mots avec un espace suffisent.

**Quelqu'un connaît votre code.** Changez-le avec la même commande : tous les appareils sont déconnectés. Il a pu connecter une IA : quand l'app vous le demande, dans Réglages, **Connecter une IA**, choisissez **Tout couper**.

**Un appareil perdu.** Changez aussi le code : l'appareil n'accède plus à rien de neuf. La copie qu'il garde pour marcher sans réseau y reste, protégée par le code de l'appareil ; effacez-le à distance avec Localiser. Une IA y était connectée ? Coupez aussi son accès, dans Réglages, **Connecter une IA** : changer le code ne suffit pas. C'est l'ordinateur qui a installé Taskk ? Il garde l'autorisation Cloudflare et vos sauvegardes, en clair : retirez l'accès donné à « Wrangler » depuis votre profil Cloudflare, sur un autre ordinateur. Vous ne trouvez pas le menu ? L'assistance de Cloudflare vous guidera.

## Les notifications

1. L'app doit être ouverte depuis son icône, pas depuis Safari.
2. Réglages (dans Parcourir sur iPhone), **Envoyer un essai**. S'il arrive, tout marche : regardez si la tâche a bien une heure et un rappel (la petite cloche).
3. S'il n'arrive pas : réglages du téléphone, **Notifications**, **Taskk**, et le mode Concentration.
4. Juste après l'installation, les rappels peuvent mettre un quart d'heure à démarrer.
5. Après un changement de code, réactivez les rappels sur chaque appareil.

## L'app

**« Erreur 1102 » ou des envois qui restent en attente.** L'app a dépassé le temps de calcul gratuit de Cloudflare. Un dépassement isolé est sans effet : l'app réessaie toute seule. S'il revient tous les jours, l'offre à 5 $ par mois de Cloudflare lève la limite. Rien n'est perdu entre-temps.

**« Erreur 1027 ».** La limite de 100 000 visites par jour est atteinte. Tout revient à minuit, heure universelle.

**La dictée ne répond pas.** La limite quotidienne d'IA est peut-être atteinte. L'enregistrement reste dans le téléphone et se relance depuis l'app.

**« Plus de place en ligne pour cette image. »** La base approche des 500 Mo gratuits et l'app garde le reste pour vos tâches et vos idées. Effacez pour de bon des idées de la corbeille : leurs images libèrent la place tout de suite. Celles que vous retirez d'une tâche la libèrent au bout de 30 jours.

**Une image refuse de partir.** Elle reste sur l'appareil et l'app réessaie. Ouvrez l'app avec du réseau et regardez en bas des Réglages.

**Les heures ou les rappels sont décalés.** Regardez la ville écrite dans Réglages, **Fuseau** : elle vaut pour tous vos appareils.

**Un rendez-vous Google manque ou n'est pas à jour.** Google met parfois plusieurs heures à donner un changement. Le reste est dans [Google Agenda](google-agenda.md).

**Une IA connectée ne trouve pas Taskk, ou se voit refuser.** Le tableau est dans [Connecter son IA](connecter-son-ia.md#si-ça-ne-marche-pas).

**Des changements que vous n'avez pas faits.** Réglages, **Ce que l'IA a changé** : annulez-les là, et coupez l'accès si vous ne le reconnaissez pas. Un accès ne se crée que dans l'app : quelqu'un a donc eu votre code ou un de vos appareils. Changez aussi le code.

**Une modification n'apparaît pas sur un autre appareil.** Regardez en bas des Réglages : « À jour », « Hors connexion » ou le nombre d'envois en attente. Ouvrez l'app avec du réseau.

**L'app a l'air d'une ancienne version.** Fermez-la complètement et rouvrez-la.

## Tout enlever

Dans le tableau de bord de Cloudflare, supprimez le programme `taskk`, puis la base `taskk`. Supprimer la base efface vos tâches et vos idées pour toujours : faites une sauvegarde avant.
