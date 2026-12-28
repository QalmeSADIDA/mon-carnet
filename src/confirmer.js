// Petit son + vibration à chaque confirmation (ajout, tâche faite, modification, suppression, annulation).
// Le son suit le téléphone : en silencieux ou en vibreur, il ne reste que la vibration (RappelsNatifs.java / CarnetNatifPlugin.java).
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import sonOk from './sons/ok.ogg'
import sonRetour from './sons/retour.ogg'
import sonOnglet from './sons/onglet.ogg'

const Natif = registerPlugin('CarnetNatif')
const CLE = 'confirmations'
let choix = { son: true, vibration: true, onglet: true }
const SONS = { ok: sonOk, retour: sonRetour, onglet: sonOnglet }
const VIBRATIONS = { ok: [30, 60, 45], retour: 40, onglet: 12 }
export const confirmationsPretes = Preferences.get({ key: CLE })
  .then(({ value }) => { if (value) choix = { ...choix, ...JSON.parse(value) } }).catch(() => {}).then(() => choix)
export const lireConfirmations = () => confirmationsPretes.then(() => choix)
export async function changerConfirmations(c) {
  choix = { ...choix, ...c }
  try { await Preferences.set({ key: CLE, value: JSON.stringify(choix) }) } catch {}
  return choix
}

const dernier = {}
/** genre : 'ok' (ajouté, fait, enregistré) 'retour' (annulé, supprimé) ou 'onglet' (changement d'onglet, très discret). */
export function confirmer(genre = 'ok') {
  // Le geste et le message du bas se suivent de près : un seul son pour les deux
  const t = Date.now()
  if (t - (dernier[genre] || 0) < (genre === 'onglet' ? 60 : 900)) return
  dernier[genre] = t
  if (!choix.son && !choix.vibration) return
  if (genre === 'onglet' && !choix.onglet) return
  if (Capacitor.isNativePlatform()) { Natif.confirmer({ genre, son: choix.son, vibration: choix.vibration }).catch(() => {}); return }
  if (choix.son) new Audio(SONS[genre]).play().catch(() => {})
  if (choix.vibration) try { navigator.vibrate?.(VIBRATIONS[genre]) } catch {}
}
