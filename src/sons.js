// Sons des rappels : 6 sons originaux, chacun en 3 intensités (fabriqués par outils/fabriquer_sons.py).
// Le choix est gardé dans le stockage du téléphone (« rappels_son ») et lu par RappelsNatifs.java.
import { registerPlugin } from '@capacitor/core'
import { Preferences } from '@capacitor/preferences'
import { natif } from './notifs.js'
import carillon1 from './sons/carillon.ogg'
import carillon2 from './sons/carillon_fort.ogg'
import carillon3 from './sons/carillon_tresfort.ogg'
import cristal1 from './sons/cristal.ogg'
import cristal2 from './sons/cristal_fort.ogg'
import cristal3 from './sons/cristal_tresfort.ogg'
import marimba1 from './sons/marimba.ogg'
import marimba2 from './sons/marimba_fort.ogg'
import marimba3 from './sons/marimba_tresfort.ogg'
import bulle1 from './sons/bulle.ogg'
import bulle2 from './sons/bulle_fort.ogg'
import bulle3 from './sons/bulle_tresfort.ogg'
import goutte1 from './sons/goutte.ogg'
import goutte2 from './sons/goutte_fort.ogg'
import goutte3 from './sons/goutte_tresfort.ogg'
import harpe1 from './sons/harpe.ogg'
import harpe2 from './sons/harpe_fort.ogg'
import harpe3 from './sons/harpe_tresfort.ogg'
import aube from './sons/sonnerie_aube.ogg'
import soleil from './sons/sonnerie_soleil.ogg'
import medina from './sons/sonnerie_medina.ogg'
import neon from './sons/sonnerie_neon.ogg'
import retro from './sons/sonnerie_retro.ogg'
import alerte from './sons/sonnerie_alerte.ogg'

const Natif = registerPlugin('CarnetNatif')
// Sonneries des tâches qui insistent : mélodies originales qui tournent en boucle (outils/fabriquer_sonneries.py)
export const SONNERIES = [
  { id: 'aube', label: 'Aube', detail: 'piano doux', url: aube },
  { id: 'soleil', label: 'Soleil', detail: 'marimba joyeux', url: soleil },
  { id: 'medina', label: 'Médina', detail: 'oud et darbouka', url: medina },
  { id: 'neon', label: 'Néon', detail: 'électro rapide', url: neon },
  { id: 'retro', label: 'Rétro', detail: 'vieux téléphone', url: retro },
  { id: 'alerte', label: 'Alerte', detail: 'impossible à rater', url: alerte },
]
export const SONS = [
  { id: 'carillon', label: 'Carillon', detail: 'trois notes claires', urls: [carillon1, carillon2, carillon3] },
  { id: 'cristal', label: 'Cristal', detail: 'verre, très fin', urls: [cristal1, cristal2, cristal3] },
  { id: 'marimba', label: 'Marimba', detail: 'bois, chaleureux', urls: [marimba1, marimba2, marimba3] },
  { id: 'bulle', label: 'Bulle', detail: 'deux « pop » légers', urls: [bulle1, bulle2, bulle3] },
  { id: 'goutte', label: 'Goutte', detail: 'deux gouttes d’eau', urls: [goutte1, goutte2, goutte3] },
  { id: 'harpe', label: 'Harpe', detail: 'cinq notes qui montent', urls: [harpe1, harpe2, harpe3] },
]
export const INTENSITES = [{ id: 1, label: 'Normal' }, { id: 2, label: 'Fort' }, { id: 3, label: 'Très fort' }]
const CLE = 'rappels_son'
const DEFAUT = { son: 'carillon', alarme: true, niveau: 1, vibration: true, sonnerie: 'aube' } // alarme : sonne même en mode silencieux ; niveau : intensité 1 à 3

export async function lireSon() {
  try { const { value } = await Preferences.get({ key: CLE }); return { ...DEFAUT, ...(value ? JSON.parse(value) : {}) } } catch { return DEFAUT }
}
export async function changerSon(choix) { try { await Preferences.set({ key: CLE, value: JSON.stringify(choix) }) } catch {} }

// Volume des alarmes du téléphone (le vrai bouton de volume : il règle aussi le réveil)
let volumeApercu = { niveau: 4, max: 7 } // aperçu : volume fictif
export async function lireVolume() { try { return natif ? await Natif.volumeAlarme() : volumeApercu } catch { return null } }
export async function changerVolume(niveau) {
  if (!natif) { volumeApercu = { ...volumeApercu, niveau }; return volumeApercu }
  try { return await Natif.changerVolumeAlarme({ niveau }) } catch { return lireVolume() }
}

let lecteur = null
/** Fait entendre le son comme il sonnera : sur le téléphone, avec le vrai volume (alarmes ou notifications). */
export async function ecouterSon({ son, niveau = 1, alarme = true, vibration = true }) {
  if (natif) { try { await Natif.ecouterSon({ son, niveau, alarme, vibration }); return } catch {} }
  if (vibration) try { navigator.vibrate?.([350, 200, 350]) } catch {}
  const s = SONS.find((x) => x.id === son)
  if (!s) return
  lecteur?.pause()
  lecteur = new Audio(s.urls[niveau - 1] || s.urls[0])
  if (!natif && alarme) lecteur.volume = volumeApercu.niveau / volumeApercu.max
  lecteur.play().catch(() => {})
}

/** Fait entendre une sonnerie une fois en entier ; `fini` est appelé quand elle s'arrête. */
export async function ecouterSonnerie(id, fini) {
  arreterEcoute()
  if (natif) { try { await Natif.ecouterSonnerie({ sonnerie: id }); return } catch {} }
  lecteur = new Audio(SONNERIES.find((x) => x.id === id).url)
  lecteur.volume = volumeApercu.niveau / volumeApercu.max
  lecteur.onended = fini
  lecteur.play().catch(() => {})
}
export function arreterEcoute() { if (natif) Natif.arreterEcoute().catch(() => {}); lecteur?.pause() }
