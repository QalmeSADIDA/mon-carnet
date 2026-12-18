// Aperçu du widget dans les Réglages + choix de la couleur de fond.
// L'aperçu reprend le dessin du vrai widget Android (WidgetTaches.java) pour voir le résultat avant de le poser.
import { useState } from 'preact/hooks'
import { today, addDays, parse, JOURS_LONGS, tachesActives } from './logic.js'
import { COULEURS_WIDGET, fondWidget, changerFondWidget } from './natif.js'

const ROUGE = '#D6322E'
const luminance = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255 }
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

// Le numéro du jour avec les « 1 » en rouge
function Numero({ n, couleur }) {
  return <>{String(n).split('').map((ch, i) => <span key={i} style={{ color: ch === '1' ? couleur : undefined }}>{ch}</span>)}</>
}

export function ApercuWidget({ taches, fond }) {
  const t0 = today(), d = parse(t0)
  const transparent = fond === 'transparent'
  const fonce = transparent || luminance(fond) < 0.5
  const k = fonce ? { texte: '#FFFFFF', gris: '#D5DAD8', rouge: '#FF6B63', jour: '#FF9A6E' } : { texte: '#1D2321', gris: '#7A837F', rouge: ROUGE, jour: '#E8603C' }
  const actives = tachesActives(taches)
  const retard = actives.filter((t) => t.date && t.date < t0).slice(0, 1)
  const jour = actives.filter((t) => t.date === t0).slice(0, 2)
  const demain = actives.filter((t) => t.date === addDays(t0, 1)).slice(0, 1)
  const ligne = (t, couleurRond, gris) => (
    <div class="aw-ligne" key={t.id}>
      <span class="aw-rond" style={{ borderColor: couleurRond }} />
      <span class="aw-texte" style={{ color: gris ? k.gris : k.texte }}>{t.titre}</span>
      <span class="aw-heure" style={{ color: k.gris }}>{t.heure ? t.heure.slice(0, 5) : ''}</span>
    </div>
  )
  return (
    <div class="aw-mur">
      <div class="aw" style={{ background: transparent ? 'rgba(0,0,0,.27)' : fond }}>
        <div class="aw-date">
          <small style={{ color: k.gris }}>{JOURS_LONGS[d.getDay()].toLowerCase()}</small>
          <b style={{ color: k.texte }}><Numero n={d.getDate()} couleur={k.rouge} /></b>
          <small style={{ color: k.gris }}>{MOIS_COURTS[d.getMonth()]}</small>
          <span class="aw-plus">＋</span>
        </div>
        <div class="aw-trait" />
        <div class="aw-liste">
          {retard.length > 0 && <div class="aw-titre" style={{ color: k.rouge }}>En retard</div>}
          {retard.map((t) => ligne(t, k.rouge))}
          <div class="aw-titre" style={{ color: k.jour }}>Aujourd'hui{jour.length ? ` · ${jour.length}` : ''}</div>
          {jour.length ? jour.map((t) => ligne(t, '#1F7A5C')) : <div class="aw-ligne" style={{ color: k.gris }}>Journée libre 🎉</div>}
          {demain.length > 0 && <div class="aw-titre" style={{ color: k.gris }}>Demain</div>}
          {demain.map((t) => ligne(t, '#B9C0BC', true))}
        </div>
      </div>
    </div>
  )
}

export function ReglagesWidget({ taches }) {
  const [fond, setFond] = useState(fondWidget())
  const choisir = (f) => { setFond(f); changerFondWidget(f) }
  const libre = !COULEURS_WIDGET.some((c) => c.id === fond)
  return (
    <div>
      <ApercuWidget taches={taches} fond={fond} />
      <p class="aide">Couleur du fond :</p>
      <div class="pastilles-couleur">
        {COULEURS_WIDGET.map((c) => (
          <button key={c.id} class={`pastille-couleur ${fond === c.id ? 'choisie' : ''} ${c.id === 'transparent' ? 'transparente' : ''}`}
            style={c.id === 'transparent' ? {} : { background: c.id }} onClick={() => choisir(c.id)} aria-label={c.nom} title={c.nom} />
        ))}
        <label class={`pastille-couleur libre ${libre ? 'choisie' : ''}`} style={libre ? { background: fond } : {}} title="Autre couleur">
          🎨<input type="color" value={libre ? fond : '#FFFFFF'} onInput={(e) => choisir(e.currentTarget.value.toUpperCase())} />
        </label>
      </div>
    </div>
  )
}
