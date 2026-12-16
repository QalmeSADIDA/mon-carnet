// Point d'entrée de l'appli Mon Carnet.
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import './style.css'
import { DEMO, VERSION } from './config.js'
import { useCarnet, synchroniser, ecouterTempsReel, supabase, onChange, getEtat, viderCache } from './store.js'
import { planifierNotifications, surClicNotification, natif, etatAlarmesExactes, autoriserAlarmesExactes, notificationTest, calculerNotifications } from './notifs.js'
import { deverrouiller, surveillerVerrou } from './lock.js'
import { chercherMiseAJour, installerMiseAJour } from './update.js'
import { Aujourdhui, Bilan, Argent, Engagements, Tableau } from './screens.jsx'
import { MenuAjout, NouvelleTache, Reporter, Depense, Revenu, NouvelEngagement } from './sheets.jsx'
import { Feuille, demander, Puces, useCompteur } from './ui.jsx'
import { fmtDA, total, today } from './logic.js'

const ONGLETS = [
  { id: 'aujourdhui', emoji: '📋', label: "Aujourd'hui" },
  { id: 'argent', emoji: '💰', label: 'Argent' },
  { id: 'engagements', emoji: '🤝', label: 'Engagements' },
  { id: 'tableau', emoji: '📊', label: 'Tableau' },
]

// ---------- Thème clair / sombre ----------
// 'auto' suit le réglage du téléphone ; 'clair' ou 'sombre' le forcent.
const K_THEME = 'carnet_theme'
const lireTheme = () => { try { return localStorage.getItem(K_THEME) || 'auto' } catch { return 'auto' } }
const sombreSysteme = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches
function appliquerTheme(choix) {
  const sombre = choix === 'sombre' || (choix === 'auto' && sombreSysteme())
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#14332A' : '#1F7A5C')
  return sombre
}
appliquerTheme(lireTheme())

function useTheme() {
  const [choix, setChoix] = useState(lireTheme())
  const [sombre, setSombre] = useState(() => appliquerTheme(choix))
  useEffect(() => {
    setSombre(appliquerTheme(choix))
    try { localStorage.setItem(K_THEME, choix) } catch {}
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
    const f = () => setSombre(appliquerTheme(choix))
    mq?.addEventListener?.('change', f)
    return () => mq?.removeEventListener?.('change', f)
  }, [choix])
  return { choix, setChoix, sombre, basculer: () => setChoix(sombre ? 'clair' : 'sombre') }
}

// Replanifie les notifications à chaque changement (avec un petit délai)
let minuterieNotif = null
onChange(() => { clearTimeout(minuterieNotif); minuterieNotif = setTimeout(() => planifierNotifications(getEtat()), 1500) })

function Connexion() {
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [msg, setMsg] = useState(null)
  const [attente, setAttente] = useState(false)
  const agir = async (creer) => {
    setAttente(true); setMsg(null)
    const r = creer ? await supabase.auth.signUp({ email, password: mdp }) : await supabase.auth.signInWithPassword({ email, password: mdp })
    setAttente(false)
    if (r.error) setMsg({ err: true, t: traduire(r.error.message) })
    else if (creer && !r.data.session) setMsg({ t: '📧 Compte créé. Ouvre le mail de confirmation reçu, touche le lien, puis reviens ici et touche « Se connecter ».' })
  }
  return (
    <div class="connexion">
      <div class="logo">📒</div>
      <h1>Mon Carnet</h1>
      <p class="aide">Connecte-toi à ton carnet. La première fois, crée ton compte.</p>
      <input class="champ grand" type="email" placeholder="Email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} autoComplete="email" />
      <input class="champ grand" type="password" placeholder="Mot de passe (8 caractères min.)" value={mdp} onInput={(e) => setMdp(e.currentTarget.value)} autoComplete="current-password" />
      {msg && <p class={msg.err ? 'avertissement' : 'info'}>{msg.t}</p>}
      <button class="btn-principal" disabled={attente || !email || mdp.length < 8} onClick={() => agir(false)}>Se connecter</button>
      <button class="btn-secondaire" disabled={attente || !email || mdp.length < 8} onClick={() => agir(true)}>Créer mon compte</button>
    </div>
  )
}
const traduire = (m) => (/Invalid login/i.test(m) ? 'Email ou mot de passe incorrect.' : /not confirmed/i.test(m) ? "Ton email n'est pas encore confirmé : ouvre le mail de confirmation." : /already registered/i.test(m) ? 'Ce compte existe déjà : touche « Se connecter ».' : m)

function Verrou({ onOuvert }) {
  const essayer = async () => { if (await deverrouiller()) onOuvert() }
  useEffect(() => { essayer() }, [])
  return (
    <div class="connexion">
      <div class="logo">🔒</div>
      <h1>Mon Carnet</h1>
      <button class="btn-principal" onClick={essayer}>Déverrouiller</button>
    </div>
  )
}

function Reglages({ onFermer, infos, maj, theme }) {
  const [alarmes, setAlarmes] = useState('…')
  const [prochaines, setProchaines] = useState([])
  useEffect(() => { etatAlarmesExactes().then(setAlarmes); setProchaines(calculerNotifications(getEtat()).slice(0, 5)) }, [])
  return (
    <Feuille titre="⚙️ Réglages" onFermer={onFermer}>
      <h3>Apparence</h3>
      <Puces options={[{ id: 'auto', label: '📱 Comme le téléphone' }, { id: 'clair', label: '☀️ Clair' }, { id: 'sombre', label: '🌙 Sombre' }]} valeur={theme.choix} onChoix={theme.setChoix} />
      <h3>Notifications</h3>
      {natif && alarmes !== 'granted' && (
        <button class="carte alerte" onClick={async () => { await autoriserAlarmesExactes(); setAlarmes(await etatAlarmesExactes()) }}>⚠️ Autoriser les rappels à l'heure exacte (touche ici)</button>
      )}
      {natif && <button class="btn-secondaire" onClick={() => notificationTest()}>Envoyer une notification test (dans 5 s)</button>}
      <p class="aide">Prochains rappels :</p>
      {prochaines.map((n) => <div class="carte petite" key={n.id}><b>{n.at.toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</b> — {n.title}<br /><small class="gris">{n.body}</small></div>)}
      {!prochaines.length && <p class="aide">Aucun rappel prévu.</p>}

      <h3>Synchronisation</h3>
      <p class="aide">{DEMO ? 'Aperçu : données d’exemple, rien n’est enregistré en ligne.' : infos.enLigne ? `✅ Synchronisé${infos.synchro ? ' à ' + infos.synchro.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}` : `⚠️ Hors ligne — tes changements partiront dès le retour du réseau.`}</p>
      {!DEMO && <button class="btn-secondaire" onClick={() => synchroniser()}>Synchroniser maintenant</button>}

      <h3>Version</h3>
      <p class="aide">Mon Carnet {VERSION}</p>
      {maj && <button class="btn-principal" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}>⬇️ Installer la version {maj.version}</button>}

      {!DEMO && (
        <button class="lien danger" onClick={async () => { if (demander('Se déconnecter ?')) { await supabase.auth.signOut(); viderCache(); location.reload() } }}>Se déconnecter</button>
      )}
    </Feuille>
  )
}

function App() {
  const data = useCarnet()
  const [session, setSession] = useState(DEMO ? { demo: true } : undefined)
  const [verrouille, setVerrouille] = useState(natif)
  const [onglet, setOnglet] = useState('aujourdhui')
  const [ecran, setEcran] = useState(null)
  const [feuille, setFeuille] = useState(null)
  const [message, setMessage] = useState(null)
  const [maj, setMaj] = useState(null)
  const [reglages, setReglages] = useState(false)
  const theme = useTheme()
  const totalAnime = useCompteur(total(data.mouvements.filter((m) => !m.supprime)))

  useEffect(() => {
    if (DEMO) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: abo } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => abo.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session || DEMO) { planifierNotifications(getEtat()); return }
    synchroniser().then(() => planifierNotifications(getEtat()))
    ecouterTempsReel()
    chercherMiseAJour().then(setMaj)
    const inter = setInterval(synchroniser, 60000)
    return () => clearInterval(inter)
  }, [session])

  useEffect(() => {
    surveillerVerrou(() => setVerrouille(true), () => synchroniser())
    surClicNotification((cible) => {
      if (cible === 'bilan') setEcran('bilan')
      else if (cible === 'salaire') { setOnglet('argent'); setFeuille({ type: 'revenu', data: 'salaire' }) }
      else { setEcran(null); setOnglet('aujourdhui') }
    })
  }, [])

  if (session === undefined) return <div class="connexion"><div class="logo">📒</div></div>
  if (!session) return <Connexion />
  if (verrouille) return <Verrou onOuvert={() => setVerrouille(false)} />

  const toast = (t) => { setMessage(t); setTimeout(() => setMessage(null), 2600) }
  const fermer = () => setFeuille(null)
  const fait = (t) => { setFeuille(null); toast(t) }
  const ouvrir = (type, d) => {
    if (type === 'ecran') return setEcran(d)
    setFeuille({ type, data: d })
  }
  const props = { data, ouvrir, toast }

  return (
    <div class="appli">
      <header class="barre-haut">
        <div>
          <div class="titre-appli">📒 Mon Carnet{DEMO && <span class="badge demo">APERÇU</span>}</div>
          <div class="sous-titre chiffre-anime">{fmtDA(totalAnime)} disponibles</div>
        </div>
        <div class="haut-droite">
          {!DEMO && <span class={`point ${data.infos.enLigne ? 'ok' : 'ko'}`} title={data.infos.enLigne ? 'Synchronisé' : 'Hors ligne'} />}
          <button class="btn-rond" onClick={theme.basculer} aria-label={theme.sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}>{theme.sombre ? '☀️' : '🌙'}</button>
          <button class="btn-rond" onClick={() => setReglages(true)} aria-label="Réglages">⚙️</button>
        </div>
      </header>

      {maj && <button class="bandeau-maj" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}>⬇️ Nouvelle version {maj.version} disponible — toucher pour installer</button>}

      <main key={ecran || onglet}>
        {ecran === 'bilan' ? <Bilan {...props} retour={() => setEcran(null)} /> : (
          <>
            {onglet === 'aujourdhui' && <Aujourdhui {...props} />}
            {onglet === 'argent' && <Argent {...props} />}
            {onglet === 'engagements' && <Engagements {...props} />}
            {onglet === 'tableau' && <Tableau {...props} />}
          </>
        )}
      </main>

      <button class="fab" onClick={() => setFeuille({ type: 'menu' })} aria-label="Ajouter">＋</button>

      <nav class="onglets">
        {ONGLETS.map((o) => (
          <button key={o.id} class={`onglet ${onglet === o.id && !ecran ? 'actif' : ''}`} onClick={() => { setEcran(null); setOnglet(o.id) }}>
            <span class="emoji-l">{o.emoji}</span><span>{o.label}</span>
          </button>
        ))}
      </nav>

      {feuille?.type === 'menu' && <MenuAjout onFermer={fermer} onChoix={(t) => setFeuille({ type: t })} />}
      {feuille?.type === 'tache' && <NouvelleTache onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'reporter' && <Reporter tache={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'depense' && <Depense initial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'revenu' && <Revenu typeInitial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'engagement' && <NouvelEngagement onFermer={fermer} onFait={fait} />}
      {reglages && <Reglages onFermer={() => setReglages(false)} infos={data.infos} maj={maj} theme={theme} />}

      {message && <div class="toast">{message}</div>}
    </div>
  )
}

render(<App />, document.getElementById('app'))
