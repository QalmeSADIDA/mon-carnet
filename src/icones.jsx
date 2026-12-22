// Les icônes de l'appli (bibliothèque Lucide, licence libre ISC).
// Une icône par catégorie, par type de revenu et par sens d'engagement ; le reste s'importe directement de « lucide-preact ».
import { cat, signe } from './logic.js'
import {
  ShoppingCart, CookingPot, Croissant, Coffee, Hamburger, Utensils, Fuel, CarTaxiFront, Bus, Wrench, SquareParking, Car,
  House, Zap, Droplet, Wifi, Smartphone, Sofa, SprayCan, Scissors, Shirt, Footprints, SoapDispenserDroplet, Pill, Stethoscope,
  Headphones, GraduationCap, PartyPopper, Dumbbell, Tv, Plane, Users, Gift, Cake, HandHeart, FileText, Landmark, Package,
  Briefcase, Hammer, Plus, User, Flag, ArrowUpRight, ArrowDownLeft, Handshake,
} from 'lucide-preact'

const CATEGORIE = {
  courses: ShoppingCart, diner_maison: CookingPot, pain: Croissant, the_cafe: Coffee, fastfood: Hamburger, resto: Utensils,
  essence: Fuel, taxi: CarTaxiFront, bus: Bus, entretien_voiture: Wrench, parking: SquareParking, transport: Car,
  logement: House, electricite: Zap, eau: Droplet, internet: Wifi, telephone: Smartphone, maison: Sofa, menage: SprayCan,
  barber: Scissors, habits: Shirt, chaussures: Footprints, hygiene: SoapDispenserDroplet, sante: Pill, medecin: Stethoscope,
  electronique: Headphones, formation: GraduationCap, sorties: PartyPopper, sport: Dumbbell, abonnements: Tv, voyage: Plane,
  famille: Users, cadeaux: Gift, fetes: Cake, dons: HandHeart, papiers: FileText, banque: Landmark, divers: Package,
}
const GROUPE = { manger: Utensils, transport: Car, maison: House, moi: User, loisirs: PartyPopper, famille: Users }
const REVENU = { salaire: Briefcase, prime: Gift, cote: Hammer, autre: Plus }
const SENS_ICONE = { je_dois: ArrowUpRight, on_me_doit: ArrowDownLeft, promesse: Handshake }
const SENS_TON = { je_dois: 'rouge', on_me_doit: 'vert', promesse: 'jaune' }
// Une couleur douce par famille de dépenses, la même partout (listes, tableau, choix de la catégorie)
const GROUPE_TON = { manger: 'orange', transport: 'bleu', maison: 'violet', moi: 'rose', loisirs: 'jaune', famille: 'turquoise' }

export const iconeCat = (id) => CATEGORIE[id] || Package
export const iconeGroupe = (id) => GROUPE[id] || Package
export const iconeRevenu = (id) => REVENU[id] || Plus
export const iconeSens = (id) => SENS_ICONE[id] || Handshake
export const tonSens = (id) => SENS_TON[id] || ''

export const tonGroupe = (id) => GROUPE_TON[id] || ''
export const tonCat = (id) => tonGroupe(cat(id).groupe || 'famille')
export const tonArgent = (m) => (m.type === 'depense' ? tonCat(m.categorie) : signe(m) > 0 ? 'vert' : 'jaune')

// L'icône d'une ligne d'argent
export const iconeArgent = (m) => (m.type === 'depense' ? iconeCat(m.categorie) : m.type === 'revenu' ? iconeRevenu(m.categorie) : m.type === 'depart' ? Flag : Handshake)

// Icône dans un petit rond de couleur douce (ton : vert, rouge, orange, bleu, violet, rose, jaune, turquoise)
export function Rond({ de: Icone, ton = '' }) {
  return <span class={`rond ${ton}`} aria-hidden="true"><Icone size={20} /></span>
}
