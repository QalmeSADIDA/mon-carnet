// Mises à jour de l'appli Mon Carnet (fonction déployée sur Supabase sous le nom « derniere-version »).
// 1) GitHub (et seulement le dépôt QalmeSADIDA/mon-carnet, prouvé par un jeton OIDC signé par GitHub)
//    envoie chaque nouvel APK ici : on le range dans le stockage privé « versions ».
//    Il peut aussi demander la clé de signature (gardée dans la table privée secret_build),
//    pour que chaque version soit signée pareil sans jamais mettre la clé dans GitHub.
// 2) L'appli (connectée) demande la dernière version, puis un lien de téléchargement valable 10 minutes.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5'

const DEPOT = 'QalmeSADIDA/mon-carnet'
const AUDIENCE = 'mon-carnet'
const jwks = createRemoteJWKSet(new URL('https://token.actions.githubusercontent.com/.well-known/jwks'))
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const url = new URL(req.url)

  // ---- Envoi d'un nouvel APK par le service de fabrication ----
  // Deux façons de prouver qui on est :
  //  - GitHub Actions : jeton OIDC signé par GitHub (dépôt QalmeSADIDA/mon-carnet, branche main)
  //  - Codemagic : en-tête x-jeton-build égal au secret JETON_BUILD (saisi par Mahmoud dans Supabase)
  const oidc = req.headers.get('x-github-oidc')
  const jetonBuild = req.headers.get('x-jeton-build')
  const secretBuild = Deno.env.get('JETON_BUILD')
  if (oidc || jetonBuild) {
    if (jetonBuild) {
      if (!secretBuild || secretBuild.length < 20 || jetonBuild !== secretBuild) return json({ erreur: 'jeton de fabrication invalide' }, 401)
    } else {
      try {
        const { payload } = await jwtVerify(oidc!, jwks, { issuer: 'https://token.actions.githubusercontent.com', audience: AUDIENCE })
        if (String(payload.repository).toLowerCase() !== DEPOT.toLowerCase() || payload.ref !== 'refs/heads/main') return json({ erreur: 'dépôt non autorisé' }, 403)
      } catch (e) {
        return json({ erreur: 'jeton GitHub invalide', detail: String(e) }, 401)
      }
    }
    if (url.searchParams.get('action') === 'signature') {
      const { data, error } = await admin.from('secret_build').select('nom, valeur')
      if (error) return json({ erreur: error.message }, 500)
      return json(Object.fromEntries((data || []).map((r) => [r.nom, r.valeur])))
    }
    const build = Number(url.searchParams.get('build'))
    const version = url.searchParams.get('version') || `1.0.${build}`
    if (!build) return json({ erreur: 'build manquant' }, 400)
    const chemin = `MonCarnet-${version}.apk`
    const octets = new Uint8Array(await req.arrayBuffer())
    const { error: e1 } = await admin.storage.from('versions').upload(chemin, octets, { contentType: 'application/vnd.android.package-archive', upsert: true })
    if (e1) return json({ erreur: e1.message }, 500)
    const { error: e2 } = await admin.from('versions').upsert({ build, version, chemin })
    if (e2) return json({ erreur: e2.message }, 500)
    return json({ ok: true, build, version, taille: octets.length })
  }

  // ---- Demande de l'appli (utilisateur connecté) ----
  const jeton = (req.headers.get('authorization') || '').replace(/^Bearer /i, '')
  const { data: u } = await admin.auth.getUser(jeton)
  if (!u?.user) return json({ erreur: 'non connecté' }, 401)

  let action = url.searchParams.get('action') || 'info'
  if (req.method === 'POST') { try { action = (await req.json()).action || action } catch { /* corps vide */ } }

  const { data: derniere } = await admin.from('versions').select('*').order('build', { ascending: false }).limit(1).maybeSingle()
  if (!derniere) return json({ build: 0 })
  if (action === 'lien') {
    const { data, error } = await admin.storage.from('versions').createSignedUrl(derniere.chemin, 600, { download: derniere.chemin })
    if (error) return json({ erreur: error.message }, 500)
    return json({ ...derniere, url: data.signedUrl })
  }
  return json(derniere)
})
