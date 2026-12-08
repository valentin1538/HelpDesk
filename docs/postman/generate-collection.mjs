// Génère la collection Postman v2.1 et l'environnement local.
// Usage (racine du projet) : node docs/postman/generate-collection.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = import.meta.dirname;

const json = (obj) => ({
  mode: 'raw',
  raw: JSON.stringify(obj, null, 2),
  options: { raw: { language: 'json' } },
});
const url = (path) => ({
  raw: `{{baseUrl}}${path}`,
  host: ['{{baseUrl}}'],
  path: path.split('/').filter(Boolean),
});
const script = (lines) => ({ type: 'text/javascript', exec: lines.split('\n') });
const bearer = (tokenVar) => ({
  type: 'bearer',
  bearer: [{ key: 'token', value: `{{${tokenVar}}}`, type: 'string' }],
});

function req(name, { method = 'GET', path, body, auth, tests, pre, description }) {
  const item = {
    name,
    request: {
      method,
      header: body ? [{ key: 'Content-Type', value: 'application/json' }] : [],
      url: url(path),
      auth: auth ? bearer(auth) : { type: 'noauth' },
      ...(body && { body: json(body) }),
      ...(description && { description }),
    },
    event: [],
  };
  if (pre) item.event.push({ listen: 'prerequest', script: script(pre) });
  if (tests) item.event.push({ listen: 'test', script: script(tests) });
  return item;
}

const expectError = (status, code) => `pm.test('${status} ${code}', () => {
  pm.response.to.have.status(${status});
  pm.expect(pm.response.json().error.code).to.eql('${code}');
});`;

const saveLogin = (tokenVar, idVar) => `pm.test('200 + token', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().token).to.be.a('string');
});
pm.collectionVariables.set('${tokenVar}', pm.response.json().token);
pm.collectionVariables.set('${idVar}', pm.response.json().user._id);`;

const collection = {
  info: {
    name: 'HelpDesk IT — API',
    description:
      "Collection de tests de l'API HelpDesk (TECH-14).\n\n" +
      '**Prérequis** : stack démarrée (`docker compose up`), environnement « HelpDesk — local » sélectionné, ' +
      'comptes de démo technicien et admin présents (seed TECH-13).\n\n' +
      'Lancer le dossier entier avec le **Runner** (ou Newman) : chaque requête enregistre les tokens et identifiants ' +
      'utiles aux suivantes. Toutes les erreurs suivent le format `{ error: { code, message, details? } }`.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'userEmail', value: '' },
    { key: 'userToken', value: '' },
    { key: 'userId', value: '' },
    { key: 'techToken', value: '' },
    { key: 'techId', value: '' },
    { key: 'adminToken', value: '' },
    { key: 'adminId', value: '' },
    { key: 'ticketId', value: '' },
    { key: 'commentTicketId', value: '' },
    { key: 'commentId', value: '' },
    { key: 'internalCommentId', value: '' },
    { key: 'ticketReference', value: '' },
    { key: 'incidentTicketId', value: '' },
    { key: 'colleagueEmail', value: '' },
    { key: 'colleagueToken', value: '' },
  ],
  event: [
    {
      listen: 'test',
      script: script(`pm.test('Réponse JSON', () => pm.response.to.be.json);
if (pm.response.code >= 400) {
  pm.test("Format d'erreur { error: { code, message } }", () => {
    const { error } = pm.response.json();
    pm.expect(error.code).to.be.a('string');
    pm.expect(error.message).to.be.a('string');
  });
}`),
    },
  ],
  item: [
    {
      name: '00 — Santé',
      item: [
        req('API et base disponibles', {
          path: '/health',
          tests: `pm.test('200, api et db ok', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json()).to.include({ api: 'ok', db: 'ok' });
});`,
        }),
        req('Route inconnue → 404', {
          path: '/route-inexistante',
          tests: expectError(404, 'NOT_FOUND'),
        }),
      ],
    },
    {
      name: '01 — Authentification (US01)',
      item: [
        req('Inscription', {
          method: 'POST',
          path: '/auth/register',
          pre: "// Email unique à chaque exécution : la collection peut être relancée\npm.collectionVariables.set('userEmail', `sophie.${Date.now()}@helpdesk.test`);",
          body: {
            firstName: 'Sophie',
            lastName: 'Martin',
            email: '{{userEmail}}',
            password: 'Secret123',
            department: 'Comptabilité',
            role: 'admin',
          },
          description:
            'Le champ `role: admin` est volontairement envoyé : il doit être ignoré (rôle toujours `user`).',
          tests: `const body = pm.response.json();
pm.test('201 + token + user', () => {
  pm.response.to.have.status(201);
  pm.expect(body.token).to.be.a('string');
});
pm.test('Rôle forcé à user (role: admin ignoré)', () => pm.expect(body.user.role).to.eql('user'));
pm.test('Mot de passe jamais renvoyé', () => pm.expect(body.user).to.not.have.property('password'));
pm.collectionVariables.set('userToken', body.token);
pm.collectionVariables.set('userId', body.user._id);`,
        }),
        req('Inscription — email déjà utilisé → 409', {
          method: 'POST',
          path: '/auth/register',
          body: {
            firstName: 'Sophie',
            lastName: 'Martin',
            email: '{{userEmail}}',
            password: 'Secret123',
          },
          tests: expectError(409, 'DUPLICATE'),
        }),
        req('Inscription — données invalides → 400', {
          method: 'POST',
          path: '/auth/register',
          body: { firstName: '', email: 'pas-un-email', password: 'court' },
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail par champ', () => {
  pm.expect(pm.response.json().error.details).to.have.all.keys('firstName', 'lastName', 'email', 'password');
});`,
        }),
        req('Connexion utilisateur', {
          method: 'POST',
          path: '/auth/login',
          body: { email: '{{userEmail}}', password: 'Secret123' },
          tests: saveLogin('userToken', 'userId'),
        }),
        req('Connexion — mauvais mot de passe → 401', {
          method: 'POST',
          path: '/auth/login',
          body: { email: '{{userEmail}}', password: 'Mauvais123' },
          tests: expectError(401, 'INVALID_CREDENTIALS'),
        }),
        req('Connexion — email inconnu → même 401', {
          method: 'POST',
          path: '/auth/login',
          body: { email: 'inconnu@helpdesk.test', password: 'Secret123' },
          description:
            "Même code et même message qu'un mauvais mot de passe : on ne révèle pas quels emails existent.",
          tests: expectError(401, 'INVALID_CREDENTIALS'),
        }),
        req('Profil connecté (me)', {
          path: '/auth/me',
          auth: 'userToken',
          tests: `pm.test('200 + utilisateur courant', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().user.email).to.eql(pm.collectionVariables.get('userEmail'));
});`,
        }),
        req('Profil sans token → 401', {
          path: '/auth/me',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Profil avec token falsifié → 401', {
          path: '/auth/me',
          pre: "pm.collectionVariables.set('fakeToken', pm.collectionVariables.get('userToken').slice(0, -3) + 'abc');",
          auth: 'fakeToken',
          tests: expectError(401, 'INVALID_TOKEN'),
        }),
        req('Connexion technicien (compte de démo)', {
          method: 'POST',
          path: '/auth/login',
          body: { email: '{{techEmail}}', password: '{{demoPassword}}' },
          description: 'Compte créé par le seed (TECH-13). Identifiants dans l’environnement.',
          tests: `${saveLogin('techToken', 'techId')}
pm.test('Rôle technician', () => pm.expect(pm.response.json().user.role).to.eql('technician'));`,
        }),
        req('Connexion admin (compte de démo)', {
          method: 'POST',
          path: '/auth/login',
          body: { email: '{{adminEmail}}', password: '{{demoPassword}}' },
          tests: `${saveLogin('adminToken', 'adminId')}
pm.test('Rôle admin', () => pm.expect(pm.response.json().user.role).to.eql('admin'));`,
        }),
      ],
    },
    {
      name: '02 — Déclarer un incident (US02)',
      description:
        'Exécuter après le dossier 01 (utilise userToken). Enregistre ticketId pour le dossier 03.',
      item: [
        req('Créer un ticket — sans token → 401', {
          method: 'POST',
          path: '/tickets',
          body: { title: 'Imprimante 2e étage HS', description: 'HS', category: 'hardware' },
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Créer un ticket — données invalides → 400', {
          method: 'POST',
          path: '/tickets',
          auth: 'userToken',
          body: { title: 'abc', description: '   ', category: 'cafe', priority: 'urgent' },
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail par champ', () => {
  pm.expect(pm.response.json().error.details).to.have.all.keys('title', 'description', 'category', 'priority');
});`,
        }),
        req('Créer un ticket — champs protégés ignorés', {
          method: 'POST',
          path: '/tickets',
          auth: 'userToken',
          body: {
            title: 'Teams : notifications absentes',
            description: 'Plus aucune notification sur mon poste.',
            category: 'software',
            status: 'closed',
            assignedTo: '{{techId}}',
            number: 999,
            priorityRank: 4,
          },
          description:
            'status, assignedTo, number et priorityRank sont envoyés exprès : le serveur doit les ignorer (protection contre l’assignation de masse).',
          tests: `const { ticket } = pm.response.json();
pm.test('201', () => pm.response.to.have.status(201));
pm.test('Statut forcé à open, non assigné', () => {
  pm.expect(ticket.status).to.eql('open');
  pm.expect(ticket.assignedTo).to.eql(null);
});
pm.test('Numéro et rang calculés par le serveur', () => {
  pm.expect(ticket.number).to.not.eql(999);
  pm.expect(ticket.priority).to.eql('medium');
  pm.expect(ticket.priorityRank).to.eql(2);
});`,
        }),
        req('Créer un ticket', {
          method: 'POST',
          path: '/tickets',
          auth: 'userToken',
          body: {
            title: 'Imprimante 2e étage HS',
            description: 'Bourrage papier permanent',
            category: 'hardware',
            priority: 'high',
          },
          tests: `const { ticket } = pm.response.json();
pm.test('201 + en-tête Location', () => {
  pm.response.to.have.status(201);
  pm.expect(pm.response.headers.get('Location')).to.eql('/api/tickets/' + ticket._id);
});
pm.test('Référence HD-XXXX', () => pm.expect(ticket.reference).to.match(/^HD-\\d{4,}$/));
pm.test('priorityRank = 3 (haute)', () => pm.expect(ticket.priorityRank).to.eql(3));
pm.test('Historique « created » par le demandeur', () => {
  pm.expect(ticket.history).to.have.lengthOf(1);
  pm.expect(ticket.history[0].action).to.eql('created');
  pm.expect(ticket.history[0].by._id).to.eql(pm.collectionVariables.get('userId'));
});
pm.collectionVariables.set('ticketId', ticket._id);`,
        }),
      ],
    },
    {
      name: '03 — Cycle de vie du ticket (US05)',
      description: 'Utilise le ticket créé par le dossier 02.',
      item: [
        req('Détail du ticket — sans token → 401', {
          path: '/tickets/{{ticketId}}',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Détail du ticket — identifiant invalide → 400', {
          path: '/tickets/abc',
          auth: 'userToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Détail du ticket (demandeur)', {
          path: '/tickets/{{ticketId}}',
          auth: 'userToken',
          tests: `const { ticket, people } = pm.response.json();
pm.test('200 + ticket + people', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket._id).to.eql(pm.collectionVariables.get('ticketId'));
  pm.expect(people).to.be.an('object');
});
pm.test('Demandeur renvoyé sans mot de passe', () => pm.expect(ticket.createdBy).to.not.have.property('password'));`,
        }),
        req('Détail du ticket (technicien)', {
          path: '/tickets/{{ticketId}}',
          auth: 'techToken',
          tests: `pm.test('Le support voit tous les tickets (RG1) → 200', () => pm.response.to.have.status(200));`,
        }),
        req("L'auteur ne peut pas passer son ticket en cours → 403 (RG2)", {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/status',
          auth: 'userToken',
          body: { status: 'in_progress' },
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Transition interdite open → resolved → 409 (RG3)', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/status',
          auth: 'techToken',
          body: { status: 'resolved' },
          tests: `${expectError(409, 'INVALID_TRANSITION')}
pm.test('Transitions autorisées indiquées', () => pm.expect(pm.response.json().error.details.allowed).to.eql(['in_progress']));`,
        }),
        req('Admin → assigner à un simple utilisateur → 400', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: '{{userId}}' },
          tests: expectError(400, 'INVALID_ASSIGNEE'),
        }),
        req('Technicien → passer en cours (auto-assignation RG4)', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/status',
          auth: 'techToken',
          body: { status: 'in_progress' },
          tests: `const { ticket } = pm.response.json();
pm.test('200, statut in_progress', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.status).to.eql('in_progress');
});
pm.test('Assigné au technicien qui agit (RG4)', () => pm.expect(ticket.assignedTo._id).to.eql(pm.collectionVariables.get('techId')));
pm.test('Historisé (RG5)', () => pm.expect(ticket.history.map((h) => h.action)).to.include.members(['status_changed', 'assigned']));
pm.test('firstResponseAt renseigné', () => pm.expect(ticket.firstResponseAt).to.be.a('string'));`,
        }),
        req('Technicien → résoudre', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/status',
          auth: 'techToken',
          body: { status: 'resolved' },
          tests: `pm.test('200, resolvedAt renseigné', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().ticket.resolvedAt).to.be.a('string');
});`,
        }),
        req("L'auteur ferme son ticket résolu", {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/status',
          auth: 'userToken',
          body: { status: 'closed' },
          tests: `pm.test('200, statut closed', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().ticket.status).to.eql('closed');
  pm.expect(pm.response.json().ticket.closedAt).to.be.a('string');
});`,
        }),
        req('Ticket fermé → réassignation refusée → 409', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: '{{techId}}' },
          tests: expectError(409, 'TICKET_CLOSED'),
        }),
      ],
    },
    {
      name: '04 — Commentaires (US06)',
      description:
        'Crée son propre ticket pour le fil (celui de la US05 est fermé) : envoi, note interne masquée au demandeur (RG6) et refus sur ticket fermé (RG7).',
      item: [
        req('Créer un ticket pour la discussion', {
          method: 'POST',
          path: '/tickets',
          auth: 'userToken',
          body: {
            title: 'Bac papier coincé',
            description: 'Le papier est bloqué dans le bac 2.',
            category: 'hardware',
          },
          tests: `pm.test('201', () => pm.response.to.have.status(201));
pm.collectionVariables.set('commentTicketId', pm.response.json().ticket._id);`,
        }),
        req('Commentaires — sans token → 401', {
          path: '/tickets/{{commentTicketId}}/comments',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Message vide → 400', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'userToken',
          body: { content: '   ' },
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail par champ', () => pm.expect(pm.response.json().error.details).to.have.property('content'));`,
        }),
        req('Ticket inexistant → 404', {
          path: '/tickets/000000000000000000000000/comments',
          auth: 'userToken',
          tests: expectError(404, 'NOT_FOUND'),
        }),
        req('Demandeur — commenter', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'userToken',
          body: { content: 'Le papier est coincé dans le bac 2, impossible de l’extraire.' },
          tests: `const { comment } = pm.response.json();
pm.test('201 + auteur + contenu', () => {
  pm.response.to.have.status(201);
  pm.expect(comment.author._id).to.eql(pm.collectionVariables.get('userId'));
  pm.expect(comment.content).to.include('bac 2');
  pm.expect(comment.isInternal).to.eql(false);
});
pm.test('Auteur renvoyé sans mot de passe', () => pm.expect(comment.author).to.not.have.property('password'));
pm.collectionVariables.set('commentId', comment._id);`,
        }),
        req('Technicien — note interne', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'techToken',
          body: { content: 'Intervention maintenance planifiée demain matin.', isInternal: true },
          tests: `const { comment } = pm.response.json();
pm.test('201, isInternal = true', () => {
  pm.response.to.have.status(201);
  pm.expect(comment.isInternal).to.eql(true);
});
pm.collectionVariables.set('internalCommentId', comment._id);`,
        }),
        req('Demandeur — la note interne est masquée (RG6)', {
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'userToken',
          tests: `const { comments, pagination } = pm.response.json();
pm.test('200 + fil chronologique', () => {
  pm.response.to.have.status(200);
  const dates = comments.map((c) => new Date(c.createdAt).getTime());
  pm.expect(dates).to.eql([...dates].sort((a, b) => a - b));
});
pm.test('Contient le message du demandeur', () => pm.expect(comments.map((c) => c._id)).to.include(pm.collectionVariables.get('commentId')));
pm.test('La note interne est absente (RG6)', () => {
  pm.expect(comments.map((c) => c._id)).to.not.include(pm.collectionVariables.get('internalCommentId'));
  pm.expect(comments.every((c) => c.isInternal === false)).to.eql(true);
});
pm.test('Pagination renseignée', () => {
  pm.expect(pagination.page).to.eql(1);
  pm.expect(pagination.total).to.be.a('number');
  pm.expect(pagination.totalPages).to.be.a('number');
});`,
        }),
        req('Technicien — voit la note interne', {
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'techToken',
          tests: `pm.test('200 + note interne présente', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().comments.map((c) => c._id)).to.include(pm.collectionVariables.get('internalCommentId'));
});`,
        }),
        req('isInternal ignoré pour un demandeur (RG6)', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'userToken',
          body: { content: 'Merci pour votre retour.', isInternal: true },
          tests: `const { comment } = pm.response.json();
pm.test('201 mais isInternal forcé à false', () => {
  pm.response.to.have.status(201);
  pm.expect(comment.isInternal).to.eql(false);
});`,
        }),
        req('isInternal en chaîne "false" → 400', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'techToken',
          body: { content: 'Message que je veux public', isInternal: 'false' },
          description:
            'Régression (audit Sprint 2) : la chaîne "false" était acceptée puis convertie en true → note interne involontaire. Seul un booléen JSON est accepté.',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Erreur sur isInternal', () => pm.expect(pm.response.json().error.details).to.have.property('isInternal'));`,
        }),
        req('Ticket fermé → commentaire refusé → 409 (RG7)', {
          method: 'POST',
          path: '/tickets/{{ticketId}}/comments',
          auth: 'userToken',
          body: { content: 'Un dernier mot sur ce ticket fermé.' },
          tests: expectError(409, 'TICKET_CLOSED'),
        }),
      ],
    },
    {
      name: '05 — Utilisateurs (US14)',
      description:
        "Gestion des comptes par l'administrateur. Travaille sur le compte créé au dossier 01 (jamais sur les comptes de démo) et le remet dans son état d'origine.",
      item: [
        req('Liste — sans token → 401', {
          path: '/users',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Liste — collaborateur → 403', {
          path: '/users',
          auth: 'userToken',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Liste — technicien → 403', {
          path: '/users',
          auth: 'techToken',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Liste — admin', {
          path: '/users?limit=5',
          auth: 'adminToken',
          tests: `const { users, pagination } = pm.response.json();
pm.test('200 + liste paginée', () => {
  pm.response.to.have.status(200);
  pm.expect(users).to.be.an('array').that.is.not.empty;
  pm.expect(users.length).to.be.at.most(5);
  pm.expect(pagination.limit).to.eql(5);
  pm.expect(pagination.total).to.be.at.least(users.length);
});
pm.test('Aucun mot de passe renvoyé', () => pm.expect(users.every((u) => !('password' in u))).to.eql(true));`,
        }),
        req('Recherche par email', {
          path: '/users?q={{userEmail}}',
          auth: 'adminToken',
          tests: `const { users } = pm.response.json();
pm.test('200 + le compte créé au dossier 01', () => {
  pm.response.to.have.status(200);
  pm.expect(users.map((u) => u._id)).to.include(pm.collectionVariables.get('userId'));
});`,
        }),
        req('Filtre rôle technicien', {
          path: '/users?role=technician',
          auth: 'adminToken',
          tests: `pm.test('200 + uniquement des techniciens', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().users.every((u) => u.role === 'technician')).to.eql(true);
});`,
        }),
        req('Filtres invalides → 400', {
          path: '/users?role=boss&status=x',
          auth: 'adminToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur role et status', () => {
  pm.expect(pm.response.json().error.details).to.have.property('role');
  pm.expect(pm.response.json().error.details).to.have.property('status');
});`,
        }),
        req('Filtre répété → 400', {
          path: '/users?role=user&role=admin',
          auth: 'adminToken',
          description:
            'Un paramètre répété arrive en tableau : refusé, comme sur les autres listes.',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Promouvoir technicien', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { role: 'technician' },
          tests: `pm.test('200 + rôle technicien', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().user.role).to.eql('technician');
});`,
        }),
        req('Admin — assigner un ticket au nouveau technicien', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: '{{userId}}' },
          tests: `pm.test('200 + assigné', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().ticket.assignedTo._id).to.eql(pm.collectionVariables.get('userId'));
});`,
        }),
        req('Rétrograder un technicien qui a des tickets à traiter → 409', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { role: 'user' },
          description:
            'Ses tickets resteraient « pris en charge » sans personne pour agir : l’admin les réassigne d’abord.',
          tests: `${expectError(409, 'HAS_ACTIVE_TICKETS')}
pm.test('Nombre de tickets dans le détail', () => pm.expect(pm.response.json().error.details.activeTickets).to.eql(1));`,
        }),
        req('Désactiver un technicien qui a des tickets à traiter → 409', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { isActive: false },
          tests: expectError(409, 'HAS_ACTIVE_TICKETS'),
        }),
        req('Admin — désassigner le ticket', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: null },
          tests: `pm.test('200 + plus d’assigné', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().ticket.assignedTo).to.eql(null);
});`,
        }),
        req('Désactiver le compte (RG8)', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { isActive: false },
          tests: `pm.test('200 + isActive = false', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().user.isActive).to.eql(false);
});`,
        }),
        req('Compte désactivé → connexion refusée', {
          method: 'POST',
          path: '/auth/login',
          body: { email: '{{userEmail}}', password: 'Secret123' },
          tests: `pm.test('403', () => pm.response.to.have.status(403));`,
        }),
        req('Réactiver et remettre collaborateur', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { isActive: true, role: 'user' },
          tests: `const { user } = pm.response.json();
pm.test('200 + compte actif, rôle user', () => {
  pm.response.to.have.status(200);
  pm.expect(user.isActive).to.eql(true);
  pm.expect(user.role).to.eql('user');
});`,
        }),
        req('Corps vide → 400', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: {},
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('isActive en chaîne "false" → 400', {
          method: 'PATCH',
          path: '/users/{{userId}}',
          auth: 'adminToken',
          body: { isActive: 'false' },
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Erreur sur isActive', () => pm.expect(pm.response.json().error.details).to.have.property('isActive'));`,
        }),
        req('Compte inexistant → 404', {
          method: 'PATCH',
          path: '/users/000000000000000000000000',
          auth: 'adminToken',
          body: { role: 'user' },
          tests: expectError(404, 'NOT_FOUND'),
        }),
        req('Admin qui se rétrograde → 409', {
          method: 'PATCH',
          path: '/users/{{adminId}}',
          auth: 'adminToken',
          body: { role: 'user' },
          tests: expectError(409, 'SELF_LOCKOUT'),
        }),
        req('Admin qui se désactive → 409', {
          method: 'PATCH',
          path: '/users/{{adminId}}',
          auth: 'adminToken',
          body: { isActive: false },
          tests: expectError(409, 'SELF_LOCKOUT'),
        }),
      ],
    },
    {
      name: '06 — Mes tickets (US03)',
      description:
        'Liste du collaborateur créé au dossier 01 (il a déclaré des tickets aux dossiers 02 et 04). RG1 : il ne voit que les siens, du plus récent au plus ancien.',
      item: [
        req('Liste — sans token → 401', {
          path: '/tickets',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Collaborateur — ses tickets uniquement (RG1)', {
          path: '/tickets',
          auth: 'userToken',
          tests: `const { tickets, pagination, counts } = pm.response.json();
pm.test('200 + ses tickets uniquement', () => {
  pm.response.to.have.status(200);
  pm.expect(tickets).to.be.an('array').that.is.not.empty;
  pm.expect(tickets.every((t) => t.createdBy._id === pm.collectionVariables.get('userId'))).to.eql(true);
  pm.expect(tickets.map((t) => t._id)).to.include(pm.collectionVariables.get('ticketId'));
});
pm.test('Du plus récent au plus ancien', () => {
  const dates = tickets.map((t) => new Date(t.createdAt).getTime());
  pm.expect(dates).to.eql([...dates].sort((a, b) => b - a));
});
pm.test('Liste légère : référence, sans description ni historique', () => {
  pm.expect(tickets[0].reference).to.match(/^HD-\\d{4,}$/);
  pm.expect(tickets[0]).to.not.have.property('description');
  pm.expect(tickets[0]).to.not.have.property('history');
});
pm.test('Pagination + compteurs par statut (sans ceux du support)', () => {
  pm.expect(pagination.page).to.eql(1);
  pm.expect(pagination.total).to.eql(tickets.length);
  const sum = Object.values(counts.byStatus).reduce((a, b) => a + b, 0);
  pm.expect(sum).to.eql(pagination.total);
  pm.expect(counts).to.not.have.property('unassigned');
});
pm.collectionVariables.set('ticketReference', tickets.find((t) => t._id === pm.collectionVariables.get('ticketId')).reference);`,
        }),
        req('Onglet « Fermés »', {
          path: '/tickets?status=closed',
          auth: 'userToken',
          tests: `const { tickets } = pm.response.json();
pm.test('200 + uniquement des tickets fermés, dont celui du dossier 03', () => {
  pm.response.to.have.status(200);
  pm.expect(tickets.every((t) => t.status === 'closed')).to.eql(true);
  pm.expect(tickets.map((t) => t._id)).to.include(pm.collectionVariables.get('ticketId'));
});`,
        }),
        req('Recherche par référence (HD-XXXX)', {
          path: '/tickets?q={{ticketReference}}',
          auth: 'userToken',
          tests: `pm.test('200 + le ticket cherché', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.map((t) => t._id)).to.include(pm.collectionVariables.get('ticketId'));
});`,
        }),
        req('Filtre assigné ignoré pour un collaborateur (RG1)', {
          path: '/tickets?assignedTo=none',
          auth: 'userToken',
          description:
            'Le filtre par assigné est réservé au support : un collaborateur reste limité à ses propres tickets.',
          tests: `pm.test('200 + toujours ses tickets uniquement', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.every((t) => t.createdBy._id === pm.collectionVariables.get('userId'))).to.eql(true);
});`,
        }),
        req('Filtres invalides → 400', {
          path: '/tickets?status=archived&limit=99',
          auth: 'userToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur status et limit', () => {
  pm.expect(pm.response.json().error.details).to.have.property('status');
  pm.expect(pm.response.json().error.details).to.have.property('limit');
});`,
        }),
      ],
    },
    {
      name: '07 — File du support (US04)',
      description:
        'Vue du support : tous les tickets, triés par urgence (priorityRank décroissant) puis ancienneté, avec les filtres et les compteurs « Non assignés » / « Mes tickets ».',
      item: [
        req('Technicien — tous les tickets, par urgence', {
          path: '/tickets?status=open,in_progress,waiting_user',
          auth: 'techToken',
          tests: `const { tickets, counts } = pm.response.json();
pm.test('200 + tickets à traiter uniquement', () => {
  pm.response.to.have.status(200);
  pm.expect(tickets.every((t) => ['open', 'in_progress', 'waiting_user'].includes(t.status))).to.eql(true);
});
pm.test('Tri : urgence décroissante puis ancienneté', () => {
  for (let i = 1; i < tickets.length; i++) {
    const [a, b] = [tickets[i - 1], tickets[i]];
    pm.expect(a.priorityRank > b.priorityRank || (a.priorityRank === b.priorityRank && new Date(a.createdAt) <= new Date(b.createdAt))).to.eql(true);
  }
});
pm.test('Voit aussi les tickets des autres', () => {
  pm.expect(tickets.some((t) => t.createdBy._id !== pm.collectionVariables.get('userId'))).to.eql(true);
});
pm.test('Compteurs du support', () => {
  pm.expect(counts.unassigned).to.be.a('number');
  pm.expect(counts.mine).to.be.a('number');
});`,
        }),
        req('Non assignés', {
          path: '/tickets?assignedTo=none&status=open',
          auth: 'techToken',
          tests: `pm.test('200 + ouverts sans assigné', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.every((t) => t.assignedTo === null && t.status === 'open')).to.eql(true);
});`,
        }),
        req('Mes tickets (assignés à moi)', {
          path: '/tickets?assignedTo=me',
          auth: 'techToken',
          tests: `pm.test('200 + assignés au technicien connecté', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.every((t) => t.assignedTo._id === pm.collectionVariables.get('techId'))).to.eql(true);
});`,
        }),
        req('Admin — tickets assignés à un technicien', {
          path: '/tickets?assignedTo={{techId}}',
          auth: 'adminToken',
          tests: `pm.test('200 + assignés à ce technicien', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.every((t) => t.assignedTo._id === pm.collectionVariables.get('techId'))).to.eql(true);
});`,
        }),
        req('Filtres priorité + catégorie, page de 5', {
          path: '/tickets?priority=high&category=hardware&limit=5',
          auth: 'techToken',
          tests: `const { tickets, pagination } = pm.response.json();
pm.test('200 + filtres appliqués', () => {
  pm.response.to.have.status(200);
  pm.expect(tickets.every((t) => t.priority === 'high' && t.category === 'hardware')).to.eql(true);
  pm.expect(tickets.length).to.be.at.most(5);
  pm.expect(pagination.limit).to.eql(5);
});`,
        }),
        req('Technicien — « Mes tickets » déclarés (createdBy=me)', {
          path: '/tickets?createdBy=me',
          auth: 'techToken',
          description:
            'Page « Mes tickets » d’un membre du support : uniquement les tickets qu’il a lui-même déclarés, compteurs compris.',
          tests: `const { tickets, pagination, counts } = pm.response.json();
pm.test('200 + uniquement ses propres tickets', () => {
  pm.response.to.have.status(200);
  pm.expect(tickets.every((t) => t.createdBy._id === pm.collectionVariables.get('techId'))).to.eql(true);
  const sum = Object.values(counts.byStatus).reduce((a, b) => a + b, 0);
  pm.expect(sum).to.eql(pagination.total);
});`,
        }),
        req('Paramètre répété → 400', {
          path: '/tickets?priority=high&priority=low',
          auth: 'techToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('assignedTo invalide → 400', {
          path: '/tickets?assignedTo=karim',
          auth: 'techToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur assignedTo', () => pm.expect(pm.response.json().error.details).to.have.property('assignedTo'));`,
        }),
      ],
    },
    {
      name: '08 — Assignation par l’admin (US11)',
      description:
        'Équipe du support (GET /staff) puis assignation du ticket du dossier 04 par l’administrateur. La notification « ticket_assigned » est enregistrée côté serveur (affichée par US15).',
      item: [
        req('Équipe — sans token → 401', {
          path: '/staff',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Équipe — collaborateur → 403', {
          path: '/staff',
          auth: 'userToken',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Équipe — technicien', {
          path: '/staff',
          auth: 'techToken',
          tests: `pm.test('200', () => pm.response.to.have.status(200));`,
        }),
        req('Équipe — admin', {
          path: '/staff',
          auth: 'adminToken',
          tests: `const { staff } = pm.response.json();
pm.test('200 + membres actifs du support uniquement', () => {
  pm.response.to.have.status(200);
  pm.expect(staff.every((m) => ['technician', 'admin'].includes(m.role))).to.eql(true);
  pm.expect(staff.map((m) => m._id)).to.include(pm.collectionVariables.get('techId'));
  pm.expect(staff.map((m) => m._id)).to.not.include(pm.collectionVariables.get('userId'));
});
pm.test('Charge de chaque membre, sans email ni mot de passe', () => {
  staff.forEach((m) => {
    pm.expect(m.activeTickets).to.be.a('number');
    pm.expect(m).to.not.have.property('email');
    pm.expect(m).to.not.have.property('password');
  });
});`,
        }),
        req('Admin — assigner au technicien', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: '{{techId}}' },
          tests: `const { ticket } = pm.response.json();
pm.test('200 + assigné au technicien', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.assignedTo._id).to.eql(pm.collectionVariables.get('techId'));
});
pm.test('Historisé (entrée « assigned »)', () => {
  const last = ticket.history.at(-1);
  pm.expect(last.action).to.eql('assigned');
  pm.expect(last.to).to.eql(pm.collectionVariables.get('techId'));
  pm.expect(last.by._id).to.eql(pm.collectionVariables.get('adminId'));
});`,
        }),
        req('Technicien — assigner à un collègue → 403', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'techToken',
          body: { assignedTo: '{{adminId}}' },
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Admin — assigner à un collaborateur → 400', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: '{{userId}}' },
          tests: expectError(400, 'INVALID_ASSIGNEE'),
        }),
        req('Admin — désassigner', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/assign',
          auth: 'adminToken',
          body: { assignedTo: null },
          tests: `pm.test('200 + plus d’assigné', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().ticket.assignedTo).to.eql(null);
});`,
        }),
      ],
    },
    {
      name: '09 — Priorité (US12)',
      description:
        'Changement de priorité du ticket du dossier 04 par le support : priorityRank resynchronisé (tri de la file) et entrée « priority_changed » dans l’historique.',
      item: [
        req('Priorité — sans token → 401', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/priority',
          body: { priority: 'critical' },
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Demandeur → 403', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/priority',
          auth: 'userToken',
          body: { priority: 'critical' },
          description:
            'Le demandeur choisit la priorité à la création (US02) ; ensuite, seul le support la modifie.',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Valeur invalide → 400', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/priority',
          auth: 'techToken',
          body: { priority: 'urgent' },
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur priority', () => pm.expect(pm.response.json().error.details).to.have.property('priority'));`,
        }),
        req('Technicien — passer en critique', {
          method: 'PATCH',
          path: '/tickets/{{commentTicketId}}/priority',
          auth: 'techToken',
          body: { priority: 'critical' },
          tests: `const { ticket } = pm.response.json();
pm.test('200 + priorité critique, rang 4', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.priority).to.eql('critical');
  pm.expect(ticket.priorityRank).to.eql(4);
});
pm.test('Historique « priority_changed »', () => {
  const last = ticket.history.at(-1);
  pm.expect(last.action).to.eql('priority_changed');
  pm.expect(last.from).to.eql('medium');
  pm.expect(last.to).to.eql('critical');
  pm.expect(last.by._id).to.eql(pm.collectionVariables.get('techId'));
});`,
        }),
        req('File du support — le ticket remonte en tête des critiques', {
          path: '/tickets?status=open&priority=critical',
          auth: 'techToken',
          tests: `pm.test('200 + ticket présent parmi les critiques', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.map((t) => t._id)).to.include(pm.collectionVariables.get('commentTicketId'));
});`,
        }),
        req('Ticket fermé → 409', {
          method: 'PATCH',
          path: '/tickets/{{ticketId}}/priority',
          auth: 'adminToken',
          body: { priority: 'low' },
          tests: expectError(409, 'TICKET_CLOSED'),
        }),
      ],
    },
    {
      name: '10 — Notifications (US15)',
      description:
        'Centre de notifications : chacun ne voit que les siennes. Le demandeur a été notifié des changements de statut (dossier 03) et d’une réponse du support, jamais de la note interne du dossier 04 (RG6) ; le support a été notifié des nouveaux tickets.',
      item: [
        req('Liste — sans token → 401', {
          path: '/notifications',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Filtre invalide → 400', {
          path: '/notifications?status=archived',
          auth: 'userToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur status', () => pm.expect(pm.response.json().error.details).to.have.property('status'));`,
        }),
        req('Support — réponse publique au demandeur', {
          method: 'POST',
          path: '/tickets/{{commentTicketId}}/comments',
          auth: 'techToken',
          body: { content: 'Le remplacement est prévu cet après-midi.' },
          description: 'Déclenche une notification « new_comment » pour le demandeur.',
          tests: `pm.test('201', () => pm.response.to.have.status(201));`,
        }),
        req('Demandeur — ses notifications', {
          path: '/notifications?limit=50',
          auth: 'userToken',
          tests: `const { notifications, pagination, unreadCount } = pm.response.json();
pm.test('200 + liste paginée et compteur de non lues', () => {
  pm.response.to.have.status(200);
  pm.expect(notifications).to.be.an('array').that.is.not.empty;
  pm.expect(pagination.total).to.be.at.least(notifications.length);
  pm.expect(unreadCount).to.be.above(0);
});
pm.test('Uniquement les siennes', () => {
  notifications.forEach((n) => pm.expect(n.recipient).to.eql(pm.collectionVariables.get('userId')));
});
pm.test('Plus récentes en premier', () => {
  const dates = notifications.map((n) => Date.parse(n.createdAt));
  pm.expect(dates).to.eql([...dates].sort((a, b) => b - a));
});
pm.test('Changement de statut et réponse du support reçus', () => {
  const types = notifications.map((n) => n.type);
  pm.expect(types).to.include('status_changed');
  pm.expect(types).to.include('new_comment');
});
pm.test('RG6 — aucune notification de note interne', () => {
  notifications.forEach((n) => pm.expect(n.message).to.not.include('note interne'));
});
const unread = notifications.find((n) => !n.read);
pm.collectionVariables.set('notificationId', unread._id);
pm.collectionVariables.set('unreadCount', unreadCount);`,
        }),
        req('Demandeur — non lues uniquement', {
          path: '/notifications?status=unread',
          auth: 'userToken',
          tests: `pm.test('200 + toutes non lues', () => {
  pm.response.to.have.status(200);
  pm.response.json().notifications.forEach((n) => pm.expect(n.read).to.eql(false));
});`,
        }),
        req('Support — notifié des nouveaux tickets', {
          path: '/notifications?limit=50',
          auth: 'techToken',
          tests: `pm.test('200 + notification « ticket_created » du ticket déclaré', () => {
  pm.response.to.have.status(200);
  const created = pm.response.json().notifications.filter((n) => n.type === 'ticket_created');
  pm.expect(created.map((n) => n.ticket)).to.include(pm.collectionVariables.get('commentTicketId'));
});`,
        }),
        req('Marquer lue — notification d’un autre → 404', {
          method: 'PATCH',
          path: '/notifications/{{notificationId}}/read',
          auth: 'techToken',
          description: 'On ne révèle pas l’existence de la notification d’un autre utilisateur.',
          tests: expectError(404, 'NOT_FOUND'),
        }),
        req('Marquer lue — identifiant invalide → 400', {
          method: 'PATCH',
          path: '/notifications/pas-un-id/read',
          auth: 'userToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Marquer lue', {
          method: 'PATCH',
          path: '/notifications/{{notificationId}}/read',
          auth: 'userToken',
          tests: `const { notification, unreadCount } = pm.response.json();
pm.test('200 + lue, compteur décrémenté', () => {
  pm.response.to.have.status(200);
  pm.expect(notification.read).to.eql(true);
  pm.expect(unreadCount).to.eql(Number(pm.collectionVariables.get('unreadCount')) - 1);
});`,
        }),
        req('Tout marquer comme lu', {
          method: 'PATCH',
          path: '/notifications/read-all',
          auth: 'userToken',
          tests: `pm.test('200 + plus aucune non lue', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().unreadCount).to.eql(0);
  pm.expect(pm.response.json().updated).to.eql(Number(pm.collectionVariables.get('unreadCount')) - 1);
});`,
        }),
        req('Non lues — liste vide', {
          path: '/notifications?status=unread',
          auth: 'userToken',
          tests: `pm.test('200 + vide', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().notifications).to.be.empty;
  pm.expect(pm.response.json().unreadCount).to.eql(0);
});`,
        }),
      ],
    },
    {
      name: '11 — Statistiques (US10)',
      description:
        'Tableau de bord administrateur : un seul pipeline d’agrégation ($facet) sur des jours calendaires Europe/Paris. Réservé à l’administrateur ; la période est 7, 30 ou 90 jours (30 par défaut), hebdomadaire au-delà de 31 jours.',
      item: [
        req('Vue d’ensemble — sans token → 401', {
          path: '/stats/overview',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Demandeur → 403', {
          path: '/stats/overview',
          auth: 'userToken',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Technicien → 403', {
          path: '/stats/overview',
          auth: 'techToken',
          description: 'Les indicateurs de pilotage sont réservés à l’administrateur.',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Période invalide → 400', {
          path: '/stats/overview?period=14',
          auth: 'adminToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur period', () => pm.expect(pm.response.json().error.details).to.have.property('period'));`,
        }),
        req('Période répétée → 400', {
          path: '/stats/overview?period=7&period=30',
          auth: 'adminToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Administrateur — 30 jours (défaut)', {
          path: '/stats/overview',
          auth: 'adminToken',
          tests: `const body = pm.response.json();
pm.test('200 + période de 30 jours, granularité quotidienne', () => {
  pm.response.to.have.status(200);
  pm.expect(body.period.days).to.eql(30);
  pm.expect(body.granularity).to.eql('day');
  pm.expect(body.timeline).to.have.length(30);
});
pm.test('Courbe cohérente avec les totaux', () => {
  const sum = (key) => body.timeline.reduce((n, p) => n + p[key], 0);
  pm.expect(sum('created')).to.eql(body.totals.created);
  pm.expect(sum('resolved')).to.eql(body.totals.resolved);
});
pm.test('Répartitions cohérentes', () => {
  const sum = (list) => list.reduce((n, x) => n + x.count, 0);
  pm.expect(sum(body.byCategory)).to.eql(body.totals.created);
  pm.expect(body.totals.unassigned).to.be.at.most(body.totals.backlog);
});
pm.test('Charge du support sans donnée sensible', () => {
  pm.expect(body.workload).to.be.an('array').that.is.not.empty;
  body.workload.forEach((w) => {
    pm.expect(w.user).to.not.have.property('password');
    pm.expect(w.total).to.eql(w.open + w.in_progress + w.waiting_user);
  });
});`,
        }),
        req('Administrateur — 90 jours (hebdomadaire)', {
          path: '/stats/overview?period=90',
          auth: 'adminToken',
          tests: `const body = pm.response.json();
pm.test('200 + granularité hebdomadaire', () => {
  pm.response.to.have.status(200);
  pm.expect(body.period.days).to.eql(90);
  pm.expect(body.granularity).to.eql('week');
  pm.expect(body.timeline.length).to.be.within(13, 14);
});
pm.test('Semaines alignées sur le lundi', () => {
  body.timeline.slice(1).forEach((p) => pm.expect(new Date(p.date + 'T12:00:00Z').getUTCDay()).to.eql(1));
});`,
        }),
      ],
    },
    {
      name: '12 — Incident de masse (US22)',
      description:
        'Un collègue trouve l’incident du demandeur pendant sa saisie et s’y rattache au lieu de créer un doublon ; le support l’annonce à tous (bandeau temps réel), puis la résolution retire l’annonce. Dossier autonome : crée son ticket et inscrit son propre collègue.',
      item: [
        req('Créer le ticket de l’incident', {
          method: 'POST',
          path: '/tickets',
          auth: 'userToken',
          body: {
            title: 'Messagerie Outlook inaccessible',
            description: 'Outlook affiche « serveur indisponible » au démarrage.',
            category: 'software',
            priority: 'high',
          },
          tests: `pm.test('201', () => pm.response.to.have.status(201));
pm.collectionVariables.set('incidentTicketId', pm.response.json().ticket._id);`,
        }),
        req('Inscription d’un collègue', {
          method: 'POST',
          path: '/auth/register',
          pre: "pm.collectionVariables.set('colleagueEmail', `paul.${Date.now()}@helpdesk.test`);",
          body: {
            firstName: 'Paul',
            lastName: 'Collègue',
            email: '{{colleagueEmail}}',
            password: 'Secret123',
            department: 'Comptabilité',
          },
          tests: `pm.test('201', () => pm.response.to.have.status(201));
pm.collectionVariables.set('colleagueToken', pm.response.json().token);`,
        }),
        req('Suggestions — sans token → 401', {
          path: '/incidents/similar?title=Outlook',
          tests: expectError(401, 'UNAUTHORIZED'),
        }),
        req('Suggestions — titre trop court → 400', {
          path: '/incidents/similar?title=ab',
          auth: 'colleagueToken',
          tests: `${expectError(400, 'VALIDATION_ERROR')}
pm.test('Détail sur title', () => pm.expect(pm.response.json().error.details).to.have.property('title'));`,
        }),
        req('Suggestions — catégorie invalide → 400', {
          path: '/incidents/similar?title=Outlook&category=printer',
          auth: 'colleagueToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Suggestions pendant la saisie du collègue', {
          path: '/incidents/similar?title=Outlook ne marche plus&category=software',
          auth: 'colleagueToken',
          description:
            'Recherche plein texte : « marche » et « plus » sont ignorés, « Outlook » retrouve le ticket. Seuls titre, catégorie et nombre de signalements sont exposés.',
          tests: `const found = pm.response.json().incidents.find((i) => i._id === pm.collectionVariables.get('incidentTicketId'));
pm.test('200 + ticket du demandeur proposé', () => {
  pm.response.to.have.status(200);
  pm.expect(found).to.be.an('object');
  pm.expect(found.reports).to.eql(1);
  pm.expect(found.impactedByMe).to.eql(false);
  pm.expect(found.reference).to.match(/^HD-\\d{4}$/);
});
pm.test('Ni description ni demandeur (RG1)', () => {
  pm.expect(found).to.not.have.property('description');
  pm.expect(found).to.not.have.property('createdBy');
});`,
        }),
        req('Suggestions — le demandeur ne se voit pas proposer son propre ticket', {
          path: '/incidents/similar?title=Outlook inaccessible',
          auth: 'userToken',
          tests: `pm.test('200 + ticket absent', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().incidents.map((i) => i._id)).to.not.include(pm.collectionVariables.get('incidentTicketId'));
});`,
        }),
        req('Rattacher — son propre ticket → 409', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/impacted',
          auth: 'userToken',
          tests: expectError(409, 'OWN_TICKET'),
        }),
        req('« Je suis aussi impacté » (collègue)', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/impacted',
          auth: 'colleagueToken',
          tests: `const { ticket } = pm.response.json();
pm.test('200 + rattaché, compteur à 1', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.impactCount).to.eql(1);
  pm.expect(ticket.impacted).to.have.length(1);
});`,
        }),
        req('Rattacher une seconde fois → 409', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/impacted',
          auth: 'colleagueToken',
          tests: expectError(409, 'ALREADY_IMPACTED'),
        }),
        req('Rattacher — identifiant invalide → 400', {
          method: 'POST',
          path: '/tickets/123/impacted',
          auth: 'colleagueToken',
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Détail — le collègue rattaché suit le ticket', {
          path: '/tickets/{{incidentTicketId}}',
          auth: 'colleagueToken',
          tests: `pm.test('200 (lecture seule ouverte aux rattachés)', () => pm.response.to.have.status(200));`,
        }),
        req('Commenter — le collègue rattaché → 404', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/comments',
          auth: 'colleagueToken',
          body: { content: 'Chez moi aussi' },
          description: 'Lecture seule : la discussion reste entre le demandeur et le support.',
          tests: expectError(404, 'NOT_FOUND'),
        }),
        req('« Mes tickets » du collègue contient l’incident suivi', {
          path: '/tickets',
          auth: 'colleagueToken',
          tests: `pm.test('200 + ticket suivi listé', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().tickets.map((t) => t._id)).to.include(pm.collectionVariables.get('incidentTicketId'));
});`,
        }),
        req('Incidents groupés — collaborateur → 403', {
          path: '/incidents',
          auth: 'userToken',
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Incidents groupés — 2 signalements, sous le seuil', {
          path: '/incidents',
          auth: 'techToken',
          tests: `const body = pm.response.json();
pm.test('200 + seuil de 3 signalements', () => {
  pm.response.to.have.status(200);
  pm.expect(body.threshold).to.eql(3);
});
pm.test('Ticket absent (2 signalements, non annoncé)', () => {
  pm.expect(body.incidents.map((t) => t._id)).to.not.include(pm.collectionVariables.get('incidentTicketId'));
});`,
        }),
        req('Annoncer — collaborateur → 403', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/incident',
          auth: 'userToken',
          body: { message: 'Panne' },
          tests: expectError(403, 'FORBIDDEN'),
        }),
        req('Annoncer — message trop long → 400', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/incident',
          auth: 'techToken',
          body: { message: 'x'.repeat(301) },
          tests: expectError(400, 'VALIDATION_ERROR'),
        }),
        req('Annoncer un incident en cours (technicien)', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/incident',
          auth: 'techToken',
          body: { message: 'Serveur de messagerie en maintenance, retour prévu à 11 h.' },
          tests: `const { ticket } = pm.response.json();
pm.test('200 + incident annoncé', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.incident.message).to.include('maintenance');
  pm.expect(ticket.incident.endedAt).to.eql(null);
});
pm.test('Historique « incident_declared » (RG5)', () => pm.expect(ticket.history.at(-1).action).to.eql('incident_declared'));`,
        }),
        req('Annoncer une seconde fois → 409', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/incident',
          auth: 'techToken',
          tests: expectError(409, 'INCIDENT_ALREADY_DECLARED'),
        }),
        req('Bandeau du collègue', {
          path: '/incidents/active',
          auth: 'colleagueToken',
          tests: `const banner = pm.response.json().incidents.find((i) => i.ticketId === pm.collectionVariables.get('incidentTicketId'));
pm.test('200 + incident affiché, déjà rattaché', () => {
  pm.response.to.have.status(200);
  pm.expect(banner.message).to.include('maintenance');
  pm.expect(banner.reports).to.eql(2);
  pm.expect(banner.impactedByMe).to.eql(true);
  pm.expect(banner.mine).to.eql(false);
});
pm.test('Aucune donnée personnelle', () => pm.expect(banner).to.not.have.property('createdBy'));`,
        }),
        req('Incidents groupés — l’incident annoncé est en tête', {
          path: '/incidents',
          auth: 'techToken',
          tests: `pm.test('200 + incident présent', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().incidents.map((t) => t._id)).to.include(pm.collectionVariables.get('incidentTicketId'));
});`,
        }),
        req('Notification du collègue rattaché', {
          path: '/notifications',
          auth: 'colleagueToken',
          tests: `pm.test('200 + « incident_declared » reçue', () => {
  pm.response.to.have.status(200);
  const types = pm.response.json().notifications
    .filter((n) => n.ticket === pm.collectionVariables.get('incidentTicketId'))
    .map((n) => n.type);
  pm.expect(types).to.include('incident_declared');
});`,
        }),
        req('Prise en charge', {
          method: 'PATCH',
          path: '/tickets/{{incidentTicketId}}/status',
          auth: 'techToken',
          body: { status: 'in_progress' },
          tests: `pm.test('200', () => pm.response.to.have.status(200));`,
        }),
        req('Résolution — l’annonce prend fin', {
          method: 'PATCH',
          path: '/tickets/{{incidentTicketId}}/status',
          auth: 'techToken',
          body: { status: 'resolved' },
          tests: `const { ticket } = pm.response.json();
pm.test('200 + annonce terminée', () => {
  pm.response.to.have.status(200);
  pm.expect(ticket.incident.endedAt).to.be.a('string');
  pm.expect(ticket.history.map((h) => h.action)).to.include('incident_ended');
});`,
        }),
        req('Bandeau — l’incident a disparu', {
          path: '/incidents/active',
          auth: 'colleagueToken',
          tests: `pm.test('200 + incident retiré', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().incidents.map((i) => i.ticketId)).to.not.include(pm.collectionVariables.get('incidentTicketId'));
});`,
        }),
        req('Notification de résolution au collègue rattaché', {
          path: '/notifications',
          auth: 'colleagueToken',
          tests: `pm.test('200 + « status_changed » reçue', () => {
  const types = pm.response.json().notifications
    .filter((n) => n.ticket === pm.collectionVariables.get('incidentTicketId'))
    .map((n) => n.type);
  pm.expect(types).to.include('status_changed');
});`,
        }),
        req('Rattacher à un ticket résolu → 409', {
          method: 'POST',
          path: '/tickets/{{incidentTicketId}}/impacted',
          auth: 'adminToken',
          tests: expectError(409, 'TICKET_NOT_ACTIVE'),
        }),
        req('Terminer l’annonce — aucune annonce → 409', {
          method: 'DELETE',
          path: '/tickets/{{incidentTicketId}}/incident',
          auth: 'techToken',
          tests: expectError(409, 'NO_ACTIVE_INCIDENT'),
        }),
        req('Statistiques — doublons évités', {
          path: '/stats/overview?period=7',
          auth: 'adminToken',
          tests: `pm.test('200 + au moins un doublon évité', () => {
  pm.response.to.have.status(200);
  pm.expect(pm.response.json().incidents.avoided).to.be.at.least(1);
});`,
        }),
      ],
    },
  ],
};

const environment = {
  name: 'HelpDesk — local',
  values: [
    { key: 'baseUrl', value: 'http://localhost:5000/api', type: 'default', enabled: true },
    { key: 'techEmail', value: 'karim@helpdesk.test', type: 'default', enabled: true },
    { key: 'adminEmail', value: 'nathalie@helpdesk.test', type: 'default', enabled: true },
    { key: 'demoPassword', value: 'Demo1234', type: 'default', enabled: true },
  ],
  _postman_variable_scope: 'environment',
};

writeFileSync(
  join(out, 'HelpDesk.postman_collection.json'),
  JSON.stringify(collection, null, 2) + '\n',
);
writeFileSync(
  join(out, 'HelpDesk-local.postman_environment.json'),
  JSON.stringify(environment, null, 2) + '\n',
);
console.log('Collection et environnement générés');
