# Opale — Service desk IT (MERN)

<img src="docs/identite/opale-symbole.svg" width="64" alt="Logo Opale" />

_Le support IT, tout en clarté._

[![CI](https://github.com/valentin1538/HelpDesk/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/valentin1538/HelpDesk/actions/workflows/ci.yml)

Application web de ticketing : déclaration et suivi d'incidents, échanges utilisateur ↔ support en temps réel, tableau de bord statistique.

**Stack :** MongoDB · Mongoose · Express · React (Vite) · Node.js · Socket.io · Docker

## Documentation

- [Dossier de cadrage](docs/01-dossier-cadrage.md) — besoin, parties prenantes, fonctionnalités, backlog
- [Dossier technique](docs/02-dossier-technique.md) — architecture, modèle de données, API, temps réel, montée en charge
- [Planning des sprints](docs/03-planning-sprints.md)
- [Rapport d'utilisation de l'IA](docs/04-rapport-ia.md)
- [Charte graphique](docs/05-charte-graphique.md) — identité Opale, design system (guide vivant : `/styleguide`)
- [**Guide utilisateur**](docs/06-guide-utilisateur.md) — prise en main par rôle (collaborateur, technicien, administrateur), illustrée
- [Captures d'écran](docs/captures/README.md) — tous les écrans de l'application, par rôle, thème sombre et mobile

## Installation (Docker — méthode de référence)

Docker garantit le même environnement pour toute l'équipe : même version de Node (20), mêmes dépendances (`package-lock.json`), même MongoDB (8).

**Prérequis :** [Docker Desktop](https://www.docker.com/products/docker-desktop/) démarré (« Engine running »), Git.

```bash
git clone -b develop https://github.com/valentin1538/HelpDesk.git
cd HelpDesk
cp server/.env.example server/.env    # PowerShell : Copy-Item server/.env.example server/.env
```

Renseigner `JWT_SECRET` dans `server/.env` (n'importe quelle longue chaîne), puis :

```bash
docker compose up --build             # ou : npm run docker:up
```

Dans un second terminal, remplir la base avec les données de démo (voir [Comptes de démo](#comptes-de-démo)) :

```bash
docker compose exec server npm run seed
```

| Service   | URL                                           | Rôle                                                                                   |
| --------- | --------------------------------------------- | -------------------------------------------------------------------------------------- |
| `client`  | http://localhost:5173                         | React (Vite), proxy `/api` et `/socket.io` vers l'API                                  |
| `server`  | http://localhost:5000/api/health              | API Express + Socket.io                                                                |
| `mongo`   | `mongodb://localhost:27017` (MongoDB Compass) | Base MongoDB 8                                                                         |
| `mailpit` | http://localhost:8025                         | Boîte de réception de test : mails « mot de passe oublié » (rien ne part sur Internet) |

> Après un `git pull` qui modifie `package-lock.json` (nouvelle dépendance), relancer avec **`docker compose up --build -V`** : `-V` recrée les volumes `node_modules` des conteneurs, sinon l'API plante au démarrage (`ERR_MODULE_NOT_FOUND`). Les données MongoDB ne sont pas touchées.

Le code est **monté dans les conteneurs** : toute modification sur l'hôte redémarre l'API (nodemon) ou met à jour la page (Vite) automatiquement.

### Commandes utiles

| Commande                        | Effet                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------ |
| `docker compose up --build`     | Construit l'image si besoin et démarre tout (logs dans le terminal, `Ctrl+C` pour arrêter) |
| `docker compose up -d`          | Démarre en arrière-plan                                                                    |
| `docker compose logs -f server` | Suit les logs de l'API                                                                     |
| `docker compose down`           | Arrête et supprime les conteneurs (les données Mongo sont conservées)                      |
| `docker compose down -v`        | Idem + **efface la base locale**                                                           |
| `docker compose exec server sh` | Ouvre un terminal dans le conteneur de l'API                                               |

**Après un `git pull` qui modifie un `package.json` / `package-lock.json`** : relancer avec `docker compose up --build` pour réinstaller les dépendances dans l'image.

**Ajouter une dépendance** : `npm install <paquet> -w server` (ou `-w client`) sur l'hôte, commiter `package.json` + `package-lock.json`, puis `docker compose up --build`.

### Base de données

`MONGO_URI` dans `server/.env` choisit la base :

| Valeur                                    | Usage                                                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `mongodb://mongo:27017/helpdesk` (défaut) | Conteneur MongoDB local, données propres à chaque poste (remplies par le seed)                                                  |
| `mongodb+srv://…/helpdesk?…`              | Cluster **MongoDB Atlas** partagé par l'équipe (accès + mot de passe à demander en privé, IP à autoriser dans _Network Access_) |

**Dépannage Atlas — `querySrv ECONNREFUSED`** : ajouter `DNS_SERVERS=1.1.1.1,8.8.8.8` dans `server/.env`.

### Dépannage Docker Desktop (Windows)

- **Port déjà utilisé (5000 / 5173)** : un `npm run dev` lancé hors Docker tourne encore → l'arrêter.
- **Docker Desktop ne démarre pas** (`remove …\engine.sock` / `dockerInference` : _Le système ne peut pas accéder au fichier_) : quitter Docker Desktop, exécuter `wsl --shutdown`, renommer les dossiers `%LOCALAPPDATA%\Docker\run` et `%LOCALAPPDATA%\docker-secrets-engine`, relancer Docker Desktop. Désactiver _Settings → AI → Docker Model Runner_.

## Installation sans Docker (alternative)

Prérequis : Node.js ≥ 20. Dans `server/.env`, utiliser une base joignable depuis l'hôte (Atlas, ou `mongodb://localhost:27017/helpdesk` avec `docker compose up mongo`).

```bash
npm install
npm run dev          # API (5000) + client (5173)
```

## Comptes de démo

Créés par le seed (`server/seed/`), mot de passe commun : **`Demo1234`**.

| Email                    | Rôle       | Persona                                                    |
| ------------------------ | ---------- | ---------------------------------------------------------- |
| `nathalie@helpdesk.test` | admin      | Nathalie Roux — responsable support / DSI                  |
| `karim@helpdesk.test`    | technician | Karim Benali — technicien                                  |
| `thomas@helpdesk.test`   | technician | Thomas Leroy — technicien                                  |
| `sophie@helpdesk.test`   | user       | Sophie Martin — Comptabilité                               |
| `pierre@helpdesk.test`   | user       | Pierre Durand — Commercial                                 |
| `julie@helpdesk.test`    | user       | Julie Bernard — Ressources humaines                        |
| `marc@helpdesk.test`     | technician | Marc Petit — **compte désactivé** (connexion refusée, RG8) |

Le seed crée aussi **19 tickets** répartis sur les 30 derniers jours (3 ouverts, 5 en cours, 2 en attente, 3 résolus, 6 fermés), avec un historique qui rejoue les vraies règles (transitions RG3, prise en charge automatique RG4), des dates de prise en charge / résolution réalistes, **22 commentaires** (dont 4 notes internes), des **notes de satisfaction** sur les tickets fermés par leur demandeur (US19) et **34 notifications**. Un **incident de masse** est en cours (US22) : la coupure Internet de la comptabilité, signalée par Sophie, à laquelle Julie et Pierre se sont rattachés, annoncée par Karim — le bandeau s'affiche chez tous.

| Commande                                                       | Effet                                                                                                                                 |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `docker compose exec server npm run seed`                      | Remplit une base **vide** (refuse si des utilisateurs existent)                                                                       |
| `docker compose exec server npm run seed -- --reset`           | **Efface** utilisateurs, tickets, commentaires, notifications et compteurs, puis recrée les données de démo                           |
| `docker compose exec server npm run seed -- --reset --history` | Idem, plus **150 tickets d'archive** sur 90 jours (générés de façon déterministe) pour un tableau de bord statistique réaliste (US10) |

Le seed refuse de s'exécuter en production (`NODE_ENV=production`) et affiche la base ciblée avant toute écriture. Attention : avec un `MONGO_URI` Atlas partagé, `--reset` efface les données de toute l'équipe.
