// Pont vers Android : widget « Tâches du jour » et réglage batterie.
// Le code Android est dans android/app/src/main/java/dz/mahmoud/moncarnet/ (WidgetTaches, CarnetNatifPlugin).
import { registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { App as AppCap } from '@capacitor/app'
import { natif } from './notifs.js'
import { today, addDays } from './logic.js'
import { getEtat, marquerFait, remettreEnCours, reporterVers, annulerTache } from './store.js'

const Natif = registerPlugin('CarnetNatif')
const K_DONNEES = 'widget_donnees' // liste des tâches lue par le widget
const K_FAITS = 'widget_faits' //     tâches cochées sur le widget, pas encore enregistrées
const K_DEFAITS = 'widget_defaits' // tâches faites, remises en cours depuis le widget
const K_REPONSES = 'rappels_reponses' // réponses données sur une notification « insister » (reporter, annuler)
const K_STYLE = 'widget_style' //   couleur de fond du widget

// Date locale (AAAA-MM-JJ) d'un instant ISO
const jourLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// Bouton ＋ du widget : il ouvre le lien « dz.mahmoud.moncarnet://ajouter »
export async function surLienWidget(cb) {
  if (!natif) return
  // dz.mahmoud.moncarnet://ajouter (bouton ＋ du widget) ou dz.mahmoud.moncarnet://ecran/bilan (toucher un rappel)
  const traiter = (url) => {
    if (!url) return
    if (url.includes('ajouter')) cb('ajouter')
    else if (url.includes('ecran/')) cb(url.split('ecran/')[1].split(/[?#]/)[0])
  }
  try { const r = await AppCap.getLaunchUrl(); traiter(r?.url) } catch {}
  AppCap.addListener('appUrlOpen', (e) => traiter(e.url))
}

const lireListe = async (cle) => {
  const { value } = await Preferences.get({ key: cle })
  try { return value ? JSON.parse(value) : [] } catch { return [] }
}

// Envoie au widget les tâches à faire (en retard + 14 prochains jours) puis le redessine
let derniereCopie = ''
export async function majWidget(etat = getEtat()) {
  if (!natif) return
  try {
    const auj = today()
    const limite = addDays(auj, 14)
    const aFaire = etat.taches
      .filter((t) => !t.supprime && t.statut === 'a_faire' && t.date && t.date <= limite)
      .sort((a, b) => (a.date + (a.heure || '99')).localeCompare(b.date + (b.heure || '99')))
      .slice(0, 200)
      .map((t) => ({ id: t.id, titre: t.titre, date: t.date, heure: t.heure ? t.heure.slice(0, 5) : '' }))
    // Les tâches faites aujourd'hui restent visibles sur le widget, barrées (comme TickTick / Google Tasks)
    const faites = etat.taches
      .filter((t) => !t.supprime && t.statut === 'fait' && t.fait_le && jourLocal(t.fait_le) === auj)
      .slice(0, 10)
      .map((t) => ({ id: t.id, titre: t.titre, date: auj, heure: t.heure ? t.heure.slice(0, 5) : '', fait: true }))
    const taches = [...aFaire, ...faites]
    const copie = JSON.stringify(taches)
    if (copie === derniereCopie) return // rien n'a changé pour le widget
    derniereCopie = copie
    await Preferences.set({ key: K_DONNEES, value: JSON.stringify({ maj: new Date().toISOString(), taches }) })
    await Natif.rafraichirWidget()
  } catch (e) {
    console.warn('Widget :', e)
  }
}

// Les tâches cochées sur le widget deviennent « faites » pour de vrai (Supabase, historique, répétitions)
let enCours = null // une seule application à la fois (sinon une tâche répétée reviendrait deux fois)
export function appliquerCochesWidget() {
  if (!natif) return Promise.resolve(0)
  if (!enCours) enCours = appliquer().finally(() => { enCours = null })
  return enCours
}
async function appliquer() {
  try {
    // 1. Tâches remises en cours depuis le widget
    const defaits = await lireListe(K_DEFAITS)
    if (defaits.length) {
      for (const d of defaits) {
        const t = getEtat().taches.find((x) => x.id === d.id)
        if (t && !t.supprime && t.statut === 'fait') remettreEnCours(t)
      }
      const traitesD = new Set(defaits.map((d) => d.id))
      const resteD = (await lireListe(K_DEFAITS)).filter((d) => !traitesD.has(d.id))
      if (resteD.length) await Preferences.set({ key: K_DEFAITS, value: JSON.stringify(resteD) })
      else await Preferences.remove({ key: K_DEFAITS })
      derniereCopie = ''
    }
    // 2. Réponses données sur une notification insistante
    const reponses = await lireListe(K_REPONSES)
    if (reponses.length) {
      for (const r of reponses) {
        const t = getEtat().taches.find((x) => x.id === r.id)
        if (!t || t.supprime || t.statut !== 'a_faire') continue
        if (r.quoi === 'annuler') annulerTache(t)
        else { const d = new Date(r.at); reporterVers(t, jourLocal(r.at), `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`) }
      }
      const vues = new Set(reponses.map((r) => r.id + r.at))
      const resteR = (await lireListe(K_REPONSES)).filter((r) => !vues.has(r.id + r.at))
      if (resteR.length) await Preferences.set({ key: K_REPONSES, value: JSON.stringify(resteR) })
      else await Preferences.remove({ key: K_REPONSES })
      derniereCopie = ''
    }
    // 3. Tâches cochées sur le widget
    const coches = await lireListe(K_FAITS)
    if (!coches.length) { if (defaits.length || reponses.length) await majWidget(); return 0 }
    let n = 0
    for (const c of coches) {
      const t = getEtat().taches.find((x) => x.id === c.id)
      if (t && !t.supprime && t.statut === 'a_faire') { marquerFait(t, c.quand); n++ }
    }
    // Le widget a pu ajouter une coche pendant ce temps : on ne retire que celles traitées
    const traites = new Set(coches.map((c) => c.id))
    const reste = (await lireListe(K_FAITS)).filter((c) => !traites.has(c.id))
    if (reste.length) await Preferences.set({ key: K_FAITS, value: JSON.stringify(reste) })
    else await Preferences.remove({ key: K_FAITS })
    derniereCopie = ''
    await majWidget()
    return n
  } catch (e) {
    console.warn('Coches du widget :', e)
    return 0
  }
}

// Optimisation de batterie : si Android peut « endormir » l'appli, les rappels peuvent ne pas sonner écran verrouillé
export async function batterieLibre() {
  if (!natif) return true
  try { return (await Natif.etatBatterie()).libre } catch { return true }
}
export async function demanderBatterie() { if (natif) try { await Natif.demanderBatterie() } catch {} }
// Tâches « insister » : essai de la sonnerie, et droit d'afficher l'écran d'alarme (Android 14+)
export async function essayerSonnerie(secondes) { if (natif) try { await Natif.testSonnerie({ secondes }) } catch {} }
export async function pleinEcranPermis() { if (!natif) return true; try { return (await Natif.etatPleinEcran()).ok } catch { return true } }
export async function demanderPleinEcran() { if (natif) try { await Natif.demanderPleinEcran() } catch {} }
export async function reglagesAppli() { if (natif) try { await Natif.reglagesAppli() } catch {} }

// ---------- Couleur de fond du widget (Réglages) ----------
export const COULEURS_WIDGET = [
  { id: '#FFFFFF', nom: 'Blanc' }, { id: '#F4F3EF', nom: 'Crème' }, { id: '#1D2321', nom: 'Noir' },
  { id: '#1F7A5C', nom: 'Vert' }, { id: '#23324A', nom: 'Nuit' }, { id: '#F7E6E5', nom: 'Rose pâle' },
  { id: '#E6EEF8', nom: 'Bleu pâle' },
]
// Style du widget : { fond: '#RRGGBB', opacite: 0-100, texte: police du texte, arabe: police du dhikr }
export function styleWidget() {
  try {
    const brut = localStorage.getItem(K_STYLE)
    const defaut = { fond: '#FFFFFF', opacite: 100, texte: 'inter', arabe: 'ruqaa' }
    if (!brut) return defaut
    if (brut.startsWith('{')) return { ...defaut, ...JSON.parse(brut) }
    return { ...defaut, fond: brut } // ancien format (couleur seule)
  } catch { return { fond: '#FFFFFF', opacite: 100, texte: 'inter', arabe: 'ruqaa' } }
}
export async function changerStyleWidget(style) {
  try { localStorage.setItem(K_STYLE, JSON.stringify(style)) } catch {}
  if (!natif) return
  try {
    await Preferences.set({ key: K_STYLE, value: JSON.stringify(style) })
    await Natif.rafraichirWidget()
  } catch (e) { console.warn('Fond du widget :', e) }
}
