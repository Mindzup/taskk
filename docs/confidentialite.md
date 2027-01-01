# Qui voit quoi

Taskk tourne sur votre compte Cloudflare. Il n'y a pas de serveur entre vous et lui, pas de mesure d'audience, pas de publicité.

| Qui | Ce qu'il voit |
|---|---|
| **Vous**, avec votre code | tout |
| **Quelqu'un qui a l'adresse, sans le code** | une page qui demande un code, le nom et l'icône de l'app. Aucune tâche, aucun prénom |
| **Mindzup**, qui publie Taskk | rien. Personne ne nous prévient de votre installation |
| **Cloudflare**, votre hébergeur | ce qu'un hébergeur peut techniquement lire : la base est chez lui, sur votre compte |
| **Apple ou Google** | qu'une notification arrive, et quand. Son texte est chiffré entre l'app et votre appareil |
| **L'IA qui installe** | les fichiers de ce dossier et l'adresse de l'app. Jamais votre code. Vos tâches, elle pourrait les lire plus tard : voir « L'autorisation Cloudflare » |
| **GitHub**, où Taskk est publiée | qu'un serveur Cloudflare demande le numéro de la dernière version. Ni votre adresse, ni votre compte, ni votre version |
| **Google**, si vous branchez votre agenda | que Cloudflare vient lire cet agenda, et quand. Rien de vos tâches ni de vos idées |
| **Votre IA**, si vous la connectez | vos tâches, vos idées et vos projets. Ce qu'elle lit part chez son fournisseur : Anthropic, OpenAI ou un autre. Ni votre code, ni vos réglages (sauf le fuseau horaire), ni vos images, ni votre agenda |
| **Todoist** | rien. Les fichiers importés sont lus sur votre appareil |

## Le détail

**Le code d'accès.** Vous le choisissez dans l'app. La base n'en garde qu'une empreinte, mêlée à une clé secrète. Après 8 essais ratés, l'app refuse les suivants pendant un quart d'heure.

**Les images.** Elles sont rangées dans votre base, avec vos idées et vos tâches, et rien ne les montre sans votre code. L'app les réduit sur votre appareil avant l'envoi et en retire ce que l'appareil photo y écrit : lieu, date, modèle.

**Google Agenda.** L'adresse secrète de votre agenda est rangée dans votre base. L'app ne la remontre jamais, même à vous, et elle n'est ni dans les exports, ni dans les sauvegardes. Le contenu de l'agenda ne fait que passer par Cloudflare : ce sont vos appareils qui le lisent et en gardent une copie. Retirer l'agenda efface l'adresse, et la copie de chaque appareil à sa prochaine ouverture.

**Connecter une IA.** L'accès se crée dans l'app, avec une clé montrée une seule fois ; la base n'en garde qu'une empreinte. Cette clé n'ouvre que les tâches, les idées et les projets. À chaque question, l'IA lit ce dont elle a besoin, et ce texte part chez son fournisseur, selon ses règles à lui : Taskk n'y peut rien. Couper l'accès arrête tout de suite la lecture, sans effacer ce que le fournisseur a déjà reçu. L'app garde la liste de ce que l'IA a changé. Tout est dans [Connecter son IA](connecter-son-ia.md).

**Les nouvelles versions.** Une fois par jour au plus, quand vous ouvrez l'app, votre serveur lit sur GitHub le numéro de la dernière version de Taskk. Rien de vous ne part avec cette demande, et l'app ne garde de la réponse qu'un numéro. « Ce qui change », dans les Réglages, ouvre une page de GitHub dans votre navigateur, comme n'importe quel lien.

**La dictée.** L'enregistrement part vers l'IA de Cloudflare, sur votre compte, qui renvoie le texte. Taskk ne garde pas le son une fois transcrit. Hors connexion, il attend dans le téléphone.

**Votre appareil.** Une copie des tâches, des idées, des rendez-vous et des dernières images vues y reste pour marcher sans réseau. « Se déconnecter », en bas des Réglages, l'efface, brouillons compris. Il faut du réseau : sinon l'app le dit et reste ouverte. Si quelque chose n'a pas pu partir, l'app dit quoi et vous demande avant de sortir : ce reste est gardé sur l'appareil jusqu'à votre prochaine connexion. Sur un ordinateur partagé, attendez plutôt « À jour ».

**L'historique.** L'app note chaque geste pour pouvoir annuler et pour mettre vos appareils d'accord. Une idée effacée de la corbeille quitte aussi cet historique, avec ses images. Une image retirée d'une idée ou d'une tâche est effacée au bout de 30 jours. Une tâche supprimée reste dans votre base, avec ses images. Cloudflare, lui, garde l'histoire de votre base pendant 7 jours, pour pouvoir [la remettre comme avant](mettre-a-jour.md#remettre-la-base-comme-avant).

**Les sauvegardes.** Le dossier `sauvegardes/`, sur votre ordinateur, contient vos tâches, vos idées et vos images, sans protection. L'adresse secrète de vos agendas Google en est retirée.

**L'autorisation Cloudflare.** Elle reste sur votre ordinateur. Tant qu'elle y est, une IA à qui vous ouvrez ce dossier peut agir sur votre compte, lire la base (avec l'adresse secrète de vos agendas) et lire vos sauvegardes. Pour la retirer après l'installation : `node node_modules/wrangler/bin/wrangler.js logout`. L'app continue de marcher, et la prochaine mise à jour redemandera un clic sur **Autoriser**.

**Où est la base.** Dans l'Union européenne si l'ordinateur de l'installation était à l'heure d'un pays d'Europe. Ailleurs, Cloudflare choisit un endroit proche de là où l'installation a été faite.
