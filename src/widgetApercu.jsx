// Aperçu du widget dans les Réglages + choix de la couleur de fond et de la transparence.
// L'aperçu reprend le dessin du vrai widget Android (WidgetTaches.java) : mode caché, « Afficher » / « Cacher »,
// retour au mode caché après 10 s, liste qui défile, texte des tâches en entier.
import { useEffect, useRef, useState } from 'preact/hooks'
import './polices.css'
import { Palette } from 'lucide-preact'
import { Puces } from './ui.jsx'
import { today, addDays, parse, JOURS_LONGS, tachesActives } from './logic.js'
import { COULEURS_WIDGET, styleWidget, changerStyleWidget } from './natif.js'

const ROUGE = '#D6322E'
const luminance = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255 }
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
// Polices proposées (mêmes noms que dans WidgetTaches.java)
export const POLICES_TEXTE = [
  { id: 'inter', label: 'Inter', css: "'W Inter', system-ui" }, { id: 'roboto', label: 'Roboto', css: 'Roboto, system-ui, sans-serif' },
  { id: 'nunito', label: 'Nunito', css: "'W Nunito', system-ui" }, { id: 'poppins', label: 'Poppins', css: "'W Poppins', system-ui" },
]
export const POLICES_ARABE = [
  { id: 'ruqaa', label: 'Ruqaa', css: "'W Ruqaa'" }, { id: 'amiri', label: 'Amiri', css: "'W Amiri'" },
  { id: 'scheherazade', label: 'Scheherazade', css: "'W Scheherazade'" }, { id: 'naskh', label: 'Naskh', css: "'W Naskh'" }, { id: 'kufi', label: 'Kufi', css: "'W Kufi'" },
]
const cssPolice = (liste, id) => (liste.find((p) => p.id === id) || liste[0]).css

const enRgba = (hex, op) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${op / 100})` }

// Le numéro du jour avec les « 1 » en rouge
function Numero({ n, couleur }) {
  return <>{String(n).split('').map((ch, i) => <span key={i} style={{ color: ch === '1' ? couleur : undefined }}>{ch}</span>)}</>
}

export function ApercuWidget({ taches, style }) {
  const [affiche, setAffiche] = useState(false)
  const [dhikr, setDhikr] = useState({ akbar: 0, istighfar: 0, subhan: 0 }) // dans l'aperçu seulement (le vrai compteur est dans le widget)
  const minuterie = useRef(null)
  const afficher = () => { setAffiche(true); clearTimeout(minuterie.current); minuterie.current = setTimeout(() => setAffiche(false), 10000) }
  const cacher = () => { clearTimeout(minuterie.current); setAffiche(false) }
  useEffect(() => () => clearTimeout(minuterie.current), [])

  const { fond, opacite } = style
  const policeTexte = cssPolice(POLICES_TEXTE, style.texte || 'inter')
  const policeArabe = cssPolice(POLICES_ARABE, style.arabe || 'ruqaa')
  const fonce = luminance(fond) < 0.5 // la transparence ne touche que le cadre, pas l'écriture
  const k = fonce ? { texte: '#FFFFFF', gris: '#D5DAD8', rouge: '#FF6B63', jour: '#FF9A6E' } : { texte: '#1D2321', gris: '#7A837F', rouge: ROUGE, jour: '#E8603C' }
  const t0 = today(), d = parse(t0)
  const actives = tachesActives(taches)
  const retard = actives.filter((t) => t.date && t.date < t0)
  const jour = actives.filter((t) => t.date === t0)
  const demain = actives.filter((t) => t.date === addDays(t0, 1))
  const ligne = (t, couleurRond, gris) => (
    <div class="aw-ligne" key={t.id}>
      <span class="aw-rond" style={{ borderColor: couleurRond }} />
      <span class="aw-texte" style={{ color: gris ? k.gris : k.texte }}>{t.titre}</span>
      <span class="aw-heure" style={{ color: k.gris }}>{t.heure ? t.heure.slice(0, 5) : ''}</span>
    </div>
  )
  return (
    <div class="aw-mur">
      <div class="aw" style={{ background: enRgba(fond, opacite), fontFamily: policeTexte }}>
        <div class="aw-date">
          <small style={{ color: k.gris }}>{JOURS_LONGS[d.getDay()].toLowerCase()}</small>
          <b style={{ color: k.texte }}><Numero n={d.getDate()} couleur={k.rouge} /></b>
          <small style={{ color: k.gris }}>{MOIS_COURTS[d.getMonth()]}</small>
          <span class="aw-plus">＋</span>
        </div>
        <div class="aw-trait" />
        <div class="aw-zone">
          {!affiche ? (
            <div class="aw-bloc">
              <div class="aw-dhikr">
                <button class="aw-dhikr-ligne" onClick={() => setDhikr((d) => ({ ...d, akbar: d.akbar + 1 }))}>
                  <span class="aw-compteur" style={{ color: k.rouge }}>{dhikr.akbar}</span>
                  <span class="aw-arabe" lang="ar" dir="rtl" style={{ color: k.texte, fontFamily: policeArabe }}>اللَّهُ أَكْبَرُ</span>
                </button>
                <button class="aw-dhikr-ligne" onClick={() => setDhikr((d) => ({ ...d, istighfar: d.istighfar + 1 }))}>
                  <span class="aw-compteur" style={{ color: k.rouge }}>{dhikr.istighfar}</span>
                  <span class="aw-arabe" lang="ar" dir="rtl" style={{ color: k.texte, fontFamily: policeArabe }}>أَسْتَغْفِرُ اللَّهَ</span>
                </button>
                <button class="aw-dhikr-ligne" onClick={() => setDhikr((d) => ({ ...d, subhan: d.subhan + 1 }))}>
                  <span class="aw-compteur" style={{ color: k.rouge }}>{dhikr.subhan}</span>
                  <span class="aw-arabe" lang="ar" dir="rtl" style={{ color: k.texte, fontFamily: policeArabe }}>سُبْحَانَ اللَّهِ</span>
                </button>
              </div>
              <button class="aw-bouton petit" style={{ color: k.rouge }} onClick={afficher}>Afficher</button>
            </div>
          ) : (
            <>
              <div class="aw-bloc">
              <div class="aw-liste" key="liste">
                {retard.length > 0 && <div class="aw-titre" style={{ color: k.rouge }}>En retard · {retard.length}</div>}
                {retard.map((t) => ligne(t, k.rouge))}
                <div class="aw-titre" style={{ color: k.jour }}>Aujourd'hui{jour.length ? ` · ${jour.length}` : ''}</div>
                {jour.length ? jour.map((t) => ligne(t, '#1F7A5C')) : <div class="aw-ligne" style={{ color: k.gris }}>Journée libre 🎉</div>}
                {demain.length > 0 && <div class="aw-titre" style={{ color: k.gris }}>Demain</div>}
                {demain.map((t) => ligne(t, '#B9C0BC', true))}
              </div>
              <button class="aw-bouton petit" style={{ color: k.rouge }} onClick={cacher}>Cacher</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export function ReglagesWidget({ taches }) {
  const [style, setStyle] = useState(styleWidget())
  const changer = (modif) => { const s = { ...style, ...modif }; setStyle(s); changerStyleWidget(s) }
  const libre = !COULEURS_WIDGET.some((c) => c.id === style.fond)
  return (
    <div>
      <ApercuWidget taches={taches} style={style} />
      <p class="aide">Touche « Afficher » pour essayer : les tâches se recachent toutes seules après 10 s.</p>
      <h4 class="titre-groupe">Couleur du fond</h4>
      <div class="pastilles-couleur">
        {COULEURS_WIDGET.map((c) => (
          <button key={c.id} class={`pastille-couleur ${style.fond === c.id ? 'choisie' : ''}`} style={{ background: c.id }} onClick={() => changer({ fond: c.id })} aria-label={c.nom} title={c.nom} />
        ))}
        <label class={`pastille-couleur libre ${libre ? 'choisie' : ''}`} style={libre ? { background: style.fond } : {}} title="Autre couleur">
          <Palette size={18} /><input type="color" value={libre ? style.fond : '#FFFFFF'} onInput={(e) => changer({ fond: e.currentTarget.value.toUpperCase() })} />
        </label>
      </div>
      <label class="etiquette-champ">
        Opacité du cadre : <b>{style.opacite} %</b> {style.opacite < 100 && <small>(seul le cadre devient transparent, l'écriture reste pleine)</small>}
        <input type="range" class="curseur" min="0" max="100" step="5" value={style.opacite} onInput={(e) => changer({ opacite: Number(e.currentTarget.value) })} />
      </label>
      <h4 class="titre-groupe">Police du texte</h4>
      <Puces options={POLICES_TEXTE.map((p) => ({ id: p.id, label: p.label }))} valeur={style.texte || 'inter'} onChoix={(id) => changer({ texte: id })} />
      <h4 class="titre-groupe">Police de l'arabe</h4>
      <div class="choix-arabe">
        {POLICES_ARABE.map((p) => (
          <button key={p.id} class={`puce ${(style.arabe || 'ruqaa') === p.id ? 'actif' : ''}`} onClick={() => changer({ arabe: p.id })}>
            <span lang="ar" style={{ fontFamily: p.css, fontSize: '18px' }}>اللَّهُ أَكْبَرُ</span> <small>{p.label}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
