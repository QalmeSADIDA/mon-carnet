// Données d'exemple, uniquement pour l'aperçu (mode démo). Elles n'existent pas dans ton vrai carnet.
import { today, addDays, uid } from './logic.js'

export function exemple() {
  // Série de bilans d'exemple (4 soirs d'affilée)
  try { if (!localStorage.getItem('carnet_bilans_faits')) localStorage.setItem('carnet_bilans_faits', JSON.stringify([1, 2, 3, 4].map((n) => addDays(today(), -n)))) } catch {}
  const t = today()
  const j = (n) => addDays(t, n)
  const tache = (titre, date, extra = {}) => ({ id: uid(), titre, date, statut: 'a_faire', nb_reports: 0, rappel_avant_min: 60, par_claude: false, supprime: false, created_at: new Date().toISOString(), ...extra })
  const mv = (type, montant, date, extra = {}) => ({ id: uid(), type, montant, date, par_claude: false, supprime: false, ...extra })
  const karim = uid()
  // 14 nuits d'exemple (coucher entre 23 h 30 et 1 h 30, lever entre 6 h 30 et 8 h)
  const sommeil = Array.from({ length: 14 }, (_, i) => {
    const d = j(-i)
    const c = new Date(addDays(d, -1) + 'T23:30'); c.setMinutes(c.getMinutes() + ((i * 37) % 120))
    const l = new Date(d + 'T06:30'); l.setMinutes(l.getMinutes() + ((i * 23) % 90))
    return { id: uid(), date: d, coucher: c.toISOString(), lever: l.toISOString(), duree_min: Math.round((l - c) / 60000), source: 'telephone', corrige: false, supprime: false }
  })
  const rapports = [{
    id: uid(), mois: addDays(t, -t.slice(8) * 1).slice(0, 7), lu: false, par_claude: true, supprime: false, created_at: new Date().toISOString(),
    titre: 'Ton sommeil en novembre',
    contenu: `## En bref\nTu as dormi **6 h 48** en moyenne par nuit, avec un coucher vers **00:35** et un lever vers **07:20**.\n\n## Ce qui va bien\n- Ton lever est régulier : presque toujours entre 7 h et 7 h 40.\n- Aucune nuit sous 5 h ce mois-ci.\n\n## À améliorer\n- Le week-end, tu te couches environ **1 h 15 plus tard** : ça décale tout le lundi.\n- 9 nuits sur 30 font moins de 6 h 30.\n\n## Mes conseils pour décembre\n- Vise un coucher avant **00:00**, même le week-end.\n- Pose le téléphone 20 min avant de dormir (ton écran reste souvent allumé jusqu'à la dernière minute).\n- Si tu es fatigué l'après-midi, une sieste de 20 min maximum.`,
  }]
  return {
    budgets: [{ id: uid(), mois: t.slice(0, 7), mode: 'mois', montant: 60000, par_claude: false, supprime: false, updated_at: new Date().toISOString() }],
    sommeil,
    // Dhikr : 40 jours d'exemple, avec quelques jours vides
    dhikr: Array.from({ length: 40 }, (_, i) => i).filter((i) => ![3, 8, 9, 17, 26].includes(i)).map((i) => ({ id: uid(), date: j(-i), subhan: 20 + (i * 7) % 45, akbar: 15 + (i * 11) % 40, istighfar: 30 + (i * 13) % 60, supprime: false })),
    rapports,
    taches: [
      tache('Déposer le dossier à la mairie', j(-1), { nb_reports: 1 }),
      tache('Appeler le garagiste', t, { heure: '10:00:00' }),
      tache('Payer le forfait téléphone', t, { repetition: 'mois', repetition_valeur: Number(t.slice(8)), montant_prevu: 1000, categorie: 'telephone' }),
      tache('Envoyer le plan au client', j(1), { par_claude: true, heure: '09:30:00' }),
      tache('Faire le plein', j(1), { repetition: 'semaine', repetition_valeur: 6 }),
      tache('Acheter un cadeau pour maman', j(4)),
      tache('Rendez-vous chez le dentiste', j(6), { heure: '14:00:00' }),
      tache('Trier les papiers de la voiture', null),
      tache('Rendre les clés au propriétaire', j(-1), { statut: 'fait', fait_le: new Date(Date.now() - 20 * 3600e3).toISOString(), created_at: new Date(Date.now() - 3 * 86400e3).toISOString() }),
    ],
    engagements: [
      { id: karim, sens: 'je_dois', personne: 'Karim', montant: 15000, rembourse: 5000, date_debut: j(-30), echeance: j(7), statut: 'en_cours', description: 'Prêt pour la voiture', par_claude: false, supprime: false },
      { id: uid(), sens: 'on_me_doit', personne: 'Yacine', montant: 5000, date_debut: j(-12), echeance: j(12), statut: 'en_cours', par_claude: false, supprime: false },
      { id: uid(), sens: 'promesse', personne: 'Sofiane', date_debut: j(-3), description: "M'aider pour le déménagement", echeance: j(20), statut: 'en_cours', par_claude: false, supprime: false },
    ],
    mouvements: [
      mv('depart', 25000, j(-20), { note: 'Argent de départ' }),
      mv('revenu', 85000, j(-15), { categorie: 'salaire' }),
      mv('depense', 4500, j(-14), { categorie: 'courses' }),
      mv('depense', 2000, j(-12), { categorie: 'essence' }),
      mv('depense', 300, j(-10), { categorie: 'sorties' }),
      mv('depense', 12000, j(-9), { categorie: 'logement' }),
      mv('depense', 1000, j(-8), { categorie: 'telephone' }),
      mv('depense', 3500, j(-6), { categorie: 'courses' }),
      mv('depense', 250, j(-5), { categorie: 'sorties' }),
      mv('depense', 600, j(-2), { categorie: 'barber' }),
      mv('depense', 8000, j(-4), { categorie: 'famille' }),
      mv('depense', 2500, j(-3), { categorie: 'entretien_voiture', note: 'Vidange' }),
      mv('depense', 400, j(-1), { categorie: 'sorties' }),
      mv('depense', 100, j(-1), { categorie: 'the_cafe' }),
      mv('depense', 100, j(-2), { categorie: 'the_cafe' }),
      mv('depense', 100, j(-4), { categorie: 'the_cafe' }),
      mv('depense', 2000, j(-7), { categorie: 'essence' }),
      mv('remboursement_paye', 5000, j(-6), { note: 'Rendu à Karim (partiel)', engagement_id: karim }),
      mv('pret_recu', 15000, j(-30), { note: 'Prêt reçu de Karim', engagement_id: karim }),
      mv('depense', 6000, j(-40), { categorie: 'courses' }),
      mv('revenu', 85000, j(-45), { categorie: 'salaire' }),
      mv('depense', 15000, j(-38), { categorie: 'habits' }),
    ],
    reports: [],
  }
}
