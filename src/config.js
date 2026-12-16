// Connexion à la base Supabase « mon-carnet ».
// La clé ci-dessous est une clé « publique » : elle est faite pour être dans l'appli.
// La sécurité vient des règles de la base (chacun ne voit que ses propres lignes).
export const SUPABASE_URL = 'https://silpwkypfsbhooscymtz.supabase.co'
export const SUPABASE_KEY = 'sb_publishable_gKH9wfjAhkKx4ji2pjj2fQ_YXdolOEE'
export const DEMO = import.meta.env.MODE === 'demo'
export const VERSION = __APP_VERSION__
export const BUILD = __APP_BUILD__
