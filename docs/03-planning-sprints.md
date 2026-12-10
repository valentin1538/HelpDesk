# Planning — 1 sprint = 1 jour

> Hypothèse : 5 jours de projet. Adapter si la durée réelle diffère (fusionner S4/S5 ou étaler S3).

## Équipe

| Membre       | Rôle projet                                                           | Développement              |
| ------------ | --------------------------------------------------------------------- | -------------------------- |
| **Valentin** | Chef de projet (animation des rituels, Kanban, livrables, rapport IA) | Full-stack, par user story |
| **Edoardo**  | Développeur                                                           | Full-stack, par user story |

**Répartition par user story (à partir du Sprint 2).** Chaque US est prise en charge **de bout en bout** par un seul membre : modèle, route API, règles métier, écran React et test. Au Sprint 1, la répartition se faisait par couche (back / front) ; nous l'avons abandonnée car elle créait des dépendances d'attente entre nous et cantonnait chacun à une moitié de l'application.

Bénéfices :

- **chacun touche à tout** (Mongoose, Express, Socket.io, React) et peut expliquer n'importe quelle partie en soutenance ;
- une US est **livrable et testable seule** (une PR = une fonctionnalité complète) ;
- moins d'attente : celui qui écrit la route écrit aussi l'écran qui l'appelle.

**Contrats partagés** (fixés avant de coder, pour que les US avancent en parallèle) : format des erreurs `{ error: { code, message } }`, JWT transmis en `Authorization: Bearer <token>` avec la charge `{ sub: <userId>, role }`, routes et réponses du [dossier technique](02-dossier-technique.md#4-api-rest).

**Revue croisée :** chaque PR est relue et approuvée par l'autre membre avant le merge.

## Rituels (format journée)

| Moment           | Rituel                                                                                                      | Durée  | Animé par |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ------ | --------- |
| Début de journée | Sprint planning : choix des US du jour, assignation dans le Kanban                                          | 15 min | Valentin  |
| Midi             | Point d'avancement, déblocage, synchro des contrats API                                                     | 10 min | Valentin  |
| Fin de journée   | Démo croisée (chacun montre sa piste) + rétro (+ / − / à changer) + mise à jour du backlog et du rapport IA | 20 min | Valentin  |

Outil : GitHub Projects « Kanban User Stories » — colonnes `Backlog · To do · In progress · Review · Done`.

## Definition of Done

- Code poussé sur une branche, PR relue et approuvée par l'autre membre, mergée dans `develop`
- PR liée à son issue (`Closes #N`)
- Fonctionnalité testée manuellement (et route API testée via Postman/Thunder Client)
- Aucun secret dans le dépôt (`.env` ignoré, `.env.example` à jour)
- Documentation API mise à jour si une route change

## Workflow Git

- `main` : version stable / livrée — `develop` : intégration
- Branches `feat/<id>-<nom>` (ex : `feat/US02-create-ticket`), `fix/...`, `docs/...`
- Commits conventionnels : `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`
- Pour limiter les conflits (on touche tous les deux `server/` et `client/`) : PR **petites et fréquentes** (une par US), `git pull` de `develop` avant de commencer et avant d'ouvrir la PR ; les points d'assemblage partagés (montage des routes dans `routes/index.js`, déclaration des pages dans le routeur React) ne reçoivent qu'**une ligne par US**

---

## Types d'éléments du backlog

Le temps du projet ne sert pas qu'aux fonctionnalités : cadrage, conception, environnement et documentation en consomment une part importante. Ils sont donc suivis dans le Kanban au même titre que les user stories.

| Type                                                                  | Préfixe | Label                       | Exemple                                     |
| --------------------------------------------------------------------- | ------- | --------------------------- | ------------------------------------------- |
| **User story** (valeur pour un utilisateur)                           | `US`    | `must` / `should` / `could` | US02 — Déclarer un incident                 |
| **Tâche technique** (gestion de projet, conception, socle, outillage) | `TECH`  | `tech`                      | TECH-10 — Initialisation du serveur Express |

Les deux types sont estimés en story points et comptent dans la vélocité.

## Sprint 1 — Cadrage & conception (17/11) — ✅ terminé

**Objectif :** savoir exactement quoi construire et comment.

| ID      | Tâche                                                                                             | Qui      | Pts | État |
| ------- | ------------------------------------------------------------------------------------------------- | -------- | --- | ---- |
| TECH-01 | Cadrage fonctionnel : besoin, parties prenantes, personas, backlog MoSCoW, règles de gestion      | Valentin | 5   | ✅   |
| TECH-02 | Conception technique : architecture, contrat d'API, événements Socket.io, points d'entrée serveur | Valentin | 5   | ✅   |
| TECH-03 | Dépôt Git et workflow (`main` / `develop`, `.gitignore`, README, conventions)                     | Valentin | 1   | ✅   |
| TECH-04 | Kanban GitHub Projects : 20 US, labels, accès partagé avec Edoardo                                | Valentin | 2   | ✅   |
| TECH-05 | Maquettes basse fidélité (5 écrans) — [docs/maquettes](maquettes/maquettes.png)                   | Edoardo  | 3   | ✅   |
| TECH-06 | Environnement de dev : Node ≥ 20, cluster Atlas M0 partagé, `.env`                                | Les deux | 2   | ✅   |
| TECH-07 | Rapport IA — Sprint 1                                                                             | Valentin | 1   | ✅   |
| —       | Relecture croisée du cadrage et du dossier technique                                              | Les deux | —   | ✅   |

**Vélocité Sprint 1 :** 19 pts terminés.
**Livrables :** dossier de cadrage v1, dossier technique v0, maquettes.

## Sprint 2 — Données, socle API + squelette front (19–20/11, prolongé d'une journée)

**Objectif :** modèle de données conçu et implémenté, API d'authentification et de tickets fonctionnelle, front initialisé avec l'authentification.

### Tâches techniques

| ID      | Tâche                                                                                                                                                                                                                                              | Qui                 | Pts | État      |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --- | --------- |
| TECH-08 | **Modélisation de la base de données** : MCD, MLD normalisé de référence, justification de la dénormalisation NoSQL, décisions table par table, schéma dénormalisé, index ([§3 du dossier technique](02-dossier-technique.md#3-modèle-de-données)) | Valentin            | 3   | ✅        |
| TECH-09 | Initialisation du monorepo (`package.json` racine, npm workspaces, `npm run dev`) — PR #37                                                                                                                                                         | Valentin            | 1   | ✅        |
| TECH-16 | **Dockerisation** de l'environnement (compose : mongo, server, client) — PR #37                                                                                                                                                                    | Valentin            | 3   | ✅        |
| TECH-10 | Finalisation du serveur Express (erreurs centralisées, 404, arrêt propre, `routes/index.js`)                                                                                                                                                       | Valentin            | 3   | ✅ PR #39 |
| TECH-11 | Implémentation des schémas Mongoose (5 modèles, validations, `priorityRank`, index)                                                                                                                                                                | Valentin            | 3   | ✅ PR #40 |
| TECH-12 | Initialisation du client React (React Router, axios + JWT, layout des maquettes)                                                                                                                                                                   | Edoardo             | 2   | ✅ PR #44 |
| TECH-13 | Script de seed (comptes et tickets de démo)                                                                                                                                                                                                        | Valentin _(repris)_ | 2   | ✅ PR #47 |
| TECH-14 | Collection Postman / tests de l'API                                                                                                                                                                                                                | Valentin            | 1   | ✅ PR #43 |
| TECH-15 | Rapport IA — Sprint 2                                                                                                                                                                                                                              | Valentin            | 1   | ⬜        |

Les tâches techniques restent réparties selon leur nature : **TECH-10 / TECH-11** posent le socle serveur dont dépendent toutes les US, **TECH-12** le socle client. Elles sont faites **en premier, en parallèle**, puis chacun enchaîne sur ses US.

### User stories — répartition par US (full-stack)

| US                                  | Responsable  | Contenu de bout en bout                                                                                                                                | Pts |
| ----------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --- |
| **US01** — Inscription et connexion | **Valentin** | Hash du mot de passe (hook `User`), routes `register` / `login` / `me`, génération du JWT · pages Login / Register, `AuthContext` (token, déconnexion) | 5   |
| **US09** — Protection par rôle      | **Edoardo**  | Middlewares `auth` (vérif. JWT, compte actif) et `requireRole` · composant de route protégée côté React, redirections selon le rôle                    | 3   |
| **US02** — Déclarer un incident     | **Edoardo**  | `POST /api/tickets` (validation, numéro `HD-XXXX`, `priorityRank`, historique « created ») · formulaire Nouveau ticket                                 | 3   |
| **US05** — Statut et assignation    | **Valentin** | `PATCH /status` et `/assign` (transitions RG3, auto-assignation RG4, historique RG5, dates de suivi) · boutons d'action minimaux sur le détail ticket  | 3   |
| **US06** — Commentaires             | **Edoardo**  | `GET` / `POST /api/tickets/:id/comments` (droits, RG7) · fil de commentaires minimal sur le détail ticket                                              | 3   |

**Charge restante :** Valentin 3 (TECH-10) + 3 (TECH-11) + 5 (US01) + 3 (US05) + 1 (TECH-14) + 1 (TECH-15) = **16 pts** · Edoardo 2 (TECH-12) + 3 (US09) + 3 (US02) + 3 (US06) + 2 (TECH-13) = **13 pts**.

**Ordre et dépendances**

| Étape | Valentin                                         | Edoardo                                                                                |
| ----- | ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| 1     | TECH-10 puis TECH-11 (modèles)                   | TECH-12 (client)                                                                       |
| 2     | US01 (dès que `User` existe)                     | US09 : le middleware s'écrit contre le contrat JWT `{ sub, role }`, sans attendre US01 |
| 3     | US05 (dès que `Ticket` existe)                   | US02, puis US06                                                                        |
| 4     | TECH-14 (Postman sur toutes les routes), TECH-15 | TECH-13 (seed : utilise les modèles et le hash de US01)                                |

Si le sprint déborde : US06 puis TECH-13 glissent au Sprint 3 ; authentification, droits et création de ticket restent prioritaires.

**Point d'intégration en fin de journée :** se connecter depuis le front et créer un ticket réel en base.

**Prolongation (20/11).** La dockerisation de l'environnement (TECH-16), imposée en cours de sprint, et le dépannage de Docker Desktop sous Windows ont consommé environ une demi-journée. Le sprint est prolongé d'un jour plutôt que de sacrifier un Must : les US d'authentification, de droits et de création de ticket restent prioritaires.

**Réajustement de la répartition (20/11).** Edoardo concentre son temps sur US09 (première US full-stack de son côté, avec middleware serveur, gardes de routes et navigation filtrée). Pour tenir l'objectif du sprint, Valentin reprend US02, US06 et TECH-13. Pour que chacun puisse expliquer toute l'application en soutenance, chaque PR reste relue par l'autre membre.

### Bilan du Sprint 2 (20/11) — ✅ clos

| Élément                                                               | Responsable                  | Pts   | État           |
| --------------------------------------------------------------------- | ---------------------------- | ----- | -------------- |
| TECH-08 — modélisation de la base de données                          | Valentin                     | 3     | ✅             |
| TECH-09 / TECH-16 — monorepo + Docker                                 | Valentin                     | 1 + 3 | ✅ PR #37      |
| TECH-10 — socle serveur Express                                       | Valentin                     | 3     | ✅ PR #39      |
| TECH-11 — schémas Mongoose                                            | Valentin                     | 3     | ✅ PR #40      |
| TECH-12 — client React                                                | Edoardo                      | 2     | ✅ PR #44      |
| TECH-13 — seed                                                        | Valentin                     | 2     | ✅ PR #47      |
| TECH-14 — collection Postman                                          | Valentin                     | 1     | ✅ PR #43      |
| US01 — inscription et connexion                                       | Valentin                     | 5     | ✅ PR #41      |
| US21 — identité Opale et design system _(ajoutée en cours de sprint)_ | Valentin                     | 5     | ✅ PR #46      |
| US02 — déclarer un incident                                           | Valentin                     | 3     | ✅ PR #48      |
| US05 — statut et assignation (back + page détail)                     | Valentin                     | 3     | ✅ PR #42, #49 |
| US06 — commentaires                                                   | Valentin                     | 3     | ✅ PR #50      |
| Audit de fin de sprint (correctifs)                                   | Valentin                     | —     | ✅ PR #52      |
| US09 — protection des routes par rôle                                 | Edoardo (relue par Valentin) | 3     | ✅ PR #53      |
| TECH-15 — rapport IA du sprint                                        | Valentin                     | 1     | ✅ PR TECH-15  |

**Vélocité Sprint 2 :** 41 pts livrés sur 41 prévus (dont US21, 5 pts, ajoutée en cours de sprint). Sprint 2 clos le 20/11.

**Audit de fin de sprint** (relecture du code fusionné, tests automatiques, parcours par rôle) :

- tests : lint, Prettier (code), build, `npm audit` (0 vulnérabilité) ✅ · seed + 9 contrôles transverses (RG1, RG6 sur les 19 tickets, RG7, RG8) ✅ · **collection Postman complète : 39 requêtes, 120 assertions, 0 échec** · parcours demandeur / technicien sur la page détail (notes internes masquées / visibles) ✅
- **corrigé** : `isInternal: "false"` (chaîne) créait une **note interne** (validation trop permissive) ; doublons possibles dans « messages précédents » après un envoi ; erreur de validation affichée deux fois dans le fil
- **intégration d’US09** : seuls les fichiers de la US repris, deux défauts corrigés à la relecture (carte utilisateur / déconnexion, page 404) ; routes et menu vérifiés pour les trois rôles

**Rétrospective**

- ➕ répartition par US full-stack, design system commun dès le Sprint 2, tests systématiques (API, Postman, navigateur) qui ont attrapé plusieurs vrais bugs avant la démo
- ➖ Docker imposé en cours de sprint (≈ ½ journée) ; deux PR ouvertes vers `main` au lieu de `develop` ; travail non poussé découvert tardivement
- 🔁 à changer : base `develop` vérifiée à chaque PR ; `git push` + PR ouverte **avant** d'annoncer une tâche finie ; point de synchronisation de mi-journée maintenu

> À partir du Sprint 3, les colonnes « back / front » ci-dessous sont indicatives : la répartition se fait par US au sprint planning du jour.

## Sprint 3 — Parcours complets

**Objectif :** chaque rôle a son parcours complet dans le navigateur — le collaborateur suit **ses** tickets, le support travaille depuis **une file triée par urgence**, l'administrateur **assigne** et **gère les comptes** — et chaque PR est vérifiée automatiquement.

### Backlog du sprint (colonne Ready du Kanban)

| Élément                              | Responsable | Pts | Contenu                                                                                                                                                                                                       |
| ------------------------------------ | ----------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **US04** — File du support           | Valentin    | 5   | `GET /api/tickets` (vue support) : filtres statut / priorité / catégorie / assigné, tri par urgence puis ancienneté, pagination ; page « File du support » (compteurs, « Prendre en charge » depuis la liste) |
| **US03** — Mes tickets               | Valentin    | 3   | Même route `GET /api/tickets`, vue collaborateur (RG1) ; page « Mes tickets » avec onglets de statut                                                                                                          |
| **US11** — Assignation par l'admin   | Valentin    | 2   | `GET /api/staff` (membres actifs du support) + sélecteur d'assignation dans le panneau Gestion ; notification `ticket_assigned` enregistrée                                                                   |
| **US12** — Historique (finalisation) | Valentin    | 2   | `PATCH /api/tickets/:id/priority` (support) + sélecteur de priorité dans le panneau Gestion ; entrée `priority_changed` lisible dans la frise _(frise, statut et assignation déjà livrés au Sprint 2)_        |
| **US14** — Gestion des utilisateurs  | **Edoardo** | 3   | `GET` / `PATCH /api/users` (admin, `requireRole`), garde-fous (pas d'auto-désactivation), page « Utilisateurs »                                                                                               |
| **TECH-17** — Intégration continue   | **Edoardo** | 2   | GitHub Actions sur chaque PR : formatage, lint, build, seed + collection Postman                                                                                                                              |
| **TECH-18** — Rapport IA du Sprint 3 | Valentin    | 1   | Prompts clés et analyse critique                                                                                                                                                                              |
| ~~US13~~ — Notes internes            | —           | —   | ✅ déjà livrée avec US06 (PR #50, #52) : fermée                                                                                                                                                               |

**Charge :** Valentin 13 pts · Edoardo 5 pts — total 18 pts (vélocité du Sprint 2 : 41 pts sur deux jours, dont une partie du socle).

### Pourquoi cette répartition

Valentin prend le **chemin critique** : US03 et US04 partagent la même route `GET /api/tickets`, et US11 / US12 modifient tous deux le panneau « Gestion » de la page détail. Les confier à une même personne évite les conflits et les attentes.

Edoardo prend deux éléments **non bloquants**, sur lesquels personne n'attend et qui ne touchent pas les fichiers de Valentin :

| Élément d'Edoardo | Fichiers propres                                                                                                                                                | Points de contact (une ligne chacun)                                                                                                          | Dépendances                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| US14              | `server/src/routes/userRoutes.js`, `services/userService.js`, `controllers/userController.js`, `client/src/pages/AdminUsersPage.jsx`, `client/src/api/users.js` | `routes/index.js` (ligne US14 déjà prévue), `App.jsx` (une route sous la garde admin), `constants/navigation.js` (un lien `roles: ['admin']`) | aucune : réutilise `requireRole` (son US09) et le design system |
| TECH-17           | `.github/workflows/ci.yml`                                                                                                                                      | README (badge)                                                                                                                                | aucune                                                          |

**Contrat pour éviter tout chevauchement :** US11 n'utilise **pas** la route d'US14. La liste des assignables vient de `GET /api/staff` (route propre à US11, accessible au support), tandis que `GET /api/users` (US14) reste réservée à l'administrateur pour la gestion des comptes. Les deux US avancent donc en parallèle sans s'attendre.

### Ordre de réalisation

| Étape | Valentin                                                  | Edoardo                                         |
| ----- | --------------------------------------------------------- | ----------------------------------------------- |
| 1     | US04 + US03 (route de liste commune, puis les deux pages) | US14 — API (`GET` / `PATCH /api/users`) + tests |
| 2     | US11 (`GET /api/staff`, sélecteur d'assignation)          | US14 — page « Utilisateurs »                    |
| 3     | US12 (changement de priorité)                             | TECH-17 — CI GitHub Actions                     |
| 4     | TECH-18 — rapport IA, audit de fin de sprint              | Relecture des PR de Valentin                    |

**Rappels (rétrospective du Sprint 2)** : une PR par élément, **vers `develop`**, poussée avant d'annoncer la tâche terminée ; `npm run format` (configuration du projet) avant chaque commit ; mise à jour de la collection Postman avec chaque route ; vérification dans le navigateur pour chaque rôle concerné. Fin de sprint : audit puis version `develop` → `main` (merge commit).

### Bilan du Sprint 3 (08/12, clos le 09/12) — ✅ clos

| Élément                                       | Responsable | Pts | État                                  |
| --------------------------------------------- | ----------- | --- | ------------------------------------- |
| US04 — File du support                        | Valentin    | 5   | ✅ PR #58                             |
| US03 — Mes tickets                            | Valentin    | 3   | ✅ PR #58                             |
| US11 — Assignation par l'admin                | Valentin    | 2   | ✅ PR #59                             |
| US12 — Historique (changement de priorité)    | Valentin    | 2   | ✅ PR #60                             |
| TECH-18 — Rapport IA + audit de fin de sprint | Valentin    | 1   | ✅ PR TECH-18                         |
| US14 — Gestion des utilisateurs               | Edoardo     | 3   | ✅ PR #64 (relue, 08/12)              |
| TECH-17 — Intégration continue                | Edoardo     | 2   | ✅ PR #70 (09/12, livrée au Sprint 5) |

**Vélocité :** 13 pts livrés sur 18 prévus à la date du bilan (Valentin : 13 / 13). Les 5 pts d'Edoardo ne bloquaient aucun autre élément : US14 a été mergée le 08/12 (avec la version v0.4) et TECH-17 le 09/12, au Sprint 5. **18 / 18 pts livrés au total.**

**Audit de fin de sprint** (relecture du code fusionné, tests automatiques, parcours par rôle) :

- **Tests :** formatage, lint, build ✅ · **collection Postman complète : 67 requêtes, 200 assertions, 0 échec** sur une base neuve.
- **9 contrôles de cohérence des données ✅ :** rang de priorité = priorité ; statut, priorité et assigné = dernière entrée de l'historique ; assignés et destinataires des notifications d'assignation = membres du support ; numéros `HD-XXXX` sans trou.
- **Corrigé :**
  - **Dépendances de Socket.io (`ws`, `engine.io`)** : 3 failles « high » apparues depuis le Sprint 2, corrigées par `npm audit fix` → **0 vulnérabilité en production**. Un avis « moderate » reste sur `minimatch` : il ne concerne que nodemon, en développement, et sa correction imposerait une mise à jour cassante.
  - **Page vide après une prise en charge** : prendre le dernier ticket d'une page de la file filtrée laissait une page vide sans pagination. On revient maintenant automatiquement à la dernière page existante.
  - **Fil d'Ariane du détail** : il revient désormais à la liste d'origine **avec ses filtres** (« Mes tickets » ou « File du support »), au lieu de la file non filtrée.
- **Après le merge** : le lockfile a changé, donc chacun relance `docker compose up --build`.

**Rétrospective**

- ➕
  - Contrat d'API fixé au sprint planning : aucune attente ni aucun conflit sur le code entre les deux membres.
  - Trois PR livrées et mergées dans la journée, chacune testée (API, Postman, navigateur par rôle et en mobile).
  - Le code transmis au coéquipier était testé avant l'envoi.
- ➖
  - Les éléments d'Edoardo démarrent après ceux de Valentin, ce qui retarde la clôture et la version.
  - Des conflits sont prévisibles sur les fichiers Postman générés.
- 🔁 À changer :
  - Point d'avancement en milieu de journée avec Edoardo.
  - Merger en premier les PR qui touchent la collection Postman, puis régénérer.
  - Vérifier chaque écran à 1366 px et en mobile.

## Sprint 4 — Temps réel & statistiques

**Objectif :** livrer les deux exigences techniques encore manquantes de l'énoncé — au moins une fonctionnalité temps réel (Socket.io) et l'exploitation statistique (Aggregation Pipeline).

**Ajustement de l'équipe (08/12) :** US14 et TECH-17 (Sprint 3) prennent plus de temps que prévu ; Edoardo les termine et Valentin reprend l'ensemble du Sprint 4, serveur et client, pour ne pas retarder le chemin critique.

| Élément        | Contenu                                                                                                    | Responsable |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ----------- |
| US07           | Serveur Socket.io (JWT au handshake, rooms), détail du ticket mis à jour en direct, commentaires en direct | Valentin    |
| US08           | Nouveau ticket : toast pour le support, file et « Mes tickets » rafraîchies en direct                      | Valentin    |
| US15           | Notifications persistées + `notification:new`, centre de notifications (badge non lues)                    | Valentin    |
| US10           | Endpoints `/stats/*` (Aggregation Pipeline) et tableau de bord admin                                       | Valentin    |
| US14 / TECH-17 | Fin du Sprint 3 (gestion des comptes, intégration continue)                                                | Edoardo     |

**Différenciation retenue :** US22 — détection d'incident de masse en temps réel (cf. [cadrage](01-dossier-cadrage.md)), planifiée au Sprint 5 une fois le MVP complet. Les rooms et événements du Sprint 4 sont conçus pour l'accueillir (bandeau diffusé à tous, regroupement poussé à la room `staff`).

### Bilan du Sprint 4 (08/12) — ✅ clos

| Élément                                    | Responsable | Pts | État                      |
| ------------------------------------------ | ----------- | --- | ------------------------- |
| US07 — Temps réel sur le ticket ouvert     | Valentin    | 5   | ✅ PR #63                 |
| US08 — Nouveau ticket en direct            | Valentin    | 3   | ✅ PR #63                 |
| US15 — Centre de notifications             | Valentin    | 3   | ✅ PR #65                 |
| US10 — Tableau de bord statistique         | Valentin    | 5   | ✅ PR #66                 |
| US22 — Incident de masse (différenciation) | Valentin    | 8   | ✅ PR #67 (avancée du S5) |
| Version v0.4 `develop` → `main`            | Valentin    | —   | ✅ PR #68                 |

**Vélocité :** 24 pts livrés pour 16 prévus : US22, prévue au Sprint 5, a été avancée car le MVP était complet en milieu de journée. Les deux exigences techniques de l'énoncé (temps réel, Aggregation Pipeline) sont couvertes.

**Rétrospective**

- ➕ Les rooms Socket.io pensées dès US07 ont accueilli US15 et US22 sans refonte. Une règle simple, « le socket ne fait que pousser, REST valide et écrit », a évité toute logique métier en double.
- ➖ Edoardo est resté sur ses éléments du Sprint 3 : tout le Sprint 4 a reposé sur une seule personne.
- 🔁 Faire relire chaque PR par l'autre membre, même quand il ne code pas l'élément.

## Sprint 5 — Qualité, docs & soutenance

**Objectif :** livrer et savoir défendre.

| Valentin                                                          | Edoardo                                          |
| ----------------------------------------------------------------- | ------------------------------------------------ |
| Finaliser dossier technique (doc API, réflexion montée en charge) | Correctifs UI, responsive, états vides / erreurs |
| Rapport IA (analyse critique), README d'installation              | Test de bout en bout du scénario de démo         |
| Pilotage de la répétition de soutenance                           | Données de démo réalistes (seed) avec Valentin   |

**Ensemble :** répétition de la démo de 10 min + session de questions croisées. Valentin interroge Edoardo sur le back, Edoardo interroge Valentin sur le front.

### Déroulé réel du Sprint 5 (09/12)

Le MVP et la différenciation étant livrés, le sprint a servi à **corriger ce que la revue a relevé** et à livrer trois US « could » courtes. US17 et US18, plus longues et qui demandent des décisions métier, passent au Sprint 6.

### Bilan du Sprint 5 (09/12) — ✅ clos

| Élément                                               | Responsable                 | Pts | État      |
| ----------------------------------------------------- | --------------------------- | --- | --------- |
| Correction des avis `npm audit` (`ws`, `minimatch`)   | Valentin                    | —   | ✅ PR #69 |
| Retouches de la revue (voir ci-dessous)               | Valentin                    | —   | ✅ PR #71 |
| TECH-17 — Intégration continue (reportée du Sprint 3) | Edoardo, relue par Valentin | 2   | ✅ PR #70 |
| US16 — Indicateur « en train d'écrire… »              | Valentin                    | 1   | ✅ PR #72 |
| US19 — Note de satisfaction à la clôture              | Valentin                    | 2   | ✅ PR #73 |
| US20 — Recherche plein texte                          | Valentin                    | 2   | ✅ PR #74 |
| Audit, rapport IA, version v0.5 `develop` → `main`    | Valentin                    | 1   | ✅        |

**Retouches de la revue (#71)** : palette de commandes (Ctrl/⌘ + K ou J), tableau de la file qui replie ses colonnes au lieu de déborder, barre de défilement discrète, guide de style réservé au développement, libellés distincts pour le demandeur et le support, **note de résolution obligatoire** (RG11), **assignation par un technicien** d'un ticket libre ou du sien (RG12), **mot de passe de l'admin redemandé** pour promouvoir un admin (RG13), **mot de passe oublié** par email (Mailpit en local), **filtres enregistrés** dans la barre latérale, espacements des cartes.

**Relecture de TECH-17 (#70)** : le travail d'Edoardo était bon (jobs qualité + API avec MongoDB 8, seed, Newman, badge). Ajouts avant le merge : permissions minimales (`contents: read`), étape de lint client + serveur (script `npm run lint` à la racine), étape de tests temps réel ; base de la PR remise sur `develop`.

**Vélocité :** 8 pts chiffrés livrés, plus les retouches de la revue (non chiffrées, l'équivalent d'une grosse US).

**Audit de fin de sprint** (`develop`, base neuve) :

- Prettier, lint client + serveur (**0 avertissement**), build ✅ · `npm audit` : **0 vulnérabilité**.
- **Collection Postman complète : 185 requêtes, 532 assertions, 0 échec**, avec le seed simple et avec `--history`.
- `npm run test:realtime` : **40 contrôles ✅**.
- Seed : 7 utilisateurs · 19 tickets · 22 commentaires · 34 notifications (169 tickets et 108 notes de satisfaction avec `--history`).
- **6 contrôles de cohérence des données ✅** : rang de priorité = priorité ; statut = dernier changement de l'historique ; note de satisfaction seulement sur un ticket fermé et donnée par son demandeur ; ticket résolu ou fermé ⇒ note de résolution ; numéros `HD-XXXX` sans trou.
- **Corrigé pendant l'audit** : les 2 avertissements de lint d'US22 (bandeau et panneau des incidents). Le chargement initial ignore maintenant une réponse arrivée après la fermeture du composant.

**Rétrospective**

- ➕ La revue faite par le chef de projet sur l'application réelle a relevé des défauts que les tests ne voyaient pas (débordement du tableau, libellés ambigus, promotion admin trop facile).
- ➕ Chaque PR a été testée sur une base jetable (Postman, temps réel, navigateur par rôle) avant d'être proposée.
- ➖ Trois PR ouvertes en parallèle ont touché la collection Postman : conflit sur la dernière fusionnée.
- ➖ Le planning et le rapport IA n'avaient pas été mis à jour au fil des Sprints 4 et 5 : rattrapage à la clôture.
- 🔁 Mettre à jour le bilan **dans la PR qui clôt chaque élément**, pas à la fin.

## Sprint 6 — Clôture du projet (10/12) — ✅ clos

**Objectif :** livrer les deux dernières US, figer la version finale et préparer la soutenance.

| Élément                                                                                       | Responsable        | Pts | État                                     |
| --------------------------------------------------------------------------------------------- | ------------------ | --- | ---------------------------------------- |
| US18 — SLA par priorité : délais cibles, tickets en retard mis en évidence dans la file       | Valentin           | 3   | ✅ PR #77                                |
| US17 — Pièces jointes : upload d'images (taille et type contrôlés), affichage, droits d'accès | Valentin           | 5   | ✅ PR #78                                |
| Guide utilisateur illustré ([docs/06](06-guide-utilisateur.md))                               | Valentin           | —   | ✅ PR #79                                |
| Test de bout en bout du scénario de démo, sur chaque rôle                                     | Valentin + Edoardo | —   | ✅ navigateur ; répétition orale à faire |
| Support de soutenance, rapport IA final, version **v1.0** `develop` → `main`                  | Valentin + Edoardo | —   | ✅                                       |

**Décisions prises au sprint planning :**

- **US18 (RG14)** : délai cible Critique 4 h, Haute 8 h, Moyenne 24 h, Basse 72 h, compté à partir de la déclaration. Le délai est **suspendu** pendant « En attente » du demandeur, et arrêté à la résolution (il reprend si le ticket est rouvert). Un ticket est « à risque » quand il reste moins d'un quart du délai. Le délai est recalculé à partir de l'historique à chaque enregistrement, stocké et indexé pour le filtre « En retard » ; les tickets existants sont mis à jour au démarrage du serveur.
- **US17** : stockage dans **GridFS** (dans la base, sans volume supplémentaire à sauvegarder). Images PNG, JPEG, WebP et GIF uniquement, **2 Mo** par fichier, **5** par ticket. Le type est vérifié par la **signature du fichier**, pas par son extension ; le SVG est exclu (il peut contenir du script). Les images sont servies avec `nosniff` et une politique de sécurité qui interdit tout contenu actif. Mêmes droits que le ticket : le demandeur et le support ajoutent, l'auteur ou le support suppriment, un rattaché ne fait que consulter.

**Vélocité :** 8 pts livrés sur 8 prévus, plus le guide utilisateur et le support de soutenance.

**Audit de fin de projet** (`develop`, base neuve, images Docker reconstruites) :

- Prettier, lint client + serveur (**0 avertissement**), build ✅ · `npm audit` : **0 vulnérabilité**.
- **Collection Postman complète : 214 requêtes, 603 assertions, 0 échec**, avec le seed simple et avec `--history`.
- `npm run test:realtime` : **40 contrôles ✅**.
- Délais cibles calculés pour **tous** les tickets ; une pièce jointe par fichier GridFS, **aucun fichier orphelin**.
- Navigateur, par rôle : badges et compteur « En retard », délai cible dans le détail, carte SLA du tableau de bord ; capture collée avec Ctrl + V, agrandie, supprimée ; ticket créé avec une capture.
- **Corrigé pendant les captures du guide** : le champ fichier caché recevait `width: 100 %` d'une règle de formulaire et faisait défiler la page « Nouveau ticket » horizontalement (#78).

**Rétrospective**

- ➕ Les décisions métier de l'US18 (suspension, délais) ont été tranchées au planning, avant le code : aucune reprise ensuite.
- ➕ Les captures du guide utilisateur ont servi de dernière revue visuelle et ont trouvé un défaut que les tests ne voyaient pas.
- ➕ Le bilan a été écrit à la clôture du sprint, comme décidé à la rétrospective du Sprint 5.
- ➖ US17 dépendait de la branche d'US18 : les deux PR devaient être fusionnées dans l'ordre.
- ➖ L'ajout de `multer` impose de reconstruire les conteneurs (`docker compose up -d --build -V`), comme `nodemailer` au Sprint 5.

### Scénario de démo

Trois navigateurs côte à côte, base lancée avec `npm run seed -- --reset --history` (mot de passe des comptes : `Demo1234`).

1. **Sophie** (collaboratrice) déclare « Plus d'accès Internet » en priorité critique et colle une capture avec Ctrl + V.
2. **Pierre** et **Julie** commencent à taper le même problème : la suggestion apparaît, ils cliquent sur « Je suis aussi impacté ».
3. Au troisième signalement, **Karim** (technicien) reçoit l'alerte d'incident de masse **en direct** et annonce l'incident : le bandeau apparaît chez tout le monde.
4. Karim prend en charge le ticket, pose une question (Sophie voit « Karim écrit… » puis le message), ajoute une note interne invisible pour Sophie.
5. Dans la file, Karim montre le compteur « En retard » et les badges de délai cible.
6. Karim résout avec une note de résolution : les trois demandeurs sont notifiés, le bandeau disparaît.
7. Sophie confirme la résolution et donne 5 étoiles.
8. **Nathalie** (administratrice) montre le tableau de bord mis à jour en direct : volumes, doublons évités, respect des délais cibles, satisfaction.

Répartition à l'oral : Valentin présente le contexte, l'architecture et les données (MongoDB, agrégations, montée en charge) ; Edoardo pilote la démo et présente le front et le temps réel côté client. Support : [présentation de soutenance](https://claude.ai/artifact/HMebSu8JiKwdfNajhxUstF) (16 diapositives, notes orateur).

## Bilan du projet

| Sprint | Thème                          | Version   |
| ------ | ------------------------------ | --------- |
| 1      | Cadrage & conception           | —         |
| 2      | Données, socle API, interface  | v0.2      |
| 3      | Parcours complets              | avec v0.4 |
| 4      | Temps réel & statistiques      | v0.4      |
| 5      | Qualité, revue et US « could » | v0.5      |
| 6      | SLA, pièces jointes, clôture   | **v1.0**  |

**Toutes les user stories du backlog sont livrées**, testées (Postman, temps réel, navigateur par rôle) et documentées : [cadrage](01-dossier-cadrage.md), [dossier technique](02-dossier-technique.md), [charte graphique](05-charte-graphique.md), [rapport IA](04-rapport-ia.md) et [guide utilisateur](06-guide-utilisateur.md).
