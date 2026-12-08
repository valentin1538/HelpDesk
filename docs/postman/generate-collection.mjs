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
