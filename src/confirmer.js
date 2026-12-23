// Petit son + vibration à chaque confirmation (ajout, tâche faite, modification, suppression, annulation).
// Le son suit le téléphone : en silencieux ou en vibreur, il ne reste que la vibration (RappelsNatifs.java / CarnetNatifPlugin.java).
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import sonOk from './sons/ok.ogg'
import sonRetour from './sons/retour.ogg'

const Natif = registerPlugin('CarnetNatif')
const CLE = 'confirmations'
let choix = { son: true, vibration: true }
export const confirmationsPretes = Preferences.get({ key: CLE })
  .then(({ value }) => { if (value) choix = { ...choix, ...JSON.parse(value) } }).catch(() => {}).then(() => choix)
export const lireConfirmations = () => confirmationsPretes.then(() => choix)
export async function changerConfirmations(c) {
  choix = { ...choix, ...c }
  try { await Preferences.set({ key: CLE, value: JSON.stringify(choix) }) } catch {}
  return choix
}

const dernier = {}
/** genre : 'ok' (ajouté, fait, enregistré) ou 'retour' (annulé, supprimé). */
export function confirmer(genre = 'ok') {
  // Le geste et le message du bas se suivent de près : un seul son pour les deux
  const t = Date.now()
  if (t - (dernier[genre] || 0) < 900) return
  dernier[genre] = t
  if (!choix.son && !choix.vibration) return
  if (Capacitor.isNativePlatform()) { Natif.confirmer({ genre, ...choix }).catch(() => {}); return }
  if (choix.son) new Audio(genre === 'retour' ? sonRetour : sonOk).play().catch(() => {})
  if (choix.vibration) try { navigator.vibrate?.(genre === 'retour' ? 40 : [30, 60, 45]) } catch {}
}
