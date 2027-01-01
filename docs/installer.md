# Installer à la main

Votre IA fait tout cela d'habitude : [le message à lui donner](../README.md#linstaller). Cette page sert si vous préférez taper les commandes vous-même.

## Ce qu'il faut

- Un Mac ou un PC sous Windows. Linux devrait convenir aussi, sans que nous l'ayons essayé.
- [Node](https://nodejs.org) 22.19 ou plus récent. Pour vérifier : `node --version`.
- Un [compte Cloudflare](https://dash.cloudflare.com/sign-up), gratuit, avec l'adresse e-mail confirmée.

## Les étapes

1. Téléchargez le dossier : bouton **Code**, puis **Download ZIP**, sur la page GitHub. Ou, avec Git :

   ```
   git clone https://github.com/Mindzup/taskk
   ```

   Rangez-le à un endroit où il restera, car les mises à jour partent de là. Évitez Documents et le Bureau s'ils sont copiés par iCloud ou OneDrive.

2. Ouvrez un terminal dans ce dossier, puis :

   ```
   node outils/taskk.mjs installer
   ```

3. Une page Cloudflare s'ouvre. Cliquez sur **Autoriser** dans les deux minutes. Trop tard ? Relancez la même commande.

4. Une page avec un QR code s'ouvre. Scannez-le avec votre téléphone, ou continuez sur l'ordinateur, et choisissez votre code dans l'app.

La commande se relance sans risque. Elle retrouve ce qui existe déjà et n'efface rien.

## Ce qu'elle fait sur votre compte

- Une base de données `taskk`, gardée dans l'Union européenne si votre ordinateur est à l'heure d'un pays d'Europe.
- Un programme `taskk`, et votre adresse `workers.dev` si le compte n'en a pas encore.
- Trois clés tirées au hasard, posées chez Cloudflare et affichées nulle part.
- Un passage programmé chaque minute, pour les rappels.

Si une autre base ou un autre programme s'appelle déjà `taskk`, elle prend `taskk-2` et ne touche pas au vôtre.

## Toutes les commandes

| Commande | Effet |
|---|---|
| `node outils/taskk.mjs installer` | met en ligne, ou reprend là où ça s'est arrêté |
| `node outils/taskk.mjs etat` | dit où vous en êtes, sans rien changer |
| `node outils/taskk.mjs mettre-a-jour` | sauvegarde, puis installe la nouvelle version |
| `node outils/taskk.mjs revenir` | remet la version d'avant |
| `node outils/taskk.mjs sauvegarde` | copie toute la base dans `sauvegardes/` |
| `node outils/taskk.mjs code-oublie` | ouvre une page avec un nouveau QR code, pour choisir un code |
| `node outils/taskk.mjs publier` | remet le dossier en ligne après une modification |

Ajoutez `--sans-ouvrir` si rien ne peut s'ouvrir sur cet ordinateur.

## Essayer sans rien mettre en ligne

`npm install`, puis `npm run essai`. L'app tourne sur votre ordinateur, sans compte Cloudflare. La dictée n'y répond pas : elle a besoin de Cloudflare.
