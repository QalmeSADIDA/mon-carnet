// Mise à jour en un geste : l'appli demande à Supabase s'il existe une version plus récente
// (fabriquée par GitHub). Si oui, Supabase prépare un lien de téléchargement valable 10 minutes,
// et l'appli l'ouvre : Android propose alors d'installer la nouvelle version (tes données restent).
import { Browser } from '@capacitor/browser'
import { supabase } from './store.js'
import { BUILD, DEMO } from './config.js'

export async function chercherMiseAJour() {
  if (DEMO || !supabase) return null
  try {
    const { data, error } = await supabase.functions.invoke('derniere-version', { body: { action: 'info' } })
    if (error || !data?.build) return null
    return data.build > BUILD ? data : null
  } catch {
    return null
  }
}

export async function installerMiseAJour() {
  const { data, error } = await supabase.functions.invoke('derniere-version', { body: { action: 'lien' } })
  if (error || !data?.url) throw new Error(error?.message || 'Lien indisponible')
  await Browser.open({ url: data.url })
}
