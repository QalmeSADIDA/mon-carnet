// Point d'entrée de l'appli Mon Carnet.
import { render } from 'preact'
import { useEffect, useState, useRef } from 'preact/hooks'
import './style.css'
import { DEMO, VERSION } from './config.js'
import { useCarnet, synchroniser, ecouterTempsReel, supabase, onChange, getEtat, viderCache, instantane, restaurer } from './store.js'
import { planifierNotifications, surClicNotification, natif, etatAlarmesExactes, autoriserAlarmesExactes, notificationTest, calculerNotifications } from './notifs.js'
import { deverrouiller, surveillerVerrou } from './lock.js'
import { chercherMiseAJour, installerMiseAJour } from './update.js'
import { FeuilleSommeil, FeuilleRapport } from './sommeilUI.jsx'
import { ReglagesWidget } from './widgetApercu.jsx'
import { FeuilleBudget } from './budgetUI.jsx'
import { synchroSommeil, accesSommeil, demanderAccesSommeil } from './sommeil.js'
import { synchroDhikr } from './dhikr.js'
import { SONS, lireSon, changerSon, ecouterSon } from './sons.js'
import { majWidget, appliquerCochesWidget, batterieLibre, demanderBatterie, reglagesAppli, surLienWidget } from './natif.js'
import { App as AppCapacitor } from '@capacitor/app'
import { Aujourdhui, Bilan, Argent, Engagements, Tableau } from './screens.jsx'
import { Historique } from './historique.jsx'
import { MenuAjout, NouvelleTache, Reporter, Depense, Revenu, NouvelEngagement, Partiel, FichePersonne, ModifierArgent, MenuActions } from './sheets.jsx'
import { Feuille, demander, Puces, useCompteur, Nouveau, retourPile, vibre } from './ui.jsx'
import { fmtDA, total, today, budgetDuMois } from './logic.js'

const ONGLETS = [
  { id: 'aujourdhui', emoji: '📋', label: "Aujourd'hui" },
  { id: 'argent', emoji: '💰', label: 'Argent' },
  { id: 'engagements', emoji: '🤝', label: 'Engagements' },
  { id: 'tableau', emoji: '📊', label: 'Tableau' },
  { id: 'historique', emoji: '🕘', label: 'Historique' },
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
onChange(() => { clearTimeout(minuterieNotif); minuterieNotif = setTimeout(() => { planifierNotifications(getEtat()); majWidget() }, 1500) })

// Au retour dans l'appli : appliquer ce qui a été coché sur le widget
async function auRetour() { await appliquerCochesWidget(); majWidget(); synchroSommeil(); synchroDhikr() }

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
      {(!email || mdp.length < 8) && <p class="aide indice">✍️ Remplis ton email et un mot de passe d'au moins 8 caractères : les boutons s'allument. <Nouveau n={10} /></p>}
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

const PROPOSITIONS = [
  { n: 1, titre: 'Balayer une tâche', texte: 'Glisse une tâche vers la droite = Fait, vers la gauche = Reporter (comme Todoist). Les boutons restent.', ou: 'aujourdhui' },
  { n: 2, titre: 'Saisie rapide en une phrase', texte: '« café 200 », « appeler Karim demain 10h », « prêté 5000 à Yacine le 20 » : l’appli comprend et range toute seule.', ou: 'aujourdhui' },
  { n: 3, titre: 'Bouton « Annuler »', texte: 'Après chaque action (fait, dépense, suppression…), le message du bas propose « Annuler » pendant 5 secondes.', ou: 'aujourdhui' },
  { n: 4, titre: 'Dépenses en un geste', texte: 'Tes dépenses répétées (☕ Café 100, ⛽ Essence 2000…) deviennent des boutons : un seul toucher.', ou: 'argent' },
  { n: 5, titre: 'Combien je peux dépenser par jour', texte: 'Argent disponible − ce que tu dois rendre ce mois-ci, divisé par les jours jusqu’au 1er.', ou: 'argent' },
  { n: 6, titre: 'Remboursements partiels', texte: 'Rendre ou recevoir une partie (25 %, 50 %, montant libre) avec une barre de progression « reste à rendre ».', ou: 'engagements' },
  { n: 7, titre: 'Fiche par personne + message de rappel', texte: 'Touche un nom : tout ce que vous vous devez, l’historique, et un message poli prêt à envoyer sur WhatsApp.', ou: 'engagements' },
  { n: 8, titre: 'Bande de la semaine', texte: 'Les 7 prochains jours en haut avec des points ; touche un jour pour ne voir que ses tâches.', ou: 'aujourdhui' },
  { n: 9, titre: 'Série de bilans 🔥', texte: 'Compte les soirs d’affilée où tu as fait ton bilan, pour garder l’habitude.', ou: 'aujourdhui' },
  { n: 10, titre: 'Écran de connexion plus clair', texte: 'Un message explique pourquoi les boutons sont grisés tant que les cases ne sont pas remplies.', ou: null },
]

function Propositions({ onFermer, aller }) {
  return (
    <Feuille titre="🆕 Propositions d'amélioration" onFermer={onFermer}>
      <p class="aide">Chaque nouveauté porte une étiquette 🆕 avec son numéro dans l'aperçu. Dis-moi lesquelles garder pour la version 2 (par ex. « 1, 2, 4, 6 »).</p>
      {PROPOSITIONS.map((p) => (
        <button key={p.n} class="carte proposition" onClick={() => p.ou && aller(p.ou)}>
          <span class="nouveau grand">🆕 {p.n}</span>
          <span><b>{p.titre}</b><br /><small class="gris">{p.texte}</small></span>
        </button>
      ))}
    </Feuille>
  )
}

function BoutonAccesSommeil() {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    accesSommeil().then(setOk)
    const abo = AppCapacitor.addListener('resume', () => accesSommeil().then(setOk))
    return () => abo.then((a) => a.remove())
  }, [])
  return ok ? <p class="aide">✅ Détection du sommeil activée</p> : <button class="btn-principal" onClick={demanderAccesSommeil}>Activer la détection du sommeil</button>
}

// Onglets des réglages (ordre : le plus utilisé d'abord)
const ONGLETS_REGLAGES = [
  { id: 'rappels', icone: '🔔', label: 'Rappels' },
  { id: 'widget', icone: '🧩', label: 'Widget' },
  { id: 'budget', icone: '💰', label: 'Budget' },
  { id: 'sommeil', icone: '😴', label: 'Sommeil' },
  { id: 'apparence', icone: '🎨', label: 'Apparence' },
  { id: 'compte', icone: '👤', label: 'Compte' },
]

// Choix du son des rappels : toucher = écouter et choisir
function ChoixSon() {
  const [choix, setChoix] = useState(null)
  useEffect(() => { lireSon().then(setChoix) }, [])
  if (!choix) return null
  const changer = (c) => { const n = { ...choix, ...c }; setChoix(n); changerSon(n) }
  return (
    <>
      {SONS.map((s) => (
        <button key={s.id} class="ligne-reglage bouton" aria-pressed={choix.son === s.id} onClick={() => { changer({ son: s.id }); ecouterSon(s.id) }}>
          <span>▶ <b>{s.label}</b> <small class="gris">{s.detail}</small></span><span class="vert">{choix.son === s.id ? '✓' : ''}</span>
        </button>
      ))}
      <button class="ligne-reglage bouton" role="switch" aria-checked={choix.alarme} onClick={() => changer({ alarme: !choix.alarme })}>
        <span>Sonner même en silencieux<br /><small class="gris">Utilise le volume des alarmes</small></span>
        <span class={`interrupteur ${choix.alarme ? 'oui' : ''}`} />
      </button>
    </>
  )
}

// Petit bloc titré, façon réglages Android
function Groupe({ titre, children }) {
  return (
    <section class="groupe-reglage">
      {titre && <h4>{titre}</h4>}
      <div class="groupe-corps">{children}</div>
    </section>
  )
}

function Reglages({ onFermer, infos, maj, theme, ouvrir, data }) {
  const [onglet, setOnglet] = useState(() => { try { return localStorage.getItem('reglages_onglet') || 'rappels' } catch { return 'rappels' } })
  const choisir = (id) => { setOnglet(id); vibre(); try { localStorage.setItem('reglages_onglet', id) } catch {} }
  const [alarmes, setAlarmes] = useState('…')
  const [prochaines, setProchaines] = useState([])
  const [batterie, setBatterie] = useState(true)
  const [testLance, setTestLance] = useState(false)
  const verifier = () => { etatAlarmesExactes().then(setAlarmes); batterieLibre().then(setBatterie) }
  useEffect(() => {
    verifier(); setProchaines(calculerNotifications(getEtat()).slice(0, 5))
    if (!natif) return
    const abo = AppCapacitor.addListener('resume', verifier) // revenu des réglages Android : on revérifie
    return () => abo.then((a) => a.remove())
  }, [])
  const toutBon = alarmes === 'granted' && batterie
  const budget = budgetDuMois(data.budgets || [])

  const barre = (
    <div class="onglets-reglages" role="tablist">
      {ONGLETS_REGLAGES.map((o) => (
        <button key={o.id} role="tab" aria-selected={onglet === o.id} class={`onglet-reglage ${onglet === o.id ? 'actif' : ''}`} onClick={() => choisir(o.id)}>
          <span class="icone">{o.icone}</span>
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )

  return (
    <Feuille titre="⚙️ Réglages" onFermer={onFermer} plein entete={barre}>
      <div class="page-reglage" key={onglet}>
        {onglet === 'rappels' && (
          <>
            <Groupe titre="État">
              <div class={`etat-rappels ${toutBon || !natif ? 'ok' : 'alerte'}`}>
                <span class="grand-icone">{toutBon || !natif ? '✅' : '⚠️'}</span>
                <span><b>{toutBon || !natif ? 'Les rappels sont prêts' : 'Un réglage manque'}</b><br /><small>Rappels en mode réveil, même téléphone verrouillé</small></span>
              </div>
              <div class="ligne-reglage"><span>Rappels à l'heure exacte</span><span>{alarmes === 'granted' ? '✅' : '⚠️'}</span></div>
              {natif && alarmes !== 'granted' && <button class="btn-principal" onClick={async () => { await autoriserAlarmesExactes(); setAlarmes(await etatAlarmesExactes()) }}>Autoriser</button>}
              <div class="ligne-reglage"><span>Pas endormi par la batterie</span><span>{batterie ? '✅' : '⚠️'}</span></div>
              {natif && !batterie && <button class="btn-principal" onClick={demanderBatterie}>Autoriser en arrière-plan</button>}
            </Groupe>

            <Groupe titre="Son des rappels"><ChoixSon /></Groupe>

            <Groupe titre="Tester">
              <button class="ligne-reglage bouton" onClick={() => notificationTest()}><span>🔔 Notification dans 5 s</span><span class="fleche">›</span></button>
              <button class="ligne-reglage bouton" onClick={() => { notificationTest(60); setTestLance(true) }}>
                <span>{testLance ? '⏳ Verrouille ton téléphone maintenant…' : '🔒 Téléphone verrouillé (dans 1 min)'}</span><span class="fleche">›</span>
              </button>
            </Groupe>

            <Groupe titre="Prochains rappels">
              {prochaines.map((n) => (
                <div class="ligne-reglage" key={n.id}>
                  <span><b>{n.title}</b><br /><small class="gris">{n.body}</small></span>
                  <small class="heure-rappel">{n.at.toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</small>
                </div>
              ))}
              {!prochaines.length && <p class="aide">Aucun rappel prévu.</p>}
            </Groupe>

            <Groupe titre="Si un rappel n'arrive pas (OnePlus)">
              <ol class="etapes">
                <li><b>Verrouille l'appli</b> dans les applis récentes : ouvre Mon Carnet, bouton des applis récentes, puis 🔒 sur sa carte (ou fais-la glisser vers le bas).</li>
                <li>Réglages de l'appli → <b>Batterie</b> → « Autoriser l'activité en arrière-plan ».</li>
                <li>Réglages de l'appli → <b>Notifications</b> → « Écran de verrouillage » coché.</li>
                <li>Si ton téléphone l'a : <b>Applications</b> → <b>Démarrage automatique</b> → Mon Carnet.</li>
              </ol>
              {natif && <button class="btn-secondaire" onClick={reglagesAppli}>Ouvrir les réglages de l'appli</button>}
            </Groupe>
          </>
        )}

        {onglet === 'widget' && (
          <>
            <Groupe titre="Allure du widget">
              <ReglagesWidget taches={getEtat().taches} />
            </Groupe>
            <Groupe titre="Mode d'emploi">
              <ol class="etapes">
                <li>Reste appuyé sur un espace vide de l'écran d'accueil → <b>Widgets</b> → <b>Mon Carnet</b>.</li>
                <li>Choisis <b>Agenda (grand)</b>, <b>(une ligne)</b> ou <b>(carré)</b>.</li>
                <li>Pour changer sa taille : reste appuyé dessus et tire les poignées.</li>
                <li>Rond ○ = cocher ; re-touche la case verte pour remettre la tâche en cours.</li>
              </ol>
            </Groupe>
          </>
        )}

        {onglet === 'budget' && (
          <>
            <Groupe titre="Mon budget">
              <div class="ligne-reglage">
                <span>{budget ? (budget.mode === 'jour' ? 'Par jour' : 'Pour le mois') : 'Pas encore fixé'}</span>
                <b>{budget ? `${Number(budget.montant).toLocaleString('fr-FR')} DA` : '—'}</b>
              </div>
              <button class="btn-principal" onClick={() => { onFermer(); ouvrir('budget') }}>💰 Changer mon budget</button>
            </Groupe>
            <p class="aide">Par jour, ou pour tout le mois (divisé par le nombre de jours). Ça s'affiche dans « Tu peux dépenser aujourd'hui ». Les 5 premiers jours du mois, l'appli te propose de le garder ou de le changer.</p>
          </>
        )}

        {onglet === 'sommeil' && (
          <>
            <Groupe titre="Détection">
              {natif ? <BoutonAccesSommeil /> : <p class="aide">Disponible dans l'appli installée.</p>}
            </Groupe>
            <Groupe titre="Mes nuits">
              <button class="ligne-reglage bouton" onClick={() => { onFermer(); ouvrir('sommeil') }}><span>😴 Voir mes 14 dernières nuits</span><span class="fleche">›</span></button>
            </Groupe>
            <p class="aide">L'appli devine tes heures de sommeil avec l'écran du téléphone (la plus longue période éteinte de la nuit). Il faut lui donner l'« accès aux données d'utilisation » une fois. Chaque 1er du mois, Claude t'écrit un rapport avec des conseils.</p>
          </>
        )}

        {onglet === 'apparence' && (
          <Groupe titre="Thème">
            <Puces options={[{ id: 'auto', label: '📱 Comme le téléphone' }, { id: 'clair', label: '☀️ Clair' }, { id: 'sombre', label: '🌙 Sombre' }]} valeur={theme.choix} onChoix={theme.setChoix} />
          </Groupe>
        )}

        {onglet === 'compte' && (
          <>
            <Groupe titre="Synchronisation">
              <p class="aide">{DEMO ? 'Aperçu : données d’exemple, rien n’est enregistré en ligne.' : infos.enLigne ? `✅ Synchronisé${infos.synchro ? ' à ' + infos.synchro.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}` : `⚠️ Hors ligne — tes changements partiront dès le retour du réseau.`}</p>
              {!DEMO && <button class="btn-secondaire" onClick={() => synchroniser()}>Synchroniser maintenant</button>}
            </Groupe>
            <Groupe titre="Version">
              <div class="ligne-reglage"><span>Mon Carnet</span><b>{VERSION}</b></div>
              {maj && <button class="btn-principal" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}>⬇️ Installer la version {maj.version}</button>}
            </Groupe>
            {!DEMO && (
              <button class="lien danger" onClick={async () => { if (demander('Se déconnecter ?')) { await supabase.auth.signOut(); viderCache(); location.reload() } }}>Se déconnecter</button>
            )}
          </>
        )}
      </div>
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
  const [propositions, setPropositions] = useState(DEMO)
  const [batterieOk, setBatterieOk] = useState(true)
  // Montant en haut : caché par défaut ; un toucher l'affiche 10 s
  const [montantVisible, setMontantVisible] = useState(false)
  const basculerMontant = () => {
    clearTimeout(window.__minuterieMontant)
    if (montantVisible) return setMontantVisible(false)
    setMontantVisible(true)
    window.__minuterieMontant = setTimeout(() => setMontantVisible(false), 10000)
  }
  const theme = useTheme()

  // Touche « retour » du téléphone : ferme d'abord la feuille ouverte (réglages, formulaire…),
  // puis l'écran plein (bilan), puis revient sur « Aujourd'hui », et enfin met l'appli en arrière-plan.
  const nav = useRef({})
  nav.current = { ecran, onglet }
  useEffect(() => {
    const retour = () => {
      if (retourPile()) return
      if (nav.current.ecran) return setEcran(null)
      if (nav.current.onglet !== 'aujourdhui') return setOnglet('aujourdhui')
      if (natif) AppCapacitor.minimizeApp()
    }
    const clavier = (e) => { if (e.key === 'Escape') retour() } // dans l'aperçu : touche Échap
    window.addEventListener('keydown', clavier)
    const abo = natif ? AppCapacitor.addListener('backButton', retour) : null
    return () => { window.removeEventListener('keydown', clavier); abo?.then((a) => a.remove()) }
  }, [])
  const totalAnime = useCompteur(total(data.mouvements.filter((m) => !m.supprime)))

  useEffect(() => {
    if (DEMO) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: abo } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => abo.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session || DEMO) { planifierNotifications(getEtat()); return }
    synchroniser().then(async () => { await appliquerCochesWidget(); planifierNotifications(getEtat()); majWidget(); synchroSommeil(); synchroDhikr() })
    ecouterTempsReel()
    chercherMiseAJour().then(setMaj)
    const inter = setInterval(synchroniser, 60000)
    return () => clearInterval(inter)
  }, [session])

  useEffect(() => {
    surveillerVerrou(() => setVerrouille(true), () => synchroniser().then(auRetour))
    // Liens : bouton ＋ du widget, ou toucher un rappel (mode réveil)
    surLienWidget((cible) => {
      if (cible === 'ajouter') { setEcran(null); setOnglet('aujourdhui'); setFeuille({ type: 'menu' }) }
      else if (cible === 'bilan') setEcran('bilan')
      else if (cible === 'salaire') { setOnglet('argent'); setFeuille({ type: 'revenu', data: 'salaire' }) }
      else { setEcran(null); setOnglet('aujourdhui') }
    })
    if (natif) { batterieLibre().then(setBatterieOk); AppCapacitor.addListener('resume', () => batterieLibre().then(setBatterieOk)) }
    surClicNotification((cible) => {
      if (cible === 'bilan') setEcran('bilan')
      else if (cible === 'salaire') { setOnglet('argent'); setFeuille({ type: 'revenu', data: 'salaire' }) }
      else { setEcran(null); setOnglet('aujourdhui') }
    })
  }, [])

  if (session === undefined) return <div class="connexion"><div class="logo">📒</div></div>
  if (!session) return <Connexion />
  if (verrouille) return <Verrou onOuvert={() => setVerrouille(false)} />

  // 🆕 Proposition 3 : le message du bas peut proposer « Annuler » (on remet la photo d'avant)
  const toast = (texte, photo) => {
    clearTimeout(window.__minuterieToast)
    setMessage({ texte, photo })
    window.__minuterieToast = setTimeout(() => setMessage(null), photo ? 5000 : 2600)
  }
  const annuler = () => { if (message?.photo) restaurer(message.photo); setMessage(null); toast('Action annulée ↩︎') }
  const fermer = () => setFeuille(null)
  const fait = (t) => { const photo = feuille?.photo; setFeuille(null); toast(t, photo) }
  const ouvrir = (type, d) => {
    if (type === 'ecran') return setEcran(d)
    setFeuille({ type, data: d, photo: instantane() })
  }
  const props = { data, ouvrir, toast }

  return (
    <div class="appli">
      <header class="barre-haut">
        <div>
          <div class="titre-appli">📒 Mon Carnet{DEMO && <button class="badge demo" onClick={() => setPropositions(true)}>🆕 10 idées</button>}</div>
          <button class="sous-titre montant-cache" onClick={basculerMontant} aria-label={montantVisible ? 'Cacher le montant' : 'Afficher le montant'}>
            {montantVisible ? <span class="chiffre-anime">{fmtDA(totalAnime)}</span> : <span>•••• DA</span>} disponibles <span class="oeil">{montantVisible ? '🙈' : '👁'}</span>
          </button>
        </div>
        <div class="haut-droite">
          {!DEMO && <span class={`point ${data.infos.enLigne ? 'ok' : 'ko'}`} title={data.infos.enLigne ? 'Synchronisé' : 'Hors ligne'} />}
          <button class="btn-rond" onClick={theme.basculer} aria-label={theme.sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}>{theme.sombre ? '☀️' : '🌙'}</button>
          <button class="btn-rond" onClick={() => setReglages(true)} aria-label="Réglages">⚙️</button>
        </div>
      </header>

      {maj && <button class="bandeau-maj" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}>⬇️ Nouvelle version {maj.version} disponible — toucher pour installer</button>}

      {!batterieOk && onglet === 'aujourdhui' && !ecran && (
        <button class="bandeau-maj alerte-batterie" onClick={demanderBatterie}>🔔 Pour recevoir tes rappels téléphone verrouillé, touche ici et choisis « Autoriser »</button>
      )}

      <main key={ecran || onglet}>
        {ecran === 'bilan' ? <Bilan {...props} retour={() => setEcran(null)} /> : (
          <>
            {onglet === 'aujourdhui' && <Aujourdhui {...props} />}
            {onglet === 'argent' && <Argent {...props} />}
            {onglet === 'engagements' && <Engagements {...props} />}
            {onglet === 'tableau' && <Tableau {...props} />}
            {onglet === 'historique' && <Historique {...props} />}
          </>
        )}
      </main>

      {onglet === 'aujourdhui' && !ecran && <button class="fab" onClick={() => setFeuille({ type: 'menu' })} aria-label="Ajouter">＋</button>}

      <nav class="onglets">
        {ONGLETS.map((o) => (
          <button key={o.id} class={`onglet ${onglet === o.id && !ecran ? 'actif' : ''}`} onClick={() => { setEcran(null); setOnglet(o.id) }}>
            <span class="emoji-l">{o.emoji}</span><span>{o.label}</span>
          </button>
        ))}
      </nav>

      {feuille?.type === 'menu' && <MenuAjout onFermer={fermer} onChoix={(t) => ouvrir(t)} />}
      {feuille?.type === 'tache' && <NouvelleTache initial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'reporter' && <Reporter tache={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'depense' && <Depense initial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'revenu' && <Revenu typeInitial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'engagement' && <NouvelEngagement initial={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'actions' && <MenuActions quoi={feuille.data.quoi} element={feuille.data.element} ouvrir={ouvrir} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'modifier_depense' && <Depense edition={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'modifier_argent' && <ModifierArgent m={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'partiel' && <Partiel eng={feuille.data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'personne' && <FichePersonne nom={feuille.data} data={data} onFermer={fermer} />}
      {feuille?.type === 'budget' && <FeuilleBudget data={data} onFermer={fermer} onFait={fait} />}
      {feuille?.type === 'sommeil' && <FeuilleSommeil sommeil={data.sommeil || []} onFermer={fermer} />}
      {feuille?.type === 'rapport' && <FeuilleRapport rapport={feuille.data} rapports={data.rapports || []} onFermer={fermer} />}
      {propositions && <Propositions onFermer={() => setPropositions(false)} aller={(o) => { setPropositions(false); setEcran(null); setOnglet(o) }} />}
      {reglages && <Reglages onFermer={() => setReglages(false)} infos={data.infos} maj={maj} theme={theme} ouvrir={ouvrir} data={data} />}

      {message && (
        <div class={`toast ${message.photo ? 'avec-action' : ''}`}>
          <span>{message.texte}</span>
          {message.photo && <button class="toast-annuler" onClick={annuler}>Annuler <Nouveau n={3} /></button>}
        </div>
      )}
    </div>
  )
}

render(<App />, document.getElementById('app'))
