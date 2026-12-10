# Guide utilisateur — Opale

Opale est le service desk de l'entreprise : on y **déclare** un incident informatique, on **suit** son traitement et on **échange** avec le support, au même endroit et en temps réel.

Ce guide est organisé par rôle. Chaque personne voit uniquement ce qui la concerne :

| Rôle               | Qui                    | Ce qu'il fait dans Opale                                                                 |
| ------------------ | ---------------------- | ---------------------------------------------------------------------------------------- |
| **Collaborateur**  | tout salarié           | déclare des incidents, suit **ses** tickets, échange avec le support, note la résolution |
| **Technicien**     | équipe support         | traite la file des tickets, répond, résout, annonce les incidents de masse               |
| **Administrateur** | responsable du support | tout ce que fait le technicien, plus le tableau de bord et la gestion des comptes        |

**Sommaire**

1. [Se connecter](#1-se-connecter)
2. [Collaborateur](#2-collaborateur)
3. [Technicien](#3-technicien)
4. [Administrateur](#4-administrateur)
5. [Pour tout le monde](#5-pour-tout-le-monde)
6. [Questions fréquentes](#6-questions-fréquentes)

---

## 1. Se connecter

![Page de connexion](guide/01-connexion.jpg)

- **Se connecter** : email professionnel et mot de passe.
- **Première visite** : « Créer un compte ». Tout nouveau compte est un compte **collaborateur** ; seul un administrateur peut le faire évoluer. Le mot de passe compte **au moins 8 caractères**.
- **Mot de passe oublié** : cliquez sur « Mot de passe oublié ? » et saisissez votre email. Vous recevez un lien **valable 30 minutes**, utilisable une seule fois. Après le changement, toutes vos autres sessions ouvertes sont déconnectées.

> En environnement de développement, les emails n'arrivent pas dans une vraie boîte : ils s'affichent dans Mailpit, sur http://localhost:8025.

---

## 2. Collaborateur

### 2.1 Déclarer un incident

Menu **Nouveau ticket**, ou bouton **Créer un ticket** en haut à droite.

![Déclarer un incident](guide/02-declarer.jpg)

1. **Titre** : une phrase courte qui résume le problème (« Imprimante du 2e étage en panne »).
2. **Ce problème est peut-être déjà signalé** : pendant que vous tapez le titre, Opale cherche les incidents ouverts qui y ressemblent.
   - Si c'est le même problème, cliquez sur **« Je suis aussi impacté »**. Vous ne créez pas de doublon et vous serez prévenu de la résolution comme le déclarant.
   - Un bandeau orange en haut de page signale un **incident en cours** annoncé par le support : inutile de le déclarer à nouveau.
3. **Catégorie** : Matériel, Logiciel, Réseau, Accès ou Autre.
4. **Description** : que se passe-t-il ? depuis quand ? quel message d'erreur s'affiche ?
5. **Priorité** : choisissez-la selon l'impact sur votre travail. Le support peut l'ajuster.
6. **Captures d'écran** (facultatif) : bouton **Ajouter une capture**, ou **collez** directement une capture avec **Ctrl + V** (⌘ + V sur Mac). Formats acceptés : PNG, JPEG, WebP, GIF ; 2 Mo par image, 5 par ticket.
7. **Envoyer la demande**. Le ticket reçoit une référence du type `HD-0042` et le support le voit immédiatement.

### 2.2 Suivre mes tickets

Menu **Mes tickets**.

![Mes tickets](guide/03-mes-tickets.jpg)

- Les **onglets** filtrent par statut, avec le nombre de tickets pour chacun.
- La **recherche** accepte une référence (`HD-0042`, ou simplement `42`) ou des mots-clés. Elle cherche dans le titre **et** la description, sans tenir compte des accents ni des majuscules.
- La liste se met à jour **toute seule** quand le support agit sur un de vos tickets.
- Les tickets auxquels vous vous êtes rattaché portent la mention **Rattaché**.

Les statuts d'un ticket :

| Statut         | Signification                                                     |
| -------------- | ----------------------------------------------------------------- |
| **Ouvert**     | déclaré, pas encore pris en charge                                |
| **En cours**   | un technicien s'en occupe                                         |
| **En attente** | le support attend **votre réponse** (une précision, un test…)     |
| **Résolu**     | le support pense avoir réglé le problème : à vous de le confirmer |
| **Fermé**      | terminé ; la discussion est close                                 |

### 2.3 Échanger avec le support

Cliquez sur un ticket pour l'ouvrir.

![Détail d'un ticket](guide/04-suivre-ticket.jpg)

- **Discussion** : écrivez dans « Votre message » puis **Envoyer**. Les messages du support apparaissent **sans recharger la page**, et vous voyez « Karim écrit… » quand un technicien est en train de répondre.
- **Pièces jointes** : ajoutez une capture à tout moment (bouton ou Ctrl + V), tant que le ticket n'est pas fermé. Cliquez sur une miniature pour l'agrandir.
- **Gestion** (à droite) : statut, priorité, technicien assigné et dates clés.
- **Historique** : chaque étape du ticket, avec son auteur et sa date.

### 2.4 Confirmer la résolution et donner son avis

Quand le support marque votre ticket **Résolu**, vous êtes notifié. La carte **Résolution** explique ce qui a été fait.

![Confirmer la résolution](guide/05-confirmer-resolution.jpg)

- **Confirmer la résolution** : le problème est réglé, le ticket est **fermé**.
- **Le problème persiste** : le ticket repasse **En cours** et revient au support.

Après la confirmation, Opale vous demande votre avis :

![Note de satisfaction](guide/06-satisfaction.jpg)

Choisissez de **1 à 5 étoiles**, ajoutez un commentaire si vous le souhaitez, puis **Envoyer ma note**. La note n'est donnée **qu'une fois**. Elle est transmise au technicien et alimente le tableau de bord du support.

---

## 3. Technicien

Le menu **Support** apparaît pour les techniciens et les administrateurs.

### 3.1 La file du support

![File du support](guide/07-file-support.jpg)

- La file est triée **par urgence** (priorité décroissante), puis **par ancienneté**.
- **Raccourcis** au-dessus de la liste :
  - **Non assignés** : tickets à traiter que personne n'a pris ;
  - **Mes tickets** : tickets à traiter qui vous sont assignés ;
  - **En retard** : tickets dont le **délai cible** est dépassé. Le compteur passe en rouge dès qu'il y en a un.
- **Délai cible** selon la priorité : Critique **4 h**, Haute **8 h**, Moyenne **24 h**, Basse **72 h**. Le délai est **suspendu** tant que le ticket est « En attente » du demandeur. Sous la priorité, un badge rouge « En retard de 2 h » ou orange « 1 h restante » signale les tickets à surveiller.
- **Filtres** par catégorie, priorité et assigné, plus la recherche par référence ou mots-clés. Quand le mot n'est que dans la description, un extrait s'affiche sous le titre.
- **Enregistrer le filtre** : la combinaison de filtres actuelle devient un favori dans la barre latérale, sous « File du support ».
- **Incidents groupés** (panneau en haut de la file) : les problèmes signalés par **3 personnes ou plus**. Traitez le ticket principal une seule fois : toutes les personnes rattachées seront notifiées.
- **Prendre en charge** (dans la colonne « Assigné à ») : le ticket passe **En cours** et vous est assigné.

### 3.2 Traiter un ticket

![Traiter un ticket](guide/08-traiter-ticket.jpg)

- **Statut** : les boutons de la carte **Gestion** proposent uniquement les étapes possibles. Le cycle est : Ouvert → En cours → En attente ou Résolu → Fermé.
- **Marquer résolu** demande une **note de résolution** (au moins 10 caractères) : elle explique au demandeur ce qui a été fait.
- **Mettre en attente** : vous attendez une réponse du demandeur. Le délai cible est alors suspendu.
- **Priorité** : modifiable à tout moment ; le délai cible est recalculé.
- **Assigné à** : un technicien peut prendre un ticket libre, ou réassigner un ticket qui lui est assigné. Un ticket déjà pris par un collègue ne peut pas lui être retiré : il faut voir avec lui ou avec l'administrateur.
- **Délai cible** : affiché dans la carte Gestion, avec l'échéance.
- **Note interne** : cochez la case sous le message. La note n'est **jamais** visible par le demandeur ; elle sert aux échanges entre membres du support.
- **Annoncer un incident en cours** (carte « Incident de masse ») : tous les utilisateurs voient un bandeau et évitent de déclarer un doublon. L'annonce prend fin automatiquement à la résolution.

---

## 4. Administrateur

L'administrateur a tous les droits du technicien, plus le menu **Pilotage**.

### 4.1 Tableau de bord

![Tableau de bord](guide/09-tableau-de-bord.jpg)

Choisissez la période (**7, 30 ou 90 jours**). Le tableau de bord se met à jour **en direct**.

- **Indicateurs** : tickets déclarés (et doublons évités grâce aux rattachements), tickets résolus, tickets à traiter, délai de résolution (médiane et moyenne).
- **Courbe** des tickets déclarés et résolus par jour. Le bouton « Voir les données » affiche les mêmes chiffres sous forme de tableau.
- **Répartitions** par catégorie, par priorité et par statut ; délai de prise en charge.
- **Charge actuelle du support** : tickets ouverts, en cours et en attente pour chaque technicien.
- **Respect des délais cibles** : part des tickets résolus dans le délai de leur priorité, détail par priorité, et nombre de tickets en retard en ce moment.
- **Satisfaction des demandeurs** : note moyenne sur 5, nombre d'avis, part de satisfaits (4 ou 5 étoiles) et répartition des notes.

### 4.2 Gérer les comptes

Menu **Utilisateurs**.

![Gestion des utilisateurs](guide/10-utilisateurs.jpg)

- **Rechercher** par nom ou email ; **filtrer** par rôle et par état.
- **Rôle** : Collaborateur, Technicien ou Administrateur. Pour nommer un **administrateur**, Opale vous demande **votre mot de passe** : une session laissée ouverte ne suffit pas à donner tous les droits.
- **Désactiver** un compte : la personne ne peut plus se connecter. Un compte n'est **jamais supprimé** : ses tickets et ses messages restent consultables. Vous pouvez le réactiver à tout moment.
- Garde-fous : vous ne pouvez ni vous désactiver vous-même ni retirer vos propres droits d'administrateur.

---

## 5. Pour tout le monde

### Recherche rapide (Ctrl + K)

![Palette de commandes](guide/11-palette.jpg)

Appuyez sur **Ctrl + K** (ou **Ctrl + J** ; ⌘ sur Mac), ou cliquez sur la barre « Rechercher un ticket, une page… ». Tapez quelques lettres, choisissez avec les flèches **↑ ↓**, ouvrez avec **Entrée**, fermez avec **Échap**. La palette trouve les pages de l'application, vos filtres enregistrés et les tickets (par titre ou référence).

### Notifications

La **cloche** en haut à droite affiche le nombre de notifications non lues. Vous êtes prévenu quand :

- un ticket vous est assigné ;
- le statut d'un de vos tickets change ;
- un nouveau message arrive ;
- un incident qui vous concerne est annoncé ;
- (techniciens) un demandeur note votre résolution.

Une notification importante s'affiche aussi brièvement en bas de l'écran. Cliquez dessus pour ouvrir le ticket.

### Temps réel

Pas besoin de recharger la page : les listes, le détail d'un ticket, la discussion, les notifications et le tableau de bord se mettent à jour d'eux-mêmes dès qu'une autre personne agit.

---

## 6. Questions fréquentes

**Je ne vois pas le ticket d'un collègue.** C'est normal : un collaborateur ne voit que **ses** tickets et ceux auxquels il s'est rattaché. Seul le support voit tous les tickets.

**Je me suis rattaché à un incident : puis-je écrire dans sa discussion ?** Non. Vous suivez l'incident (détail, messages publics, notifications) en lecture seule. Si votre situation est différente, déclarez votre propre ticket.

**Ma capture est refusée.** Seules les images PNG, JPEG, WebP et GIF de 2 Mo maximum sont acceptées, 5 par ticket au plus. Un fichier simplement renommé en `.png` est refusé : Opale vérifie le contenu réel du fichier.

**Je n'arrive pas à fermer mon ticket.** On ne peut fermer un ticket qu'après sa **résolution** par le support, avec « Confirmer la résolution ».

**Puis-je changer ma note de satisfaction ?** Non. La note est donnée une seule fois, après la fermeture du ticket.

**Le ticket que je voulais prendre est déjà assigné à un collègue.** Un technicien ne peut pas retirer un ticket à un collègue. Voyez avec lui, ou demandez à un administrateur de le réassigner.

**Je ne reçois pas l'email de réinitialisation.** Vérifiez l'adresse saisie et vos indésirables. Le lien expire au bout de 30 minutes : refaites une demande si besoin. Par sécurité, Opale affiche le même message que l'adresse existe ou non.

---

_Comptes de démonstration (base de démonstration uniquement), mot de passe `Demo1234` : `sophie@helpdesk.test` (collaboratrice), `karim@helpdesk.test` (technicien), `nathalie@helpdesk.test` (administratrice)._
