# Connecter son IA à Taskk

Votre IA peut voir vos tâches et vos idées, en ajouter, les modifier et les mettre à la corbeille. Vous lui dites « mets le devis à jeudi, 9 h », et c'est fait dans l'app. C'est facultatif : Taskk marche très bien sans.

![Ce que l'IA a changé, avec un bouton Annuler sur chaque ligne ; données d'exemple](images/ia.png)

## Brancher votre IA

À faire sur l'ordinateur où se trouve l'IA, Mac ou Windows. Une minute.

1. Dans Taskk : **Réglages**, **Connecter une IA**.
2. Choisissez votre IA, puis **Lire et modifier** ou **Lecture seule**.
3. **Créer l'accès**, puis **Copier la commande**. Elle ne s'affiche qu'une fois. L'adresse de votre app y est déjà.
4. Ouvrez **Terminal** sur Mac, **PowerShell** sur Windows. Collez, appuyez sur Entrée.
5. Relancez votre IA et demandez : « Qu'ai-je à faire aujourd'hui dans Taskk ? »

**Ne collez pas la commande dans la conversation avec votre IA** : elle contient la clé de l'accès. C'est fait par erreur ? Coupez cet accès et créez-en un autre : la nouvelle commande remplace l'ancienne sur l'ordinateur, ou vous dit quoi enlever.

## Voir et annuler

**Réglages**, **Ce que l'IA a changé** : une ligne par changement, avec **Annuler**. Ce que vous avez modifié après elle reste comme vous l'avez laissé.

Si l'app est ouverte, les changements y arrivent tout seuls, en 3 à 10 secondes d'habitude.

## Couper

**Réglages**, **Connecter une IA**, **Couper**. L'effet est immédiat. Coupez aussi l'accès d'un ordinateur perdu, vendu ou prêté.

Vous changez de code d'accès ? Les IA connectées le restent : Réglages affiche « À vérifier », et vous choisissez de les garder ou de tout couper.

## Ce qu'il faut savoir

- **Ce que l'IA lit part chez son fournisseur** (Anthropic pour Claude Code, OpenAI pour Codex…), comme tout ce que vous lui écrivez. Voir [Qui voit quoi](confidentialite.md).
- **Elle n'efface rien pour de bon** : tout passe par la corbeille. Elle ne voit ni vos réglages (sauf le fuseau horaire), ni vos accès, ni vos notifications, ni Google Agenda, ni vos images.
- **La clé reste sur l'ordinateur**, dans la configuration de l'IA et dans l'historique du terminal. Qui utilise votre session peut s'en servir.
- **Une IA peut se tromper**, ou se laisser influencer par un texte piégé recopié dans une tâche. Taskk lui dit de ne pas obéir à ces textes, sans pouvoir le garantir. Pour seulement poser des questions, prenez **Lecture seule**.
- **Dix accès au plus**, et 2 000 demandes par jour pour chacun. Un gros ajout compte pour plusieurs.

## Ce que nous avons essayé

| IA | Mac | Windows |
|---|---|---|
| Claude Code | essayé pour de vrai | commande essayée avec PowerShell 7, pas sur un vrai PC |
| Codex | essayé pour de vrai | commande essayée avec PowerShell 7, pas sur un vrai PC |
| Cursor | la commande seulement | commande essayée avec PowerShell 7, pas sur un vrai PC |
| Claude sur le web ou dans son app | pas essayé | pas essayé |
| ChatGPT | pas essayé | pas essayé |

**Une autre IA** : choisissez **Autre**. Taskk donne une adresse et une clé, à coller vous-même dans les réglages de cette IA. Elle doit accepter un « serveur MCP à distance » avec une clé d'API ou un jeton « Bearer ».

**Claude sur le web** : d'après sa documentation, un connecteur personnalisé avec une clé d'API devrait convenir. **ChatGPT** recommande une connexion « OAuth », que Taskk n'a pas.

## Si ça ne marche pas

| Ce que vous voyez | Ce qu'il faut faire |
|---|---|
| « command not found » ou « n'est pas reconnu » pour `claude` | La commande ne marche qu'avec Claude Code installé pour le terminal. Installez-le, puis recollez-la. Vous utilisez Claude seulement dans son app ou sur le web ? Voir « Claude sur le web », juste au-dessus. |
| « Taskk est déjà dans … config.toml » (Codex) | Ouvrez ce fichier, enlevez les trois lignes de Taskk, puis recollez la commande. |
| L'IA ne trouve pas Taskk | Fermez-la complètement et rouvrez-la. |
| « Clé refusée » (401) | L'accès a été coupé, ou la commande n'a pas été copiée en entier. Créez un autre accès. |
| « Trop de demandes » (429) | Plus de 60 demandes en une minute, ou 2 000 dans la journée. Attendez. |
| « Cet accès est en lecture seule » | Créez un accès **Lire et modifier**, et coupez l'ancien. |

Taskk n'est affiliée ni à Anthropic, ni à OpenAI, ni à Cursor.
