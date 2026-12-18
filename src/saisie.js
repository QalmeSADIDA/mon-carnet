// 🆕 Proposition 2 : saisie rapide en langage naturel.
// On écrit une phrase, l'appli devine ce que c'est :
//   « café 200 »                    → dépense de 200 DA, catégorie Cafés & sorties
//   « salaire 85000 »               → revenu
//   « prêté 5000 à Yacine le 20 »   → engagement « on me doit »
//   « Karim m'a prêté 10000 »       → engagement « je dois »
//   « appeler le garagiste demain 10h » → tâche demain à 10 h
import { today, addDays, parse, iso, prochainWeekend } from './logic.js'

const MOTS_CATEGORIES = {
  the_cafe: ['café', 'cafe', 'thé', 'the', 'capucin', 'nescafé'],
  pain: ['pain', 'baguette', 'boulangerie', 'croissant', 'gâteau', 'gateau'],
  diner_maison: ['dîner', 'diner', 'souper', 'dejeuner', 'déjeuner'],
  fastfood: ['pizza', 'sandwich', 'tacos', 'burger', 'chawarma', 'shawarma', 'garantita', 'karantika', 'frites'],
  resto: ['resto', 'restaurant'],
  courses: ['courses', 'lait', 'légumes', 'legumes', 'fruits', 'viande', 'poulet', 'supérette', 'superette', 'épicerie', 'epicerie', 'marché', 'marche'],
  essence: ['essence', 'carburant', 'gasoil', 'mazout', 'plein'],
  taxi: ['taxi', 'yassir', 'heetch', 'clando'],
  bus: ['bus', 'tram', 'métro', 'metro', 'train', 'téléphérique'],
  entretien_voiture: ['vidange', 'mécanicien', 'mecanicien', 'pneus', 'pneu', 'lavage'],
  parking: ['parking', 'péage', 'peage', 'parkingueur'],
  logement: ['loyer'],
  electricite: ['sonelgaz', 'électricité', 'electricite', 'gaz', 'bonbonne'],
  eau: ['seaal', 'facture eau', 'eau minérale'],
  internet: ['internet', 'adsl', 'fibre', 'idoom', '4g'],
  telephone: ['flexy', 'forfait', 'djezzy', 'mobilis', 'ooredoo', 'recharge', 'puce'],
  menage: ['javel', 'lessive', 'savon', 'ménage', 'menage', 'détergent'],
  maison: ['meuble', 'réparation', 'reparation', 'plombier', 'électricien', 'peinture'],
  barber: ['barber', 'coiffeur', 'coupe', 'barbe', 'hammam'],
  habits: ['habits', 'pantalon', 'chemise', 'veste', 'pull', 'jean', 'tshirt', 't-shirt', 'vêtements'],
  chaussures: ['chaussures', 'basket', 'baskets', 'sandales'],
  hygiene: ['parfum', 'shampoing', 'déodorant', 'deodorant', 'dentifrice', 'rasoir'],
  sante: ['pharmacie', 'médicament', 'medicament', 'médicaments'],
  medecin: ['médecin', 'medecin', 'docteur', 'analyses', 'dentiste', 'radio', 'clinique'],
  electronique: ['chargeur', 'écouteurs', 'ecouteurs', 'téléphone neuf', 'pc', 'câble'],
  formation: ['livre', 'formation', 'cours', 'udemy'],
  sorties: ['sortie', 'cinéma', 'cinema', 'glace', 'jus'],
  sport: ['salle', 'gym', 'sport', 'foot', 'piscine'],
  abonnements: ['abonnement', 'claude', 'netflix', 'spotify', 'youtube'],
  voyage: ['voyage', 'hôtel', 'hotel', 'billet', 'avion'],
  famille: ['maman', 'papa', 'parents', 'famille', 'frère', 'soeur', 'enfants'],
  cadeaux: ['cadeau', 'cadeaux'],
  fetes: ['aïd', 'aid', 'mouton', 'mariage', 'fête', 'fete', 'ramadan'],
  dons: ['sadaqa', 'sadaka', 'don', 'zakat', 'mosquée'],
  papiers: ['timbre', 'mairie', 'papiers', 'légalisation', 'passeport'],
  banque: ['frais ccp', 'banque', 'agios', 'frais'],
}
const MOTS_REVENUS = { salaire: ['salaire', 'paie', 'paye'], prime: ['prime', 'bonus'], cote: ['travail', 'mission', 'freelance', 'chantier'] }
const JOURS = { dimanche: 0, lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6 }

const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Trouve une date dans la phrase, et la retire du texte.
// passe = true : on cherche une date passée (« le 12/11 » = le 12 novembre dernier).
function extraireDate(texte, passe = false) {
  const t0 = today()
  const regles = [
    [/\bavant-hier\b/, () => addDays(t0, -2)],
    [/\bhier\b/, () => addDays(t0, -1)],
    [/\bil y a (\d+) jours?\b/, (m) => addDays(t0, -Number(m[1]))],
    [/\bil y a (\d+) semaines?\b/, (m) => addDays(t0, -7 * Number(m[1]))],
    [/\bil y a (\d+) mois\b/, (m) => { const d = parse(t0); return iso(new Date(d.getFullYear(), d.getMonth() - Number(m[1]), d.getDate())) }],
    [/\bapres[- ]demain\b/, () => addDays(t0, 2)],
    [/\baujourd'?hui\b|\bce soir\b/, () => t0],
    [/\bdemain\b/, () => addDays(t0, 1)],
    [/\bweek-?end\b/, () => prochainWeekend()],
    [/\bsemaine prochaine\b/, () => { const d = parse(t0); return addDays(t0, ((7 - d.getDay()) % 7) || 7) }],
    [/\bdans (\d+) jours?\b/, (m) => addDays(t0, Number(m[1]))],
    [/\bdans (\d+) semaines?\b/, (m) => addDays(t0, 7 * Number(m[1]))],
    [/\b(dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi)( prochain| dernier)?\b/, (m) => { const d = parse(t0); if (passe || m[2] === ' dernier') { const e = (d.getDay() - JOURS[m[1]] + 7) % 7 || 7; return addDays(t0, -e) } const e = (JOURS[m[1]] - d.getDay() + 7) % 7 || 7; return addDays(t0, e) }],
    [/\b(?:le )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/, (m) => { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : parse(t0).getFullYear(); let d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && !passe && iso(d) < t0) d = new Date(y + 1, +m[2] - 1, +m[1]); if (!m[3] && passe && iso(d) > t0) d = new Date(y - 1, +m[2] - 1, +m[1]); return iso(d) }],
    [/\ble (\d{1,2})\b(?! ?(?:da|dinars?|000))/, (m) => { const d = parse(t0); let c = new Date(d.getFullYear(), d.getMonth(), +m[1]); if (!passe && iso(c) < t0) c = new Date(d.getFullYear(), d.getMonth() + 1, +m[1]); if (passe && iso(c) > t0) c = new Date(d.getFullYear(), d.getMonth() - 1, +m[1]); return iso(c) }],
  ]
  const bas = sansAccent(texte)
  for (const [re, f] of regles) {
    const m = bas.match(re)
    if (m) return { date: f(m), reste: retirer(texte, m.index, m[0].length) }
  }
  return { date: null, reste: texte }
}

function extraireHeure(texte) {
  const bas = sansAccent(texte)
  const m = bas.match(/\b(?:a |vers )?(\d{1,2})\s?(?:h|:)\s?(\d{2})?\b/)
  if (!m || +m[1] > 23) return { heure: null, reste: texte }
  const heure = `${String(m[1]).padStart(2, '0')}:${m[2] || '00'}`
  return { heure, reste: retirer(texte, m.index, m[0].length) }
}

// Retire un morceau de texte en gardant les majuscules/accents d'origine
function retirer(texte, debut, longueur) {
  return (texte.slice(0, debut) + ' ' + texte.slice(debut + longueur)).replace(/\s+/g, ' ').trim()
}

function extraireMontant(texte) {
  const bas = sansAccent(texte)
  const m = bas.match(/(\d[\d\s.]*\d|\d)\s*(k\b|mille\b|da\b|dinars?\b)?/)
  if (!m) return { montant: null, reste: texte }
  let n = Number(m[1].replace(/[\s.]/g, ''))
  if (m[2] === 'k' || m[2] === 'mille') n *= 1000
  return { montant: n, reste: retirer(texte, m.index, m[0].length) }
}

const trouver = (bas, table) => Object.entries(table).find(([, mots]) => mots.some((w) => new RegExp(`\\b${sansAccent(w)}\\b`).test(bas)))?.[0]

export function interpreter(phrase) {
  const texte = phrase.trim()
  if (!texte) return null
  const bas = sansAccent(texte)

  // Engagements : « prêté 5000 à Yacine », « Karim m'a prêté 10000 », « je dois 3000 à Sofiane »
  let m = bas.match(/(?:j'?ai )?prete\s+([\d\s.k]+(?:da)?)\s+a\s+([a-zÀ-ſ]+)/) || bas.match(/(?:j'?ai )?prete\s+a\s+([a-z]+)\s+([\d\s.k]+)/)
  if (m) {
    const nombre = /\d/.test(m[1]) ? m[1] : m[2]
    const qui = /\d/.test(m[1]) ? m[2] : m[1]
    return { type: 'engagement', sens: 'on_me_doit', personne: majuscule(qui), montant: extraireMontant(nombre).montant, ...datesEngagement(texte) }
  }
  m = bas.match(/([a-z]+)\s+m'?a\s+prete\s+([\d\s.k]+)/) || bas.match(/je dois\s+([\d\s.k]+)\s+a\s+([a-z]+)/)
  if (m) {
    const nombre = /\d/.test(m[1]) ? m[1] : m[2]
    const qui = /\d/.test(m[1]) ? m[2] : m[1]
    return { type: 'engagement', sens: 'je_dois', personne: majuscule(qui), montant: extraireMontant(nombre).montant, ...datesEngagement(texte) }
  }

  // Revenu
  const typeRevenu = trouver(bas, MOTS_REVENUS)
  const { montant, reste: sansMontant } = extraireMontant(texte)
  if (typeRevenu && montant) return { type: 'revenu', categorie: typeRevenu, montant }

  // Dépense : un montant + (un mot connu OU une phrase courte sans date)
  const cat = trouver(bas, MOTS_CATEGORIES)
  const { date, reste: sansDate } = extraireDate(sansMontant)
  if (montant && (cat || (!date && sansMontant.split(' ').length <= 3))) {
    const hier = /\bhier\b/.test(sansAccent(sansMontant))
    const note = sansMontant.replace(/\bhier\b/i, '').trim()
    return { type: 'depense', categorie: cat || 'divers', montant, note: majuscule(note) || null, date: hier ? addDays(today(), -1) : today() }
  }

  // Sinon : une tâche
  const d = extraireDate(texte)
  const h = extraireHeure(d.reste)
  const titre = h.reste.replace(/^(a|à)\s/i, '').replace(/\s+(a|à)$/i, '').trim()
  return { type: 'tache', titre: majuscule(titre || texte), date: d.date || (h.heure ? today() : addDays(today(), 1)), heure: h.heure }
}

// Dans « prêté … le 12/11 », la date est celle du prêt ; dans « … à rendre le 20 / pour le 20 / avant le 20 », c'est l'échéance.
function datesEngagement(texte) {
  const bas = sansAccent(texte)
  const coupe = bas.search(/\b(a rendre|pour le|avant le|jusqu'au|rembourse(r)? le|echeance)\b/)
  if (coupe >= 0) {
    const debut = extraireDate(texte.slice(0, coupe), true).date
    const echeance = extraireDate(texte.slice(coupe)).date
    return { date_debut: debut || today(), echeance: echeance || addDays(today(), 30) }
  }
  const { date } = extraireDate(texte, true)
  if (date && date > today()) return { date_debut: today(), echeance: date } // « dans 2 semaines » = échéance
  return { date_debut: date || today(), echeance: addDays(today(), 30) }
}

const majuscule = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
