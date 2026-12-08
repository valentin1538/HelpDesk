# Tests de l'API — collection Postman

| Fichier                                   | Contenu                                                        |
| ----------------------------------------- | -------------------------------------------------------------- |
| `HelpDesk.postman_collection.json`        | Requêtes + tests automatiques, rangés par US                   |
| `HelpDesk-local.postman_environment.json` | URL de l'API locale et identifiants des comptes de démo (seed) |

## Utilisation dans Postman

1. **Import** → glisser les deux fichiers.
2. En haut à droite, sélectionner l'environnement **« HelpDesk — local »**.
3. Lancer un dossier entier avec **Run folder** (Runner) : les requêtes s'enchaînent et se transmettent les tokens / identifiants (variables de collection `userToken`, `techToken`, `adminToken`, `ticketId`…).

## Utilisation en ligne de commande (Newman)

Stack démarrée (`docker compose up`) et comptes de démo présents, puis à la racine :

```bash
npm run test:api
```

Le temps réel (Socket.io) ne se teste pas avec Postman : un script dédié vérifie les rooms et les événements sur la même base de démonstration.

```bash
npm run test:realtime                                 # API sur http://localhost:5000
API_URL=http://localhost:5001 npm run test:realtime   # autre adresse
```

## Contenu

| Dossier                                                                                                                         | Requêtes | Ce qui est vérifié                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 — Santé                                                                                                                      | 2        | `/health` (API + base), 404 au format standard                                                                                                                                                                                                                                                                                                                                                                                                            |
| 01 — Authentification (US01)                                                                                                    | 11       | inscription (rôle forcé à `user`, mot de passe jamais renvoyé), doublon 409, validation 400 avec détail par champ, connexion, même 401 pour mauvais mot de passe et email inconnu, `/me` sans token / token falsifié, connexion technicien et admin                                                                                                                                                                                                       |
| 02 — Déclarer un incident (US02)                                                                                                | 4        | sans token 401, validation 400 avec détail par champ, champs protégés ignorés (statut, assigné, numéro, rang), création 201 + `Location` + référence HD-XXXX + `priorityRank` + historique « created »                                                                                                                                                                                                                                                    |
| 03 — Cycle de vie (US05)                                                                                                        | 11       | détail du ticket (401, 400, demandeur 200 + `people`, technicien 200), RG2 403, RG3 409 + transitions autorisées, assignation invalide 400, RG4 auto-assignation + RG5 historique + `firstResponseAt`, résolution, fermeture par l'auteur, ticket fermé 409                                                                                                                                                                                               |
| 04 — Commentaires (US06)                                                                                                        | 11       | 401 sans token, message vide 400, ticket inexistant 404, commentaire 201, note interne du technicien, note interne masquée au demandeur (RG6), `isInternal` ignoré pour un `user`, fil chronologique + pagination, ticket fermé 409 (RG7), `isInternal` en chaîne 400                                                                                                                                                                                     |
| 05 — Utilisateurs (US14)                                                                                                        | 21       | liste réservée à l’admin (401, 403 collaborateur et technicien), pagination sans mot de passe, recherche, filtre rôle, filtres invalides et paramètre répété 400, promotion, rétrogradation ou désactivation d’un technicien qui a des tickets à traiter 409 `HAS_ACTIVE_TICKETS`, désactivation puis connexion refusée (RG8), réactivation, corps vide 400, `isActive` en chaîne 400, compte inexistant 404, admin qui se rétrograde ou se désactive 409 |
| 06 — Mes tickets (US03)                                                                                                         | 6        | 401 sans token, RG1 (le collaborateur ne voit que ses tickets, même avec `assignedTo`), tri du plus récent, liste légère (référence, ni description ni historique), pagination et compteurs par statut, onglet Fermés, recherche par référence HD-XXXX, filtres invalides 400                                                                                                                                                                             |
| 07 — File du support (US04)                                                                                                     | 8        | tous les tickets à traiter triés par urgence puis ancienneté, compteurs « Non assignés » / « Mes tickets », « Mes tickets » d’un technicien (`createdBy=me`), filtres non assignés / assignés à moi / à un technicien (admin), priorité + catégorie + pagination, paramètre répété 400, `assignedTo` invalide 400                                                                                                                                         |
| 08 — Assignation par l’admin (US11)                                                                                             | 8        | équipe du support : 401, 403 collaborateur, technicien 200, admin 200 (membres actifs du support uniquement, charge `activeTickets`, ni email ni mot de passe) ; assignation par l’admin + historique, technicien qui assigne un collègue 403, collaborateur comme assigné 400, désassignation                                                                                                                                                            |
| 09 — Priorité (US12)                                                                                                            | 6        | 401 sans token, demandeur 403, valeur invalide 400, technicien 200 (priorité critique, `priorityRank` 4, entrée `priority_changed` from / to / by), le ticket apparaît dans la file filtrée « critique », ticket fermé 409                                                                                                                                                                                                                                |
| 10 — Notifications (US15)                                                                                                       | 11       | 401 sans token, filtre invalide 400, réponse publique du support ; le demandeur ne voit que les siennes, triées, avec `status_changed` et `new_comment` mais aucune note interne (RG6) ; non lues seulement ; le support a reçu `ticket_created` ; marquer lue la notification d'un autre 404, identifiant invalide 400, marquer lue (compteur −1), tout marquer lu, liste des non lues vide                                                              |
| 11 — Statistiques (US10)                                                                                                        | 7        | 401 sans token, 403 demandeur et technicien, période invalide 400, paramètre répété 400 ; 30 jours par défaut : granularité quotidienne, 30 points, courbe et répartition par catégorie cohérentes avec les totaux, charge du support sans mot de passe ; 90 jours : granularité hebdomadaire, semaines alignées sur le lundi                                                                                                                             |
| Un test commun à toute la collection vérifie que **chaque réponse d'erreur** respecte le format `{ error: { code, message } }`. |

**Dernière exécution** : 106 requêtes, 314 assertions, 0 échec (base de test remplie par le seed, US10, US14 et US15 comprises ; collection rejouée une seconde fois sans échec).

## Ajouter les routes d'une nouvelle US

Chaque US ajoute son dossier (`03 — …`) avec au moins : le cas nominal, un 401 (sans token), un 403 ou 404 (droits) et ses erreurs métier. La collection est générée par `generate-collection.mjs` (`node docs/postman/generate-collection.mjs`) : ajouter les requêtes dans ce script puis régénérer. Modifier directement dans Postman puis **Export → Collection v2.1** dans ce dossier convient aussi.

## Prérequis de données

| Variable d'environnement | Valeur                   | Créé par       |
| ------------------------ | ------------------------ | -------------- |
| `techEmail`              | `karim@helpdesk.test`    | seed (TECH-13) |
| `adminEmail`             | `nathalie@helpdesk.test` | seed (TECH-13) |
| `demoPassword`           | `Demo1234`               | seed (TECH-13) |

Le compte utilisateur est créé par la collection elle-même (email unique à chaque exécution).
