// Onglet « Historique » : tout ce qui s'est passé dans le carnet, jour par jour.
// Dans l'appli, ces lignes sont écrites automatiquement par la base Supabase (table « journal »),
// que l'action vienne de l'appli ou de Claude. Dans l'aperçu, on les reconstruit à partir des données d'exemple.
import { useState } from 'preact/hooks'
import { FilePlus, Check, SkipForward, Pencil, Trash2, Undo2, Handshake, CalendarDays, Wallet, History, ChevronLeft, ChevronRight, Circle } from 'lucide-preact'
import { TeteEcran } from './screens.jsx'
import { Puces, Segments, TitreSection, Vide } from './ui.jsx'
import { DEMO } from './config.js'
import { fmtDate, fmtDA, cat, rev, iso, today } from './logic.js'
import { DHIKRS, moisDhikr, premierJour } from './dhikr.js'

const ICONES = {
  tache: { creee: FilePlus, faite: Check, reportee: SkipForward, modifiee: Pencil, supprimee: Trash2, rouverte: Undo2, restauree: Undo2 },
  engagement: { cree: Handshake, regle: Check, repousse: CalendarDays, modifie: Pencil, supprime: Trash2, rouvert: Undo2 },
  argent: { ajoute: Wallet, modifie: Pencil, supprime: Trash2 },
}
const iconeLigne = (l) => ICONES[l.objet]?.[l.action] || Circle
// Couleur de l'icône : vert = réussi, rouge = supprimé, sinon une couleur par sujet
const TON = { tache: 'bleu', engagement: 'jaune', argent: 'orange' }
const tonLigne = (l) => (['faite', 'regle'].includes(l.action) ? 'vert' : /^supprime/.test(l.action) ? 'rouge' : TON[l.objet] || '')

// Aperçu seulement : fabrique un historique à partir des données d'exemple
function journalExemple(data) {
  const l = []
  const ajouter = (quand, objet, action, texte, par_claude) => quand && l.push({ id: objet + action + texte + quand, quand, objet, action, texte, par_claude })
  const jj = (d) => (d ? d.split('-').reverse().join('/') : 'sans date')
  for (const t of data.taches) {
    ajouter(t.created_at, 'tache', 'creee', `Tâche créée : « ${t.titre} » pour le ${jj(t.date)}`, t.par_claude)
    if (t.statut === 'fait') ajouter(t.fait_le, 'tache', 'faite', `Tâche terminée : « ${t.titre} »`, t.par_claude)
  }
  for (const r of data.reports) {
    const t = data.taches.find((x) => x.id === r.tache_id)
    ajouter(r.created_at, 'tache', 'reportee', `Tâche reportée : « ${t?.titre || '?'} » du ${jj(r.ancienne_date)} au ${jj(r.nouvelle_date)}${r.raison ? ' — ' + r.raison : ''}`)
  }
  for (const e of data.engagements) {
    const quoi = e.sens === 'je_dois' ? `Je dois ${fmtDA(e.montant)} à ${e.personne}` : e.sens === 'on_me_doit' ? `${e.personne} me doit ${fmtDA(e.montant)}` : `Promesse avec ${e.personne}${e.description ? ` : « ${e.description} »` : ''}`
    ajouter((e.date_debut || e.created_at?.slice(0, 10)) + 'T12:00:00', 'engagement', 'cree', `Engagement noté : ${quoi}${e.date_debut ? ` (${e.sens === 'promesse' ? 'promis' : 'argent donné'} le ${jj(e.date_debut)})` : ''}`, e.par_claude)
    if (e.statut === 'regle') ajouter(e.regle_le, 'engagement', 'regle', e.sens === 'promesse' ? `Promesse tenue : ${e.personne}` : `Marché conclu avec ${e.personne} (${fmtDA(e.montant)})`, e.par_claude)
  }
  for (const m of data.mouvements) {
    if (m.supprime) continue
    const p = data.engagements.find((e) => e.id === m.engagement_id)?.personne || '?'
    const texte = m.type === 'depense' ? `Dépense ${fmtDA(m.montant)} · ${cat(m.categorie).label}${m.note ? ` (${m.note})` : ''}`
      : m.type === 'revenu' ? `Revenu ${fmtDA(m.montant)} · ${rev(m.categorie).label}`
      : m.type === 'depart' ? `Argent de départ : ${fmtDA(m.montant)}`
      : m.type === 'remboursement_paye' ? `Tu as rendu ${fmtDA(m.montant)} à ${p}`
      : m.type === 'remboursement_recu' ? `${p} t'a rendu ${fmtDA(m.montant)}` : null
    if (texte) ajouter(m.created_at || m.date + 'T12:00:00', 'argent', 'ajoute', texte, m.par_claude)
  }
  return l.sort((a, b) => String(b.quand).localeCompare(String(a.quand)))
}

// Tableau du mois : un jour par ligne, total du mois en haut, jours sans rien en rouge
function TableauDhikr({ lignes }) {
  const [mois, setMois] = useState(today().slice(0, 7))
  const debut = premierJour(lignes)
  if (!debut) return <Vide icone={Circle} texte="Rien pour l'instant. Touche un dhikr sur le widget : le total de chaque jour s'affichera ici." />
  const { jours, total, vides } = moisDhikr(lignes, mois)
  const decaler = (n) => { const [a, m] = mois.split('-').map(Number); setMois(iso(new Date(a, m - 1 + n, 1)).slice(0, 7)) }
  const [a, m] = mois.split('-').map(Number)
  const nomJour = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
  return (
    <>
      <div class="mois-dhikr">
        <button class="btn-icone" aria-label="Mois précédent" disabled={mois <= debut.slice(0, 7)} onClick={() => decaler(-1)}><ChevronLeft size={22} /></button>
        <b>{new Date(a, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b>
        <button class="btn-icone" aria-label="Mois suivant" disabled={mois >= today().slice(0, 7)} onClick={() => decaler(1)}><ChevronRight size={22} /></button>
      </div>
      <div class="liste bloc-dhikr">
        <table class="table-dhikr">
          <thead>
            <tr><th>Jour</th>{DHIKRS.map((d) => <th key={d.id} class="arabe" lang="ar" dir="rtl">{d.texte}</th>)}</tr>
          </thead>
          <tbody>
            <tr class="total"><th>Total</th>{DHIKRS.map((d) => <td key={d.id}>{total[d.id].toLocaleString('fr-FR')}</td>)}</tr>
            {jours.map((j) => (
              <tr key={j.date} class={j.vide ? 'vide' : ''}><th>{j.date === today() ? "Aujourd'hui" : nomJour(j.date)}</th>{DHIKRS.map((d) => <td key={d.id}>{j[d.id]}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p class="aide">{vides ? <><span class="rouge">En rouge</span> : {vides} jour{vides > 1 ? 's' : ''} sans rien.</> : 'Aucun jour vide ce mois-ci.'}</p>
    </>
  )
}

export function Historique({ data }) {
  const [vue, setVue] = useState('journal')
  const [filtre, setFiltre] = useState('tout')
  const lignes = DEMO ? journalExemple(data) : data.journal || []
  const visibles = lignes.filter((l) => filtre === 'tout' || l.objet === filtre)
  const parJour = {}
  for (const l of visibles.slice(0, 400)) {
    const d = new Date(l.quand)
    ;(parJour[iso(d)] ||= []).push({ ...l, heure: d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) })
  }
  return (
    <div class="ecran">
      <TeteEcran titre="Historique" resume="Tout ce qui s'est passé, jour par jour" />
      <Segments options={[{ id: 'journal', label: 'Journal' }, { id: 'dhikr', label: 'Dhikr' }]} valeur={vue} onChoix={setVue} />
      {vue === 'dhikr' ? <TableauDhikr lignes={data.dhikr || []} /> : (
        <>
          <Puces defile options={[{ id: 'tout', label: 'Tout' }, { id: 'tache', label: 'Tâches' }, { id: 'engagement', label: 'Engagements' }, { id: 'argent', label: 'Argent' }]} valeur={filtre} onChoix={setFiltre} />
          {!visibles.length && <Vide icone={History} texte="Rien pour l'instant. Tout ce que tu fais s'affichera ici, avec la date et l'heure." />}
          {Object.entries(parJour).map(([jour, liste]) => (
            <section key={jour}>
              <TitreSection droite={liste.length}>{fmtDate(jour)}</TitreSection>
              <div class="liste">
                {liste.map((l) => {
                  const Icone = iconeLigne(l)
                  return (
                    <div class="journal-ligne" key={l.id}>
                      <Icone size={18} class={tonLigne(l)} />
                      <span>{l.texte}{l.par_claude && <small> · par Claude</small>}</span>
                      <time>{l.heure}</time>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
