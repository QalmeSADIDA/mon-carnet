// Écrans « Sommeil » et « Rapport du mois ».
import { useEffect, useState } from 'preact/hooks'
import { Feuille } from './ui.jsx'
import { enregistrer } from './store.js'
import { natif } from './notifs.js'
import { today, addDays, fmtDate, MOIS_LONGS } from './logic.js'
import { statsSommeil, heureCourte, duree, accesSommeil, demanderAccesSommeil, synchroSommeil } from './sommeil.js'

const nomMois = (ym) => (ym ? `${MOIS_LONGS[Number(ym.slice(5, 7)) - 1].toLowerCase()} ${ym.slice(0, 4)}` : '')

// ---------- Petite carte sur « Aujourd'hui » ----------
export function CarteNuit({ sommeil, ouvrir }) {
  const [acces, setAcces] = useState(true)
  useEffect(() => { accesSommeil().then(setAcces) }, [])
  const nuit = sommeil.find((n) => !n.supprime && n.date === today())
  if (!acces) {
    return (
      <button class="carte-nuit inactive" onClick={async () => { await demanderAccesSommeil() }}>
        <span class="lune">😴</span>
        <span class="nuit-texte"><b>Activer la détection du sommeil</b><small>Réglages → « Accès aux données d'utilisation » → Mon Carnet</small></span>
      </button>
    )
  }
  return (
    <button class="carte-nuit" onClick={() => ouvrir('sommeil')}>
      <span class="lune">😴</span>
      {nuit ? (
        <span class="nuit-texte"><b>Cette nuit · {duree(nuit.duree_min)}</b><small>{heureCourte(nuit.coucher)} → {heureCourte(nuit.lever)}</small></span>
      ) : (
        <span class="nuit-texte"><b>Sommeil</b><small>{natif ? 'Nuit pas encore détectée' : 'Voir mes nuits'}</small></span>
      )}
      <span class="chevron">›</span>
    </button>
  )
}

// ---------- Feuille « Sommeil » ----------
export function FeuilleSommeil({ sommeil, onFermer }) {
  const [edition, setEdition] = useState(null)
  useEffect(() => { synchroSommeil() }, [])
  const s = statsSommeil(sommeil, 14)
  // Barre d'une nuit sur une échelle de 20 h → 12 h (16 heures)
  const pos = (iso) => { const d = new Date(iso); const m = ((d.getHours() - 20 + 24) % 24) * 60 + d.getMinutes(); return Math.min(100, Math.max(0, (m / (16 * 60)) * 100)) }
  return (
    <Feuille titre="😴 Mon sommeil" onFermer={onFermer}>
      {!s && <p class="aide">Pas encore de nuit détectée. Laisse ton téléphone se reposer la nuit 🙂 : l'appli devine le coucher (l'écran s'éteint) et le lever (il se rallume).</p>}
      {s && (
        <>
          <div class="grille-2">
            <div class="carte chiffre"><small>Durée moyenne</small><b>{duree(s.dureeMoy)}</b></div>
            <div class="carte chiffre"><small>Régularité</small><b>{s.regularite}</b></div>
            <div class="carte chiffre"><small>Coucher moyen</small><b>{s.coucherMoy}</b></div>
            <div class="carte chiffre"><small>Lever moyen</small><b>{s.leverMoy}</b></div>
          </div>
          <h3>14 dernières nuits</h3>
          <div class="echelle-nuit"><span>20 h</span><span>0 h</span><span>4 h</span><span>8 h</span><span>12 h</span></div>
          {s.nuits.map((n) => (
            <button class="ligne-nuit" key={n.id} onClick={() => setEdition(n)}>
              <span class="nuit-jour">{fmtDate(n.date)}</span>
              <span class="piste"><i class={n.duree_min < 360 ? 'courte' : ''} style={{ left: `${pos(n.coucher)}%`, width: `${Math.max(2, pos(n.lever) - pos(n.coucher))}%` }} /></span>
              <span class="nuit-duree">{duree(n.duree_min)}{n.corrige ? ' ✏️' : ''}</span>
            </button>
          ))}
          <p class="aide">Touche une nuit pour corriger les heures (si tu étais réveillé sans le téléphone, par exemple).</p>
        </>
      )}
      {edition && <CorrigerNuit nuit={edition} onFermer={() => setEdition(null)} />}
    </Feuille>
  )
}

function CorrigerNuit({ nuit, onFermer }) {
  const [c, setC] = useState(heureCourte(nuit.coucher))
  const [l, setL] = useState(heureCourte(nuit.lever))
  const enregistrerNuit = () => {
    // Le coucher est la veille si après midi, sinon le jour même
    const coucher = new Date(`${Number(c.slice(0, 2)) >= 12 ? addDays(nuit.date, -1) : nuit.date}T${c}`)
    const lever = new Date(`${nuit.date}T${l}`)
    if (lever <= coucher) return alert('Le lever doit être après le coucher')
    enregistrer('sommeil', { id: nuit.id, coucher: coucher.toISOString(), lever: lever.toISOString(), duree_min: Math.round((lever - coucher) / 60000), corrige: true })
    onFermer()
  }
  return (
    <Feuille titre={`Nuit du ${fmtDate(addDays(nuit.date, -1))}`} onFermer={onFermer}>
      <label class="etiquette-champ">Coucher<input class="champ" type="time" value={c} onInput={(e) => setC(e.currentTarget.value)} /></label>
      <label class="etiquette-champ">Lever<input class="champ" type="time" value={l} onInput={(e) => setL(e.currentTarget.value)} /></label>
      <button class="btn-principal" onClick={enregistrerNuit}>Enregistrer</button>
      <button class="lien danger" onClick={() => { enregistrer('sommeil', { id: nuit.id, supprime: true, corrige: true }); onFermer() }}>Supprimer cette nuit</button>
    </Feuille>
  )
}

// ---------- Rapport du mois ----------
export function CarteRapport({ rapports, ouvrir }) {
  const r = rapports.filter((x) => !x.supprime && !x.lu).sort((a, b) => b.mois.localeCompare(a.mois))[0]
  if (!r) return null
  return (
    <button class="carte-rapport" onClick={() => ouvrir('rapport', r)}>
      <span class="lune">📊</span>
      <span class="nuit-texte"><b>Ton rapport de {nomMois(r.mois)} est prêt</b><small>{r.titre} · écrit par Claude</small></span>
      <span class="chevron">›</span>
    </button>
  )
}

// Petit rendu Markdown : titres (##), listes (-), gras (**…**). Pas de HTML injecté.
function enLigne(texte) {
  return texte.split(/(\*\*[^*]+\*\*)/g).map((m, i) => (m.startsWith('**') && m.endsWith('**') ? <b key={i}>{m.slice(2, -2)}</b> : m))
}
function Markdown({ texte }) {
  const blocs = []
  let liste = null
  for (const ligne of texte.split('\n')) {
    const l = ligne.trim()
    if (l.startsWith('- ')) { (liste ||= []).push(l.slice(2)); continue }
    if (liste) { blocs.push(<ul>{liste.map((x) => <li>{enLigne(x)}</li>)}</ul>); liste = null }
    if (!l) continue
    if (l.startsWith('#')) blocs.push(<h3>{enLigne(l.replace(/^#+\s*/, ''))}</h3>)
    else blocs.push(<p>{enLigne(l)}</p>)
  }
  if (liste) blocs.push(<ul>{liste.map((x) => <li>{enLigne(x)}</li>)}</ul>)
  return <div class="rapport">{blocs}</div>
}

export function FeuilleRapport({ rapport, rapports, onFermer }) {
  const [r, setR] = useState(rapport)
  useEffect(() => { if (!r.lu) enregistrer('rapports', { id: r.id, lu: true }) }, [r.id])
  const autres = rapports.filter((x) => !x.supprime && x.id !== r.id).sort((a, b) => b.mois.localeCompare(a.mois))
  return (
    <Feuille titre={`📊 ${nomMois(r.mois)}`} onFermer={onFermer}>
      <p class="aide">{r.titre} · écrit par Claude</p>
      <Markdown texte={r.contenu} />
      {autres.length > 0 && (
        <>
          <h3>Rapports précédents</h3>
          {autres.map((x) => <button class="carte petite" key={x.id} onClick={() => setR(x)}>📊 {nomMois(x.mois)} — {x.titre}</button>)}
        </>
      )}
    </Feuille>
  )
}
