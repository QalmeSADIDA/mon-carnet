// Animation du logo à l'ouverture : le carnet se dessine, le crayon écrit la coche, puis l'appli apparaît.
// Elle joue par-dessus l'appli, qui se prépare pendant ce temps ; toucher l'écran la passe.
// Les mouvements sont dans style.css (.demarrage).
import { useState, useEffect, useRef } from 'preact/hooks'

const DUREE = 1250 // ms, avant l'effacement (240 ms)

export function Demarrage({ onFini }) {
  const [part, setPart] = useState(false)
  const fini = useRef(false)
  const partir = () => {
    if (fini.current) return
    fini.current = true
    setPart(true)
    setTimeout(onFini, 240)
  }
  useEffect(() => {
    // « Réduire les animations » activé sur le téléphone : on ouvre directement
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { fini.current = true; onFini(); return }
    const m = setTimeout(partir, DUREE)
    return () => clearTimeout(m)
  }, [])
  return (
    <div class={`demarrage ${part ? 'part' : ''}`} onPointerDown={partir} aria-hidden="true">
      <div class="demarrage-logo">
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path class="d-carnet" pathLength="1" d="M7.5 3.5h9.5a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H7.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z" />
          {[7, 10.35, 13.65, 17].map((y, i) => <path key={y} class="d-anneau" style={{ '--i': i }} d={`M3.6 ${y}h3.4`} />)}
          <path class="d-coche" pathLength="1" stroke-width="1.9" d="M9.6 12.3l2.2 2.2 4.4-5" />
          <path class="d-crayon" fill="#fff" stroke="#1F7A5C" stroke-width=".7" d="M0 0l.95-3.1 5.3-5.3a1.55 1.55 0 0 1 2.2 2.2L3.1-.95z" />
        </svg>
      </div>
      <b class="demarrage-nom">Mon Carnet</b>
    </div>
  )
}
