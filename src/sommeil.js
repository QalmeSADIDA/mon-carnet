// Sommeil deviné à partir de l'écran du téléphone (sans montre).
// Idée : la nuit, la plus longue période où l'écran reste éteint = le sommeil.
//   coucher = l'écran s'éteint, lever = l'écran se rallume.
// Les petits coups d'œil (< 3 min, par ex. regarder l'heure à 3 h) ne coupent pas la nuit.
import { registerPlugin } from '@capacitor/core'
import { natif } from './notifs.js'
import { today, addDays, parse } from './logic.js'
import { getEtat, enregistrer } from './store.js'

const Natif = registerPlugin('CarnetNatif')
const MIN = 60 * 1000
const H = 60 * MIN

// Date locale AAAA-MM-JJ d'un instant (ms)
export const jourDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const aHeure = (dateIso, h) => { const d = parse(dateIso); d.setHours(h, 0, 0, 0); return d.getTime() }

// allume = [[debut, fin], ...] (ms) ; renvoie [{ date, coucher, lever, duree_min }] (date = le matin du réveil)
export function calculerNuits(allume, fin = Date.now()) {
  // 1. trier et fusionner les périodes qui se chevauchent
  const p = [...allume].sort((a, b) => a[0] - b[0])
  const on = []
  for (const [a, b] of p) {
    if (on.length && a <= on[on.length - 1][1]) on[on.length - 1][1] = Math.max(on[on.length - 1][1], b)
    else on.push([a, b])
  }
  // 2. ignorer les petits coups d'œil (< 3 min) entourés de longues périodes éteintes (≥ 45 min)
  const filtre = on.filter((x, i) => {
    if (i === 0 || i === on.length - 1) return true
    const court = x[1] - x[0] < 3 * MIN
    const avant = x[0] - on[i - 1][1], apres = on[i + 1][0] - x[1]
    return !(court && avant >= 45 * MIN && apres >= 45 * MIN)
  })
  // 3. les trous entre deux périodes allumées = écran éteint
  const eteint = []
  for (let i = 1; i < filtre.length; i++) eteint.push([filtre[i - 1][1], filtre[i][0]])
  // 4. pour chaque matin : la plus longue période éteinte qui commence entre 19 h la veille et 9 h, d'au moins 3 h
  const nuits = []
  const premier = filtre.length ? jourDe(filtre[0][0]) : today()
  for (let d = addDays(premier, 1); d <= today(); d = addDays(d, 1)) {
    const de = aHeure(addDays(d, -1), 19), a = aHeure(d, 9)
    const candidats = eteint.filter(([s, e]) => s >= de && s <= a && e - s >= 3 * H && e <= fin)
    if (!candidats.length) continue
    const [s, e] = candidats.reduce((m, x) => (x[1] - x[0] > m[1] - m[0] ? x : m))
    nuits.push({ date: d, coucher: s, lever: e, duree_min: Math.round((e - s) / MIN) })
  }
  return nuits
}

// ---------- Accès Android ----------
export async function accesSommeil() {
  if (!natif) return true
  try { return (await Natif.accesSommeil()).ok } catch { return false }
}
export async function demanderAccesSommeil() { if (natif) try { await Natif.demanderAccesSommeil() } catch {} }

// Lit l'écran des 8 derniers jours et enregistre les nuits trouvées (sans toucher aux nuits corrigées à la main)
let enCours = false
export async function synchroSommeil() {
  if (!natif || enCours) return 0
  enCours = true
  try {
    if (!(await accesSommeil())) return 0
    const r = await Natif.periodesEcran({ jours: 8 })
    const nuits = calculerNuits(r.allume || [], r.fin)
    let n = 0
    for (const nuit of nuits) {
      const existante = getEtat().sommeil.find((x) => x.date === nuit.date && !x.supprime)
      if (existante?.corrige) continue
      const coucher = new Date(nuit.coucher).toISOString(), lever = new Date(nuit.lever).toISOString()
      if (existante && Math.abs(new Date(existante.coucher) - nuit.coucher) < 5 * MIN && Math.abs(new Date(existante.lever) - nuit.lever) < 5 * MIN) continue
      enregistrer('sommeil', { id: existante?.id, date: nuit.date, coucher, lever, duree_min: nuit.duree_min, source: 'telephone', corrige: false, supprime: false })
      n++
    }
    return n
  } catch (e) {
    console.warn('Sommeil :', e)
    return 0
  } finally {
    enCours = false
  }
}

// ---------- Statistiques ----------
// Minutes depuis 18 h (pour faire des moyennes d'heures de coucher qui passent minuit)
const minutesDepuis18h = (iso) => { const d = new Date(iso); return ((d.getHours() - 18 + 24) % 24) * 60 + d.getMinutes() }
const heureDepuis18h = (m) => { const t = (Math.round(m) + 18 * 60) % (24 * 60); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }
export const heureCourte = (iso) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
export const duree = (min) => `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`

export function statsSommeil(sommeil, jours = 14) {
  const depuis = addDays(today(), -jours)
  const nuits = sommeil.filter((n) => !n.supprime && n.date > depuis).sort((a, b) => b.date.localeCompare(a.date))
  if (!nuits.length) return null
  const moy = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length
  const couchers = nuits.map((n) => minutesDepuis18h(n.coucher))
  const mc = moy(couchers)
  const ecart = Math.sqrt(moy(couchers.map((c) => (c - mc) ** 2)))
  return {
    nuits,
    dureeMoy: Math.round(moy(nuits.map((n) => n.duree_min))),
    coucherMoy: heureDepuis18h(mc),
    leverMoy: heureDepuis18h(moy(nuits.map((n) => minutesDepuis18h(n.lever)))),
    regularite: ecart <= 30 ? 'régulier' : ecart <= 60 ? 'assez régulier' : 'irrégulier',
    ecartMin: Math.round(ecart),
    courtes: nuits.filter((n) => n.duree_min < 6 * 60).length,
  }
}
