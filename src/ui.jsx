// Petits éléments d'interface réutilisés partout : feuille du bas, pavé numérique, puces.
import { useState, useEffect, useRef } from 'preact/hooks'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { Capacitor } from '@capacitor/core'
import { X, Delete } from 'lucide-preact'
import { DEMO } from './config.js'
import { confirmer } from './confirmer.js'

// Demande de confirmation (dans l'aperçu web, les fenêtres de confirmation sont bloquées : on accepte directement)
export const demander = (msg) => (DEMO ? true : window.confirm(msg))

// Petite vibration du téléphone (seulement dans l'APK, avec retenue) ; « succes » = confirmation, avec son petit son
export function vibre(type = 'leger') {
  if (type === 'succes') return confirmer()
  if (!Capacitor.isNativePlatform()) return
  try { Haptics.impact({ style: ImpactStyle.Light }) } catch {}
}

// Chiffre qui défile doucement vers sa nouvelle valeur (ex. le total)
export function useCompteur(valeur, duree = 500) {
  const [affiche, setAffiche] = useState(valeur)
  const depart = useRef(valeur)
  useEffect(() => {
    const de = depart.current
    if (de === valeur || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setAffiche(valeur); depart.current = valeur; return }
    const t0 = performance.now()
    let id
    const pas = (t) => {
      const p = Math.min(1, (t - t0) / duree)
      const e = 1 - Math.pow(1 - p, 3)
      setAffiche(de + (valeur - de) * e)
      if (p < 1) id = requestAnimationFrame(pas); else depart.current = valeur
    }
    id = requestAnimationFrame(pas)
    return () => { cancelAnimationFrame(id); depart.current = valeur }
  }, [valeur])
  return affiche
}

// ---------- Touche « retour » du téléphone ----------
// Chaque feuille ouverte s'inscrit dans une pile ; la touche retour ferme la plus récente.
const pileRetour = []
export function useRetour(fermer) {
  const ref = useRef(fermer)
  ref.current = fermer
  useEffect(() => {
    const f = () => ref.current()
    pileRetour.push(f)
    return () => { const i = pileRetour.lastIndexOf(f); if (i >= 0) pileRetour.splice(i, 1) }
  }, [])
}
/** Ferme la feuille du dessus ; renvoie false s'il n'y en a aucune. */
export function retourPile() {
  const f = pileRetour[pileRetour.length - 1]
  if (!f) return false
  f()
  return true
}

export function Feuille({ titre, onFermer, children, plein = false, entete = null }) {
  const [ferme, setFerme] = useState(false)
  const fermer = () => { if (ferme) return; setFerme(true); setTimeout(onFermer, 190) }
  useRetour(fermer)
  return (
    <div class={`voile ${ferme ? 'ferme' : ''}`} onClick={(e) => e.target === e.currentTarget && fermer()}>
      <div class={`feuille ${plein ? 'plein' : ''} ${ferme ? 'ferme' : ''}`}>
        <div class="feuille-tete">
          <h2>{titre}</h2>
          <button class="btn-icone" onClick={fermer} aria-label="Fermer"><X size={22} /></button>
        </div>
        {entete}
        <div class="feuille-corps">{children}</div>
      </div>
    </div>
  )
}

// Choix en « pastilles » (o.icone : une icône Lucide facultative)
export function Puces({ options, valeur, onChoix, multi = false, defile = false }) {
  return (
    <div class={`puces ${defile ? 'defile' : ''}`}>
      {options.map((o) => {
        const actif = multi ? valeur?.includes(o.id) : valeur === o.id
        return (
          <button key={o.id} class={`puce ${actif ? 'actif' : ''}`} aria-pressed={actif} onClick={() => onChoix(o.id)}>
            {o.icone && <o.icone size={18} />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

// Choix sur une seule ligne, collé (2 à 4 options courtes)
export function Segments({ options, valeur, onChoix }) {
  return (
    <div class="segments" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={valeur === o.id} class={valeur === o.id ? 'actif' : ''} onClick={() => { vibre(); onChoix(o.id) }}>
          {o.icone && <o.icone size={18} />}{o.label}
        </button>
      ))}
    </div>
  )
}

// Titre d'une section, avec un petit nombre ou un montant à droite
export function TitreSection({ children, ton = '', droite }) {
  return <h3 class={`titre-section ${ton}`}><span>{children}</span>{droite != null && droite !== '' && <small>{droite}</small>}</h3>
}

export function Pave({ valeur, onChange }) {
  const appui = (k) => {
    if (k === '⌫') return onChange(valeur.slice(0, -1))
    if (valeur.length >= 9) return
    if (k === '000') return valeur && onChange(valeur + '000')
    if (valeur === '' && k === '0') return
    onChange(valeur + k)
  }
  return (
    <div class="pave">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map((k) => (
        <button key={k} class="touche" aria-label={k === '⌫' ? 'Effacer' : k} onClick={() => appui(k)}>{k === '⌫' ? <Delete size={24} /> : k}</button>
      ))}
    </div>
  )
}

export function Montant({ valeur }) {
  const n = Number(valeur || 0)
  return <div key={valeur} class={`montant-saisi ${n ? 'pulse' : 'vide'}`}>{n.toLocaleString('fr-FR').replace(/ | /g, ' ')} <small>DA</small></div>
}

export function ChoixDate({ valeur, onChoix, options, permettreSansDate = true }) {
  const [perso, setPerso] = useState(false)
  const estPerso = valeur && !options.some((o) => o.date === valeur)
  return (
    <div>
      <div class="puces">
        {options.map((o) => (
          <button key={o.id} class={`puce ${valeur === o.date && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); onChoix(o.date) }}>{o.label}</button>
        ))}
        <button class={`puce ${perso || estPerso ? 'actif' : ''}`} onClick={() => setPerso(true)}>Choisir…</button>
        {permettreSansDate && <button class={`puce ${valeur === null && !perso ? 'actif' : ''}`} onClick={() => { setPerso(false); onChoix(null) }}>Sans date</button>}
      </div>
      {(perso || estPerso) && <input type="date" class="champ" value={valeur || ''} onInput={(e) => onChoix(e.currentTarget.value || null)} />}
    </div>
  )
}

export function Vide({ icone: Icone, texte }) {
  return <div class="vide"><Icone size={36} /><p>{texte}</p></div>
}

export function Confettis() {
  const couleurs = ['#1F7A5C', '#E8A93A', '#C2413A', '#8FCDB3', '#23324A']
  return (
    <div class="confettis" aria-hidden="true">
      {Array.from({ length: 34 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 70}ms`, background: couleurs[i % couleurs.length], width: `${7 + (i % 3) * 2}px`, height: `${11 + (i % 4) * 2}px` }} />
      ))}
    </div>
  )
}

// Appui long (≈ 0,5 s sans bouger le doigt) → onLong(). Ignore les appuis sur les boutons.
export function useAppuiLong(onLong, delai = 500) {
  const ref = useRef(null)
  const declenche = useRef(false)
  const annuler = () => { if (ref.current) { clearTimeout(ref.current.t); ref.current = null } }
  return {
    onPointerDown: (e) => {
      // Les boutons d'action (✅ ⏭ …) gardent leur rôle ; le nom d'une personne accepte aussi l'appui long
      if (e.target.closest('button:not(.lien-personne), input, a')) return
      const x = e.clientX, y = e.clientY
      declenche.current = false
      ref.current = { x, y, t: setTimeout(() => { ref.current = null; declenche.current = true; vibre(); onLong() }, delai) }
    },
    // Après un appui long, on ignore le « clic » qui suit le relâchement du doigt
    onClickCapture: (e) => { if (declenche.current) { e.preventDefault(); e.stopPropagation(); declenche.current = false } },
    onPointerMove: (e) => { if (ref.current && Math.hypot(e.clientX - ref.current.x, e.clientY - ref.current.y) > 8) annuler() },
    onPointerUp: annuler,
    onPointerCancel: annuler,
    onContextMenu: (e) => e.preventDefault(),
  }
}

// Carte qu'on peut balayer : droite → onDroite, gauche → onGauche ; appui long → onLong.
// Utilisée pour les tâches et pour les engagements.
export function Balayable({ classe = '', style, texteDroite, texteGauche, onDroite, onGauche, onLong, children }) {
  const [dx, setDx] = useState(0)
  const depart = useRef(null)
  const long = useAppuiLong(() => onLong && onLong())
  const SEUIL = 90
  const bas = (e) => { long.onPointerDown(e); depart.current = { x: e.clientX, y: e.clientY, actif: false } }
  const bouge = (e) => {
    long.onPointerMove(e)
    const d = depart.current
    if (!d) return
    const x = e.clientX - d.x
    if (!d.actif && Math.abs(x) > 12 && Math.abs(x) > Math.abs(e.clientY - d.y)) { d.actif = true; e.currentTarget.setPointerCapture?.(e.pointerId) }
    if (d.actif) {
      const borne = Math.max(onGauche ? -140 : 0, Math.min(onDroite ? 140 : 0, x))
      if (Math.abs(borne) > SEUIL && Math.abs(dx) <= SEUIL) vibre()
      setDx(borne)
    }
  }
  const haut = () => {
    long.onPointerUp()
    const d = depart.current
    depart.current = null
    if (!d?.actif) return
    const v = dx
    setDx(0)
    if (v > SEUIL) onDroite && onDroite()
    else if (v < -SEUIL) onGauche && onGauche()
  }
  return (
    <div class="balayage">
      <div class={`fond-balayage ${dx > 0 ? 'droite' : 'gauche'} ${Math.abs(dx) > SEUIL ? 'pret' : ''}`} style={{ opacity: Math.min(1, Math.abs(dx) / 60) }}>
        <span>{texteDroite}</span><span>{texteGauche}</span>
      </div>
      <div class={`${classe} ${dx ? 'glisse' : ''}`} style={dx ? { ...(style || {}), transform: `translateX(${dx}px)` } : style}
        onPointerDown={bas} onPointerMove={bouge} onPointerUp={haut} onPointerCancel={haut}
        onContextMenu={long.onContextMenu} onClickCapture={long.onClickCapture}>
        {children}
      </div>
    </div>
  )
}
