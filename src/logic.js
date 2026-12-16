// Règles du Carnet : dates, catégories, calculs d'argent.
// Tout ce qui est "métier" est ici, pour pouvoir le relire facilement.

export const CATEGORIES = [
  { id: 'courses', label: 'Courses', emoji: '🛒' },
  { id: 'sorties', label: 'Cafés & sorties', emoji: '☕' },
  { id: 'transport', label: 'Transport', emoji: '🚗' },
  { id: 'logement', label: 'Logement & factures', emoji: '🏠' },
  { id: 'telephone', label: 'Téléphone & internet', emoji: '📱' },
  { id: 'famille', label: 'Famille', emoji: '👨‍👩‍👧' },
  { id: 'sante', label: 'Santé', emoji: '💊' },
  { id: 'habits', label: 'Habits & achats', emoji: '👕' },
  { id: 'abonnements', label: 'Abonnements', emoji: '🔁' },
  { id: 'divers', label: 'Divers', emoji: '📦' },
]

export const REVENUS = [
  { id: 'salaire', label: 'Salaire', emoji: '💼' },
  { id: 'prime', label: 'Prime', emoji: '🎁' },
  { id: 'cote', label: 'Travail à côté', emoji: '🛠️' },
  { id: 'autre', label: 'Autre', emoji: '➕' },
]

export const RAISONS = ["Pas eu le temps", "J'attends quelqu'un", "Pas l'argent", 'Oublié']

export const SENS = {
  je_dois: { label: 'Je dois', emoji: '🔴', court: 'Je dois à', debut: "M'a donné l'argent le", debutCourt: 'Reçu le' },
  on_me_doit: { label: 'On me doit', emoji: '🟢', court: 'Me doit', debut: "Je lui ai donné l'argent le", debutCourt: 'Prêté le' },
  promesse: { label: 'Promesse', emoji: '🤝', court: 'Promesse', debut: 'Promis le', debutCourt: 'Promis le' },
}

export const ENTREES = ['depart', 'revenu', 'pret_recu', 'remboursement_recu']

export const cat = (id) => CATEGORIES.find((c) => c.id === id) || { id, label: id || 'Sans catégorie', emoji: '•' }
export const rev = (id) => REVENUS.find((c) => c.id === id) || REVENUS[3]

// ---------- Dates (format AAAA-MM-JJ, heure locale) ----------
const pad = (n) => String(n).padStart(2, '0')
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const today = () => iso(new Date())
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const addMonths = (s, n, jour) => {
  const d = parse(s)
  const j = jour || d.getDate()
  const cible = new Date(d.getFullYear(), d.getMonth() + n, 1)
  const dernier = new Date(cible.getFullYear(), cible.getMonth() + 1, 0).getDate()
  cible.setDate(Math.min(j, dernier))
  return iso(cible)
}
export const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000)

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']
export const JOURS_LONGS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi']
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const MOIS_LONGS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre']

export function fmtDate(s) {
  if (!s) return 'Sans date'
  const t = today()
  if (s === t) return "Aujourd'hui"
  if (s === addDays(t, 1)) return 'Demain'
  if (s === addDays(t, -1)) return 'Hier'
  const d = parse(s)
  return `${JOURS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}
// « 12 novembre » (ou « 12 novembre 2025 » si ce n'est pas cette année) — pour les messages
export function fmtDateLongue(s) {
  if (!s) return ''
  const d = parse(s)
  const annee = d.getFullYear() !== parse(today()).getFullYear() ? ` ${d.getFullYear()}` : ''
  return `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS_LONGS[d.getMonth()].toLowerCase()}${annee}`
}
export const fmtMois = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MOIS[m - 1]} ${String(y).slice(2)}` }
export const fmtHeure = (h) => (h ? h.slice(0, 5).replace(':', ' h ') : '')

// Prochain vendredi (le week-end en Algérie : vendredi-samedi)
export function prochainWeekend(depuis = today()) {
  const d = parse(depuis)
  const ecart = (5 - d.getDay() + 7) % 7 || 7
  return addDays(depuis, ecart)
}

// ---------- Argent ----------
export const fmtDA = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')} DA`
export const signe = (m) => (ENTREES.includes(m.type) ? 1 : -1)
export const total = (mouvements) => mouvements.reduce((s, m) => s + signe(m) * Number(m.montant), 0)

// ---------- Tâches qui se répètent ----------
export function libelleRepetition(t) {
  switch (t.repetition) {
    case 'jour': return 'Chaque jour'
    case 'semaine': return `Chaque ${JOURS_LONGS[t.repetition_valeur ?? 0].toLowerCase()}`
    case 'mois': return `Chaque mois, le ${t.repetition_valeur}`
    case 'annee': return 'Chaque année'
    case 'x_jours': return `Tous les ${t.repetition_valeur} jours`
    default: return ''
  }
}

export function prochaineDate(t) {
  const base = t.date || today()
  switch (t.repetition) {
    case 'jour': return addDays(base, 1)
    case 'semaine': {
      const cible = t.repetition_valeur ?? parse(base).getDay()
      const ecart = (cible - parse(base).getDay() + 7) % 7 || 7
      return addDays(base, ecart)
    }
    case 'mois': return addMonths(base, 1, t.repetition_valeur)
    case 'annee': return addMonths(base, 12)
    case 'x_jours': return addDays(base, Math.max(1, t.repetition_valeur || 1))
    default: return null
  }
}

// Première date d'une tâche répétée (si l'utilisateur n'a pas choisi de date)
export function premiereDate(rep, val) {
  const t = today()
  if (rep === 'semaine') { const e = (val - parse(t).getDay() + 7) % 7; return addDays(t, e) }
  if (rep === 'mois') { const d = parse(t); return d.getDate() <= val ? addMonths(iso(new Date(d.getFullYear(), d.getMonth(), 1)), 0, val) : addMonths(t, 1, val) }
  return t
}

// ---------- Regroupements pour l'écran "Aujourd'hui" ----------
export function tachesActives(taches) {
  return taches.filter((t) => !t.supprime && t.statut === 'a_faire')
}

export function trierTaches(a, b) {
  return (a.date || '9999').localeCompare(b.date || '9999') || (a.heure || '99').localeCompare(b.heure || '99') || a.titre.localeCompare(b.titre)
}

// ---------- Tableau de bord ----------
export function periode(id, debutPerso, finPerso) {
  const t = today()
  const d = parse(t)
  if (id === 'mois') return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), t]
  if (id === 'mois_dernier') return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))]
  if (id === 'annee') return [`${d.getFullYear()}-01-01`, t]
  return [debutPerso || t, finPerso || t]
}

export function statsPeriode(mouvements, debut, fin) {
  const dans = mouvements.filter((m) => !m.supprime && m.date >= debut && m.date <= fin)
  const depenses = dans.filter((m) => m.type === 'depense')
  const revenus = dans.filter((m) => m.type === 'revenu')
  const parCat = {}
  for (const m of depenses) parCat[m.categorie || 'divers'] = (parCat[m.categorie || 'divers'] || 0) + Number(m.montant)
  return {
    entrees: revenus.reduce((s, m) => s + Number(m.montant), 0),
    sorties: depenses.reduce((s, m) => s + Number(m.montant), 0),
    parCategorie: Object.entries(parCat).map(([id, montant]) => ({ ...cat(id), montant })).sort((a, b) => b.montant - a.montant),
    depenses,
  }
}

export function evolutionMensuelle(mouvements, nbMois = 6) {
  const d = parse(today())
  const res = []
  for (let i = nbMois - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1)
    const ym = `${m.getFullYear()}-${pad(m.getMonth() + 1)}`
    const du = mouvements.filter((x) => !x.supprime && x.date.startsWith(ym))
    res.push({
      ym,
      entrees: du.filter((x) => x.type === 'revenu').reduce((s, x) => s + Number(x.montant), 0),
      sorties: du.filter((x) => x.type === 'depense').reduce((s, x) => s + Number(x.montant), 0),
    })
  }
  return res
}

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16) }))

// ---------- 🆕 Proposition 4 : dépenses favorites ----------
// Les dépenses que tu refais souvent (même catégorie + même montant) deviennent des boutons en un geste.
export function depensesFavorites(mouvements, max = 4) {
  const compte = new Map()
  for (const m of mouvements) {
    if (m.supprime || m.type !== 'depense') continue
    const cle = `${m.categorie}|${Number(m.montant)}`
    const c = compte.get(cle) || { categorie: m.categorie, montant: Number(m.montant), note: m.note, fois: 0 }
    c.fois++
    compte.set(cle, c)
  }
  return [...compte.values()].filter((c) => c.fois >= 2).sort((a, b) => b.fois - a.fois).slice(0, max)
}

// ---------- 🆕 Proposition 5 : combien je peux dépenser par jour ----------
// (argent disponible − ce que je dois rendre avant la fin du mois) ÷ jours restants jusqu'au 1er
export function resteParJour(mouvements, engagements) {
  const t = parse(today())
  const finMois = iso(new Date(t.getFullYear(), t.getMonth() + 1, 0))
  const jours = diffDays(today(), finMois) + 1
  const dispo = total(mouvements.filter((m) => !m.supprime))
  const aRendre = engagements
    .filter((e) => !e.supprime && e.statut === 'en_cours' && e.sens === 'je_dois' && e.echeance && e.echeance <= finMois)
    .reduce((s, e) => s + Number(e.montant || 0) - Number(e.rembourse || 0), 0)
  return { parJour: Math.max(0, (dispo - aRendre) / jours), jours, aRendre, dispo }
}

// ---------- 🆕 Proposition 9 : série de bilans du soir ----------
const K_BILANS = 'carnet_bilans_faits'
export function bilansFaits() { try { return JSON.parse(localStorage.getItem(K_BILANS)) || [] } catch { return [] } }
export function noterBilanFait() {
  const l = bilansFaits()
  if (!l.includes(today())) { l.push(today()); try { localStorage.setItem(K_BILANS, JSON.stringify(l.slice(-400))) } catch {} }
}
export function serieBilans() {
  const faits = new Set(bilansFaits())
  let n = 0
  let d = faits.has(today()) ? today() : addDays(today(), -1)
  while (faits.has(d)) { n++; d = addDays(d, -1) }
  return n
}
