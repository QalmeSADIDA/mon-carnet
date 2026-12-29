# Mon Carnet — consignes pour Claude

Appli Android personnelle de Mahmoud : tâches avec rappels, engagements (dettes, promesses), dépenses/revenus, tableau de bord.
Langue : français. Mahmoud débute en programmation : expliquer simplement, commenter le code en français.

## Architecture
- `src/` : appli web (Preact + Vite), emballée en APK par Capacitor 8 (`android/`).
- Données : Supabase, projet `mon-carnet` (id `silpwkypfsbhooscymtz`, région Paris). Copie locale + file d'attente hors ligne (`src/store.js`).
- Notifications locales calculées dans `src/notifs.js` (7 h 30, relances 9/11/13/15 h, 21 h, 1 h avant, J-7 pour l'argent, 1er du mois ; jamais de montant).
- APK fabriqué par **Codemagic** (`codemagic.yaml`, gratuit 500 min/mois sur macOS) à chaque push sur `main` → artefact Codemagic + envoi à la fonction Supabase `derniere-version` (mise à jour en un geste dans l'appli).
  GitHub Actions est inutilisable : la facturation du compte GitHub est verrouillée (le workflow GitHub a été retiré ; la fonction accepte encore un jeton OIDC GitHub si ça se débloque).
- La clé de signature n'est PAS dans le dépôt : la fabrication la demande à la fonction `derniere-version` avec l'en-tête `x-jeton-build` (secret `JETON_BUILD`, saisi par Mahmoud dans Supabase et dans le groupe « carnet » de Codemagic) ; la fonction la lit dans la table privée `secret_build`.
- Thème clair/sombre (`data-theme` sur `<html>`, réglage « Comme le téléphone / Clair / Sombre », bouton 🌙 en haut). Animations CSS dans `src/style.css` (ease-out, < 300 ms, désactivées si « réduire les animations »), vibrations via `@capacitor/haptics`.
- `npm run build:demo` : aperçu en un seul fichier HTML avec données d'exemple.

## Minutes Codemagic (règle de Mahmoud)
- 500 min gratuites/mois (remises à zéro le 1er), un build ≈ 6 min. Déclenchement automatique par webhook GitHub à chaque push sur `main`.
- Tant qu'il reste **plus de 100 min** dans le mois : chaque demande = une mise à jour (un push).
- Quand il reste **moins de 100 min** : regrouper plusieurs demandes dans un seul push.
- Estimer la consommation : `select count(*) from versions where created_at >= date_trunc('month', now())` × 6 min (+ les builds échoués).
- Commit sans build (docs seulement) : mettre `[skip ci]` dans le message de commit.

## Écrire dans le carnet depuis une conversation (connecteur Supabase)
Mahmoud dit par ex. « ajoute à mes tâches : … pour samedi ». Claude écrit directement (sans demander), puis répond « J'ai ajouté … ».
- Ne jamais remplir `user_id` : un déclencheur le met tout seul.
- Toujours mettre `par_claude = true`.
- Dates floues : pas de date → demain ; « la semaine prochaine » → dimanche suivant ; pas d'heure → `heure` null.

Exemples SQL :
```sql
insert into taches (titre, date, heure, par_claude) values ('Envoyer le plan au client', '2026-12-20', '10:00', true);
insert into mouvements (type, montant, categorie, date, par_claude) values ('depense', 500, 'sorties', current_date, true);
insert into engagements (sens, personne, montant, date_debut, echeance, par_claude) values ('je_dois', 'Karim', 10000, '2026-11-12', '2027-02-15', true);
select total from solde; -- argent disponible
```
Valeurs : `mouvements.type` ∈ depart, revenu, depense, pret_recu, pret_donne, remboursement_paye, remboursement_recu ;
catégories de dépense (liste complète dans `CATEGORIES`, `src/logic.js`) : courses, diner_maison, pain, the_cafe, fastfood, resto, essence, taxi, bus,
entretien_voiture, parking, transport, logement (loyer), electricite, eau, internet, telephone, maison, menage, barber, habits, chaussures, hygiene,
sante (pharmacie), medecin, electronique, formation, sorties, sport, abonnements, voyage, famille, cadeaux, fetes, dons, papiers, banque, divers ;
revenus : salaire, prime, cote, autre ; `engagements.sens` ∈ je_dois, on_me_doit, promesse ;
`taches.repetition` ∈ jour, semaine (valeur 0=dim…6=sam), mois (valeur = jour du mois), annee, x_jours (valeur = nb de jours).
Supprimer = mettre `supprime = true` (jamais de DELETE).
`engagements.date_debut` = jour où l'argent a été donné/prêté (ou la promesse faite) ; si Mahmoud ne la donne pas → aujourd'hui. La fiche personne s'en sert dans le message de rappel (« tu m'as prêté 15 000 DA le 16 novembre »).
Remboursement partiel : `update engagements set rembourse = rembourse + 2000 where id = …` + une ligne `mouvements` de type `remboursement_paye` / `remboursement_recu` avec `engagement_id` ; quand `rembourse >= montant`, mettre `statut = 'regle'`.

## Mise à jour 1.1 (16/12/2026) — les 10 propositions validées par Mahmoud
1 balayer une tâche (droite = fait, gauche = reporter) · 2 saisie rapide en une phrase (`src/saisie.js`) · 3 bouton « Annuler » (photo des données avant l'action) ·
4 dépenses favorites en un geste · 5 « tu peux dépenser X DA/jour jusqu'au 1er » · 6 remboursements partiels (colonne `engagements.rembourse`) ·
7 fiche par personne + message de rappel (partage Android via `@capacitor/share`) · 8 bande de la semaine · 9 série de bilans 🔥 (stockée sur le téléphone) ·
10 écran de connexion plus clair. Dans l'aperçu (`build:demo`), chaque nouveauté porte une étiquette « 🆕 n » ; dans l'APK, rien ne s'affiche.

## Mise à jour 1.2 (16/12/2026)
Date du prêt sur chaque engagement (`date_debut`) : choix dans le formulaire (Aujourd'hui / Hier / Il y a une semaine / Choisir), modifiable dans la fiche personne (✏️),
affichée sur les cartes, comprise par la saisie rapide (« Karim m'a prêté 10000 le 12/11 à rendre le 15/02 »), reprise dans le message de rappel.

## Mise à jour 1.3 (16/12/2026)
Appui long (0,5 s, `useAppuiLong` dans `src/ui.jsx`) sur une tâche ou un engagement (promesse comprise) → formulaire « ✏️ Modifier » prérempli
(mêmes feuilles que la création, prop `initial`), avec « 🗑 Supprimer ». Modifier le montant/la date d'un engagement met à jour le mouvement de prêt lié ;
supprimer un engagement supprime aussi l'argent qui y est lié. Message de rappel adapté aux promesses.

## Mise à jour 1.4 (16/12/2026)
- Bouton ＋ seulement sur l'onglet Aujourd'hui.
- Engagements : plus de boutons ✅ / +7j. Balayer à droite = réglé (« marché conclu » / promesse tenue), à gauche = échéance +7 jours (composant `Balayable` dans `src/ui.jsx`, aussi utilisé par les tâches). « ½ Partiel » renommé « J'ai rendu une partie » / « X m'a rendu une partie ».
- 5e onglet **Historique** (`src/historique.jsx`) : table `journal` remplie par des déclencheurs SQL sur taches / reports / engagements / mouvements
  (créé, fait, reporté + raison, modifié, supprimé, réglé, repoussé, remboursement, dépense, revenu…), donc aussi pour ce que Claude écrit.
  Lecture seule pour l'appli (RLS select). L'heure = `updated_at` envoyé par le téléphone (borné à now()). Le passé a été reconstruit depuis les dates connues.
  Claude n'écrit jamais dans `journal` directement.

## Mise à jour 1.5 (18/12/2026)
- Tâches : plus aucun bouton (✅ / ⏭). Balayer à droite = fait, à gauche = reporter ; appui long = menu « ✏️ Modifier / 🗑 Supprimer » (`MenuActions`).
- Même menu par appui long sur les engagements et sur les lignes d'argent (plus de 🗑 sur les lignes). Lignes d'argent modifiables :
  dépense (`Depense` avec `edition`), autres (`ModifierArgent`). Modifier/supprimer un remboursement corrige `engagements.rembourse` (`modifierMouvement`, `supprimerMouvement`).
- ~38 catégories de dépense rangées en 6 groupes (`GROUPES`), « ⭐ Les plus utilisées » en premier ; date et note dans la feuille Dépense ;
  Tableau « Par catégorie / Par groupe ». Fonction SQL `j_cat` mise à jour pour l'historique.

## Mise à jour 1.6 (18/12/2026) — widget + rappels téléphone verrouillé
- **Widget 4×2 « Tâches du jour »** (Android natif : `android/.../WidgetTaches.java`, layout `res/layout/widget_taches.xml`) : tâches du jour triées par heure,
  « ⚠ N en retard », rond ○ pour cocher, bandeau « ✓ Fait : … · Annuler ». Nombre de lignes selon la hauteur. Réveil juste après minuit.
  Données : l'appli écrit `widget_donnees` (Preferences = SharedPreferences « CapacitorStorage ») via `majWidget()` (`src/natif.js`) à chaque changement.
  Une coche va dans `widget_faits` ; `appliquerCochesWidget()` la transforme en `marquerFait(t, quand)` à l'ouverture / au retour dans l'appli (une seule fois à la fois).
- **Pont natif** `CarnetNatifPlugin` (enregistré dans `MainActivity`) : `rafraichirWidget`, `etatBatterie`, `demanderBatterie`, `reglagesAppli`.
- **Rappels écran verrouillé** : permission `USE_EXACT_ALARM` (alarmes exactes accordées d'office → `setExactAndAllowWhileIdle`) +
  `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (bandeau sur Aujourd'hui + liste de vérification dans Réglages, test « dans 1 min »).
  Sur OnePlus, il faut aussi « Autoriser l'activité en arrière-plan » dans les réglages batterie de l'appli.
- Pas de SDK Android dans l'environnement de Claude : le Java est vérifié avec `javac` sur des classes de remplacement, le vrai test est le build Codemagic.

## Mise à jour 1.7 (18/12/2026) — widget style « agenda » (choix B de Mahmoud)
Inspiré d'Any.do / TickTick / Todoist et des règles Google (coins `system_app_widget_background_radius`, racine `@android:id/background`, zones de 48 dp) :
colonne verte à gauche (jour, grand numéro, mois, bouton ＋ → lien `dz.mahmoud.moncarnet://ajouter` → `surLienWidget` ouvre le menu Ajouter) ;
à droite sections « En retard · N » (rouge), « Aujourd'hui · N » (vert, « Journée libre 🎉 » si vide), « Demain » (gris), 8 lignes max selon la hauteur, « + N autres ».
Rond ○ = cocher/décocher (la tâche reste barrée) ; les tâches faites aujourd'hui sont envoyées avec `fait: true` et s'affichent barrées. Plus de bandeau « Annuler ».

## Mise à jour 1.8 (18/12/2026) — design « agenda » de l'appli (validé par Mahmoud, fond crème gardé)
Aujourd'hui : grand titre date + résumé, bande de la semaine (jour choisi en pastille verte, toucher = voir ce jour),
lignes `LigneTache agenda` (heure à gauche, liseré vert/gris/rouge), sections sobres, « Journée libre 🎉 », argent à prévoir en cartes vert pâle.
Autres onglets : `TeteEcran` (grand titre + résumé) et titres de section sobres (`.ecran.style-agenda`).
**Règle de Mahmoud : pour les changements d'allure, montrer d'abord dans l'aperçu ; ne rien pousser sur `main` (donc pas de build) tant qu'il n'a pas dit « vasy fais la mise à jour ».**

## Mise à jour 1.9 (18/12/2026) — sommeil + rapport du mois
- **Sommeil (téléphone seul, pas de montre)** : `CarnetNatifPlugin.periodesEcran` lit les périodes écran allumé (UsageStatsManager, événements
  SCREEN_INTERACTIVE / NON_INTERACTIVE, Android 9+) → `calculerNuits()` (`src/sommeil.js`) : plus longue période éteinte commençant entre 19 h et 9 h, ≥ 3 h,
  coups d'œil < 3 min ignorés. Accès « données d'utilisation » à donner une fois (`demanderAccesSommeil`, permission `PACKAGE_USAGE_STATS`).
  Table `sommeil` (date = matin du réveil, coucher, lever, duree_min, corrige). Synchro à l'ouverture / au retour ; une nuit corrigée à la main n'est plus écrasée.
  Écrans : carte « Cette nuit » sur Aujourd'hui, feuille « Mon sommeil » (14 nuits, moyennes, régularité, correction), section dans Tableau, Réglages.
- **Rapport du mois** : table `rapports` (mois 'AAAA-MM', titre, contenu Markdown simple, lu). Écrit par une **tâche programmée Claude le 1er du mois**
  (contenu choisi par Mahmoud : le sommeil). Carte verte « Ton rapport de … est prêt » sur Aujourd'hui, feuille de lecture (marque `lu`), notification du 1er.
- « Annuler » (`restaurer`) ne touche pas à `sommeil` ni `rapports`.

## Mise à jour 1.10 (18/12/2026) — widget style horloge OnePlus (choix B)
- Fond blanc par défaut (forme `widget_fond` recolorée par `setColorFilter` / `setImageAlpha`), numéro du jour **en gras avec les « 1 » en rouge**
  (`numero()`, ForegroundColorSpan), trait rouge vertical, ＋ rouge, « En retard » en rouge gras (#D6322E), « Aujourd'hui » en rouge-orangé gras (#E8603C), « Demain » en gris.
- Couleur de fond au choix dans Réglages (`ReglagesWidget`, `src/widgetApercu.jsx` : 8 couleurs + couleur libre + transparent, aperçu en direct) →
  Preferences `widget_style` = {fond}. Texte clair automatique sur fond foncé (`lireCouleurs`, luminance).
- 3 présentations selon la taille (`dessiner` lit MIN_WIDTH / MAX_HEIGHT) : grand (liste), ligne (< 100 dp de haut : prochaine tâche + « +N »), carré (< 200 dp de large).
  3 entrées dans la liste des widgets (`WidgetTaches`, `WidgetLigne`, `WidgetCarre`), toutes redimensionnables (minResize 110×40 dp, maxResize 600×500).
- Décocher : re-toucher la case verte remet en cours, y compris une tâche déjà enregistrée « faite » (`widget_defaits` → `remettreEnCours()` dans `src/store.js`,
  qui retire aussi la copie suivante d'une tâche répétée). Dans l'appli : section « Fait aujourd'hui », toucher = remettre en cours.

## Mise à jour 1.11 (18/12/2026) — widget caché / liste qui défile / transparence + animations
- Widget grand : écritures plus grandes (date 50 sp en gras, tâches 16 sp, titres 14 sp). Liste **qui défile** (`ListView` + `WidgetService` /
  `vuesListe()`), chaque tâche en entier sur plusieurs lignes ; clic sur le rond = modèle `setPendingIntentTemplate` + `setOnClickFillInIntent`.
  Lignes qui arrivent en fondu (`res/anim/widget_liste_anim.xml`). Hauteur redimensionnable de 1 case à ≈ 210 dp (taille d'origine).
- **Mode caché** : par défaut les tâches sont masquées, « 👁 Afficher » au milieu + petit résumé ; une fois affichées, « Cacher » en bas à droite ;
  retour automatique au mode caché après 10 s (`CLE_AFFICHE` = instant de fin, alarme `ACTION_CACHER` via `setExact`). Cocher prolonge de 10 s.
- **Transparence** : `widget_style` = {fond, opacite 0-100} (Réglages : couleurs + 🎨 + curseur « Opacité du fond »). Texte clair si fond foncé (depuis 1.15 : l'opacité ne change plus la couleur du texte).
  `WidgetLigne` affiche maintenant le même dessin que le grand (le dessin « une ligne » est retiré) ; le carré reste pour les petites largeurs.
- **Animation de validation** (appli, style agenda) : coche verte qui « pop » + onde, texte barré qui se trace (`.titre-txt`), puis la ligne se replie
  (`.ecran .ligne-agenda.part`, délai en !important à cause du décalage d'entrée des sections). Remise en cours : petit glissement avant de revenir.

## Mise à jour 1.12 (18/12/2026) — montant caché + budget fixé par Mahmoud
- En-tête : « •••• DA disponibles 👁 » par défaut ; un toucher affiche le montant 10 s (`montantVisible` dans `main.jsx`).
- **Budget** : table `budgets` (mois 'AAAA-MM', mode 'jour' | 'mois', montant). `budgetDuMois()` reprend le dernier mois réglé si le mois n'a pas de ligne ;
  `suiviBudget()` (`src/logic.js`) : par jour = montant (mode jour) ou montant ÷ jours du mois (mode mois) ; dépensé / reste aujourd'hui ; total du mois.
  `CarteBudget` remplace l'ancien « tu peux dépenser » calculé (onglets Argent et Tableau) ; `FeuilleBudget` pour le fixer (Réglages → Budget, ou toucher la carte).
  Les 5 premiers jours du mois, la carte propose de garder ou changer le budget ; la notification du 1er le rappelle. Claude peut écrire :
  `insert into budgets (mois, mode, montant, par_claude) values ('2027-01', 'mois', 60000, true);`

## Correctif 1.13 (18/12/2026) — mode caché du widget
- Bug : en mode caché, la liste restait visible sous « Afficher » (un `ListView` avec adaptateur + vue vide se remet tout seul en VISIBLE).
  → la liste est dans `widget_bloc_liste` (LinearLayout) et c'est ce bloc qu'on cache.
- « Afficher » et « Cacher » : petits boutons discrets, à la même place (en bas à droite, sur leur propre ligne).
- Titres de section 15 sp, tâches 14 sp (un peu plus petites que les titres), heures 12 sp.
- **Mode caché = dhikr** : « اللَّهُ أَكْبَرُ » et « أَسْتَغْفِرُ اللَّهَ » (texte arabe avec tachkil dans `strings.xml`) avec un compteur chacun ;
  toucher la ligne = +1 + petite vibration (`ACTION_DHIKR`, `compterDhikr`) ; compteurs du jour (`dhikr_jour`), remis à zéro au changement de jour.

## Mise à jour 1.14 (18/12/2026) — polices du widget
- Par défaut (choix de Mahmoud) : **Inter** pour la date et les tâches, **Ruqaa** (Aref Ruqaa) pour le dhikr. Réglages → Widget : 4 polices de texte
  (Inter, Roboto = police du téléphone, Nunito, Poppins) et 5 polices arabes (Ruqaa, Amiri, Scheherazade, Naskh, Kufi) → `widget_style.texte` / `.arabe`.
- Fichiers : `android/app/src/main/res/font/` (TTF convertis des paquets npm @fontsource, licence SIL OFL ; familles `inter.xml`, `nunito.xml`, `poppins.xml`),
  `src/polices/` + `src/polices.css` (woff2 pour l'aperçu).
- Widget : une mise en page par police de texte (`widget_taches[_inter|_nunito|_poppins]`, idem `widget_item_tache`, `widget_item_titre`, `widget_carre`),
  choisie par `layoutGrand/Tache/Titre/Carre(k)`. Le dhikr arabe est **dessiné en image** (`imageArabe()` : StaticLayout RTL + police `res/font`), pour un rendu
  identique sur tous les téléphones (les polices dans les widgets ne marchent qu'à partir d'Android 8). `lint { checkReleaseBuilds false }` dans `app/build.gradle`.

## Correctif 1.15 (18-19/12/2026, envoyé le 19/12 avec la 1.16)
- Transparence : seul le cadre devient transparent. La couleur de l'écriture ne dépend plus du pourcentage d'opacité (avant : texte clair sous 55 %,
  ce qui donnait l'impression que l'écriture devenait transparente), seulement de la couleur du fond choisie.
- **Rappels** : `planifierNotifications` n'annule plus le test (id 9999) ; récepteur `LocalNotificationRestoreReceiver` aussi déclenché par
  `MY_PACKAGE_REPLACED` (une mise à jour efface les alarmes) ; Réglages : consigne OnePlus « Démarrage automatique » (cause n°1 quand le téléphone est verrouillé :
  ColorOS/OxygenOS bloque le réveil de l'appli fermée par l'alarme).
- **Rappels en « mode réveil »** (test de Mahmoud : même le test 5 s n'arrive pas téléphone verrouillé → OnePlus gèle l'appli ; les applis de rappels
  fiables utilisent `setAlarmClock`) : `RappelsNatifs.java` programme chaque rappel avec `AlarmManager.setAlarmClock` et affiche lui-même la notification
  (canal « rappels », contenu = lien `dz.mahmoud.moncarnet://ecran/<ecran>` géré par `surLienWidget`) ; liste gardée dans `rappels_natifs`, remise après
  redémarrage / mise à jour. JS : `planifierNotifications` → `CarnetNatif.programmerRappels` (repli sur @capacitor/local-notifications) ; test → `testRappel`.
  Effet visible : l'icône de réveil et l'heure du prochain rappel peuvent apparaître dans la barre du haut.
- 3e dhikr « سُبْحَانَ اللَّهِ » (`dhikr_subhan`). Les dhikr du mode caché sont maintenant une **liste qui défile** (`widget_liste_dhikr`,
  `WidgetService` avec l'extra « liste » = « dhikr » → `vuesDhikr()`, mise en page `widget_item_dhikr[_police]`, clic = modèle + fill-in « quoi »).

## Mise à jour 1.16 (19/12/2026, envoyée)
- **Touche retour du téléphone** : pile `useRetour` / `retourPile()` dans `src/ui.jsx` (chaque `Feuille` s'y inscrit). Ordre : feuille du dessus → écran plein (bilan)
  → onglet Aujourd'hui → appli en arrière-plan (`App.minimizeApp`). Écouteur `backButton` dans `App` (`main.jsx`) ; Échap dans l'aperçu.
- **Réglages en 6 onglets** (feuille plein écran, `Feuille plein entete={…}`) : 🔔 Rappels · 🧩 Widget · 💰 Budget · 😴 Sommeil · 🎨 Apparence · 👤 Compte.
  Blocs titrés façon Android (`Groupe`, `.ligne-reglage`). Dernier onglet ouvert gardé (`localStorage reglages_onglet`).

## Mise à jour 1.17 (22/12/2026, envoyée sur « vasy » de Mahmoud)
- **Historique → 📿 Dhikr** (`TableauDhikr` dans `src/historique.jsx`, calcul `moisDhikr` dans `src/dhikr.js`) : tableau par mois, total en haut, jours vides en rouge
  (pas aujourd'hui, pas les jours avant le premier enregistrement). Le widget garde un total par jour (`dhikr_historique`) → `historiqueDhikr()` (natif)
  → `synchroDhikr()` à l'ouverture / au retour → table Supabase `dhikr` (date, subhan, akbar, istighfar).
- **Relances** à 9 h, 11 h, 13 h, 15 h (`HEURES_RELANCE`, `src/notifs.js`) pour les tâches prévues le jour même et pas faites ; une seule notification
  (`ID_RELANCE`). Au moment d'afficher, `RappelsNatifs.relancer` enlève les tâches cochées sur le widget. Les tâches en retard ne sont pas relancées.
- **Sons** : 6 sons originaux (`outils/fabriquer_sons.py` → `src/sons/` + `res/raw/son_*.wav`), choix dans Réglages → Rappels (`ChoixSon`), défaut Carillon.
  Preferences `rappels_son` = {son, alarme}. Un canal Android par choix (`rappels_<son>_alarme|normal`), les autres sont effacés.
  `alarme: true` (défaut) = volume des alarmes, sonne même en silencieux. Ne jamais copier les sons Sony / Apple (droits d'auteur).

## Mise à jour 1.18 (22/12/2026) — onglet Aujourd'hui simplifié (« je veux un truc simple »)
- Une liste blanche par section (`.liste-simple`) : titre à gauche, heure/date à droite, une ligne grise pour le détail (répétition, montant, « par Claude »).
  Plus de colonne d'heures, de liserés ni de badges. Demain / semaine / plus tard / sans date → une section « À venir » (4 lignes, puis « Voir tout »).
- Sommeil et bilan (avant 18 h) en lignes blanches. Étiquettes « 🆕 n » et « 10 idées » retirées de l'aperçu.
- Poussé avec [skip ci] : Mahmoud lance lui-même la fabrication sur codemagic.io (le webhook n'a pas démarré le 22/12).

## Modernisation 1.19 (22/12/2026) — validée par Mahmoud (« Bon ok »), sur `main`
- Demande : « moderniser l'application », mais « peut-être que je demande de revenir à celle de maintenant ». **Copie d'avant : branche `avant-modernisation`**
  (= `main` au moment du départ) ; l'ancien aperçu « Mon Carnet » (0b5ccc43-…) reste figé sur la version d'avant ; **l'aperçu à mettre à jour est maintenant « Mon Carnet moderne »** (artifact 349bbc8c-20dc-4003-81ff-979a25c1596a).
  Revenir en arrière = remettre `src/`, `index.html`, `package.json` et `package-lock.json` depuis `avant-modernisation`.
- **Icônes** : `lucide-preact` à la place des emojis ; correspondances dans `src/icones.jsx` (`iconeCat`, `iconeGroupe`, `iconeRevenu`, `iconeSens`, `Rond`).
  Les emojis de `src/logic.js` ne servent plus qu'aux notifications. Le widget Android n'est pas touché.
- **Style** : `src/style.css` réécrit d'un seul tenant (police Inter Variable, fond crème gardé). Brique commune : `.liste` + `.ligne` (+ `.rond`, `.ligne-texte`, `.ligne-droite`).
  Composants : `TitreSection`, `Segments`, `Puces` (`src/ui.jsx`), `TeteEcran` (`src/screens.jsx`).
- **En-tête** couleur de la page : `SystemBars.setStyle` (Capacitor 8) met l'heure/batterie du téléphone en foncé ou clair selon le thème.
- **Couleurs** (« rajoute un petit peu de couleurs », 22/12) : une couleur douce par famille de dépenses — manger orange, transport bleu, maison violet, moi rose,
  loisirs jaune, famille turquoise (`GROUPE_TON`, `tonCat`, `tonArgent` dans `src/icones.jsx` ; variables `--<couleur>` / `--<couleur>-clair` et classes `ton-…` dans `style.css`).
  Vert = argent qui entre / fait / action principale, rouge = dette / retard / suppression, jaune = promesse.
- Engagements rangés par « Je dois / On me doit / Promesses » avec le total de chaque groupe ; les montants affichés = ce qui reste dû.
- Textes d'aide des gestes retirés partout (Mahmoud les a fait enlever). Étapes possibles ensuite : graphiques, gestes entre onglets, couleurs du téléphone.

## Mise à jour 1.20 (23/12/2026, envoyée sur « vasy » de Mahmoud)
Préparée sur la branche `prochaine-version`, puis fusionnée dans `main`. Pour la suite, même méthode : regrouper ses demandes sur `prochaine-version`,
montrer dans l'aperçu, et à son « vasy » : `git checkout main && git merge --ff-only prochaine-version && git push`. Il lance lui-même la fabrication sur codemagic.io.
- **Force du son** (Réglages → Rappels, `ReglagesSon` dans `src/main.jsx`) : 3 intensités par son (Normal / Fort ≈ +5 dB / Très fort ≈ +8 dB à volume égal),
  fichiers `son_<nom>[_fort|_tresfort].ogg` fabriqués par `outils/fabriquer_sons.py` (les .wav sont remplacés par des .ogg). `rappels_son` = {son, alarme, niveau 1-3} ;
  canal Android `rappels_<son>_<alarme|normal>[_2|_3]`.
- Curseur **Volume des alarmes du téléphone** (`volumeAlarme` / `changerVolumeAlarme`, flux STREAM_ALARM : c'est aussi le volume du réveil), visible si « Sonner même en silencieux ».
- `ecouterSon` natif (MediaPlayer) : l'essai se fait avec le vrai volume, comme la notification.
- **Aujourd'hui → « À venir » caché** (demande du 23/12) : tant qu'il reste des tâches aujourd'hui, les jours suivants (et les tâches sans date) sont repliés derrière
  « Voir tout (N) » (`VoirTout` dans `src/screens.jsx`, `.repli` dans `style.css` : la liste se déplie, les lignes arrivent l'une après l'autre). Quand aujourd'hui est fini
  (ou vide) : section « Demain » avec demain seulement, le reste toujours derrière « Voir tout ». Les tâches en retard restent toujours affichées.

## Mise à jour 1.21 (27/12/2026, envoyée sur « oui lance la mise à jour toi-même » de Mahmoud)
Version 1.0.28. **Le webhook remarche** : un push sur `main` sans `[skip ci]` lance la fabrication tout seul (≈ 5 min) ; Mahmoud n'a plus besoin d'aller sur codemagic.io (il a demandé que Claude la lance).
- **Vibration des rappels** : `RappelsNatifs.vibrer` (usage « alarme » : marche aussi en silencieux) ; la vibration du canal est coupée (canaux en `_v2`) pour ne pas vibrer deux fois.
  Réglage « Vibrer avec le son » (`rappels_son.vibration`, oui par défaut).
- **Confirmations** (`src/confirmer.js`) : petit son + vibration à chaque message du bas (`toast`) et à `vibre('succes')`, un seul par action (900 ms) ;
  genre `ok` (ajout, fait, enregistré) ou `retour` (annulé, supprimé). Natif : `CarnetNatif.confirmer` (SoundPool ; son muet si téléphone en silencieux ou vibreur, vibration gardée).
  Réglages → Rappels → « Confirmations dans l'appli » (Preferences `confirmations` = {son, vibration}). Cocher sur le widget vibre aussi.

- **Correctif (signalé le 27/12)** : finir une tâche avec `montant_prevu` retire l'argent tout seul (`marquerFait` crée la dépense liée par `tache_id`, appli et widget) ;
  avant, il fallait toucher une catégorie dans une fenêtre, et le widget ne notait rien. `remettreEnCours` et « Annuler » rendent l'argent.

## Mise à jour 1.22 (28/12/2026, envoyée sur « oui, lance la mise à jour » de Mahmoud)
**Le webhook démarre parfois avec du retard** : le 28/12 les versions 1.0.29 et 1.0.30 sont sorties 5 à 15 min après, alors que les `check-runs` GitHub restaient vides. Le 29/12, 16 min d'attente. Après un push, regarder la table `versions` pendant 20 min avant de dire que ça n'a pas marché, et ne pas renvoyer un deuxième push (il fabrique deux fois).
- **Reporter de 5 / 10 / 15 / 30 / 45 min / 1 h** (feuille `Reporter`, un toucher, sans raison ; tâches du jour, en retard ou sans date) : `reporterMinutes` (`src/store.js`).
  Part de maintenant, ou de l'heure prévue si elle est à venir. Rappel pile à la nouvelle heure (`rappel_avant_min` = 0, option « À l'heure » aussi dans le formulaire).
  Colonne `taches.avant_report` = heure et rappel d'origine, remis pour un autre jour ou la prochaine répétition. Ne compte pas dans `nb_reports`.
  Méthode à chaque fois : à son « vasy » : fusionner dans `main` et pousser SANS `[skip ci]`, la fabrication part toute seule.

- **Changement d'onglet** (barre du bas et onglets des Réglages) : « tic » très discret + vibration de 12 ms (`confirmer('onglet')`), réglage « Aussi en changeant d'onglet ».

## Mise à jour 1.23 (29/12/2026, envoyée sur « oui, lance la mise à jour » de Mahmoud)
- **Insister** (toute tâche avec heure : formulaire, ou appui long → « Insister » ; colonne `taches.insister`). À l'heure dite : rappel normal chaque minute pendant 10 min,
  puis **sonnerie d'appel du téléphone en continu + écran d'alarme** (`AlarmeActivity`, plein écran si verrouillé) jusqu'à 30 min, puis rappel normal toutes les 5 min jusqu'à minuit ou une réponse.
  Essai : Réglages → Rappels → « Tâches qui insistent » (`essayerSonnerie`), avec l'autorisation plein écran d'Android 14+.
  Boutons de la notification : Fait / Dans 10 min / Annuler (supprime la tâche ; répétée = seulement cette fois). Toucher la notification = feuille Reporter.
  Natif : `RappelsNatifs.insister/repondre` (appli fermée comprise) ; réponses dans `rappels_reponses`, enregistrées par `appliquerCochesWidget()`. Une coche du widget arrête aussi.
- **Reporter « Plus tard » qui glisse** (demande du 29/12) : 5, 10, 15, 30, 45 min, 1 h, puis en glissant à gauche 1 h 30, 2 h, 3 h, 4 h, 6 h, 8 h (`DELAIS`, `src/sheets.jsx`) ;
  « demain » s'affiche si ça passe minuit. Une tâche reportée n'est plus relancée (9/11/13/15 h) avant sa nouvelle heure (`src/notifs.js`).
- **Règle de Mahmoud** : « rappelle-moi de prendre X avant de sortir du bureau » → tâche à **16:05**, `rappel_avant_min = 5` (donc un rappel à 16 h), `insister = true`.

## Mise à jour 1.24 (29/12/2026, envoyée sur « oui, lance la mise à jour » de Mahmoud)
- **Correctif : appli bloquée sur le logo en 2G** (capture du 29/12, 16 h 44). `getSession()` attend le réseau quand la connexion a plus d'une heure. Maintenant l'appli s'ouvre avec
  `sessionGardee()` (lue dans localStorage) ; retour à la page de connexion seulement si Supabase a effacé la session. `fetchAvecDelai` abandonne une demande sans réponse (20 s connexion, 60 s données),
  une seule synchro à la fois, coches du widget et rappels traités avant d'attendre Internet, recherche de mise à jour aussi au retour dans l'appli. Ne jamais remettre d'attente réseau avant l'affichage.
- **Animation du logo** (`src/demarrage.jsx`, `.demarrage` dans `style.css`) : carnet dessiné, crayon qui écrit la coche, ≈ 1,5 s, au lancement seulement ; toucher = passer ; absente si « réduire les animations ».
- **Verrouillage au choix** (Réglages → Compte, `ReglageVerrou`, `src/lock.js`, localStorage `verrou`) : empreinte (défaut) / visage / aucun ; il faut s'identifier pour changer.
  Android choisit lui-même empreinte ou visage : beaucoup de téléphones (dont sans doute son OnePlus) ne prêtent pas le visage aux applis.

## Mise à jour 1.25 (29/12/2026, envoyée sur « oui » de Mahmoud)
- **Sonneries des tâches qui insistent** : 6 mélodies originales en boucle (Aube, Soleil, Médina, Néon, Rétro, Alerte), `outils/fabriquer_sonneries.py` → `src/sons/sonnerie_*.ogg` + `res/raw/`.
  Choix dans Réglages → Rappels (`rappels_son.sonnerie`, défaut aube) ; un canal Android par sonnerie (`sonnerie_<id>`). Plus la sonnerie du téléphone. Jamais de vraies chansons (droits d'auteur).
- **Écran d'alarme animé** : `AlarmeActivity` (fond vert, heure, cloche qui sonne) + `OndesView` (dessin) ; copie pour l'aperçu dans `src/alarme.jsx` : garder les deux identiques.
- **Réglages** : « Prochains rappels » retiré (Mahmoud n'en veut pas dans les options) ; 7e onglet **Tests** (essais, état, autorisations, aide OnePlus). Rappels ne montre qu'une alerte si un réglage manque.

## Version 2 (prévue environ un mois après l'installation)
Plafonds par catégorie (alerte 80 % / 100 %), résumé automatique du 1er du mois, alerte au 3e report,
synchro en arrière-plan quand l'appli est fermée. (Le widget est fait depuis la 1.6.)
