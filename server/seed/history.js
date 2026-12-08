/**
 * Historique de démonstration pour le tableau de bord (US10) : `npm run seed -- --reset --history`.
 *
 * Produit des scénarios au même format que TICKETS (data.js) : ils sont rejoués par seed.js avec
 * les vraies règles (transitions RG3, auto-assignation RG4), donc les dates de prise en charge et
 * de résolution sont cohérentes. Générateur pseudo-aléatoire à graine fixe : chaque exécution
 * produit exactement les mêmes données (démo et captures reproductibles).
 *
 * Tendances réalistes : surtout les jours ouvrés, en journée ; prise en charge plus rapide pour
 * les priorités hautes ; délais de résolution différents selon la catégorie ; un ticket sur cinq
 * passe par « en attente du demandeur ».
 */

const HOURS_PER_DAY = 24;

/** PRNG mulberry32 : déterministe, suffisant pour des données de démo. */
function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand, weights) => {
  let r = rand() * Object.values(weights).reduce((a, b) => a + b, 0);
  for (const [key, w] of Object.entries(weights)) {
    r -= w;
    if (r <= 0) return key;
  }
  return Object.keys(weights)[0];
};
const between = (rand, min, max) => min + rand() * (max - min);

const CATEGORY_WEIGHTS = { software: 30, hardware: 22, access: 20, network: 18, other: 10 };
const PRIORITY_WEIGHTS = { low: 25, medium: 45, high: 22, critical: 8 };
/** Délai de prise en charge (heures) selon la priorité. */
const RESPONSE_HOURS = { critical: [0.1, 1], high: [0.5, 4], medium: [1, 12], low: [4, 36] };
/** Durée de traitement (heures) selon la catégorie, puis facteur selon la priorité. */
const WORK_HOURS = {
  access: [0.5, 6],
  software: [3, 40],
  hardware: [6, 90],
  network: [1, 24],
  other: [2, 48],
};
const PRIORITY_FACTOR = { critical: 0.3, high: 0.6, medium: 1, low: 1.5 };

const TITLES = {
  software: [
    'Excel se ferme à l’ouverture des gros fichiers',
    'Mise à jour Teams bloquée',
    'Outlook ne synchronise plus le calendrier',
    'Licence Office expirée',
    'Logiciel métier : erreur à l’enregistrement',
    'Navigateur très lent au démarrage',
  ],
  hardware: [
    'Écran externe non détecté',
    'Clavier : touches qui ne répondent plus',
    'Batterie du portable qui ne charge plus',
    'Imprimante du 2e étage en bourrage',
    'Casque audio non reconnu',
    'Station d’accueil qui redémarre seule',
  ],
  access: [
    'Mot de passe expiré',
    'Accès refusé au dossier partagé',
    'Compte verrouillé après plusieurs essais',
    'Demande d’accès à l’application RH',
    'Double authentification : téléphone changé',
  ],
  network: [
    'Wi-Fi instable en salle de réunion',
    'VPN qui se déconnecte',
    'Pas de réseau sur la prise du bureau',
    'Lenteurs d’accès au serveur de fichiers',
  ],
  other: [
    'Demande de nouveau poste pour un arrivant',
    'Question sur la sauvegarde des fichiers',
    'Déménagement de poste',
    'Installation d’un logiciel autorisé',
  ],
};

const AUTHORS = ['sophie', 'pierre', 'julie'];

/**
 * @param now   date de référence (ms)
 * @param count nombre de tickets à générer
 * @param days  profondeur de l'historique (jours)
 */
export function generateHistory({ now = Date.now(), count = 150, days = 90 } = {}) {
  const rand = random(20261208);
  // Générateur séparé pour les rattachements (US22) : la suite des tickets reste inchangée
  const randImpact = random(22);
  const scenarios = [];

  while (scenarios.length < count) {
    // Date de création : jour ouvré, entre 8 h et 18 h (heure locale du serveur de seed)
    const created = new Date(now - between(rand, 0.2, days) * HOURS_PER_DAY * 3600 * 1000);
    const weekend = created.getDay() === 0 || created.getDay() === 6;
    if (weekend && rand() > 0.1) continue;
    created.setHours(8 + Math.floor(rand() * 10), Math.floor(rand() * 60));
    if (created.getTime() >= now) continue;
    const ago = (now - created.getTime()) / (HOURS_PER_DAY * 3600 * 1000);
    const availableHours = ago * HOURS_PER_DAY - 0.1;

    const category = pick(rand, CATEGORY_WEIGHTS);
    const priority = pick(rand, PRIORITY_WEIGHTS);
    // Marc (compte aujourd'hui désactivé) traitait des tickets il y a plus de deux mois
    const tech = ago > 60 && rand() < 0.4 ? 'marc' : rand() < 0.55 ? 'karim' : 'thomas';
    const by = AUTHORS[Math.floor(rand() * AUTHORS.length)];

    // Cycle de vie : étapes en heures relatives, coupé à « maintenant »
    const plan = [
      { after: between(rand, ...RESPONSE_HOURS[priority]), status: 'in_progress', by: tech },
    ];
    let work = between(rand, ...WORK_HOURS[category]) * PRIORITY_FACTOR[priority];
    if (rand() < 0.2) {
      plan.push({ after: work * 0.3, status: 'waiting_user', by: tech });
      plan.push({ after: between(rand, 2, 30), status: 'in_progress', by: tech }); // reprise après réponse
      work *= 0.7;
    }
    plan.push({ after: work, status: 'resolved', by: tech });
    if (rand() < 0.9) plan.push({ after: between(rand, 1, 48), status: 'closed', by });

    const steps = [];
    let elapsed = 0;
    for (const step of plan) {
      elapsed += step.after;
      if (elapsed > availableHours) break;
      steps.push(step);
    }

    const titles = TITLES[category];
    const title = titles[Math.floor(rand() * titles.length)];

    // US22 — pannes partagées (réseau, logiciel) : 1 ou 2 collègues se rattachent avant la prise en charge
    const impacted = [];
    if (['network', 'software'].includes(category) && randImpact() < 0.15) {
      const others = AUTHORS.filter((key) => key !== by);
      const count = randImpact() < 0.5 ? 1 : 2;
      for (const key of others.slice(0, count)) {
        impacted.push({
          by: key,
          after: between(randImpact, 0, Math.min(plan[0].after, availableHours)),
        });
      }
    }

    scenarios.push({
      by,
      ago,
      category,
      priority,
      title,
      description: `${title}. Ticket d’historique généré pour la démonstration du tableau de bord.`,
      steps,
      impacted,
      comments: [],
      archive: true, // pas de notifications pour l'historique (seed.js)
    });
  }
  return scenarios;
}
