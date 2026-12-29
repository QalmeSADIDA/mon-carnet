// Point d'entrée de l'appli Mon Carnet.
import { render } from 'preact'
import { useEffect, useState, useRef } from 'preact/hooks'
import {
  ClipboardList, Wallet, Handshake, ChartNoAxesColumn, History, Settings, Moon, Sun, Eye, EyeOff, CloudOff, Plus, Bell, LayoutGrid, Palette,
  User, BedDouble, Lock, Play, Square, FlaskConical, Check, ChevronRight, CircleCheck, CircleAlert, Download, NotebookPen, Fingerprint, ScanFace, LockOpen, Hourglass, RefreshCw, Volume1, Volume2,
} from 'lucide-preact'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import './style.css'
import { DEMO, VERSION } from './config.js'
import { useCarnet, synchroniser, ecouterTempsReel, supabase, sessionGardee, onChange, getEtat, viderCache, instantane, restaurer } from './store.js'
import { planifierNotifications, surClicNotification, natif, etatAlarmesExactes, autoriserAlarmesExactes, notificationTest } from './notifs.js'
import { deverrouiller, surveillerVerrou, lireVerrou, verrouActif, changerVerrou, visageAnnonce } from './lock.js'
import { Demarrage } from './demarrage.jsx'
import { chercherMiseAJour, installerMiseAJour } from './update.js'
import { FeuilleSommeil, FeuilleRapport } from './sommeilUI.jsx'
import { ReglagesWidget } from './widgetApercu.jsx'
import { FeuilleBudget } from './budgetUI.jsx'
import { synchroSommeil, accesSommeil, demanderAccesSommeil } from './sommeil.js'
import { synchroDhikr } from './dhikr.js'
import { SONS, INTENSITES, lireSon, changerSon, ecouterSon, lireVolume, changerVolume, SONNERIES, ecouterSonnerie, arreterEcoute } from './sons.js'
import { EcranAlarme } from './alarme.jsx'
import { majWidget, appliquerCochesWidget, batterieLibre, demanderBatterie, reglagesAppli, essayerSonnerie, pleinEcranPermis, demanderPleinEcran, surLienWidget } from './natif.js'
import { App as AppCapacitor } from '@capacitor/app'
import { Aujourdhui, Bilan, Argent, Engagements, Tableau } from './screens.jsx'
import { Historique } from './historique.jsx'
import { MenuAjout, NouvelleTache, Reporter, Depense, Revenu, NouvelEngagement, Partiel, FichePersonne, ModifierArgent, MenuActions } from './sheets.jsx'
import { confirmer, lireConfirmations, changerConfirmations } from './confirmer.js'
import { Feuille, demander, Segments, useCompteur, retourPile } from './ui.jsx'
import { Rond } from './icones.jsx'
import { fmtDA, total, budgetDuMois } from './logic.js'

const ONGLETS = [
  { id: 'aujourdhui', icone: ClipboardList, label: "Aujourd'hui" },
  { id: 'argent', icone: Wallet, label: 'Argent' },
  { id: 'engagements', icone: Handshake, label: 'Engagements' },
  { id: 'tableau', icone: ChartNoAxesColumn, label: 'Tableau' },
  { id: 'historique', icone: History, label: 'Historique' },
]

// ---------- Thème clair / sombre ----------
// 'auto' suit le réglage du téléphone ; 'clair' ou 'sombre' le forcent.
const K_THEME = 'carnet_theme'
const lireTheme = () => { try { return localStorage.getItem(K_THEME) || 'auto' } catch { return 'auto' } }
const sombreSysteme = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches
function appliquerTheme(choix) {
  const sombre = choix === 'sombre' || (choix === 'auto' && sombreSysteme())
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#101413' : '#F4F3EF')
  // L'en-tête a la couleur de la page : l'heure et la batterie en haut du téléphone doivent rester lisibles
  if (natif) SystemBars.setStyle({ style: sombre ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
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
    else if (creer && !r.data.session) setMsg({ t: 'Compte créé. Ouvre le mail de confirmation reçu, touche le lien, puis reviens ici et touche « Se connecter ».' })
  }
  return (
    <div class="connexion">
      <div class="logo"><NotebookPen size={34} /></div>
      <h1>Mon Carnet</h1>
      <p class="aide">Connecte-toi à ton carnet. La première fois, crée ton compte.</p>
      <input class="champ grand" type="email" placeholder="Email" value={email} onInput={(e) => setEmail(e.currentTarget.value)} autoComplete="email" />
      <input class="champ grand" type="password" placeholder="Mot de passe (8 caractères min.)" value={mdp} onInput={(e) => setMdp(e.currentTarget.value)} autoComplete="current-password" />
      {(!email || mdp.length < 8) && <p class="aide indice">Remplis ton email et un mot de passe d'au moins 8 caractères : les boutons s'allument.</p>}
      {msg && <p class={msg.err ? 'avertissement' : 'info'}>{msg.t}</p>}
      <button class="btn-principal" disabled={attente || !email || mdp.length < 8} onClick={() => agir(false)}>Se connecter</button>
      <button class="btn-secondaire" disabled={attente || !email || mdp.length < 8} onClick={() => agir(true)}>Créer mon compte</button>
    </div>
  )
}
const traduire = (m) => (/Invalid login/i.test(m) ? 'Email ou mot de passe incorrect.' : /not confirmed/i.test(m) ? "Ton email n'est pas encore confirmé : ouvre le mail de confirmation." : /already registered/i.test(m) ? 'Ce compte existe déjà : touche « Se connecter ».' : m)

function Verrou({ pret, onOuvert }) {
  const essayer = async () => { if (await deverrouiller()) onOuvert() }
  useEffect(() => { if (pret) essayer() }, [pret]) // après l'animation du logo
  return (
    <div class="connexion">
      <div class="logo"><Lock size={34} /></div>
      <h1>Mon Carnet</h1>
      <button class="btn-principal" onClick={essayer}>Déverrouiller</button>
    </div>
  )
}

// Coche verte ou alerte rouge au bout d'une ligne de réglage
const Etat = ({ ok }) => (ok ? <CircleCheck size={20} class="vert" /> : <CircleAlert size={20} class="rouge" />)

function BoutonAccesSommeil() {
  const [ok, setOk] = useState(true)
  useEffect(() => {
    accesSommeil().then(setOk)
    const abo = AppCapacitor.addListener('resume', () => accesSommeil().then(setOk))
    return () => abo.then((a) => a.remove())
  }, [])
  return ok ? <div class="ligne-reglage"><span>Détection activée</span><Etat ok /></div> : <button class="btn-principal" onClick={demanderAccesSommeil}>Activer la détection du sommeil</button>
}

// Onglets des réglages (ordre : le plus utilisé d'abord)
const ONGLETS_REGLAGES = [
  { id: 'rappels', ton: 'orange', icone: Bell, label: 'Rappels' },
  { id: 'widget', ton: 'bleu', icone: LayoutGrid, label: 'Widget' },
  { id: 'budget', ton: 'vert', icone: Wallet, label: 'Budget' },
  { id: 'sommeil', ton: 'violet', icone: BedDouble, label: 'Sommeil' },
  { id: 'apparence', ton: 'rose', icone: Palette, label: 'Apparence' },
  { id: 'compte', ton: 'turquoise', icone: User, label: 'Compte' },
  { id: 'tests', ton: 'jaune', icone: FlaskConical, label: 'Tests' },
]

// Son des rappels : lequel, et à quelle force. Chaque changement se fait entendre tout de suite.
function ReglagesSon() {
  const [choix, setChoix] = useState(null)
  const [volume, setVolume] = useState(null)
  const [conf, setConf] = useState(null) // son et vibration des confirmations dans l'appli
  const [enEcoute, setEnEcoute] = useState(null) // sonnerie en train de jouer
  const minuteur = useRef(null)
  useEffect(() => {
    lireConfirmations().then(setConf); lireSon().then(setChoix); lireVolume().then(setVolume)
    return () => { clearTimeout(minuteur.current); arreterEcoute() } // on quitte l'onglet : silence
  }, [])
  if (!choix || !conf) return null
  const changerConf = (c) => changerConfirmations(c).then((n) => { setConf({ ...n }); confirmer('onglet' in c ? 'onglet' : 'ok') })
  const changer = (c) => { const n = { ...choix, ...c }; setChoix(n); arreter(); changerSon(n).then(() => ecouterSon(n)) }
  // Toucher une sonnerie la choisit et la joue ; la toucher encore l'arrête
  const arreter = () => { clearTimeout(minuteur.current); setEnEcoute(null); arreterEcoute() }
  const choisirSonnerie = (id) => {
    if (enEcoute === id) return arreter()
    arreter()
    const n = { ...choix, sonnerie: id }
    setChoix(n); changerSon(n); setEnEcoute(id)
    ecouterSonnerie(id)
    minuteur.current = setTimeout(arreter, 10000)
  }
  return (
    <>
      <Groupe titre="Son des rappels">
        {SONS.map((s) => (
          <button key={s.id} class="ligne-reglage bouton" aria-pressed={choix.son === s.id} onClick={() => changer({ son: s.id })}>
            <span class="son"><Play size={16} /><span>{s.label}<small>{s.detail}</small></span></span>{choix.son === s.id && <Check size={20} class="vert" />}
          </button>
        ))}
      </Groupe>
      <Groupe titre="Sonnerie des tâches qui insistent">
        {SONNERIES.map((s) => (
          <button key={s.id} class="ligne-reglage bouton" aria-pressed={choix.sonnerie === s.id} onClick={() => choisirSonnerie(s.id)}>
            <span class="son">{enEcoute === s.id ? <Square size={16} /> : <Play size={16} />}<span>{s.label}<small>{s.detail}</small></span></span>{choix.sonnerie === s.id && <Check size={20} class="vert" />}
          </button>
        ))}
      </Groupe>
      <Groupe titre="Force du son">
        <Segments options={INTENSITES} valeur={choix.niveau} onChoix={(niveau) => changer({ niveau })} />
        {choix.alarme && volume && (
          <label class="ligne-volume">
            <span>Volume des alarmes du téléphone<small>C'est aussi le volume de ton réveil</small></span>
            <span class="volume">
              <Volume1 size={20} />
              <input type="range" class="curseur" min={volume.min || 0} max={volume.max} step="1" value={volume.niveau}
                onInput={(e) => setVolume({ ...volume, niveau: Number(e.currentTarget.value) })}
                onChange={(e) => changerVolume(Number(e.currentTarget.value)).then((v) => { if (v) setVolume(v); ecouterSon(choix) })} />
              <Volume2 size={20} />
            </span>
          </label>
        )}
        <button class="ligne-reglage bouton" role="switch" aria-checked={choix.alarme} onClick={() => changer({ alarme: !choix.alarme })}>
          <span>Sonner même en silencieux<small>{choix.alarme ? 'Utilise le volume des alarmes' : 'Suit le volume des notifications'}</small></span>
          <span class={`interrupteur ${choix.alarme ? 'oui' : ''}`} />
        </button>
        <button class="ligne-reglage bouton" role="switch" aria-checked={choix.vibration} onClick={() => changer({ vibration: !choix.vibration })}>
          <span>Vibrer avec le son</span><span class={`interrupteur ${choix.vibration ? 'oui' : ''}`} />
        </button>
      </Groupe>
      <Groupe titre="Confirmations dans l'appli">
        <button class="ligne-reglage bouton" role="switch" aria-checked={conf.son} onClick={() => changerConf({ son: !conf.son })}>
          <span>Petit son<small>Muet si le téléphone est en silencieux</small></span><span class={`interrupteur ${conf.son ? 'oui' : ''}`} />
        </button>
        <button class="ligne-reglage bouton" role="switch" aria-checked={conf.vibration} onClick={() => changerConf({ vibration: !conf.vibration })}>
          <span>Petite vibration</span><span class={`interrupteur ${conf.vibration ? 'oui' : ''}`} />
        </button>
        <button class="ligne-reglage bouton" role="switch" aria-checked={conf.onglet} onClick={() => changerConf({ onglet: !conf.onglet })}>
          <span>Aussi en changeant d'onglet<small>Très discret</small></span><span class={`interrupteur ${conf.onglet ? 'oui' : ''}`} />
        </button>
      </Groupe>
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
  const choisir = (id) => { if (id !== onglet) confirmer('onglet'); setOnglet(id); try { localStorage.setItem('reglages_onglet', id) } catch {} }
  // Changer d'onglet : on repart du haut de la page, et l'onglet choisi reste visible dans la barre
  useEffect(() => {
    document.querySelector('.onglet-reglage.actif')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    const corps = document.querySelector('.page-reglage')?.closest('.feuille-corps')
    if (corps) corps.scrollTop = 0
  }, [onglet])
  const [alarmes, setAlarmes] = useState('…')
  const [batterie, setBatterie] = useState(true)
  const [testLance, setTestLance] = useState(false)
  const [pleinEcran, setPleinEcran] = useState(true)
  const [essai, setEssai] = useState(false)
  const [alarme, setAlarme] = useState(null) // aperçu seulement : l'écran d'alarme
  const ouvrirAlarme = () => lireSon().then((c) => setAlarme(c.sonnerie))
  const verifier = () => { pleinEcranPermis().then(setPleinEcran); etatAlarmesExactes().then(setAlarmes); batterieLibre().then(setBatterie) }
  useEffect(() => {
    verifier()
    if (!natif) return
    const abo = AppCapacitor.addListener('resume', verifier) // revenu des réglages Android : on revérifie
    return () => abo.then((a) => a.remove())
  }, [])
  const toutBon = alarmes === 'granted' && batterie
  const budget = budgetDuMois(data.budgets || [])

  const barre = (
    <div class="onglets-reglages" role="tablist">
      {ONGLETS_REGLAGES.map((o) => (
        <button key={o.id} role="tab" aria-selected={onglet === o.id} class={`onglet-reglage ton-${o.ton} ${onglet === o.id ? 'actif' : ''}`} onClick={() => choisir(o.id)}>
          <o.icone size={22} />
          <span>{o.label}</span>
        </button>
      ))}
    </div>
  )

  return (
    <Feuille titre="Réglages" onFermer={onFermer} plein entete={barre}>
      {alarme && <EcranAlarme sonnerie={alarme} onFermer={() => setAlarme(null)} />}
      <div class="page-reglage" key={onglet}>
        {onglet === 'rappels' && (
          <>
            {natif && !toutBon && (
              <Groupe>
                <button class="ligne-reglage bouton" onClick={() => choisir('tests')}><span>Un réglage du téléphone bloque tes rappels<small>Touche pour le corriger</small></span><Etat ok={false} /></button>
              </Groupe>
            )}
            <ReglagesSon />
          </>
        )}

        {onglet === 'tests' && (
          <>
            <Groupe titre="Essayer">
              <button class="ligne-reglage bouton" onClick={() => notificationTest()}><span>Notification dans 5 s</span><ChevronRight size={20} class="chevron" /></button>
              <button class="ligne-reglage bouton" onClick={() => { notificationTest(60); setTestLance(true) }}>
                <span>{testLance ? 'Verrouille ton téléphone maintenant…' : 'Téléphone verrouillé (dans 1 min)'}</span>{testLance ? <Hourglass size={18} class="chevron" /> : <ChevronRight size={20} class="chevron" />}
              </button>
              {!pleinEcran && <button class="ligne-reglage bouton" onClick={demanderPleinEcran}><span>Autoriser l'écran d'alarme<small>Pour qu'il s'affiche téléphone verrouillé</small></span><Etat ok={false} /></button>}
              <button class="ligne-reglage bouton" onClick={() => { if (natif) { essayerSonnerie(15); setEssai(true) } else ouvrirAlarme() }}>
                <span>{essai ? 'Verrouille ton téléphone maintenant…' : "Sonnerie et écran d'alarme"}<small>{natif ? 'Dans 15 s, comme une tâche qui insiste' : "Aperçu de l'écran affiché téléphone verrouillé"}</small></span>{essai ? <Hourglass size={18} class="chevron" /> : <ChevronRight size={20} class="chevron" />}
              </button>
            </Groupe>

            <Groupe titre="État">
              <div class="etat-rappels">
                <Rond de={toutBon || !natif ? Check : CircleAlert} ton={toutBon || !natif ? 'vert' : 'rouge'} />
                <span class="ligne-texte"><span class="ligne-titre">{toutBon || !natif ? 'Les rappels sont prêts' : 'Un réglage manque'}</span><small>Même téléphone verrouillé</small></span>
              </div>
              <div class="ligne-reglage"><span>Rappels à l'heure exacte</span><Etat ok={alarmes === 'granted'} /></div>
              {natif && alarmes !== 'granted' && <button class="btn-principal" onClick={async () => { await autoriserAlarmesExactes(); setAlarmes(await etatAlarmesExactes()) }}>Autoriser</button>}
              <div class="ligne-reglage"><span>Pas endormi par la batterie</span><Etat ok={batterie} /></div>
              {natif && !batterie && <button class="btn-principal" onClick={demanderBatterie}>Autoriser en arrière-plan</button>}
            </Groupe>

            <Groupe titre="Si un rappel n'arrive pas (OnePlus)">
              <ol class="etapes">
                <li><b>Verrouille l'appli</b> dans les applis récentes : ouvre Mon Carnet, bouton des applis récentes, puis le cadenas sur sa carte (ou fais-la glisser vers le bas).</li>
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
              <button class="btn-principal" onClick={() => { onFermer(); ouvrir('budget') }}>Changer mon budget</button>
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
              <button class="ligne-reglage bouton" onClick={() => { onFermer(); ouvrir('sommeil') }}><span>Voir mes 14 dernières nuits</span><ChevronRight size={20} class="chevron" /></button>
            </Groupe>
            <p class="aide">L'appli devine tes heures de sommeil avec l'écran du téléphone (la plus longue période éteinte de la nuit). Il faut lui donner l'« accès aux données d'utilisation » une fois. Chaque 1er du mois, Claude t'écrit un rapport avec des conseils.</p>
          </>
        )}

        {onglet === 'apparence' && (
          <Groupe titre="Thème">
            <Segments options={[{ id: 'auto', label: 'Téléphone' }, { id: 'clair', label: 'Clair', icone: Sun }, { id: 'sombre', label: 'Sombre', icone: Moon }]} valeur={theme.choix} onChoix={theme.setChoix} />
          </Groupe>
        )}

        {onglet === 'compte' && (
          <>
            <ReglageVerrou />
            <Groupe titre="Synchronisation">
              <p class="aide">{DEMO ? 'Aperçu : données d’exemple, rien n’est enregistré en ligne.' : infos.enLigne ? `Synchronisé${infos.synchro ? ' à ' + infos.synchro.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : ''}` : `Hors ligne : tes changements partiront dès le retour du réseau.`}</p>
              {!DEMO && <button class="btn-secondaire" onClick={() => synchroniser()}><RefreshCw size={18} /> Synchroniser maintenant</button>}
            </Groupe>
            <Groupe titre="Version">
              <div class="ligne-reglage"><span>Mon Carnet</span><b>{VERSION}</b></div>
              {maj && <button class="btn-principal" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}><Download size={18} /> Installer la version {maj.version}</button>}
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

// Choix du verrouillage à l'ouverture (Réglages → Compte)
function ReglageVerrou() {
  const [mode, setMode] = useState(lireVerrou())
  const [visage, setVisage] = useState(true)
  const [refus, setRefus] = useState(false)
  useEffect(() => { visageAnnonce().then(setVisage) }, [])
  const choisir = async (m) => {
    if (m === mode) return
    setRefus(false)
    if (await changerVerrou(m)) { setMode(m); confirmer() } else setRefus(true)
  }
  const choix = [
    { id: 'empreinte', icone: Fingerprint, nom: 'Empreinte', detail: 'Ou le code du téléphone' },
    { id: 'visage', icone: ScanFace, nom: 'Visage', detail: visage ? 'Ou le code du téléphone' : 'Ton téléphone ne semble pas le proposer aux applis' },
    { id: 'aucun', icone: LockOpen, nom: 'Aucun verrouillage', detail: "L'appli s'ouvre directement" },
  ]
  return (
    <Groupe titre="Verrouillage à l'ouverture">
      {choix.map((c) => (
        <button key={c.id} class="ligne-reglage bouton" role="radio" aria-checked={mode === c.id} onClick={() => choisir(c.id)}>
          <span class="son"><c.icone size={20} /><span>{c.nom}<small>{c.detail}</small></span></span>
          {mode === c.id && <Check size={20} class="vert" />}
        </button>
      ))}
      {refus && <p class="aide rouge">Pas changé : le téléphone n'a pas confirmé que c'est toi.</p>}
      {mode === 'visage' && <p class="aide">Si Android te demande quand même l'empreinte, c'est que ton téléphone garde le visage pour son propre écran de verrouillage.</p>}
    </Groupe>
  )
}

function App() {
  const [anime, setAnime] = useState(true) // animation du logo, seulement au lancement
  return (
    <>
      <Carnet pret={!anime} />
      {anime && <Demarrage onFini={() => setAnime(false)} />}
    </>
  )
}

function Carnet({ pret }) {
  const data = useCarnet()
  const [session, setSession] = useState(() => (DEMO ? { demo: true } : sessionGardee())) // tout de suite, sans attendre Internet
  const [verrouille, setVerrouille] = useState(verrouActif)
  const [onglet, setOnglet] = useState('aujourdhui')
  const [ecran, setEcran] = useState(null)
  const [feuille, setFeuille] = useState(null)
  const [message, setMessage] = useState(null)
  const [maj, setMaj] = useState(null)
  const [reglages, setReglages] = useState(false)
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

  const voirMiseAJour = () => chercherMiseAJour().then((m) => { if (m) setMaj(m) })

  useEffect(() => {
    if (DEMO) return
    // Pas de réponse à cause du réseau ≠ déconnecté : on ne revient à la page de connexion que si la connexion a été effacée
    const { data: abo } = supabase.auth.onAuthStateChange((e, s) => {
      setSession((avant) => s || (sessionGardee() ? avant : null))
      if (e === 'TOKEN_REFRESHED') setTimeout(() => { synchroniser(); voirMiseAJour() }, 0) // le réseau est revenu
    })
    return () => abo.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session || DEMO) { planifierNotifications(getEtat()); return }
    // D'abord avec ce qui est gardé sur le téléphone (coches du widget, réponses aux rappels), puis de nouveau après Internet
    const surPlace = async () => { if (getEtat().taches.length) await appliquerCochesWidget(); planifierNotifications(getEtat()); majWidget() }
    surPlace().then(synchroniser).then(async () => { await surPlace(); synchroSommeil(); synchroDhikr() })
    ecouterTempsReel()
    voirMiseAJour()
    const inter = setInterval(synchroniser, 60000)
    return () => clearInterval(inter)
  }, [!!session])

  useEffect(() => {
    surveillerVerrou(() => setVerrouille(true), () => { appliquerCochesWidget().then(() => { majWidget(); return synchroniser() }).then(auRetour); voirMiseAJour() })
    // Liens : bouton ＋ du widget, ou toucher un rappel (mode réveil)
    surLienWidget((cible) => {
      if (cible === 'ajouter') { setEcran(null); setOnglet('aujourdhui'); setFeuille({ type: 'menu' }) }
      else if (cible === 'bilan') setEcran('bilan')
      else if (cible === 'salaire') { setOnglet('argent'); setFeuille({ type: 'revenu', data: 'salaire' }) }
      else {
        setEcran(null); setOnglet('aujourdhui')
        // Rappel insistant touché : proposer tout de suite les choix de report
        const t = cible.startsWith('tache-') && getEtat().taches.find((x) => x.id === cible.slice(6))
        if (t && !t.supprime && t.statut === 'a_faire') setFeuille({ type: 'reporter', data: t, photo: instantane() })
      }
    })
    if (natif) { batterieLibre().then(setBatterieOk); AppCapacitor.addListener('resume', () => batterieLibre().then(setBatterieOk)) }
    surClicNotification((cible) => {
      if (cible === 'bilan') setEcran('bilan')
      else if (cible === 'salaire') { setOnglet('argent'); setFeuille({ type: 'revenu', data: 'salaire' }) }
      else { setEcran(null); setOnglet('aujourdhui') }
    })
  }, [])

  if (!session) return <Connexion />
  if (verrouille) return <Verrou pret={pret} onOuvert={() => setVerrouille(false)} />

  // Le message du bas peut proposer « Annuler » (on remet la photo d'avant)
  const toast = (texte, photo) => {
    clearTimeout(window.__minuterieToast)
    confirmer(/annulée|supprimé/i.test(texte.split(' : ')[0]) ? 'retour' : 'ok') // tout message du bas = une confirmation
    setMessage({ texte, photo })
    window.__minuterieToast = setTimeout(() => setMessage(null), photo ? 5000 : 2600)
  }
  const annuler = () => { if (message?.photo) restaurer(message.photo); setMessage(null); toast('Action annulée') }
  const fermer = () => setFeuille(null)
  const fait = (t) => { const photo = feuille?.photo; setFeuille(null); toast(t, photo) }
  const ouvrir = (type, d) => {
    if (type === 'ecran') return setEcran(d)
    setFeuille({ type, data: d, photo: instantane() })
  }
  const props = { data, ouvrir, toast }

  return (
    <div class="appli">
      <header class="haut">
        <button class="solde" onClick={basculerMontant} aria-label={montantVisible ? 'Cacher le montant' : "Afficher l'argent disponible"}>
          <span>{montantVisible ? fmtDA(totalAnime) : '•••• DA'}</span>{montantVisible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <div class="haut-droite">
          {!DEMO && !data.infos.enLigne && <span class="hors-ligne" title="Hors ligne"><CloudOff size={20} /></span>}
          <button class="btn-icone" onClick={theme.basculer} aria-label={theme.sombre ? 'Passer en mode clair' : 'Passer en mode sombre'}>{theme.sombre ? <Sun size={22} /> : <Moon size={22} />}</button>
          <button class="btn-icone" onClick={() => setReglages(true)} aria-label="Réglages"><Settings size={22} /></button>
        </div>
      </header>

      {maj && <button class="bandeau" onClick={() => installerMiseAJour().catch((e) => alert(e.message))}><Download size={20} /><span><b>Version {maj.version} disponible</b><small>Toucher pour installer</small></span></button>}

      {!batterieOk && onglet === 'aujourdhui' && !ecran && (
        <button class="bandeau" onClick={demanderBatterie}><Bell size={20} /><span><b>Rappels téléphone verrouillé</b><small>Touche ici, puis « Autoriser »</small></span></button>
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

      {onglet === 'aujourdhui' && !ecran && <button class="fab" onClick={() => setFeuille({ type: 'menu' })} aria-label="Ajouter"><Plus size={28} strokeWidth={2.2} /></button>}

      <nav class="onglets">
        {ONGLETS.map((o) => (
          <button key={o.id} class={`onglet ${onglet === o.id && !ecran ? 'actif' : ''}`} aria-current={onglet === o.id && !ecran ? 'page' : undefined} onClick={() => { if (onglet !== o.id || ecran) confirmer('onglet'); setEcran(null); setOnglet(o.id) }}>
            <span class="onglet-icone"><o.icone size={24} /></span><span>{o.label}</span>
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
      {reglages && <Reglages onFermer={() => setReglages(false)} infos={data.infos} maj={maj} theme={theme} ouvrir={ouvrir} data={data} />}

      {message && (
        <div class={`toast ${message.photo ? 'avec-action' : ''}`}>
          <span>{message.texte}</span>
          {message.photo && <button class="toast-annuler" onClick={annuler}>Annuler</button>}
        </div>
      )}
    </div>
  )
}

render(<App />, document.getElementById('app'))
