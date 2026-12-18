// Pont vers Android : widget « Tâches du jour » et réglage batterie.
// Le code Android est dans android/app/src/main/java/dz/mahmoud/moncarnet/ (WidgetTaches, CarnetNatifPlugin).
import { registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { App as AppCap } from '@capacitor/app'
import { natif } from './notifs.js'
import { today, addDays } from './logic.js'
import { getEtat, marquerFait } from './store.js'

const Natif = registerPlugin('CarnetNatif')
const K_DONNEES = 'widget_donnees' // liste des tâches lue par le widget
const K_FAITS = 'widget_faits' //     tâches cochées sur le widget, pas encore enregistrées

// Date locale (AAAA-MM-JJ) d'un instant ISO
const jourLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

// Bouton ＋ du widget : il ouvre le lien « dz.mahmoud.moncarnet://ajouter »
export async function surLienWidget(cb) {
  if (!natif) return
  const traiter = (url) => { if (url && url.includes('ajouter')) cb('ajouter') }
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
      .map((t) => ({ id: t.id, titre: t.titre, date: auj, heure: '', fait: true }))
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
    const coches = await lireListe(K_FAITS)
    if (!coches.length) return 0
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
export async function reglagesAppli() { if (natif) try { await Natif.reglagesAppli() } catch {} }
