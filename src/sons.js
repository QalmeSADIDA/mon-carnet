// Sons des rappels : 6 sons originaux (fabriqués par outils/fabriquer_sons.py).
// Le choix est gardé dans le stockage du téléphone (« rappels_son ») et lu par RappelsNatifs.java.
import { Preferences } from '@capacitor/preferences'
import carillon from './sons/carillon.wav'
import cristal from './sons/cristal.wav'
import marimba from './sons/marimba.wav'
import bulle from './sons/bulle.wav'
import goutte from './sons/goutte.wav'
import harpe from './sons/harpe.wav'

export const SONS = [
  { id: 'carillon', label: 'Carillon', detail: 'trois notes claires', url: carillon },
  { id: 'cristal', label: 'Cristal', detail: 'verre, très fin', url: cristal },
  { id: 'marimba', label: 'Marimba', detail: 'bois, chaleureux', url: marimba },
  { id: 'bulle', label: 'Bulle', detail: 'deux « pop » légers', url: bulle },
  { id: 'goutte', label: 'Goutte', detail: 'deux gouttes d’eau', url: goutte },
  { id: 'harpe', label: 'Harpe', detail: 'cinq notes qui montent', url: harpe },
]
const CLE = 'rappels_son'
const DEFAUT = { son: 'carillon', alarme: true } // alarme : sonne même en mode silencieux

export async function lireSon() {
  try { const { value } = await Preferences.get({ key: CLE }); return { ...DEFAUT, ...(value ? JSON.parse(value) : {}) } } catch { return DEFAUT }
}
export async function changerSon(choix) { try { await Preferences.set({ key: CLE, value: JSON.stringify(choix) }) } catch {} }

let lecteur = null
export function ecouterSon(id) {
  const s = SONS.find((x) => x.id === id)
  if (!s) return
  lecteur?.pause()
  lecteur = new Audio(s.url)
  lecteur.play().catch(() => {})
}
