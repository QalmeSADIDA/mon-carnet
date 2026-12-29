// Données du Carnet : copie locale sur le téléphone + synchronisation avec Supabase.
// - Tout changement est d'abord appliqué localement (l'appli marche sans internet),
//   puis mis dans une file d'attente envoyée à Supabase dès que possible.
// - Claude écrit directement dans Supabase ; l'appli récupère ces lignes à chaque synchro.
import { createClient } from '@supabase/supabase-js'
import { useEffect, useState } from 'preact/hooks'
import { SUPABASE_URL, SUPABASE_KEY, DEMO } from './config.js'
import { exemple } from './demo.js'
import { today, addDays, prochaineDate, uid } from './logic.js'

// Réseau trop lent (2G) : on abandonne une demande restée sans réponse au lieu d'attendre sans fin ; elle sera refaite.
function fetchAvecDelai(url, options = {}) {
  const arret = new AbortController()
  const adresse = String(url?.url || url)
  const minuteur = setTimeout(() => arret.abort(), adresse.includes('/auth/') ? 20000 : 60000)
  if (options.signal?.aborted) arret.abort()
  options.signal?.addEventListener('abort', () => arret.abort())
  return fetch(url, { ...options, signal: arret.signal }).finally(() => clearTimeout(minuteur))
}

export const supabase = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  global: { fetch: fetchAvecDelai },
})

/**
 * Connexion gardée sur le téléphone, lue tout de suite, sans Internet.
 * Elle sert à ouvrir l'appli : Supabase, lui, attend le réseau pour renouveler la connexion (toutes les heures).
 * Si la connexion est vraiment refusée, Supabase l'efface d'ici et la page de connexion s'affiche.
 */
export function sessionGardee() {
  try {
    const s = JSON.parse(localStorage.getItem(`sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`))
    return s?.refresh_token ? s : null
  } catch { return null }
}

const TABLES = ['taches', 'engagements', 'mouvements', 'reports', 'sommeil', 'rapports', 'budgets', 'dhikr']
const K_CACHE = DEMO ? 'carnet_demo_v9' : 'carnet_cache'
const K_FILE = 'carnet_file_attente'

const lire = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def } catch { return def } }
const ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

let etat = lire(K_CACHE, null) || (DEMO ? exemple() : { taches: [], engagements: [], mouvements: [], reports: [], journal: [], sommeil: [], rapports: [], budgets: [], dhikr: [] })
if (!etat.journal) etat.journal = []
if (!etat.sommeil) etat.sommeil = []
if (!etat.rapports) etat.rapports = []
if (!etat.budgets) etat.budgets = []
if (!etat.dhikr) etat.dhikr = []
let file = lire(K_FILE, [])
let infos = { synchro: null, enLigne: true, enCours: false, erreur: null }
const abonnes = new Set()

function publier() {
  ecrire(K_CACHE, etat)
  abonnes.forEach((f) => f())
}

export function useCarnet() {
  const [, setN] = useState(0)
  useEffect(() => { const f = () => setN((n) => n + 1); abonnes.add(f); return () => abonnes.delete(f) }, [])
  return { ...etat, infos }
}
export const getEtat = () => etat
export const onChange = (f) => { abonnes.add(f); return () => abonnes.delete(f) }

// ---------- Écriture ----------
function appliquer(table, ligne) {
  const liste = etat[table]
  const i = liste.findIndex((x) => x.id === ligne.id)
  const fusion = i >= 0 ? { ...liste[i], ...ligne } : ligne
  etat = { ...etat, [table]: i >= 0 ? liste.map((x, j) => (j === i ? fusion : x)) : [...liste, fusion] }
  return fusion
}

export function enregistrer(table, ligne) {
  const l = { ...ligne, id: ligne.id || uid(), updated_at: new Date().toISOString() }
  if (!l.created_at) l.created_at = l.updated_at
  const complet = appliquer(table, l)
  publier()
  if (!DEMO) {
    file.push({ table, ligne: nettoyer(complet) })
    ecrire(K_FILE, file)
    envoyer()
  }
  return complet
}

// On n'envoie jamais user_id : la base le remplit toute seule.
function nettoyer(l) { const { user_id, ...reste } = l; return reste }

let envoiEnCours = null
async function envoyer() {
  if (DEMO || !supabase) return
  if (envoiEnCours) return envoiEnCours
  envoiEnCours = (async () => {
    while (file.length) {
      const { table, ligne } = file[0]
      const { error } = await supabase.from(table).upsert(ligne)
      if (error) { infos = { ...infos, enLigne: false, erreur: error.message }; publier(); break }
      file.shift(); ecrire(K_FILE, file)
    }
  })()
  try { await envoiEnCours } finally { envoiEnCours = null }
}

// ---------- Lecture depuis Supabase ----------
// Une seule lecture à la fois : sur un réseau lent, elles s'empileraient et le bloqueraient encore plus.
let synchroEnCours = null
export function synchroniser() {
  if (DEMO || !supabase) return Promise.resolve()
  if (!synchroEnCours) synchroEnCours = toutLire().catch(() => {}).finally(() => { synchroEnCours = null })
  return synchroEnCours
}
async function toutLire() {
  const { data: s } = await supabase.auth.getSession()
  if (!s?.session) {
    if (sessionGardee()) { infos = { ...infos, enLigne: false }; publier() } // toujours connecté, mais pas de réseau
    return
  }
  infos = { ...infos, enCours: true }; publier()
  try {
    await envoyer()
    const res = await Promise.all(TABLES.map((t) => supabase.from(t).select('*').eq('supprime', false)))
    const err = res.find((r) => r.error)
    if (err) throw err.error
    const nouveau = {}
    TABLES.forEach((t, i) => { nouveau[t] = res[i].data })
    // Historique (écrit par la base elle-même) : les 1 000 derniers événements
    const j = await supabase.from('journal').select('*').order('quand', { ascending: false }).limit(1000)
    nouveau.journal = j.error ? etat.journal || [] : j.data
    // Les changements pas encore envoyés gardent la priorité
    for (const op of file) {
      const liste = nouveau[op.table]
      const i = liste.findIndex((x) => x.id === op.ligne.id)
      if (i >= 0) liste[i] = { ...liste[i], ...op.ligne }; else liste.push(op.ligne)
    }
    etat = nouveau
    infos = { synchro: new Date(), enLigne: true, enCours: false, erreur: null }
  } catch (e) {
    infos = { ...infos, enLigne: false, enCours: false, erreur: e.message || String(e) }
  }
  publier()
}

let canal = null
export function ecouterTempsReel() {
  if (DEMO || !supabase || canal) return
  canal = supabase.channel('carnet')
  ;[...TABLES, 'journal'].forEach((t) => canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => planifierSynchro()))
  canal.subscribe()
}
let minuterie = null
function planifierSynchro() { clearTimeout(minuterie); minuterie = setTimeout(() => (synchroEnCours ? synchroEnCours.then(synchroniser) : synchroniser()), 800) }

export function viderCache() { localStorage.removeItem(K_CACHE); localStorage.removeItem(K_FILE); etat = { taches: [], engagements: [], mouvements: [], reports: [], journal: [], sommeil: [], rapports: [], budgets: [], dhikr: [] }; file = []; publier() }

// ---------- Actions du Carnet ----------
export function ajouterTache(t) { return enregistrer('taches', { statut: 'a_faire', nb_reports: 0, rappel_avant_min: 60, par_claude: false, supprime: false, ...t }) }

const depenseDeTache = (t) => etat.mouvements.find((m) => m.tache_id === t.id && m.type === 'depense' && !m.supprime)

export function marquerFait(t, quand) {
  // quand : heure réelle de la coche (ex. cochée sur le widget avant d'ouvrir l'appli)
  enregistrer('taches', { id: t.id, statut: 'fait', fait_le: quand || new Date().toISOString() })
  // Tâche avec un montant prévu : l'argent part tout seul (une seule fois), au jour où elle a été faite
  if (Number(t.montant_prevu) > 0 && !depenseDeTache(t)) {
    const d = new Date(quand || Date.now())
    const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    ajouterMouvement({ type: 'depense', montant: Number(t.montant_prevu), categorie: t.categorie || 'divers', date: jour, tache_id: t.id, note: t.titre })
  }
  if (t.repetition) {
    // La tâche revient : on crée la prochaine occurrence
    const { id, created_at, updated_at, fait_le, user_id, ...modele } = t
    ajouterTache({ ...modele, ...heureOrigine(t), date: prochaineDate(t), nb_reports: 0, statut: 'a_faire', par_claude: false })
  }
}

// Remettre en cours une tâche cochée par erreur (dans l'appli ou sur le widget)
export function remettreEnCours(t) {
  enregistrer('taches', { id: t.id, statut: 'a_faire', fait_le: null })
  // L'argent retiré par cette tâche revient
  const depense = depenseDeTache(t)
  if (depense) enregistrer('mouvements', { id: depense.id, supprime: true })
  if (t.repetition) {
    // Retirer la copie suivante créée automatiquement quand la tâche a été cochée
    const depuis = t.fait_le ? new Date(t.fait_le).getTime() - 2 * 60 * 1000 : 0
    const copie = etat.taches.find((x) => x.id !== t.id && !x.supprime && x.statut === 'a_faire' && x.titre === t.titre && x.repetition === t.repetition && new Date(x.created_at).getTime() >= depuis)
    if (copie) enregistrer('taches', { id: copie.id, supprime: true })
  }
}

// Fixer le budget du mois en cours (remplace celui du mois s'il existe déjà)
export function fixerBudget(mode, montant, mois = today().slice(0, 7)) {
  const existant = (etat.budgets || []).find((b) => !b.supprime && b.mois === mois)
  return enregistrer('budgets', { id: existant?.id, mois, mode, montant: Number(montant), par_claude: false, supprime: false })
}

export function garderTache(t) { /* "On garde" : rien à changer, la tâche reste prévue */ return t }

export function reporter(t, nouvelleDate, raison) {
  enregistrer('reports', { tache_id: t.id, ancienne_date: t.date, nouvelle_date: nouvelleDate, raison, supprime: false })
  enregistrer('taches', { id: t.id, date: nouvelleDate, nb_reports: (t.nb_reports || 0) + 1, ...heureOrigine(t) })
}

// ---------- Reporter de quelques minutes ----------
// L'heure d'origine est gardée dans « avant_report » : elle revient pour un autre jour ou pour la prochaine répétition.
const heureOrigine = (t) => (t.avant_report ? { ...t.avant_report, avant_report: null } : {})

/** Nouvelle heure = maintenant + X minutes (ou l'heure prévue + X minutes si elle n'est pas encore passée). */
export function heureReportee(t, minutes) {
  const prevue = t.date && t.heure ? new Date(`${t.date}T${t.heure.slice(0, 5)}`) : null
  const base = prevue && prevue > new Date() ? prevue.getTime() : Date.now() + 59000 // jamais moins que le délai choisi
  const d = new Date(base + minutes * 60000)
  const p = (n) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, heure: `${p(d.getHours())}:${p(d.getMinutes())}` }
}
export function reporterMinutes(t, minutes) {
  const { date, heure } = heureReportee(t, minutes)
  return reporterVers(t, date, heure)
}
export function reporterVers(t, date, heure) {
  const origine = t.avant_report || { heure: t.heure || null, rappel_avant_min: t.rappel_avant_min ?? 60 }
  // Le rappel sonne pile à la nouvelle heure ; ce petit délai ne compte pas comme un vrai report
  enregistrer('taches', { id: t.id, date, heure: `${heure}:00`, rappel_avant_min: 0, avant_report: origine })
  return heure
}

/** « Annuler » depuis un rappel : la tâche disparaît ; si elle se répète, seule cette fois est annulée. */
export function annulerTache(t) {
  if (t.repetition) {
    const { id, created_at, updated_at, fait_le, user_id, ...modele } = t
    ajouterTache({ ...modele, ...heureOrigine(t), date: prochaineDate(t), nb_reports: 0, statut: 'a_faire', par_claude: false })
  }
  supprimer('taches', t)
}

export function supprimer(table, ligne) { enregistrer(table, { id: ligne.id, supprime: true }) }

export function ajouterMouvement(m) { return enregistrer('mouvements', { date: today(), par_claude: false, supprime: false, ...m }) }

export function ajouterEngagement(e, argentBouge) {
  const eng = enregistrer('engagements', { statut: 'en_cours', par_claude: false, supprime: false, ...e })
  if (argentBouge && Number(e.montant) > 0 && e.sens !== 'promesse') {
    ajouterMouvement({ type: e.sens === 'je_dois' ? 'pret_recu' : 'pret_donne', montant: Number(e.montant), engagement_id: eng.id, date: e.date_debut || today(), note: `${e.sens === 'je_dois' ? 'Prêt reçu de' : 'Prêt donné à'} ${e.personne}` })
  }
  return eng
}

// Changer la date du prêt (et celle du mouvement d'argent qui va avec)
export function changerDateDebut(e, date) {
  enregistrer('engagements', { id: e.id, date_debut: date })
  const pret = etat.mouvements.find((m) => m.engagement_id === e.id && !m.supprime && (m.type === 'pret_recu' || m.type === 'pret_donne'))
  if (pret) enregistrer('mouvements', { id: pret.id, date })
}

export function reglerEngagement(e) {
  enregistrer('engagements', { id: e.id, statut: 'regle', regle_le: new Date().toISOString() })
  const reste = Number(e.montant || 0) - Number(e.rembourse || 0)
  if (reste > 0 && e.sens !== 'promesse') {
    ajouterMouvement({ type: e.sens === 'je_dois' ? 'remboursement_paye' : 'remboursement_recu', montant: reste, engagement_id: e.id, note: `${e.sens === 'je_dois' ? 'Rendu à' : 'Rendu par'} ${e.personne}` })
  }
}

export function reporterEngagement(e, jours) { enregistrer('engagements', { id: e.id, echeance: addDays(e.echeance || today(), jours) }) }

// ---------- 🆕 Proposition 3 : annuler la dernière action ----------
// On prend une « photo » des données avant l'action ; « Annuler » remet les lignes comme avant.
export function instantane() { return JSON.parse(JSON.stringify(etat)) }
export function restaurer(photo) {
  // « Annuler » ne touche qu'aux tâches et à l'argent (pas au sommeil ni aux rapports, écrits automatiquement)
  for (const table of ['taches', 'engagements', 'mouvements', 'reports']) {
    const avant = new Map(photo[table].map((l) => [l.id, l]))
    for (const ligne of etat[table]) {
      const ancienne = avant.get(ligne.id)
      if (!ancienne) enregistrer(table, { id: ligne.id, supprime: true })
      else if (JSON.stringify(ancienne) !== JSON.stringify(ligne)) enregistrer(table, ancienne)
    }
  }
}

// ---------- 🆕 Proposition 6 : remboursement partiel ----------
export function rembourserPartiel(e, montant) {
  const deja = Number(e.rembourse || 0) + Number(montant)
  const fini = e.montant && deja >= Number(e.montant)
  enregistrer('engagements', { id: e.id, rembourse: deja, ...(fini ? { statut: 'regle', regle_le: new Date().toISOString() } : {}) })
  ajouterMouvement({ type: e.sens === 'je_dois' ? 'remboursement_paye' : 'remboursement_recu', montant: Number(montant), engagement_id: e.id, note: `${e.sens === 'je_dois' ? 'Rendu à' : 'Rendu par'} ${e.personne} (partiel)` })
}

// Modifier un engagement (et le montant du prêt d'origine s'il change)
export function modifierEngagement(e, champs) {
  enregistrer('engagements', { id: e.id, ...champs })
  const pret = etat.mouvements.find((m) => m.engagement_id === e.id && !m.supprime && (m.type === 'pret_recu' || m.type === 'pret_donne'))
  if (pret) enregistrer('mouvements', { id: pret.id, ...(champs.montant ? { montant: Number(champs.montant) } : {}), ...(champs.date_debut ? { date: champs.date_debut } : {}) })
}
// Supprimer un engagement saisi par erreur, avec l'argent qui y est lié (pour que le total reste juste)
export function supprimerEngagement(e) {
  enregistrer('engagements', { id: e.id, supprime: true })
  for (const m of etat.mouvements.filter((m) => m.engagement_id === e.id && !m.supprime)) enregistrer('mouvements', { id: m.id, supprime: true })
}

// ---------- Modifier / supprimer une ligne d'argent ----------
// Si c'est un remboursement lié à un engagement, on corrige aussi le « déjà rendu » de l'engagement.
function ajusterRembourse(m, difference) {
  if (!m.engagement_id || !['remboursement_paye', 'remboursement_recu'].includes(m.type) || !difference) return
  const e = etat.engagements.find((x) => x.id === m.engagement_id)
  if (!e) return
  const rembourse = Math.max(0, Number(e.rembourse || 0) + difference)
  const regle = e.montant && rembourse >= Number(e.montant)
  enregistrer('engagements', { id: e.id, rembourse, statut: regle ? 'regle' : 'en_cours', regle_le: regle ? e.regle_le || new Date().toISOString() : null })
}
export function modifierMouvement(m, champs) {
  if (champs.montant != null) ajusterRembourse(m, Number(champs.montant) - Number(m.montant))
  enregistrer('mouvements', { id: m.id, ...champs })
}
export function supprimerMouvement(m) {
  ajusterRembourse(m, -Number(m.montant))
  enregistrer('mouvements', { id: m.id, supprime: true })
}
