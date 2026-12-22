// Historique du dhikr : le widget compte sur le téléphone, l'appli range un total par jour dans la table « dhikr ».
import { registerPlugin } from '@capacitor/core'
import { natif } from './notifs.js'
import { today, addDays } from './logic.js'
import { getEtat, enregistrer } from './store.js'

const Natif = registerPlugin('CarnetNatif')
export const DHIKRS = [
  { id: 'subhan', texte: 'سُبْحَانَ اللَّهِ' },
  { id: 'akbar', texte: 'اللَّهُ أَكْبَرُ' },
  { id: 'istighfar', texte: 'أَسْتَغْفِرُ اللَّهَ' },
]

let enCours = false
export async function synchroDhikr() {
  if (!natif || enCours) return
  enCours = true
  try {
    const { jours } = await Natif.historiqueDhikr()
    const tel = JSON.parse(jours || '{}')
    for (const [date, n] of Object.entries(tel)) {
      const deja = (getEtat().dhikr || []).find((x) => x.date === date && !x.supprime)
      // On garde toujours le plus grand nombre (par ex. si l'appli a été réinstallée dans la journée)
      const max = Object.fromEntries(DHIKRS.map((d) => [d.id, Math.max(Number(n[d.id]) || 0, deja?.[d.id] || 0)]))
      if (deja ? DHIKRS.every((d) => max[d.id] === deja[d.id]) : DHIKRS.every((d) => !max[d.id])) continue
      enregistrer('dhikr', { id: deja?.id, date, ...max, supprime: false })
    }
  } catch (e) {
    console.warn('Dhikr :', e)
  } finally { enCours = false }
}

// Premier jour enregistré (avant, on ne sait pas : on n'affiche rien)
export const premierJour = (lignes) => lignes.filter((l) => !l.supprime).reduce((m, l) => (!m || l.date < m ? l.date : m), null)

// Tableau d'un mois « AAAA-MM » : une ligne par jour (le plus récent en haut) + total
export function moisDhikr(lignes, mois, auj = today()) {
  const debut = premierJour(lignes)
  const total = { subhan: 0, akbar: 0, istighfar: 0 }
  const jours = []
  if (!debut) return { jours, total, vides: 0 }
  for (let d = mois + '-01'; d.slice(0, 7) === mois && d <= auj; d = addDays(d, 1)) {
    if (d < debut) continue
    const j = { date: d, subhan: 0, akbar: 0, istighfar: 0 }
    for (const l of lignes) if (l.date === d && !l.supprime) for (const k of DHIKRS) j[k.id] = Math.max(j[k.id], l[k.id] || 0)
    for (const k of DHIKRS) total[k.id] += j[k.id]
    // Aujourd'hui n'est pas fini : pas de rouge avant demain
    j.vide = d < auj && !j.subhan && !j.akbar && !j.istighfar
    jours.unshift(j)
  }
  return { jours, total, vides: jours.filter((j) => j.vide).length }
}
