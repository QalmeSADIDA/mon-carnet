// Verrouillage à l'ouverture, avec 5 minutes de grâce. Au choix dans Réglages → Compte :
// 'empreinte' (par défaut), 'visage' ou 'aucun'. Le code du téléphone marche toujours en secours.
import { App } from '@capacitor/app'
import { BiometricAuth, BiometryType, AndroidBiometryStrength } from '@aparajita/capacitor-biometric-auth'
import { natif } from './notifs.js'

const GRACE_MS = 5 * 60 * 1000
const CLE = 'verrou'
export const lireVerrou = () => { try { return localStorage.getItem(CLE) || 'empreinte' } catch { return 'empreinte' } }
export const verrouActif = () => natif && lireVerrou() !== 'aucun'

/** Change le verrouillage, après l'avoir prouvé une fois : personne d'autre ne peut l'enlever, et on sait que le nouveau marche. */
export async function changerVerrou(mode) {
  if (!(await deverrouiller(mode === 'aucun' ? lireVerrou() : mode))) return false
  try { localStorage.setItem(CLE, mode) } catch { return false }
  return true
}

/** Le téléphone annonce-t-il un déverrouillage par le visage ? (Android ne dit pas toujours s'il le prête aux applis.) */
export async function visageAnnonce() {
  if (!natif) return true
  try { return (await BiometricAuth.checkBiometry()).biometryTypes.includes(BiometryType.faceAuthentication) } catch { return false }
}

let derniereSortie = null
let deverrouilleA = 0

export async function deverrouiller(mode = lireVerrou()) {
  if (!natif || mode === 'aucun') return true
  const visage = mode === 'visage'
  try {
    await BiometricAuth.authenticate({
      reason: 'Ouvrir Mon Carnet',
      androidTitle: 'Mon Carnet',
      androidSubtitle: visage ? 'Visage ou code du téléphone' : 'Empreinte ou code du téléphone',
      // Le visage est classé « faible » par Android : il faut l'accepter, et ne pas demander de confirmer en plus
      androidBiometryStrength: AndroidBiometryStrength.weak,
      androidConfirmationRequired: !visage,
      allowDeviceCredential: true,
      cancelTitle: 'Annuler',
    })
    deverrouilleA = Date.now()
    return true
  } catch {
    return false
  }
}

// Appelle onVerrouiller() quand l'appli revient après plus de 5 minutes.
export function surveillerVerrou(onVerrouiller, onRetour) {
  if (!natif) return
  App.addListener('pause', () => { derniereSortie = Date.now() })
  App.addListener('resume', () => {
    const absent = derniereSortie ? Date.now() - Math.max(derniereSortie, deverrouilleA) : 0
    if (absent > GRACE_MS && verrouActif()) onVerrouiller()
    onRetour && onRetour()
  })
}
