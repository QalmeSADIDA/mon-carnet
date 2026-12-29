// Aperçu de l'écran d'alarme des tâches qui insistent (onglet Tests, dans l'aperçu seulement).
// Sur le téléphone, le vrai écran est AlarmeActivity.java + OndesView.java : garder les deux dessins identiques.
import { useEffect, useRef, useState } from 'preact/hooks'
import { SONNERIES } from './sons.js'

const CLOCHE = new Path2D('M6 8.2C6 4.8 8.7 2.2 12 2.2S18 4.8 18 8.2C18 12.6 19.4 14 20.7 15.3 21.4 16 20.9 17.1 20 17.1H4C3.1 17.1 2.6 16 3.3 15.3 4.6 14 6 12.6 6 8.2Z')
const BATTANT = new Path2D('M10.1 20C10.8 21.7 13.2 21.7 13.9 20')

/** Trois ondes qui s'élargissent autour d'une cloche qui sonne (0,9 s) puis se repose (0,7 s), comme la vibration. */
export function dessinerOndes(c, l, h, t) {
  const cx = l / 2, cy = h / 2, R = Math.min(l, h) / 2, r = R * .36
  c.clearRect(0, 0, l, h)
  for (let i = 0; i < 3; i++) {
    const q = (t / 2.4 + i / 3) % 1
    c.fillStyle = `rgba(255,255,255,${.27 * (1 - q)})`
    c.beginPath(); c.arc(cx, cy, r + (R - r) * (1 - (1 - q) * (1 - q)), 0, 7); c.fill()
  }
  const q = (t % 1.6) / 1.6, force = q < .5625 ? Math.sin(Math.PI * q / .5625) : 0
  const angle = 17 * force * Math.sin(2 * Math.PI * 5.5 * t)
  c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, r * (1 + .05 * force), 0, 7); c.fill()
  const k = r * 1.12 / 24
  c.save(); c.translate(cx, cy); c.scale(k, k)
  c.translate(0, -9.8); c.rotate(angle * Math.PI / 180); c.translate(-12, -2.2)
  c.fillStyle = c.strokeStyle = '#1F7A5C'; c.lineWidth = 2; c.lineCap = 'round'
  c.fill(CLOCHE); c.translate(-angle * .12, 0); c.stroke(BATTANT)
  c.restore()
}

export function EcranAlarme({ sonnerie, onFermer }) {
  const toile = useRef(null)
  const [heure] = useState(() => new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))
  useEffect(() => {
    const son = new Audio(SONNERIES.find((s) => s.id === sonnerie).url)
    son.loop = true; son.volume = .7; son.play().catch(() => {})
    const e = toile.current, d = devicePixelRatio || 1
    e.width = e.clientWidth * d; e.height = e.clientHeight * d
    const c = e.getContext('2d'), fixe = matchMedia('(prefers-reduced-motion: reduce)').matches
    let n
    const image = (ms) => { dessinerOndes(c, e.width, e.height, fixe ? 1.3 : ms / 1000); if (!fixe) n = requestAnimationFrame(image) }
    n = requestAnimationFrame(image)
    return () => { son.pause(); cancelAnimationFrame(n) }
  }, [])
  return (
    <div class="alarme" role="alertdialog" aria-label="Écran d'alarme">
      <time>{heure}</time>
      <canvas ref={toile} />
      <h2>Prendre la chemise des virements</h2>
      <p>Prévu à 16 h 05</p>
      <button class="fait" onClick={onFermer}>Fait</button>
      <div class="plus-tard">{['+10 min', '+30 min', '+1 h'].map((m) => <button key={m} onClick={onFermer}>{m}</button>)}</div>
      <button class="annuler" onClick={onFermer}>Annuler la tâche</button>
    </div>
  )
}
