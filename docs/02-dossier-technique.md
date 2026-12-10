# Dossier technique — HelpDesk IT (MERN)

> Version 0.1 — conception (Sprint 1). Sera complété au fil des sprints.

## 1. Architecture

```mermaid
flowchart LR
  subgraph Client["Navigateur — React (Vite)"]
    UI[Pages & composants] --> API[axios + JWT]
    UI --> SIO[socket.io-client]
  end
  subgraph Server["Node.js"]
    EX[Express — API REST /api] --> MW[Middlewares auth / rôles / validation]
    MW --> CT[Controllers] --> SV[Services métier]
    SV --> MD[Modèles Mongoose]
    SV -- émet les événements --> IO[Socket.io server]
  end
  API -- HTTP JSON --> EX
  SIO <-- WebSocket --> IO
  MD --> DB[(MongoDB)]
```

**Principe clé :** les écritures passent **toujours par l'API REST** (validation, droits, persistance). Après écriture, la couche service **émet** l'événement Socket.io vers les rooms concernées. Le socket sert à **pousser**, pas à écrire → une seule source de vérité pour les règles métier.

### Arborescence (monorepo)

```
helpdesk/
├── server/
│   ├── src/
│   │   ├── config/        # env.js (variables validées), db.js (connexion Mongoose)
│   │   ├── models/        # User, Ticket, Comment, Notification, Counter
│   │   ├── routes/        # index.js (montage /api, une ligne par US) + auth, tickets…
│   │   ├── controllers/
│   │   ├── services/      # logique métier (transitions, historique, notifications)
│   │   ├── middlewares/   # notFound, errorHandler, auth, requireRole
│   │   ├── socket/        # initSocket / getIO, auth handshake, handlers
│   │   ├── utils/         # AppError
│   │   ├── app.js         # point d'entrée Express : configuration de l'application
│   │   └── server.js      # point d'entrée Node.js : démarrage (BDD, HTTP, Socket.io)
│   ├── seed/
│   └── .env.example
├── client/
│   └── src/
│       ├── api/           # instance axios
│       ├── context/       # AuthContext, SocketContext
│       ├── pages/
│       ├── components/
│       └── hooks/
├── docs/
└── README.md
```

### Deux points d'entrée côté serveur : `app.js` et `server.js`

Le serveur est volontairement découpé en **deux fichiers d'entrée** aux responsabilités distinctes :

| Fichier                                    | Rôle                                   | Contenu                                                                                                                                                                                                                     |
| ------------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`app.js`** — l'application **Express**   | _Décrit_ l'application, sans la lancer | Création de `app = express()`, middlewares globaux (`helmet`, `cors`, `express.json` limité à 100 ko), montage des routes `/api`, puis `notFound` et `errorHandler` en fin de chaîne. **Exporte** `app` (`export default`). |
| **`server.js`** — le processus **Node.js** | _Démarre_ l'application                | Variables validées (`config/env.js`), connexion MongoDB, création du serveur HTTP (`http.createServer(app)`), branchement de **Socket.io** sur ce même serveur, `listen(PORT)`, **arrêt propre**.                           |

Le serveur est écrit en **ES Modules** (`"type": "module"`) : `import` / `export`, extension `.js` obligatoire dans les imports locaux, `await` utilisable au niveau du module.

```js
// server.js (extrait)
import http from 'node:http';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { initSocket } from './socket/index.js';
import app from './app.js';

await connectDB(); // await au niveau du module (ES Modules)
const server = http.createServer(app); // HTTP partagé…
const io = initSocket(server); // …par l'API REST et Socket.io
server.listen(env.port);
```

**Arrêt propre** (`SIGINT` = Ctrl+C, `SIGTERM` = `docker stop`, `SIGUSR2` = redémarrage nodemon) : le serveur cesse d'accepter des connexions, ferme Socket.io et le serveur HTTP, puis la connexion MongoDB, et sort. Un délai de 10 s force l'arrêt si quelque chose bloque. Les requêtes en cours ne sont pas coupées brutalement et aucune connexion à la base n'est laissée ouverte.

**Démarrage défensif** : `config/env.js` vérifie au lancement les variables indispensables (`MONGO_URI`, `JWT_SECRET`) et refuse de démarrer avec un message explicite si l'une manque.

**Pourquoi cette séparation ?**

- **Socket.io a besoin du serveur HTTP Node**, pas de l'application Express : `server.js` crée ce serveur et y attache à la fois Express et Socket.io, sur le **même port**.
- **Testabilité** : `app.js` s'importe sans ouvrir de port ni se connecter à la base, ce qui permet de tester les routes (ex. Supertest) indépendamment du démarrage.
- **Montée en charge** : seul `server.js` change pour lancer plusieurs processus (module `cluster` / PM2, adapter Redis pour Socket.io) ; la configuration de l'application reste identique.
- **Lisibilité** : _quoi_ (routes, middlewares) d'un côté, _comment on démarre_ (BDD, port, temps réel) de l'autre.

## 2. Choix techniques

| Besoin                         | Choix                                                           | Justification                                                                                                                                                                                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Imposé                         | Node.js, Express, MongoDB, Mongoose, React, Socket.io           | Contraintes du sujet                                                                                                                                                                                                                                                                                    |
| Build front                    | **Vite**                                                        | Démarrage et HMR rapides, CRA déprécié                                                                                                                                                                                                                                                                  |
| Routage front                  | React Router                                                    | Standard, gestion des routes protégées                                                                                                                                                                                                                                                                  |
| Authentification               | **JWT** (Bearer) + **bcrypt**                                   | Stateless → compatible clustering ; même token réutilisé au handshake Socket.io                                                                                                                                                                                                                         |
| Validation des entrées         | express-validator (ou Joi)                                      | Ne jamais faire confiance au client                                                                                                                                                                                                                                                                     |
| Sécurité HTTP                  | helmet, cors (origine du front), express-rate-limit sur `/auth` | Bonnes pratiques de base                                                                                                                                                                                                                                                                                |
| Graphiques                     | SVG maison (React)                                              | Prévu : Recharts. Finalement 3 composants SVG légers (`components/stats/`) : aucune dépendance (~100 ko évités), couleurs reprises des variables du thème clair/sombre, info-bulle au clavier et vue tableau pour l'accessibilité                                                                       |
| Configuration                  | dotenv                                                          | Secrets hors du dépôt                                                                                                                                                                                                                                                                                   |
| Environnement de développement | **Docker + Docker Compose** (image `node:20-alpine`, `mongo:8`) | Environnement **identique** pour toute l'équipe (version de Node, dépendances installées par `npm ci` depuis le lockfile, version de MongoDB) ; démarrage complet en une commande, y compris pour le jury ; préfigure le déploiement conteneurisé et la montée en charge (plusieurs instances `server`) |
| Monorepo                       | npm workspaces (`server`, `client`)                             | Un seul `package-lock.json`, une commande pour tout installer / lancer                                                                                                                                                                                                                                  |

### Environnement Docker

```mermaid
flowchart LR
  subgraph Hôte["Poste développeur (Windows)"]
    SRC["Code source<br/>server/ · client/"]
    BR["Navigateur"]
  end
  subgraph Compose["docker compose — réseau helpdesk"]
    C["client<br/>Vite :5173"]
    S["server<br/>Express + Socket.io :5000"]
    M[("mongo<br/>MongoDB 8 :27017")]
  end
  SRC -- volume monté --> C
  SRC -- volume monté --> S
  BR -- localhost:5173 --> C
  C -- "proxy /api, /socket.io<br/>http://server:5000" --> S
  S -- "mongodb://mongo:27017" --> M
  M --- V[("volume mongo-data")]
```

| Élément                                                                    | Choix                                            | Raison                                                                                                  |
| -------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Une seule image (`Dockerfile` racine) pour `server` et `client`            | Monorepo à lockfile unique                       | Dépendances installées une fois, cohérentes entre les deux applications                                 |
| Code monté en volume, `node_modules` conservés dans l'image                | Développement à chaud                            | On édite sur l'hôte ; les modules restent ceux compilés pour Linux                                      |
| `nodemon --legacy-watch` et `usePolling` côté Vite                         | Volumes Windows                                  | Les événements de fichiers Windows ne traversent pas les volumes : détection par scrutation             |
| Service `mongo` + volume nommé `mongo-data`                                | Base locale par défaut                           | Fonctionne hors connexion, données persistées entre redémarrages ; Atlas reste possible via `MONGO_URI` |
| Healthcheck MongoDB + `depends_on: service_healthy`                        | Ordre de démarrage                               | L'API ne démarre qu'une fois la base prête                                                              |
| Secrets via `env_file: server/.env` (exclu de l'image par `.dockerignore`) | Sécurité                                         | Aucun secret dans l'image ni dans Git                                                                   |
| Numérotation tickets                                                       | Collection `counters` + `findOneAndUpdate($inc)` | Numéro lisible `HD-0042` atomique, plus parlant qu'un ObjectId pour l'utilisateur                       |

### Intégration continue (GitHub Actions)

Le fichier `.github/workflows/ci.yml` vérifie chaque pull request vers `develop` ou `main` (et chaque push sur ces branches). La PR passe au rouge si une étape échoue : on ne merge pas un code cassé.

| Job                      | Étapes                                                                                                 | Ce que ça garantit                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formatage, lint et build | `npm ci` → `npm run format:check` → `npm run lint` (client et serveur) → `npm run build -w client`     | Code formaté de la même façon pour tous, pas d'erreur détectée par oxlint, client qui compile                                                                        |
| Tests de l'API (Newman)  | service `mongo:8` → `npm run seed` → démarrage de l'API → `npm run test:api` → `npm run test:realtime` | Toutes les routes répondent comme la collection Postman l'attend (droits, validations, règles de gestion), et les événements Socket.io arrivent aux bonnes personnes |

Choix : Node 20 comme l'image Docker, `npm ci` pour installer exactement le `package-lock.json`, une base MongoDB jetable propre à chaque exécution (jamais Atlas, aucun secret réel), l'annulation de l'exécution précédente quand on repousse sur la même PR, et des droits en lecture seule (`permissions: contents: read`).

## 3. Modèle de données

### 3.1 Démarche

Nous avons conçu les données en trois étapes :

1. **MCD (Merise)** : modéliser le domaine métier indépendamment de toute technologie : quelles entités, quelles associations, quelles cardinalités.
2. **MLD relationnel normalisé (3FN)** : la traduction « classique » en tables, qui sert de référence.
3. **Modèle document dénormalisé (MongoDB)** : transformation guidée par les **cas d'usage** de l'application, avec une justification pour chaque table supprimée, fusionnée ou conservée.

Cette démarche permet de montrer que la structure MongoDB est un **choix raisonné** à partir d'un modèle complet, et non une absence de modélisation.

### 3.2 MCD — Modèle conceptuel de données

```mermaid
erDiagram
    ROLE ||--o{ UTILISATEUR : "possède"
    SERVICE ||--o{ UTILISATEUR : "appartient à"
    UTILISATEUR ||--o{ TICKET : "crée"
    UTILISATEUR |o--o{ TICKET : "est assigné à"
    CATEGORIE ||--o{ TICKET : "classe"
    PRIORITE ||--o{ TICKET : "qualifie"
    STATUT ||--o{ TICKET : "décrit l'état de"
    TICKET ||--o{ COMMENTAIRE : "contient"
    UTILISATEUR ||--o{ COMMENTAIRE : "rédige"
    TICKET ||--o{ ACTION_HISTORIQUE : "trace"
    UTILISATEUR ||--o{ ACTION_HISTORIQUE : "effectue"
    UTILISATEUR ||--o{ NOTIFICATION : "reçoit"
    TICKET ||--o{ NOTIFICATION : "concerne"
```

**Entités et propriétés**

| Entité            | Propriétés                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------ |
| UTILISATEUR       | id, prénom, nom, email, mot de passe, actif, date de création                                                      |
| ROLE              | id, libellé (utilisateur, technicien, administrateur)                                                              |
| SERVICE           | id, nom (Comptabilité, RH…)                                                                                        |
| TICKET            | id, numéro, titre, description, date de création, date de 1ʳᵉ prise en charge, date de résolution, date de clôture |
| CATEGORIE         | id, libellé (matériel, logiciel, réseau, accès, autre)                                                             |
| PRIORITE          | id, libellé, rang (basse 1 → critique 4)                                                                           |
| STATUT            | id, libellé (ouvert, en cours, en attente utilisateur, résolu, fermé)                                              |
| COMMENTAIRE       | id, contenu, interne (oui/non), date                                                                               |
| ACTION_HISTORIQUE | id, type d'action, ancienne valeur, nouvelle valeur, date                                                          |
| NOTIFICATION      | id, type, message, lue (oui/non), date                                                                             |

**Associations et cardinalités (notation Merise)**

| Association                   | Côté A                  | Côté B                              | Lecture                                                                          |
| ----------------------------- | ----------------------- | ----------------------------------- | -------------------------------------------------------------------------------- |
| Posséder                      | UTILISATEUR (1,1)       | ROLE (0,n)                          | Un utilisateur a exactement un rôle ; un rôle est porté par 0 à n utilisateurs   |
| Appartenir                    | UTILISATEUR (0,1)       | SERVICE (0,n)                       | Un utilisateur appartient au plus à un service                                   |
| Créer                         | TICKET (1,1)            | UTILISATEUR (0,n)                   | Un ticket a un seul demandeur ; un utilisateur crée 0 à n tickets                |
| Être assigné                  | TICKET (0,1)            | UTILISATEUR (0,n)                   | Un ticket est assigné à au plus un technicien                                    |
| Classer / Qualifier / Décrire | TICKET (1,1)            | CATEGORIE / PRIORITE / STATUT (0,n) | Un ticket a une seule catégorie, priorité et un seul statut à un instant donné   |
| Contenir                      | COMMENTAIRE (1,1)       | TICKET (0,n)                        | Un commentaire appartient à un seul ticket                                       |
| Rédiger                       | COMMENTAIRE (1,1)       | UTILISATEUR (0,n)                   | Un commentaire a un seul auteur                                                  |
| Tracer                        | ACTION_HISTORIQUE (1,1) | TICKET (1,n)                        | Toute action appartient à un ticket ; un ticket a au moins l'action « création » |
| Effectuer                     | ACTION_HISTORIQUE (1,1) | UTILISATEUR (0,n)                   | Une action est faite par un utilisateur                                          |
| Recevoir                      | NOTIFICATION (1,1)      | UTILISATEUR (0,n)                   | Une notification a un seul destinataire                                          |
| Concerner                     | NOTIFICATION (1,1)      | TICKET (0,n)                        | Une notification porte sur un ticket                                             |

### 3.3 MLD relationnel normalisé (référence)

Traduction directe du MCD en 3ᵉ forme normale (<u>clé primaire</u>, #clé étrangère) :

- **role** (<u>id</u>, libelle)
- **service** (<u>id</u>, nom)
- **utilisateur** (<u>id</u>, prenom, nom, email, mot_de_passe, actif, cree_le, #role_id, #service_id)
- **categorie** (<u>id</u>, libelle)
- **priorite** (<u>id</u>, libelle, rang)
- **statut** (<u>id</u>, libelle)
- **ticket** (<u>id</u>, numero, titre, description, cree_le, pris_en_charge_le, resolu_le, ferme_le, #createur_id, #assigne_id, #categorie_id, #priorite_id, #statut_id)
- **commentaire** (<u>id</u>, contenu, interne, cree_le, #ticket_id, #auteur_id)
- **action_historique** (<u>id</u>, type, ancienne_valeur, nouvelle_valeur, effectue_le, #ticket_id, #utilisateur_id)
- **notification** (<u>id</u>, type, message, lue, cree_le, #destinataire_id, #ticket_id)

**10 tables.** Ce modèle est correct et sans redondance, mais il est mal adapté à nos usages. Par exemple, afficher **la page « Détail ticket »** demande de joindre `ticket` + `utilisateur` (créateur) + `utilisateur` (assigné) + `categorie` + `priorite` + `statut` + `action_historique` + `utilisateur` (auteur de chaque action) + `commentaire` + `utilisateur` (auteur de chaque commentaire), soit **une dizaine de jointures** pour l'écran le plus consulté de l'application.

### 3.4 Pourquoi un schéma dénormalisé en NoSQL ?

En relationnel, on modélise **les entités** puis on reconstitue les vues par jointures. En MongoDB, on modélise **selon les accès** : _ce qui est lu ensemble est stocké ensemble_.

| Raison                                          | Explication                                                                                                                                                                                            |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Pas de jointure native**                      | MongoDB n'a pas de `JOIN` ; `$lookup` (ou `populate` de Mongoose) existe mais coûte des requêtes supplémentaires. Moins on en a besoin, plus les lectures sont rapides.                                |
| **Atomicité au niveau du document**             | Une écriture sur un seul document est atomique. Si le statut et son entrée d'historique sont dans le même document, ils sont mis à jour **ensemble ou pas du tout**, sans transaction multi-documents. |
| **Application très majoritairement en lecture** | Une file de tickets est consultée bien plus souvent qu'elle n'est modifiée : on optimise la lecture, quitte à un peu plus de travail à l'écriture.                                                     |
| **Montée en charge horizontale**                | Avec le sharding, des données réparties sur plusieurs serveurs rendent les jointures très coûteuses. Des documents autonomes se répartissent sans difficulté.                                          |
| **Cohérence avec la pile JavaScript**           | Un document correspond directement à l'objet manipulé par l'API et par React.                                                                                                                          |

**Règles de décision appliquées**

| Situation                                                                                              | Choix                                       | Exemple                           |
| ------------------------------------------------------------------------------------------------------ | ------------------------------------------- | --------------------------------- |
| Données de référence **fixes**, sans attribut propre, dont le comportement est codé dans l'application | **Valeur énumérée** (enum) dans le document | rôle, catégorie, statut, priorité |
| Relation 1-n **bornée**, données **toujours lues avec le parent**, n'existant pas sans lui             | **Imbriquer** (sous-document / tableau)     | historique d'un ticket            |
| Relation 1-n **non bornée**, ou données **interrogées seules**, ou **cycle de vie propre**             | **Collection séparée + référence**          | commentaires, notifications       |
| Entité **partagée** et **modifiable** (référencée depuis de nombreux documents)                        | **Référence** (`ObjectId`)                  | utilisateurs                      |

### 3.5 Décisions table par table

| Table du MLD          | Décision                                                                      | Justification                                                                                                                                                                                                                                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **role**              | ❌ **Supprimée** → `users.role` (enum `user` / `technician` / `admin`)        | 3 valeurs fixes, sans attribut. Les droits associés sont **codés dans l'application** (middleware `requireRole`) : ajouter un rôle en base sans modifier le code n'aurait aucun effet. Le rôle est lu à **chaque requête** (contrôle d'accès) et transporté dans le JWT : une jointure ici serait coûteuse et inutile.                                                       |
| **service**           | ❌ **Supprimée** → `users.department` (chaîne)                                | Simple libellé, sans attribut ni règle métier. Il sert à l'affichage et au regroupement statistique (`$group` sur une chaîne fonctionne directement). Si l'entreprise voulait gérer ses services (responsable, site…), on recréerait une collection.                                                                                                                         |
| **categorie**         | ❌ **Supprimée** → `tickets.category` (enum)                                  | Liste courte et stable. Une catégorie n'a pas d'autre propriété que son libellé. La validation est faite par Mongoose (`enum`). **Compromis assumé** : ajouter une catégorie nécessite un déploiement. Si un administrateur devait gérer les catégories lui-même (évolution possible), on la rétablirait en collection.                                                      |
| **priorite**          | ❌ **Supprimée** → `tickets.priority` (enum) + `tickets.priorityRank` (1 à 4) | Valeurs fixes. Le **rang** est **dénormalisé** dans le ticket : trier sur le libellé donnerait un ordre alphabétique faux (`critical` < `high` < `low` < `medium`). Stocker le rang permet de trier la file technicien par urgence avec un index.                                                                                                                            |
| **statut**            | ❌ **Supprimée** → `tickets.status` (enum)                                    | Les statuts portent de la **logique** (transitions autorisées, règle RG3) qui vit dans le code. Une table n'apporterait rien et ne garantirait pas les transitions.                                                                                                                                                                                                          |
| **action_historique** | 🔀 **Imbriquée** → `tickets.history[]`                                        | Relation 1-n **bornée** (quelques dizaines d'actions au maximum), **toujours affichée avec le ticket**, sans existence propre. L'imbrication permet de mettre à jour le statut **et** d'ajouter l'entrée d'historique dans **une seule écriture atomique** (règle RG5).                                                                                                      |
| **utilisateur**       | ✅ **Conservée** → collection `users`, **référencée**                         | Entité centrale, partagée par les tickets, commentaires, notifications et historique. Ses données (nom, rôle, état actif) **changent** : les recopier dans chaque document obligerait à les mettre à jour partout. On garde une seule source et on utilise `populate` sur les champs affichés.                                                                               |
| **ticket**            | ✅ **Conservée** → collection `tickets`                                       | Document central de l'application, enrichi des enums et de l'historique.                                                                                                                                                                                                                                                                                                     |
| **commentaire**       | ✅ **Conservée** → collection `comments`                                      | Relation 1-n **non bornée** : imbriquer les commentaires ferait grossir le ticket sans limite (plafond de **16 Mo** par document) et réécrire tout le ticket à chaque message. La collection séparée permet la **pagination**, le **filtrage des notes internes** pour un utilisateur (RG6) et l'insertion légère en temps réel. Elle se prête aussi au sharding par ticket. |
| **notification**      | ✅ **Conservée** → collection `notifications`                                 | **Cycle de vie indépendant** : interrogées **par destinataire** (et non par ticket), marquées lues une par une, et purgeables automatiquement (index TTL possible). Les imbriquer dans `users` ou `tickets` compliquerait toutes ces opérations.                                                                                                                             |
| —                     | ➕ **Ajoutée** → collection `counters`                                        | Besoin technique sans équivalent dans le MCD : MongoDB n'a pas d'auto-incrément. Un compteur incrémenté atomiquement (`findOneAndUpdate` + `$inc`) génère le numéro lisible `HD-0042`.                                                                                                                                                                                       |

**Bilan : 10 tables → 5 collections** (`users`, `tickets`, `comments`, `notifications`, `counters`).

**Champs dérivés stockés (dénormalisation de calcul)** : `firstResponseAt`, `resolvedAt` et `closedAt` pourraient être retrouvés en parcourant l'historique. Ils sont stockés directement dans le ticket pour que les statistiques (délai de prise en charge, délai de résolution) soient de simples calculs dans l'Aggregation Pipeline, et puissent être indexés.

### 3.6 Schéma dénormalisé (modèle document)

```mermaid
erDiagram
    USERS ||--o{ TICKETS : "createdBy"
    USERS |o--o{ TICKETS : "assignedTo"
    TICKETS ||--o{ COMMENTS : "ticket"
    USERS ||--o{ COMMENTS : "author"
    USERS ||--o{ NOTIFICATIONS : "recipient"
    TICKETS ||--o{ NOTIFICATIONS : "ticket"

    USERS {
        ObjectId _id
        string firstName
        string lastName
        string email "unique"
        string password "hash bcrypt"
        string role "enum - ex table ROLE"
        string department "ex table SERVICE"
        boolean isActive
    }
    TICKETS {
        ObjectId _id
        number number "unique, via counters"
        string title
        string description
        string category "enum - ex table CATEGORIE"
        string priority "enum - ex table PRIORITE"
        number priorityRank "dénormalisé pour le tri"
        string status "enum - ex table STATUT"
        ObjectId createdBy
        ObjectId assignedTo
        array history "imbriqué - ex table ACTION_HISTORIQUE"
        date firstResponseAt "dérivé"
        date resolvedAt "dérivé"
        date closedAt "dérivé"
    }
    COMMENTS {
        ObjectId _id
        ObjectId ticket
        ObjectId author
        string content
        boolean isInternal
    }
    NOTIFICATIONS {
        ObjectId _id
        ObjectId recipient
        ObjectId ticket
        string type
        string message
        boolean read
    }
    COUNTERS {
        string _id "ticket"
        number seq
    }
```

**users**

```js
{
  _id: ObjectId,
  firstName: String,        // requis
  lastName: String,         // requis
  email: String,            // requis, unique, lowercase
  password: String,         // hash bcrypt, select: false
  role: 'user' | 'technician' | 'admin',   // défaut 'user' (ex-table ROLE)
  department: String,       // ex. Comptabilité (ex-table SERVICE)
  isActive: Boolean,        // défaut true — on désactive plutôt que supprimer
  createdAt, updatedAt
}
```

**tickets**

```js
{
  _id: ObjectId,
  number: Number,           // unique, via counters → affiché HD-0042
  title: String,            // requis, 5–120 car.
  description: String,      // requis
  category: 'hardware' | 'software' | 'network' | 'access' | 'other',   // ex-table CATEGORIE
  priority: 'low' | 'medium' | 'high' | 'critical',                      // ex-table PRIORITE
  priorityRank: Number,     // 1 à 4, dérivé de priority, pour trier par urgence
  status: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed', // ex-table STATUT
  createdBy: ObjectId → users,
  assignedTo: ObjectId → users | null,
  history: [{               // imbriqué (ex-table ACTION_HISTORIQUE)
    action: 'created' | 'status_changed' | 'priority_changed' | 'assigned'
          | 'incident_declared' | 'incident_ended',          // US22
    from: String, to: String,
    by: ObjectId → users,
    at: Date
  }],
  impacted: [{              // US22 — « Je suis aussi impacté » (imbriqué, borné par l'effectif)
    user: ObjectId → users,
    at: Date
  }],
  impactCount: Number,      // = impacted.length, dénormalisé (tri, seuil, statistiques)
  sla: { targetHours, dueAt, pausedMs, pausedSince, breached }, // US18 — recalculé à chaque save
  attachments: [{ _id, filename, contentType, size, uploadedBy: ObjectId → users, at }], // US17 — ≤ 5, fichiers dans GridFS (même _id)
  incident: {               // US22 — incident de masse annoncé par le support, sinon null
    declaredAt: Date, declaredBy: ObjectId → users,
    message: String,        // ≤ 300 car., affiché dans le bandeau
    endedAt: Date | null    // fin de l'annonce (résolution ou fin manuelle)
  } | null,
  firstResponseAt: Date,    // 1ʳᵉ prise en charge → stat délai de prise en charge
  resolvedAt: Date,         // → stat délai de résolution
  closedAt: Date,
  createdAt, updatedAt
}
```

**comments**

```js
{
  _id: ObjectId,
  ticket: ObjectId → tickets,
  author: ObjectId → users,
  content: String,          // requis
  isInternal: Boolean,      // note interne support (RG6)
  createdAt
}
```

**notifications**

```js
{
  _id: ObjectId,
  recipient: ObjectId → users,
  type: 'ticket_created' | 'ticket_assigned' | 'status_changed' | 'new_comment',
  ticket: ObjectId → tickets,
  message: String,
  read: Boolean,            // défaut false
  createdAt
}
```

**counters** — `{ _id: 'ticket', seq: Number }`

### 3.7 Compromis de la dénormalisation et parades

| Risque                                                                     | Parade mise en place                                                                                  |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Pas de clé étrangère : un document peut référencer un utilisateur supprimé | Les comptes ne sont **jamais supprimés**, seulement désactivés (`isActive: false`, règle RG8)         |
| Schéma souple → documents incohérents                                      | **Mongoose** impose types, champs requis, enums et validations                                        |
| Données dérivées (`priorityRank`, dates) désynchronisées                   | Calculées **uniquement côté serveur** (hook Mongoose / couche service), jamais envoyées par le client |
| Valeurs de référence figées dans le code (catégories…)                     | Accepté pour cette version ; évolution identifiée si l'administration doit les gérer                  |
| Affichage des noms (créateur, auteur) nécessite une lecture de `users`     | `populate` limité aux champs utiles (`firstName lastName role`)                                       |

### 3.8 Index

| Collection    | Index                                           | Requête servie                                                                                      |
| ------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| users         | `{ email: 1 }` unique                           | login                                                                                               |
| tickets       | `{ number: 1 }` unique                          | accès par numéro                                                                                    |
| tickets       | `{ createdBy: 1, createdAt: -1 }`               | « Mes tickets »                                                                                     |
| tickets       | `{ status: 1, priorityRank: -1, createdAt: 1 }` | file technicien : filtrée par statut, la plus urgente puis la plus ancienne d'abord                 |
| tickets       | `{ assignedTo: 1, status: 1 }`                  | « mes tickets assignés », charge par technicien                                                     |
| tickets       | `{ createdAt: -1 }`                             | statistiques (US10) : tickets déclarés sur la période                                               |
| tickets       | `{ resolvedAt: -1 }`                            | statistiques (US10) : tickets résolus sur la période                                                |
| comments      | `{ ticket: 1, createdAt: 1 }`                   | fil du ticket                                                                                       |
| tickets       | `{ 'impacted.user': 1 }` (multiclé)             | US22 : « Mes tickets » inclut les incidents suivis (`$or` → deux `IXSCAN`, vérifié par `explain()`) |
| tickets       | texte `{ title: 3, description: 1 }`, français  | US22 : incidents similaires pendant la saisie (racinisation, mots vides)                            |
| notifications | `{ recipient: 1, read: 1, createdAt: -1 }`      | onglet « Non lues » et compteur du badge (US15)                                                     |
| notifications | `{ recipient: 1, createdAt: -1 }`               | onglet « Toutes » : sans filtre sur `read`, l'index précédent ne couvre plus le tri                 |

### 3.9 Implémentation Mongoose

Les schémas sont dans `server/src/models/` (point d'import unique `models/index.js`).

| Fichier           | Points clés                                                                                                                                                                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constants.js`    | Valeurs de référence remplaçant les tables ROLE / CATEGORIE / PRIORITE / STATUT : `ROLES`, `CATEGORIES`, `PRIORITIES` + `PRIORITY_RANK`, `STATUSES` + `STATUS_TRANSITIONS` (RG3), `HISTORY_ACTIONS`, `NOTIFICATION_TYPES`. Une seule source de vérité pour les enums et les règles. |
| `User.js`         | Email unique, normalisé (minuscules, trim) et vérifié ; `password` en `select: false` et retiré de `toJSON` ; `isActive` (RG8) ; virtuel `fullName`.                                                                                                                                |
| `Ticket.js`       | Historique **imbriqué** (sous-schéma sans `_id`) ; enums avec messages en français ; virtuel `reference` (`HD-0042`) ; index du §3.8.                                                                                                                                               |
| `Comment.js`      | Collection séparée, `isInternal` (RG6), `createdAt` seul (un commentaire n'est pas modifié).                                                                                                                                                                                        |
| `Notification.js` | Collection séparée, `read` par défaut à `false`.                                                                                                                                                                                                                                    |
| `Counter.js`      | `Counter.next('ticket')` : `findOneAndUpdate` + `$inc` + `upsert`, **atomique** (pas de doublon en cas de créations simultanées).                                                                                                                                                   |

**Hooks du ticket** (la logique de cohérence est dans le modèle, pas dans chaque contrôleur) :

| Hook                                    | Rôle                                                                                   | Pourquoi ce moment                                                                            |
| --------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pre('validate')`                       | `priorityRank` recalculé depuis `priority`                                             | Le rang n'est jamais fourni par le client                                                     |
| `pre('save')` (création)                | Attribution du numéro + entrée d'historique `created`                                  | **Après** validation : un ticket invalide ne consomme pas de numéro → numérotation sans trous |
| `pre('findOneAndUpdate' / 'updateOne')` | Resynchronise `priorityRank` si `priority` est modifiée par une requête de mise à jour | Filet de sécurité : les services privilégient `doc.save()`                                    |

**Vérifications effectuées** (base de test jetable) : normalisation de l'email, mot de passe jamais renvoyé, doublon d'email → 409, validations → 400 avec détail par champ, numérotation séquentielle **sans doublon sur 20 créations simultanées** et **sans trou** après des créations invalides, `priorityRank` synchronisé (création, `save`, `findByIdAndUpdate`), file technicien triée par urgence **en utilisant l'index** `{ status, priorityRank, createdAt }` (vérifié par `explain()`), `populate` du créateur sans mot de passe.

## 4. API REST

Base : `/api` — JSON — Auth : header `Authorization: Bearer <token>`.
Format d'erreur : `{ "error": { "code": "FORBIDDEN", "message": "..." } }`.

### Auth

| Méthode             | Route                        | Accès    | Description                                                                                |
| ------------------- | ---------------------------- | -------- | ------------------------------------------------------------------------------------------ |
| POST                | `/auth/register`             | public   | Création de compte (rôle `user`) → `{ token, user }`                                       |
| POST                | `/auth/login`                | public   | → `{ token, user }`                                                                        |
| GET                 | `/auth/me`                   | connecté | Profil courant                                                                             |
| POST                | `/auth/forgot-password`      | public   | `{ email }` → lien de réinitialisation par mail (même réponse que le compte existe ou non) |
| POST                | `/auth/reset-password`       | public   | `{ token, password }` → `{ token, user }` (session ouverte)                                |
| GET / POST / DELETE | `/me/views`, `/me/views/:id` | connecté | Filtres enregistrés de l'utilisateur (raccourcis de la barre latérale)                     |

**Mot de passe oublié (revue Sprint 5).** Jeton aléatoire de 32 octets envoyé par mail ; seule son **empreinte SHA-256** est stockée (`passwordReset`, 30 min, usage unique). `forgot-password` répond toujours `200` avec le même message (aucun email révélé) et n'attend pas l'envoi du mail. Après réinitialisation, `passwordChangedAt` est mis à jour : tout JWT émis **avant** est refusé (`401 TOKEN_EXPIRED`), sur l'API comme au handshake Socket.io. Limiteur dédié (10 demandes / 15 min / IP) pour ne pas épuiser celui de la connexion. En développement, Docker Compose démarre **Mailpit** (faux serveur SMTP, boîte de réception sur http://localhost:8025) ; sans `SMTP_URL`, le mail est écrit dans la console du serveur. Erreurs : `400 VALIDATION_ERROR` · `400 INVALID_RESET_TOKEN` · `429 TOO_MANY_REQUESTS`.

**Filtres enregistrés (revue Sprint 5).** Tableau `savedViews[{ name, path }]` imbriqué dans l'utilisateur (`select: false`, jamais renvoyé avec le profil) : relation bornée (12 au plus), propre à chacun, toujours lue d'un bloc. Seule l'**adresse interne** de la liste est stockée (`/queue?…` pour le support, `/tickets?…` pour tous) : la liste relit ses filtres dans l'URL. Erreurs : `400 VALIDATION_ERROR` (lien externe, file demandée par un collaborateur, nom vide) · `404` filtre d'un autre · `409 VIEW_NAME_TAKEN` (sans tenir compte de la casse) · `409 TOO_MANY_VIEWS`.

**Détail (US01)**

| Route                 | Corps                                                   | Succès                | Erreurs                                                                                                                                                            |
| --------------------- | ------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /auth/register` | `{ firstName, lastName, email, password, department? }` | `201 { token, user }` | `400 VALIDATION_ERROR` (mot de passe ≥ 8 caractères avec une lettre et un chiffre, email valide…) · `409 DUPLICATE` (email déjà utilisé) · `429 TOO_MANY_REQUESTS` |
| `POST /auth/login`    | `{ email, password }`                                   | `200 { token, user }` | `400 VALIDATION_ERROR` · `401 INVALID_CREDENTIALS` · `403 ACCOUNT_DISABLED` · `429 TOO_MANY_REQUESTS`                                                              |
| `GET /auth/me`        | — (en-tête `Authorization: Bearer <token>`)             | `200 { user }`        | `401 UNAUTHORIZED` (pas de token) · `401 INVALID_TOKEN` · `401 TOKEN_EXPIRED` · `401` compte désactivé                                                             |

**Sécurité de l'authentification**

| Mesure                                               | Mise en œuvre                                                                      | Menace couverte                                                     |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Hash des mots de passe                               | bcrypt, coût 12 (hook `pre('save')` du modèle `User`)                              | Fuite de la base : mots de passe non récupérables                   |
| Mot de passe jamais exposé                           | `select: false` + retrait dans `toJSON`                                            | Fuite par une réponse de l'API                                      |
| Rôle imposé à l'inscription                          | Le champ `role` du client est ignoré, toujours `user`                              | Auto-promotion en administrateur                                    |
| JWT signé HS256, algorithme imposé à la vérification | `jsonwebtoken`, `algorithms: ['HS256']`                                            | Jeton falsifié, attaque `alg: none`                                 |
| Compte vérifié à chaque requête                      | `authenticate` recharge l'utilisateur et vérifie `isActive`                        | Jeton encore valide d'un compte désactivé (RG8)                     |
| Message et durée identiques en cas d'échec           | Même `401 INVALID_CREDENTIALS` ; comparaison bcrypt factice si l'email est inconnu | Énumération des comptes (par le message ou par le temps de réponse) |
| Limitation des tentatives                            | `express-rate-limit` : 20 requêtes / 15 min / IP sur `register` et `login`         | Force brute, création de comptes en masse                           |

Derrière un reverse proxy en production, activer `app.set('trust proxy', 1)` pour que la limitation se fasse sur l'IP réelle du client.

**Protection par rôle (US09)**

| Côté    | Mécanisme                                                                                                                                       | Comportement                                                                                                                                                                                            |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Serveur | `requireRole(...roles)` (`middlewares/auth.js`), placé **après** `authenticate` : `router.get('/stats', authenticate, requireRole('admin'), …)` | `401` sans utilisateur (même si `authenticate` est oublié), `403 FORBIDDEN` si le rôle n'est pas autorisé ; le rôle vient de `req.user` rechargé par `authenticate` (compte désactivé déjà refusé, RG8) |
| Client  | `ProtectedRoute` (`components/auth/`) enveloppant les routes dans `App.jsx`                                                                     | session en vérification → chargement ; non connecté → `/login` en mémorisant la page demandée ; rôle insuffisant → page « Accès réservé »                                                               |
| Client  | `HomeRedirect`                                                                                                                                  | `/` → accueil du rôle (collaborateur `/tickets`, technicien `/queue`, admin `/admin`)                                                                                                                   |
| Client  | barre latérale                                                                                                                                  | liens filtrés selon `roles` (`constants/navigation.js`), groupes vides masqués                                                                                                                          |

| Route                                                     | Accès                                                                   |
| --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `/tickets`, `/tickets/new`, `/tickets/:id`, `/styleguide` | tout utilisateur connecté (les données restent filtrées par l'API, RG1) |
| `/queue`                                                  | technicien, admin                                                       |
| `/admin`                                                  | admin                                                                   |
| `/login`, `/register`, URL inconnue (404)                 | public                                                                  |

Les gardes du client améliorent l'expérience ; **la sécurité reste assurée par l'API** (services et `requireRole`), qui ne fait jamais confiance au client.

### Tickets

| Méthode | Route                                    | Accès                                        | Description                                                                                                                                                                                                                                                                                          |
| ------- | ---------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/tickets`                               | connecté                                     | Liste paginée. `user` : ses tickets (RG1). Filtres `?status=&priority=&category=&assignedTo=&createdBy=me&sla=overdue&q=&sort=&page=&limit=` (`sla=overdue`, support : tickets en retard, RG14 ; `counts.overdue`)                                                                                   |
| POST    | `/tickets`                               | connecté                                     | Créer un ticket                                                                                                                                                                                                                                                                                      |
| GET     | `/tickets/:id`                           | propriétaire / staff                         | Détail + historique                                                                                                                                                                                                                                                                                  |
| PATCH   | `/tickets/:id`                           | staff (titre/desc : propriétaire si `open`)  | Modifier titre, description, catégorie, priorité                                                                                                                                                                                                                                                     |
| PATCH   | `/tickets/:id/status`                    | staff ; user pour `closed` / réouverture     | `{ status }` — transitions RG3                                                                                                                                                                                                                                                                       |
| PATCH   | `/tickets/:id/assign`                    | tech (ticket libre ou le sien, RG12) / admin | `{ assignedTo }`                                                                                                                                                                                                                                                                                     |
| POST    | `/tickets/:id/satisfaction`              | demandeur                                    | US19 — `{ rating: 1..5, comment? }` sur son ticket **fermé**, une seule fois → `200 { ticket }` · `400` · `403` · `409 TICKET_NOT_CLOSED` · `409 ALREADY_RATED`                                                                                                                                      |
| POST    | `/tickets/:id/attachments`               | demandeur (son ticket) / support             | US17 — `multipart/form-data`, champ `file` : image PNG, JPEG, WebP ou GIF (type lu dans le **contenu**), 2 Mo, 5 par ticket, ticket non fermé → `201 { ticket }` · `400` · `404` (RG1, rattaché) · `409 TICKET_CLOSED` · `409 ATTACHMENT_LIMIT` · `413 FILE_TOO_LARGE` · `415 UNSUPPORTED_FILE_TYPE` |
| GET     | `/tickets/:id/attachments/:attachmentId` | qui voit le ticket (rattachés compris)       | US17 — l'image, `Content-Type` du type détecté, `Content-Security-Policy: default-src 'none'`, `nosniff`                                                                                                                                                                                             |
| DELETE  | `/tickets/:id/attachments/:attachmentId` | qui l'a jointe / admin                       | US17 — ticket non fermé → `200 { ticket }` · `403` · `404` · `409 TICKET_CLOSED`                                                                                                                                                                                                                     |
| PATCH   | `/tickets/:id/priority`                  | support                                      | `{ priority }` — US12                                                                                                                                                                                                                                                                                |

**Détail de la liste (US03 « Mes tickets », US04 « File du support »)** — une seule route `GET /tickets`, `routes/ticketRoutes.js`, `services/ticketService.js`.

| Paramètre       | Valeurs                                                  | Effet                                                                                              |
| --------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `status`        | un statut, ou plusieurs séparés par des virgules         | onglets ; « À traiter » = `open,in_progress,waiting_user`                                          |
| `priority`      | `low` · `medium` · `high` · `critical`                   | filtre                                                                                             |
| `category`      | `hardware` · `software` · `network` · `access` · `other` | filtre                                                                                             |
| `assignedTo`    | `me` · `none` · identifiant                              | **support uniquement** (ignoré pour un `user`)                                                     |
| `createdBy`     | `me`                                                     | « Mes tickets » d'un technicien ou d'un admin : les tickets qu'il a lui-même déclarés              |
| `q`             | texte (≤ 100)                                            | `HD-0042`, `hd42` ou `42` → numéro ; sinon recherche dans le titre (saisie échappée, pas de regex) |
| `sort`          | `recent` · `urgency`                                     | par défaut : `recent` pour un `user`, `urgency` pour le support                                    |
| `page`, `limit` | `limit` ≤ 50, 20 par défaut                              | pagination                                                                                         |

Réponse `200 { tickets, pagination: { page, limit, total, totalPages }, counts }` · `400 VALIDATION_ERROR` (valeur inconnue ou paramètre répété) · `401`.

- **RG1 côté serveur** : pour un `user`, le filtre `createdBy = moi` est toujours ajouté, quels que soient les paramètres envoyés.
- **Liste légère** : ni `description` ni `history` ; demandeur et assigné réduits au prénom / nom.
- **Compteurs** (`counts`), calculés sur le périmètre de la vue sans les filtres : `byStatus` (nombre par onglet) et, pour le support, `unassigned` / `mine` (tickets à traiter sans assigné / assignés à l'agent).
- **Tri et index** (vérifiés par `explain()`) : `urgency` = `{ priorityRank: -1, createdAt: 1 }` servi par l'index `{ status, priorityRank, createdAt }` (fusion des plages de statut, sans tri en mémoire) ; `recent` = `{ createdAt: -1 }` servi par `{ createdBy, createdAt }`.
- **Côté client** : filtres conservés dans l'URL (`?tab=&priority=&category=&assignee=&q=&page=`), donc la vue est intacte au retour du détail d'un ticket ; recherche envoyée 300 ms après la dernière frappe. Dans la file, « Prendre en charge » apparaît à la place de « Non assigné » sur un ticket ouvert et libre (`PATCH /status`, RG4 : il est assigné à l'agent).

**Détail de la création (US02)** — `routes/ticketRoutes.js`, `services/ticketService.js`.

| Route           | Corps                                                          | Succès                                                  | Erreurs                                           |
| --------------- | -------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------- |
| `POST /tickets` | `{ title (5–120), description (≤ 5000), category, priority? }` | `201 { ticket }` + en-tête `Location: /api/tickets/:id` | `400 VALIDATION_ERROR` (détail par champ) · `401` |

- **Champs protégés** : seuls `title`, `description`, `category`, `priority` sont lus. `status`, `assignedTo`, `createdBy`, `number`, `priorityRank`, `history` et les dates envoyés par le client sont **ignorés** (protection contre l'assignation de masse) : le ticket est toujours créé `open`, non assigné, au nom de l'utilisateur connecté.
- **Calculé par le serveur** : numéro `HD-XXXX` (compteur atomique, attribué après validation → pas de trou), `priorityRank`, entrée d'historique `created` ; priorité `medium` par défaut.
- **Côté client** : validation immédiate dans le navigateur (retour sans aller-retour réseau) puis validation serveur, qui fait foi ; catégories et priorités présentées avec un exemple / leur impact pour aider le collaborateur à bien qualifier sa demande (problème P3).

**Détail d'un ticket (US05)** — `GET /tickets/:id` → `200 { ticket, people }` · `400` identifiant invalide · `401` · `404` ticket inexistant **ou d'un autre utilisateur** (RG1, via `findTicketForUser`).
`people` est un petit annuaire `{ id: { firstName, lastName, role } }` des personnes citées dans l'historique d'assignation (champs `from` / `to` stockés sous forme d'identifiants) : il permet d'afficher « Nathalie a assigné le ticket à Thomas » sans requête supplémentaire côté client.

**Page de détail (client)** — colonne principale (description, discussion US06, historique en frise) + panneau « Gestion » collant (actions, propriétés, dates de suivi). Les actions proposées reprennent les règles du serveur (`client/src/constants/workflow.js`) pour n'afficher que ce qui est possible ; le serveur reste la référence. En cas de conflit (ticket modifié entre-temps : `INVALID_TRANSITION`, `CONCURRENT_UPDATE`…), un message en langage clair et un bouton « Recharger le ticket » sont proposés.

| Statut     | Support (technicien / admin)          | Demandeur                                         |
| ---------- | ------------------------------------- | ------------------------------------------------- |
| Ouvert     | **Prendre en charge** (RG4)           | —                                                 |
| En cours   | **Marquer résolu**, Mettre en attente | —                                                 |
| En attente | **Reprendre**                         | —                                                 |
| Résolu     | **Fermer le ticket**, Rouvrir         | **Confirmer la résolution**, Le problème persiste |
| Fermé      | —                                     | —                                                 |

« M'assigner » est aussi proposé au support quand le ticket n'est pas fermé (technicien : ticket libre ; admin : ticket assigné à un autre). L'admin assigne aussi le ticket à n'importe quel membre actif du support grâce au sélecteur « Assigné à » du panneau (US11, ci-dessous).

**Détail du cycle de vie (US05)** — routes dans `routes/ticketWorkflowRoutes.js`, règles dans `services/ticketWorkflowService.js`.

```mermaid
stateDiagram-v2
  [*] --> open : création
  open --> in_progress : support (RG4 : auto-assignation)
  in_progress --> waiting_user : support
  waiting_user --> in_progress : support
  in_progress --> resolved : support
  resolved --> closed : support ou auteur
  resolved --> in_progress : support ou auteur (réouverture)
  closed --> [*]
```

| Route                                                              | Règles                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Réponses                                                                                                                                                                                                          |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /tickets/:id/status` `{ status, resolution? }`              | RG11 `resolution` (≥ 10 caractères) requise pour `resolved`, stockée dans `ticket.resolution { note, by, at }` et dans l'entrée d'historique (`note`), effacée du ticket à la réouverture ; RG3 transitions ci-dessus ; RG2 l'auteur ne peut que fermer ou rouvrir un ticket **résolu** ; RG4 passage en cours sans assigné → assigné à l'agent ; RG5 entrée `status_changed` (+ `assigned`) ; dates : `firstResponseAt` (1ʳᵉ prise en charge), `resolvedAt` (effacée à la réouverture), `closedAt` | `200 { ticket }` · `400` statut / id invalide · `403` action réservée au support · `404` ticket inexistant **ou d'un autre utilisateur** · `409 INVALID_TRANSITION` (`details.allowed`) · `409 CONCURRENT_UPDATE` |
| `PATCH /tickets/:id/assign` `{ assignedTo: <id> \| "me" \| null }` | Support uniquement ; RG12 un technicien agit sur un ticket **libre ou le sien** : il le prend, l'attribue à un membre actif du support ou le libère (`null`) — le ticket d'un collègue → `409 ALREADY_ASSIGNED` ; l'admin assigne à tout membre **actif** du support ou désassigne (`null`) ; ticket fermé non réassignable ; idempotent ; entrée `assigned` (`from` / `to`) ; `firstResponseAt` à la 1ʳᵉ assignation                                                                               | `200 { ticket }` · `400 INVALID_ASSIGNEE` · `403` · `404` · `409 ALREADY_ASSIGNED` · `409 TICKET_CLOSED` · `409 CONCURRENT_UPDATE`                                                                                |

**Changement de priorité (US12)** — `PATCH /tickets/:id/priority` `{ priority }`, même fichier de routes et même service que le cycle de vie.

- Le demandeur choisit la priorité à la création (US02) ; ensuite **seul le support** la modifie : `403` pour le demandeur sur son ticket, `404` sur celui d'un autre (RG1).
- `priorityRank` est resynchronisé par le modèle (hook `pre('validate')`) : le ticket change de place dans la file du support (tri par urgence, US04) dès l'enregistrement.
- Entrée d'historique `priority_changed` (`from` / `to` / `by`), affichée dans la frise « Karim a changé la priorité Moyenne → Critique » avec les badges de priorité. Même priorité → aucune écriture.
- Réponses : `200 { ticket }` · `400` valeur invalide · `401` · `403` · `404` · `409 TICKET_CLOSED` · `409 CONCURRENT_UPDATE` (verrou optimiste).
- Côté client : la ligne « Priorité » du panneau Gestion devient un sélecteur pour le support tant que le ticket n'est pas fermé (liseré à la couleur de la priorité).

**Choix de conception**

- **Une seule écriture** : statut, historique, assignation et dates sont modifiés sur le document puis enregistrés par un unique `ticket.save()` — atomique, car tout est dans le même document (intérêt de l'historique imbriqué).
- **Verrou optimiste** (`optimisticConcurrency: true` sur `Ticket`) : si deux agents modifient le même ticket simultanément, le second reçoit `409 CONCURRENT_UPDATE` au lieu d'écraser silencieusement le premier.
- **404 plutôt que 403** pour le ticket d'un autre utilisateur (`services/ticketAccess.js`, réutilisable par toutes les routes `/tickets/:id`) : on ne révèle pas l'existence du ticket.
- **Règles de rôle dans le service**, pas dans un middleware : elles dépendent du ticket (auteur, statut, assigné), pas seulement du rôle.

### Commentaires

| Méthode | Route                   | Accès                | Description                                                 |
| ------- | ----------------------- | -------------------- | ----------------------------------------------------------- |
| GET     | `/tickets/:id/comments` | propriétaire / staff | Notes internes exclues pour `user`                          |
| POST    | `/tickets/:id/comments` | propriétaire / staff | `{ content, isInternal }` (`isInternal` ignoré pour `user`) |

**Détail des commentaires (US06)** — `routes/commentRoutes.js` (monté sur `/tickets/:id/comments`, `mergeParams`), règles dans `services/commentService.js`.

| Route                        | Corps / paramètres                  | Succès                                               | Erreurs                                                                                        |
| ---------------------------- | ----------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /tickets/:id/comments`  | `?page=1&limit=20` (limit ≤ 50)     | `200 { comments, pagination }`                       | `400` id / pagination invalide · `401` · `404` ticket inexistant **ou d'un autre utilisateur** |
| `POST /tickets/:id/comments` | `{ content (≤ 5000), isInternal? }` | `201 { comment }` (auteur peuplé : nom, email, rôle) | `400 VALIDATION_ERROR` · `401` · `404` · `409 TICKET_CLOSED` (RG7)                             |

- **RG6 — notes internes** : le filtre est appliqué dans la requête (`isInternal: false`) pour un `user`, pas après coup ; un `user` qui envoie `isInternal: true` voit le champ ignoré (le commentaire reste public). Une note interne est signalée visuellement dans le fil du support.
- **`isInternal` : booléen JSON strict** (corrigé à l'audit du Sprint 2) : `isBoolean()` acceptait la chaîne `"false"`, que `Boolean("false")` convertissait en `true` → un message voulu public devenait une note interne. La validation exige désormais `typeof isInternal === 'boolean'` (sinon `400`) et le service ne crée une note interne que pour la valeur `true`.
- **RG7 — ticket fermé** : plus aucun commentaire n'est accepté (`409 TICKET_CLOSED`), mais le fil reste lisible.
- **Pagination** : tri `createdAt` décroissant pour que la page 1 contienne les messages les plus récents, puis remise en ordre chronologique avant la réponse ; le client propose « Voir les messages précédents » tant que `page < totalPages`. `total` et `totalPages` portent sur les commentaires **visibles par l'appelant** (une note interne ne compte pas pour un `user`).
- **404 plutôt que 403** pour un ticket d'un autre utilisateur : réutilisation de `findTicketForUser` (RG1), comme pour le détail et le cycle de vie.
- **Côté client** (`components/tickets/CommentThread.jsx`) : le formulaire est remplacé par un message quand le ticket est fermé, et la case « Note interne » n'est proposée qu'au support. Le serveur reste la référence.

### Équipe du support (US11)

| Méthode | Route    | Accès              | Description                                                                                    |
| ------- | -------- | ------------------ | ---------------------------------------------------------------------------------------------- |
| GET     | `/staff` | technicien / admin | Membres **actifs** du support `{ staff: [{ _id, firstName, lastName, role, activeTickets }] }` |

- **Route propre à US11**, distincte de `/users` (US14, gestion des comptes, admin seul) : le sélecteur d'assignation et le filtre de la file n'ont besoin que de l'équipe, pas des comptes. Un collaborateur reçoit `403`.
- `activeTickets` : nombre de tickets à traiter (ouverts, en cours, en attente) assignés au membre, calculé par une agrégation — l'admin voit la charge de chacun avant d'assigner (« Karim Benali (3 en charge) »). Ni email ni mot de passe renvoyés.
- **Assignation par l'admin** : `PATCH /tickets/:id/assign` (US05) — règles inchangées (membre actif du support, ticket non fermé, historisé). Nouveauté US11 : le membre à qui **un autre** assigne le ticket reçoit une notification `ticket_assigned` (« Nathalie vous a assigné HD-0016 « … » ») ; pas de notification quand on se l'assigne soi-même, ni quand l'assigné ne change pas. Elle est affichée par le centre de notifications (US15). Si son enregistrement échoue, l'assignation (déjà enregistrée) reste valide et l'erreur est journalisée.
- **Côté client** : sélecteur « Assigné à » dans le panneau Gestion (admin, ticket non fermé) ; filtre « Équipe support » dans la file (US04).

### Utilisateurs (US14, admin)

| Méthode | Route        | Accès | Description                                                                                                                                                                                                                                                                        |
| ------- | ------------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET     | `/users`     | admin | `?q=` (prénom, nom, email), `role`, `status=active\|inactive`, `page`, `limit` (≤ 50) → `{ users, pagination }`, sans mot de passe                                                                                                                                                 |
| PATCH   | `/users/:id` | admin | `{ role?, isActive?, currentPassword? }` (au moins `role` ou `isActive`, `isActive` booléen strict) → `{ user }` ; RG13 `currentPassword` (celui de l'admin connecté) requis pour nommer un administrateur, sinon `403 PASSWORD_CONFIRMATION_REQUIRED` (`details.currentPassword`) |

Un compte est **désactivé, jamais supprimé** (RG8) : ses tickets et messages gardent leurs références. Garde-fous :

| Cas                                                                                          | Réponse                                                                                                                                                     |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L'admin se retire ses droits ou se désactive                                                 | 409 `SELF_LOCKOUT`                                                                                                                                          |
| Dernier administrateur actif retiré                                                          | 409 `LAST_ADMIN` (défense en profondeur)                                                                                                                    |
| Membre du support qui quitte le support ou est désactivé alors qu'il a des tickets à traiter | 409 `HAS_ACTIVE_TICKETS` + `details.activeTickets` : l'admin les réassigne d'abord (US11), sinon ils resteraient « pris en charge » sans personne pour agir |

Après un changement de rôle ou d'état, les connexions Socket.io du compte sont coupées (`disconnectUser`) : à la reconnexion, le handshake recharge le compte (rooms du nouveau rôle, refus si désactivé). Côté REST, `authenticate` recharge déjà le compte à chaque requête.

### Notifications (US15)

| Méthode | Route                     | Accès        | Description                                                                                                                          |
| ------- | ------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| GET     | `/notifications`          | connecté     | Les miennes, plus récentes d'abord. `?status=unread` ou `all`, `page`, `limit` (≤ 50) → `{ notifications, pagination, unreadCount }` |
| PATCH   | `/notifications/:id/read` | destinataire | Marquer lue → `{ notification, unreadCount }` ; 404 si elle appartient à un autre                                                    |
| PATCH   | `/notifications/read-all` | connecté     | Tout marquer lu → `{ updated, unreadCount: 0 }`                                                                                      |

**Qui est notifié (F10)** — on ne se notifie jamais soi-même :

| Événement métier                | Type                | Destinataires                                    |
| ------------------------------- | ------------------- | ------------------------------------------------ |
| Nouveau ticket                  | `ticket_created`    | tout le support actif                            |
| Assignation par un autre (US11) | `ticket_assigned`   | le membre du support assigné                     |
| Changement de statut            | `status_changed`    | le demandeur, l'assigné et les rattachés (US22)  |
| Incident annoncé (US22)         | `incident_declared` | le demandeur et les personnes rattachées         |
| Message public                  | `new_comment`       | le demandeur et l'assigné                        |
| Note interne                    | `new_comment`       | l'assigné uniquement — jamais le demandeur (RG6) |

Chaque notification est **persistée** (consultable après coup, compteur exact) puis **poussée** en temps réel (`notification:new`, room `user:<id>`). Marquer lue diffuse `notification:read` : le badge se synchronise entre les onglets de l'utilisateur. L'action métier étant déjà enregistrée, un échec de notification est journalisé sans faire échouer la requête.

Côté client : cloche dans la barre supérieure (badge des non lues), panneau avec onglets Toutes / Non lues, « Tout marquer comme lu », pagination ; un clic ouvre le ticket et marque la notification lue ; un toast annonce chaque nouvelle notification, sauf celles du ticket déjà ouvert (mis à jour en direct, US07).

### Incident de masse (US22)

| Méthode | Route                                  | Accès    | Description                                                                                     |
| ------- | -------------------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| GET     | `/incidents/similar?title=&category=`  | connecté | Incidents ouverts similaires pendant la saisie (≤ 5 ; titre, catégorie, signalements — RG9)     |
| POST    | `/tickets/:id/impacted`                | connecté | « Je suis aussi impacté » : rattachement au lieu d'un doublon                                   |
| GET     | `/incidents/active`                    | connecté | Incidents annoncés en cours (bandeau), avec `mine` / `impactedByMe` calculés pour l'utilisateur |
| GET     | `/incidents`                           | support  | Incidents groupés : à traiter et ≥ 3 signalements, ou annoncés — affichés en tête de file       |
| POST    | `/tickets/:id/incident` `{ message? }` | support  | Annoncer un incident en cours : bandeau temps réel chez tous, notification, historique (RG5)    |
| DELETE  | `/tickets/:id/incident`                | support  | Terminer l'annonce sans résoudre le ticket                                                      |

**Modèle** : un incident est un **ticket ordinaire** auquel d'autres se rattachent (`impacted`), et non une collection à part : le support traite une seule fois (statut, assignation, discussion) et les personnes rattachées suivent en lecture seule (RG10 — `findTicketForUser(…, { readOnly: true })` pour le détail, la liste des messages et la room temps réel ; commentaire et transitions restent réservés au demandeur et au support). L'annonce prend fin **automatiquement à la résolution** (ou à la fermeture).

**Suggestions** (`incidentService.findSimilar`, Aggregation Pipeline) : `$match` avec `$text` (index texte français, titre ×3) → score minimal → pertinence ×1,5 si même catégorie → incidents annoncés d'abord → 5 résultats. Les mots qui décrivent une panne sans dire **quoi** est touché (« marche », « plus », « bloqué »…) sont retirés de la recherche : absents des mots vides de MongoDB, ils rapprochaient « Internet ne marche plus » de « Teams : plus de notifications ». Le score minimal (≥ 1) écarte les simples mentions dans une description (score ≈ 0,6, contre ≥ 1,7 pour un mot du titre, mesuré sur la base de démonstration).

**Rattachement atomique** : un seul `findOneAndUpdate` dont le filtre porte toutes les conditions (ticket à traiter, pas son propre ticket, pas déjà rattaché, visible selon RG9) avec `$push` + `$inc impactCount` : deux clics simultanés ne rattachent pas deux fois et le compteur reste exact. En cas de refus, le ticket est relu pour renvoyer l'erreur précise : `404` (invisible), `409 OWN_TICKET`, `409 ALREADY_IMPACTED`, `409 TICKET_NOT_ACTIVE`. Annonce : `409 INCIDENT_ALREADY_DECLARED`, `409 NO_ACTIVE_INCIDENT`.

**Côté client** : suggestions sous le champ Titre (anti-rebond 400 ms, requête annulée si la saisie continue) ; bandeau dans la coque de l'application (tous les rôles), avec « Je suis aussi impacté » ; panneau « Incidents groupés » en tête de la file du support ; carte « Incident de masse » sur le détail (annoncer / terminer) ; pastilles « N » (signalements) et « Rattaché » dans les listes ; indicateur « doublons évités » sur le tableau de bord.

### Statistiques (admin)

| Méthode | Route                              | Description                                                                                       |
| ------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET     | `/stats/overview?period=7\|30\|90` | Tableau de bord complet en une requête (voir §6) ; `period` = 30 par défaut, autre valeur → `400` |

Réservé à l'administrateur (`401` sans token, `403` technicien ou collaborateur). Les routes prévues séparément (`overview`, `by-category`, `technicians`, `timeline`) sont regroupées : la page les affiche ensemble, une seule requête évite quatre allers-retours et quatre parcours de la collection.

Codes : `200` OK · `201` créé · `400` validation · `401` non authentifié · `403` interdit · `404` introuvable · `409` conflit (email existant, transition invalide).

### Gestion des erreurs

Toutes les erreurs passent par un **middleware unique** (`middlewares/errorHandler.js`), placé en dernier dans `app.js`. Le client reçoit **toujours** le même format :

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Données invalides",
    "details": { "title": "Le titre est requis" }
  }
}
```

| Origine                                                                           | HTTP           | `code`                                                                         |
| --------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------ |
| `throw AppError.notFound(...)` / `.forbidden()` / `.conflict()`… (erreurs métier) | selon l'erreur | `NOT_FOUND`, `FORBIDDEN`, `CONFLICT`, ou code dédié (ex. `INVALID_TRANSITION`) |
| Route inexistante (`middlewares/notFound.js`)                                     | 404            | `NOT_FOUND`                                                                    |
| Validation Mongoose (required, enum…)                                             | 400            | `VALIDATION_ERROR` + `details` par champ                                       |
| ObjectId mal formé dans l'URL                                                     | 400            | `INVALID_ID`                                                                   |
| Index unique violé (ex. email déjà utilisé)                                       | 409            | `DUPLICATE`                                                                    |
| Corps JSON illisible / trop volumineux                                            | 400 / 413      | `INVALID_JSON` / `PAYLOAD_TOO_LARGE`                                           |
| Toute autre erreur                                                                | 500            | `INTERNAL_ERROR` (message masqué en production, détail dans les logs)          |

**Choix :** Express 5 transmet automatiquement au gestionnaire d'erreurs les exceptions levées dans les handlers `async` : les contrôleurs n'ont **ni `try/catch` ni wrapper**, ils lèvent une `AppError` et le format de réponse est garanti partout.

## 5. Temps réel — Socket.io

Socket.io partage le serveur HTTP de l'API (même port ; en développement, Vite relaie `/socket.io`). Code : `server/src/socket/` (`index.js` connexion et rooms, `emitters.js` diffusion, `rooms.js` noms des rooms) ; client : `SocketProvider`, hooks `useSocketEvent` / `useTicketRoom`.

**Principe : le socket ne fait que pousser.** Toute écriture passe par l'API REST, qui valide (rôles, RG1 à RG8), enregistre, puis diffuse. Le client n'émet que `ticket:join` / `ticket:leave`. Conséquences : une seule source de vérité, aucune règle métier dupliquée côté socket, et un client qui rate un événement (coupure réseau) retrouve l'état exact en rechargeant — ce que font les pages après une reconnexion.

**Connexion :** `io({ auth: { token } })`. Un middleware `io.use` applique les mêmes règles que `authenticate` : JWT valide, compte existant et actif (RG8), sinon la connexion est refusée (`connect_error`). La connexion est coupée à l'expiration du JWT. Rooms rejointes automatiquement :

- `user:<userId>` — événements personnels (« Mes tickets », notifications)
- `staff` — si rôle `technician` ou `admin`

**Rooms d'un ticket :** `ticket:join` (avec accusé de réception `{ ok }`) recharge le compte puis applique RG1 via `findTicketForUser` : un collaborateur ne peut écouter que ses tickets (`NOT_FOUND` sinon). Le support rejoint en plus `ticket:<id>:staff`, seule room qui reçoit les notes internes (RG6).

| Sens  | Événement           | Payload                                  | Room cible                                                            | Déclencheur                                                         |
| ----- | ------------------- | ---------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| C → S | `ticket:join`       | `ticketId`, ack `{ ok }`                 | —                                                                     | Ouverture du détail (droits vérifiés)                               |
| C → S | `ticket:leave`      | `ticketId`                               | —                                                                     | Sortie du détail                                                    |
| C → S | `ticket:typing`     | `{ ticketId, typing, internal? }`        | —                                                                     | US16 — frappe dans la discussion (au plus 1 envoi / 1,5 s)          |
| S → C | `ticket:created`    | `{ ticket }` (résumé)                    | `staff`                                                               | POST /tickets — toast « Nouveau ticket » (US08)                     |
| S → C | `ticket:changed`    | `{ ticketId }`                           | `staff` + `user:<demandeur>`                                          | création, statut, priorité, assignation                             |
| S → C | `ticket:updated`    | `{ ticket, people }`                     | `ticket:<id>`                                                         | statut, priorité, assignation (US07)                                |
| S → C | `comment:created`   | `{ comment }`                            | `ticket:<id>`, ou `ticket:<id>:staff` si note interne                 | POST comment (US07)                                                 |
| S → C | `notification:new`  | `{ notification }`                       | `user:<id>`                                                           | notification enregistrée (US15)                                     |
| S → C | `notification:read` | `{ notificationId, unreadCount }`        | `user:<id>`                                                           | notification(s) marquée(s) lue(s) — badge synchronisé entre onglets |
| S → C | `incident:detected` | `{ ticket }` (résumé)                    | `staff`                                                               | US22 — un ticket atteint 3 signalements (toast)                     |
| S → C | `incident:declared` | `{ incident }` (sans donnée personnelle) | **tous les connectés**                                                | US22 — incident annoncé : bandeau                                   |
| S → C | `incident:ended`    | `{ ticketId }`                           | **tous les connectés**                                                | US22 — résolution ou fin de l'annonce : bandeau retiré              |
| S → C | `ticket:typing`     | `{ ticketId, user, typing, internal }`   | `ticket:<id>` sauf l'émetteur, ou `ticket:<id>:staff` si note interne | US16 — « Karim écrit… », effacé après 4 s sans signal               |

**« En train d'écrire… » (US16).** Seul signal émis par le client qui soit relayé : rien n'est enregistré. Le serveur le relaie uniquement pour un ticket **rejoint avec droit d'écriture** (pas un rattaché en lecture seule, RG10), à tous les participants **sauf l'émetteur**. Une note interne en cours d'écriture n'est signalée qu'au support (RG6). Au plus un relais par seconde et par ticket. Le client efface l'indicateur après 4 s sans nouveau signal, à la publication du message ou quand l'auteur vide son champ.

`ticket:changed` ne transporte qu'un identifiant : les listes sont paginées, filtrées et triées côté serveur, le client les recharge donc (regroupement sur 400 ms, sans état « chargement »). Le détail, lui, reçoit le ticket complet avec le même format que `GET /api/tickets/:id`.

**Tests :** `npm run test:realtime` (script `server/scripts/realtime-check.mjs`) — 40 contrôles sur une base de démonstration : handshake refusé sans token, rooms et RG1, RG6, chaque événement (dont les notifications) reçu par les bonnes personnes et seulement elles, incident de masse (seuil, annonce à tous, fin à la résolution, rattachés notifiés — US22), coupure de la connexion d’un compte désactivé (US14).

## 6. Exploitation statistique (Aggregation Pipeline)

Choix : **Aggregation Pipeline** plutôt que MapReduce (déprécié depuis MongoDB 5.0, moins performant, s'exécute en JS).

Exemple — délai moyen de résolution par catégorie (en heures) :

```js
Ticket.aggregate([
  { $match: { resolvedAt: { $ne: null } } },
  {
    $project: {
      category: 1,
      hours: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] },
    },
  },
  { $group: { _id: '$category', avgHours: { $avg: '$hours' }, count: { $sum: 1 } } },
  { $sort: { avgHours: -1 } },
]);
```

**Implémentation (US10)** — `server/src/services/statsService.js`, deux agrégations par affichage du tableau de bord :

1. **`Ticket.aggregate`** : un `$match` ne garde que les tickets utiles à la période (`createdAt ≥ from` **ou** `resolvedAt ≥ from` **ou** statut à traiter), puis un **`$facet`** calcule tout en un seul parcours :
   - `totals` : déclarés, résolus, à traiter, non assignés ;
   - `byStatus`, `byCategory`, `byPriority` : répartition des tickets déclarés ;
   - `resolution` et `resolutionByCategory` : délai de résolution, **moyenne et médiane** (`$median`, `method: 'approximate'`, MongoDB 7+) — la médiane résiste aux quelques tickets restés ouverts des semaines ;
   - `firstResponse` : délai de première prise en charge ;
   - `createdPerDay`, `resolvedPerDay` : `$dateToString` avec `timezone: 'Europe/Paris'`.
2. **`User.aggregate`** : membres actifs du support → `$lookup` des tickets à traiter qu'ils ont en charge (servi par `{ assignedTo, status }`) → décompte par statut. Partir des utilisateurs affiche aussi ceux qui n'ont aucun ticket.

**Période** : 7, 30 ou 90 **jours calendaires de Paris** (aujourd'hui compris), et non « maintenant − N × 24 h » : sinon le premier jour de la courbe serait partiel et le total de la courbe différerait de l'indicateur. Les jours sans ticket sont complétés à 0 côté serveur ; au-delà de 31 jours, la courbe passe **à la semaine** (lundi) pour rester lisible.

**Index** : `explain()` sur la base de démonstration (`--history`, ~170 tickets) : le `$or` est servi par **trois `IXSCAN`** (`createdAt`, `resolvedAt`, `status`), aucun `COLLSCAN`. Un index **partiel** sur `resolvedAt` (`$type: 'date'`) n'était pas retenu par le planificateur pour `resolvedAt ≥ from` : index complet.

**Délai cible (US18, RG14)** : l'échéance est **recalculée à chaque enregistrement** du ticket (hook `pre('save')`, `models/sla.js`) à partir de son historique : création + délai de la priorité courante + durée des pauses terminées (statuts « En attente » et « Résolu »). Tous les chemins qui modifient un ticket (workflow, assignation, seed) restent ainsi cohérents sans code en double. Champs stockés et indexés (`{ status, sla.dueAt }`) pour que « en retard » soit une simple requête : `status ∈ {open, in_progress}` et `sla.dueAt < maintenant`. L'état affiché (`slaState` : en retard, à risque, en pause, dans les temps, respecté, dépassé) est un **virtuel** calculé à la lecture, puisqu'il dépend de l'heure. Au démarrage, `backfillSla()` calcule l'échéance des tickets créés avant l'US18. Statistique : facette `sla` (tickets résolus sur la période, `sla.breached`) → taux de respect global et par priorité, plus le nombre de tickets en retard en ce moment.

**Pièces jointes (US17)** : les fichiers sont stockés dans **GridFS** (bucket `attachments`, découpé en morceaux de 255 Ko) : rien à monter dans Docker, sauvegardés avec la base, et le même code fonctionne sur Atlas. Les métadonnées sont imbriquées dans le ticket, comme l'historique (5 au plus, lues avec lui), avec le **même `_id`** que le fichier GridFS. Sécurité :

- le fichier est lu **en mémoire** par `multer` (2 Mo, un seul fichier, aucun autre champ), jamais écrit sur le disque du serveur ;
- son type est déterminé par ses **premiers octets** (PNG, JPEG, GIF, WebP) et non par son nom ou le `Content-Type` envoyé : un texte renommé en `.png` est refusé, et le **SVG est exclu** car il peut contenir du script ;
- le nom est nettoyé (chemin et caractères de contrôle retirés) ;
- l'image est servie avec le type détecté, `X-Content-Type-Options: nosniff` et `Content-Security-Policy: default-src 'none'`, donc jamais exécutée comme une page ;
- mêmes droits que le ticket (RG1). Les rattachés voient les images mais n'en ajoutent pas.

Si l'enregistrement du ticket échoue après l'écriture du fichier, le fichier est supprimé : aucun orphelin. Côté client, `<img>` ne peut pas envoyer le jeton : l'image est chargée en `blob` par l'API, puis affichée via une URL locale libérée au démontage. Une capture d'écran se **colle** directement (Ctrl/⌘ + V) dans le formulaire de création ou sur la page du ticket.

**Satisfaction (US19)** : facette `satisfaction` — notes données sur la période (`satisfaction.at`), groupées par valeur → moyenne, nombre d'avis, part des notes 4 et 5 (`satisfiedRate`) et répartition 1 à 5. La note est imbriquée dans le ticket (`satisfaction { rating, comment?, at }`) : une par ticket, lue avec lui ; l'entrée d'historique `satisfaction_rated` la trace et le technicien assigné reçoit une notification. Affichée dans la carte « Satisfaction des demandeurs ».

**Recherche plein texte (US20)** : le paramètre `q` des listes (`GET /tickets?q=`) cherche, en plus de la référence (`HD-0042`, `42`) et d'un début de mot dans le titre (`impri`), **chaque mot** dans le titre et la description. Pour chaque mot : requête `$text` sur l'index `ticket_text` (racinisation française : « certificats » trouve « certificat ») et motif sans accents (MongoDB racinise avant d'ôter les accents : « comptabilite » ne trouverait pas « comptabilité » sinon). Les identifiants sont intersectés (tous les mots requis), puis combinés au périmètre (RG1) par `$and`. Quand le titre ne contient pas la recherche, la réponse ajoute un `excerpt` (≈ 140 caractères de la description autour du mot) ; la description entière n'est jamais renvoyée dans une liste.

**Tickets évités (US22)** : facette `incidents` du même `$facet` : `$unwind` des rattachements → ceux de la période → total (`avoided`, chaque rattachement remplace un doublon) et nombre d'incidents de masse (≥ 3 signalements). Affiché sous « Tickets déclarés ».

**Temps réel** : la page se recharge (anti-rebond 1,5 s) à chaque `ticket:changed` de la room `staff` — les indicateurs suivent l'activité sans rechargement manuel.

## 7. Montée en charge (réflexion)

| Niveau                  | Mécanisme                                          | Application au HelpDesk                                                                                                                                                                                                                                                                              |
| ----------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disponibilité BDD       | **Replica set** (1 primaire + 2 secondaires)       | Bascule automatique si le primaire tombe ; lectures de stats sur secondaires (`readPreference: secondaryPreferred`) pour ne pas charger le primaire                                                                                                                                                  |
| Volume BDD              | **Sharding**                                       | Pertinent seulement à très grande échelle (multi-entités). Clé candidate pour `tickets` : `{ createdBy: 'hashed' }` (répartition homogène, « mes tickets » ciblé) ; éviter `createdAt` seul (clé monotone → hotspot sur un shard). `comments` : `{ ticket: 1 }` pour co-localiser le fil d'un ticket |
| Serveur Node            | **Clustering** (module `cluster` ou PM2 `-i max`)  | 1 process par cœur CPU. Possible car l'API est **stateless** (JWT)                                                                                                                                                                                                                                   |
| Socket.io multi-process | **@socket.io/redis-adapter** + **sticky sessions** | Sans adapter, un événement émis par le process A n'atteint pas un client connecté au process B. Sticky sessions nécessaires pour le polling HTTP initial                                                                                                                                             |
| Frontal                 | Reverse proxy Nginx / load balancer                | Répartition, TLS, service des fichiers statiques React                                                                                                                                                                                                                                               |

Pour la démo : un seul process + un seul mongod suffisent ; la réflexion sera présentée en soutenance.
