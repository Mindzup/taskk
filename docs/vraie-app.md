# En faire une « vraie » app Apple ?

On peut, mais nous le déconseillons. L'app ajoutée à l'écran d'accueil fait déjà ce qu'on attend d'elle : icône, plein écran, hors connexion, notifications.

## Ce que cela demande

| | App ajoutée à l'écran d'accueil | App faite avec Xcode |
|---|---|---|
| Prix | rien | 99 $ par an (Apple Developer Program) |
| Sans payer | | l'app cesse de s'ouvrir au bout de 7 jours ; il faut la réinstaller depuis un Mac |
| Il faut | un iPhone | un Mac, Xcode, un iPhone relié par câble au moins une fois |
| Mises à jour | toutes seules | à refaire à la main |
| Notifications | elles marchent | à réécrire : celles de Taskk sont des notifications web, qu'une app enveloppe ne reçoit pas |

L'App Store n'est pas une solution : Apple refuse d'habitude les apps qui ne font qu'afficher un site (règle 4.2 de ses consignes).

## Si vous y tenez

Demandez à votre IA une app SwiftUI d'un seul écran, avec une vue web qui ouvre l'adresse de votre Taskk. Prévoyez de perdre les notifications. Gardez l'app web à côté : les deux lisent les mêmes données.

Pour le Mac, **Fichier**, **Ajouter au Dock** donne déjà une app séparée, avec sa fenêtre et son icône : [iPhone et ordinateur](iphone-et-mac.md#mac).
