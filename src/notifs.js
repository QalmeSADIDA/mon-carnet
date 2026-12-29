// Notifications du Carnet, envoyées par le téléphone lui-même (même sans internet).
// Règles décidées :
//  - 7 h 30 chaque jour : ce qui est prévu aujourd'hui (lecture seule)
//  - 21 h chaque soir : bilan (à valider aujourd'hui + prévu demain + argent dans 7 jours)
//  - 1 h avant (ou 15/30/120 min) pour une tâche avec heure
//  - 9 h, 11 h, 13 h, 15 h : relance des tâches du jour même pas encore faites (une seule notification)
//  - le 1er du mois : « saisis ton salaire »
//  - jamais de montant dans le texte d'une notification
import { Capacitor, registerPlugin } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { today, addDays, parse } from './logic.js'

export const natif = Capacitor.isNativePlatform()
// Rappels en « mode réveil » (Android natif : RappelsNatifs.java) — bien plus fiables téléphone verrouillé
const Natif = registerPlugin('CarnetNatif')
const CANAL = 'rappels'
const JOURS_PLANIFIES = 14
const ID_TEST = 9999
const HEURES_RELANCE = [9, 11, 13, 15]

function aLHeure(dateIso, h, m) { const d = parse(dateIso); d.setHours(h, m, 0, 0); return d }
const liste = (titres, max = 3) => titres.slice(0, max).join(', ') + (titres.length > max ? `… (+${titres.length - max})` : '')
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`

// Calcule toutes les notifications à venir (fonction pure, testable dans l'aperçu)
export function calculerNotifications({ taches, engagements }, maintenant = new Date()) {
  const actives = taches.filter((t) => !t.supprime && t.statut === 'a_faire')
  const engs = engagements.filter((e) => !e.supprime && e.statut === 'en_cours')
  const nomEng = (e) => (e.sens === 'je_dois' ? `Rendre l'argent à ${e.personne}` : e.sens === 'on_me_doit' ? `${e.personne} doit te rendre l'argent` : `Promesse : ${e.personne}`)
  const res = []
  let id = 1
  const t0 = today()

  for (let i = 0; i < JOURS_PLANIFIES; i++) {
    const D = addDays(t0, i)
    const demain = addDays(D, 1)
    const dans7 = addDays(D, 7)

    // ☀️ 7 h 30
    const duJour = actives.filter((t) => t.date === D).map((t) => t.titre)
    const engJour = engs.filter((e) => e.echeance === D).map(nomEng)
    const enRetard = actives.filter((t) => t.date && t.date < D).length + engs.filter((e) => e.echeance && e.echeance < D).length
    const premierDuMois = D.endsWith('-01')
    const matin = [...duJour, ...engJour]
    if (matin.length || premierDuMois || enRetard) {
      let corps = matin.length ? liste(matin) : 'Rien de prévu'
      if (enRetard) corps += ` · ${enRetard} en retard`
      if (premierDuMois) corps += ' · 💼 Saisis ton salaire · 💰 Fixe ton budget du mois · 📊 Ton rapport est prêt'
      res.push({ id: id++, at: aLHeure(D, 7, 30), title: `☀️ Aujourd'hui : ${pluriel(matin.length, 'chose')}`, body: corps, extra: { ecran: premierDuMois ? 'salaire' : 'aujourdhui' } })
    }

    // ⏳ Relances : seulement les tâches prévues ce jour-là (les tâches en retard ne sont pas relancées)
    const pasFaites = actives.filter((t) => t.date === D).map((t) => ({ id: t.id, titre: t.titre, reporteeA: t.avant_report && t.heure ? t.heure.slice(0, 5) : null }))
    if (pasFaites.length) {
      for (const h of HEURES_RELANCE) {
        // Tâche reportée à plus tard dans la journée : on la laisse tranquille jusqu'à sa nouvelle heure
        const aRelancer = pasFaites.filter((t) => !t.reporteeA || t.reporteeA <= `${String(h).padStart(2, '0')}:00`)
        if (!aRelancer.length) continue
        res.push({ id: id++, at: aLHeure(D, h, 0), title: aRelancer.length > 1 ? `⏳ ${aRelancer.length} tâches pas encore faites` : '⏳ Pas encore fait', body: liste(aRelancer.map((t) => t.titre)), taches: aRelancer, extra: { ecran: 'aujourdhui' } })
      }
    }

    // 🌙 21 h : bilan
    const aValider = actives.filter((t) => t.date && t.date <= D).length + engs.filter((e) => e.echeance && e.echeance <= D).length
    const pourDemain = [...actives.filter((t) => t.date === demain).map((t) => t.titre), ...engs.filter((e) => e.echeance === demain).map(nomEng)]
    const argent7 = [
      ...engs.filter((e) => e.echeance === dans7 && e.sens !== 'promesse').map(nomEng),
      ...actives.filter((t) => t.date === dans7 && Number(t.montant_prevu) > 0).map((t) => t.titre),
    ]
    if (aValider || pourDemain.length || argent7.length) {
      const morceaux = []
      if (aValider) morceaux.push(`À valider : ${aValider}`)
      if (pourDemain.length) morceaux.push(`Demain : ${liste(pourDemain, 2)}`)
      if (argent7.length) morceaux.push(`Dans 7 jours : ${liste(argent7, 2)}`)
      res.push({ id: id++, at: aLHeure(D, 21, 0), title: '🌙 Bilan du soir', body: morceaux.join(' · '), extra: { ecran: 'bilan' } })
    }
  }

  // ⏰ Tâches avec heure
  for (const t of actives) {
    if (!t.date || !t.heure) continue
    const [h, m] = t.heure.split(':').map(Number)
    const at = aLHeure(t.date, h, m)
    const avant = t.rappel_avant_min ?? 60
    // 🔁 Insister : à l'heure dite, le téléphone sonne chaque minute jusqu'à une réponse (la suite est gérée par RappelsNatifs.java)
    if (t.insister && t.date >= t0) {
      const debut = at.getTime()
      const prochain = debut > maintenant.getTime() ? debut : (Math.floor((maintenant.getTime() + 20000) / 60000) + 1) * 60000
      res.push({ id: id++, at: new Date(prochain), debut, insiste: t.id, title: `🔔 ${t.titre}`, body: `Prévu à ${t.heure.slice(0, 5).replace(':', ' h ')} · Réponds pour arrêter`, extra: { ecran: 'aujourdhui' } })
      if (!avant) continue // même heure : un seul rappel
    }
    at.setMinutes(at.getMinutes() - avant)
    const delai = avant >= 60 ? `${avant / 60} h` : `${avant} min`
    res.push({ id: id++, at, title: avant ? `⏰ Dans ${delai} : ${t.titre}` : `⏰ C'est l'heure : ${t.titre}`, body: `Prévu à ${t.heure.slice(0, 5).replace(':', ' h ')}`, extra: { ecran: 'aujourdhui' } })
  }

  return res.filter((n) => n.at > maintenant).sort((a, b) => a.at - b.at).slice(0, 120)
}

let canalCree = false
export async function planifierNotifications(etat) {
  if (!natif) return calculerNotifications(etat)
  try {
    const perm = await LocalNotifications.checkPermissions()
    if (perm.display !== 'granted') {
      const r = await LocalNotifications.requestPermissions()
      if (r.display !== 'granted') return []
    }
    const liste = calculerNotifications(etat)
    try {
      // Mode réveil : chaque rappel est une alarme comme celles de l'Horloge (remplace toute la liste précédente)
      await Natif.programmerRappels({ rappels: liste.map((n) => ({ id: n.id, at: n.at.getTime(), titre: n.title, texte: n.body, ecran: n.extra?.ecran || 'aujourdhui', ...(n.insiste ? { insiste: n.insiste, debut: n.debut } : {}), ...(n.taches ? { taches: JSON.stringify(n.taches) } : {}) })) })
      // Nettoyer les anciens rappels programmés par l'extension (versions précédentes), pour éviter les doublons
      const anciens = (await LocalNotifications.getPending()).notifications
      if (anciens.length) await LocalNotifications.cancel({ notifications: anciens.map((n) => ({ id: n.id })) })
    } catch (e) {
      // Repli : ancienne méthode
      console.warn('Mode réveil indisponible :', e)
      if (!canalCree) {
        await LocalNotifications.createChannel({ id: CANAL, name: 'Rappels du Carnet', description: 'Bilan du soir, rappels du matin, rendez-vous', importance: 5, visibility: 1, vibration: true })
        canalCree = true
      }
      const enAttente = (await LocalNotifications.getPending()).notifications.filter((n) => n.id !== ID_TEST)
      if (enAttente.length) await LocalNotifications.cancel({ notifications: enAttente.map((n) => ({ id: n.id })) })
      if (liste.length) {
        await LocalNotifications.schedule({
          notifications: liste.map((n) => ({ id: n.id, title: n.title, body: n.body, channelId: CANAL, extra: n.extra, smallIcon: 'ic_stat_carnet', schedule: { at: n.at, allowWhileIdle: true } })),
        })
      }
    }
    return liste
  } catch (e) {
    console.warn('Notifications :', e)
    return []
  }
}

export async function etatAlarmesExactes() {
  if (!natif) return 'granted'
  try { return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm } catch { return 'granted' }
}
export async function autoriserAlarmesExactes() {
  if (!natif) return
  try { await LocalNotifications.changeExactNotificationSetting() } catch {}
}

export async function notificationTest(secondes = 5) {
  if (!natif) return
  try { await Natif.testRappel({ secondes }); return } catch {} // mode réveil ; sinon ancienne méthode
  await LocalNotifications.schedule({ notifications: [{ id: ID_TEST, title: '✅ Test Mon Carnet', body: secondes > 30 ? 'Les rappels arrivent aussi téléphone verrouillé.' : 'Les notifications fonctionnent.', channelId: CANAL, smallIcon: 'ic_stat_carnet', schedule: { at: new Date(Date.now() + secondes * 1000), allowWhileIdle: true } }] })
}

export function surClicNotification(cb) {
  if (!natif) return
  LocalNotifications.addListener('localNotificationActionPerformed', (a) => cb(a.notification?.extra?.ecran))
}
