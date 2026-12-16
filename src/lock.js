// Verrouillage par empreinte (ou code PIN du téléphone), avec 5 minutes de grâce.
import { App } from '@capacitor/app'
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth'
import { natif } from './notifs.js'

const GRACE_MS = 5 * 60 * 1000
let derniereSortie = null
let deverrouilleA = 0

export async function deverrouiller() {
  if (!natif) return true
  try {
    await BiometricAuth.authenticate({
      reason: 'Ouvrir Mon Carnet',
      androidTitle: 'Mon Carnet',
      androidSubtitle: 'Empreinte ou code du téléphone',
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
    if (absent > GRACE_MS) onVerrouiller()
    onRetour && onRetour()
  })
}
