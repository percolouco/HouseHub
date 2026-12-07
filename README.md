# 🦙 HouseHub OS

Système de gestion familiale sur-mesure — Budget, Calendrier, Voyages, Tâches, Courses, Notes, Impression 3D et plus.

Stack : PHP 8.2 natif · Vanilla JS · MariaDB 11 · Docker · Traefik

---

## 🚀 Déploiement (Docker)

**Prérequis** : Docker, Docker Compose, Traefik sur le réseau `proxy`.

```bash
# 1. Cloner le repo
git clone http://<gitea>/perco/HouseHub.git && cd HouseHub

# 2. Créer le fichier d'environnement
cp .env.example .env
# Éditer .env pour changer les mots de passe

# 3. Lancer
docker compose up -d --build

# 4. Accéder à l'app
# https://househub.nas.percolouco.com
```

La base de données meta (`househub_meta`) et les permissions sont **initialisées automatiquement** au premier démarrage via `docker/init/00-setup.sql`.

Aucun compte par défaut — le premier utilisateur s'inscrit via `/register.php` et choisit de créer un espace familial.

---

## 👥 Gestion multi-tenant

HouseHub supporte plusieurs familles indépendantes sur la même instance.

| URL             | Description                                                         |
| --------------- | ------------------------------------------------------------------- |
| `/register.php` | Créer un compte + nouvel espace, ou rejoindre via code d'invitation |
| `/login.php`    | Connexion                                                           |
| `/settings.php` | Profil, mot de passe, langue, modules actifs, code d'invitation     |
| `/admin/`       | Panneau d'administration (admin uniquement)                         |

### Inviter quelqu'un dans son espace

1. Aller sur `/settings.php` → copier le code d'invitation
2. La personne va sur `/register.php` → onglet "Rejoindre" → coller le code
3. Les deux comptes partagent le même environnement de données

### Rôle admin

Le premier utilisateur inscrit doit être promu admin manuellement :

```sql
UPDATE househub_meta.users SET is_admin = 1 WHERE username = 'ton_username';
```

---

## 🧩 Modules

Tous les modules sont activables/désactivables par famille depuis `/settings.php`.

| Module            | Route                  | Description                                                                     |
| ----------------- | ---------------------- | ------------------------------------------------------------------------------- |
| 💰 Budget         | `/budget.php`          | Suivi mensuel, prévisionnel, épargne, import CSV bancaire, analyse graphique, chantiers |
| 📅 Calendrier     | `/family-calendar.php` | Congés (CP/JRA/JA), modes de garde, planning hebdo, vacances scolaires          |
| 🗓️ Calendrier iOS | `/calendar-ios.php`    | Synchronisation CalDAV avec iPhone/iPad                                         |
| 🏖️ Voyages        | `/holidays.php`        | Roadtrips, carte Leaflet, itinéraires OSRM, météo, budget par catégorie, checklist, alertes de cohérence, export agenda |
| 🎁 Cadeaux        | `/gift-list.php`       | Idées par fête, case « acheté », comptes (qui doit quoi), pensé mobile          |
| 🚗 Garage         | `/garage.php`          | Véhicules, historique entretiens, pièces détachées, comparateur de coût         |
| 🛒 Courses        | `/food.php?tab=liste`  | Liste de courses partagée (onglet du module Menu de la semaine), utilisable hors ligne |
| ✅ Todo           | `/todo.php`            | Listes de tâches avec rappels quotidiens via Discord webhook                    |
| 📝 Mémo           | `/memo.php`            | Notes personnelles / familiales avec éditeur riche                              |
| 🖨️ PrintVault     | `/printvault.php`      | Gestionnaire de fichiers d'impression 3D (STL, 3MF, GCode) avec viewer Three.js |
| 📋 Planka         | `/planka.php`          | Kanban natif connecté à Planka — boards, listes, cartes, drag & drop, checklist |
| ⚽ Sport          | `/sport.php`           | Calendrier et résultats du PSG et du FC Barcelone (football-data.org), en cache |
| 🧾 Tricount       | `/tricount.php`        | Dépenses partagées : groupes, qui a payé quoi, soldes et remboursements les plus simples |

---

## ⚽ Sport

Calendrier et résultats des équipes de foot suivies (aujourd'hui **Paris Saint-Germain** et **FC Barcelone**), avec les matchs de Ligue 1, Liga et Ligue des champions jusqu'à la fin de la saison.

- **Source** : API gratuite [football-data.org](https://www.football-data.org) ; la clé de la famille se saisit dans ⚙️ (elle reste sur le serveur, jamais réaffichée)
- **Anti-appels inutiles** : les matchs sont gardés en base (`pf_football_matches`, clé = n° de match de l'API, mise à jour sur place pour les reports et scores) ; **un seul appel par équipe toutes les 6 h** (`pf_football_fetch`), « Actualiser » limité à une fois toutes les 10 min
- **Affichage** : onglets « À venir » / « Résultats », filtre par équipe, prochain match de chaque équipe en tête, horaires de Paris, mobile d'abord
- **Limites du plan gratuit** : championnats et Ligue des champions seulement (pas les coupes nationales) ; les phases à élimination directe de la C1 apparaissent une fois programmées
- **À venir** : chaînes de diffusion (voir `docs/` pour les pistes étudiées)

---

## 📱 Vue « apps » (mobile)

Préférence par utilisateur (Paramètres › Affichage mobile) : sur mobile, le menu ☰ est remplacé par un écran d'icônes (modules + Paramètres + Admin). Un bouton ⌂ flottant ramène à l'accueil depuis n'importe quelle page. « Organiser » (ou appui long) fait trembler les icônes : glisser-déposer pour les réordonner, l'ordre est enregistré par compte (`users.app_order`, `home-layout.php`). Le bureau reste inchangé.

---

## 📋 Planka

Module Kanban natif connecté à l'instance Planka du NAS — affichage et gestion directement dans HouseHub sans iframe.

- **Boards** : sélecteur de boards du projet Planka lié à la famille
- **Colonnes** : listes Planka affichées en colonnes scrollables
- **Cartes** : labels colorés, date d'échéance, checklist
- **Actions** : créer, modifier, supprimer des cartes ; drag & drop entre colonnes ; cocher les tâches
- **Par famille** : chaque espace HouseHub peut pointer vers son propre projet Planka
- **Paramètres** : bouton ⚙️ pour configurer le `project_id` Planka

---

## 🖨️ PrintVault

Module de gestion de fichiers d'impression 3D entièrement intégré à HouseHub.

- **Formats supportés** : STL (binaire/ASCII), 3MF, GCode
- **Viewer 3D** : Three.js (STL/3MF) et visualisation des trajectoires GCode avec dégradé de couleur par hauteur Z
- **Métadonnées GCode** : temps d'impression estimé, longueur filament, température buse/plateau
- **Stockage local** : fichiers sur le serveur, métadonnées en MariaDB (`pf_pv_*`)
- **Limite upload** : 300 Mo

---

## ✅ Todo — Rappels Discord

- **Sous-tâches** : dans une tâche, lien discret « + sous-tâche » (au survol) ; titre seulement, cochables, **aucun rappel**. Sans sous-tâche, rien ne change
- **Cloche de rappel** : à côté de l'heure, 🔔 en surbrillance = rappel activé (par défaut, heure obligatoire), normale = désactivé (heure facultative, aucun rappel envoyé)

Le module Todo supporte des rappels quotidiens via un **webhook Discord** :

1. Aller sur `/todo.php` → ⚙️ → coller l'URL du webhook Discord
2. Configurer le cron sur l'hôte :

```bash
* * * * * docker exec househub php /var/www/html/cron/todo_notify.php >> /home/perco/househub_todo_cron.log 2>&1
```

Le cron tourne chaque minute et envoie une notification Discord à l'heure exacte configurée sur chaque tâche.

---

## 🛠️ Stack technique

| Composant            | Technologie                              |
| -------------------- | ---------------------------------------- |
| Backend              | PHP 8.2 (Apache)                         |
| Base de données      | MariaDB 11                               |
| Frontend             | Vanilla JS, CSS custom (dark mode natif) |
| Viewer 3D            | Three.js (ES modules via importmap CDN)  |
| Cartographie         | Leaflet + OSRM                           |
| Conteneurisation     | Docker + Docker Compose                  |
| Reverse proxy        | Traefik                                  |
| Internationalisation | FR / CA                                  |

---

## 🔄 Mises à jour & Migrations SQL (Multi-Tenant)

L'architecture de HouseHub isole chaque foyer dans sa propre base de données (`househub_f1`, `househub_f2`, etc.). Lors de l'ajout de nouvelles fonctionnalités impliquant des changements de structure SQL, il faut suivre une double procédure :

1. **Pour les futures familles (Initialisation) :**
   Mettre à jour le fichier `docker/schema_family.sql`. Ce fichier est lu par `register.php` à la création d'un nouvel espace.
2. **Pour les familles existantes (Migration) :**
   Créer ou mettre à jour le script `migrate.php` à la racine du projet. Ce script boucle sur toutes les bases existantes référencées dans `househub_meta.families` pour y injecter les requêtes `ALTER TABLE` ou `CREATE TABLE`.
   - **Exécution** : Accéder à `https://votre-domaine.com/migrate.php` avec un navigateur.
   - ⚠️ **Sécurité** : Pensez à supprimer ou sécuriser l'accès à ce fichier après exécution en production.

---

## 🗺️ Roadmap de Variabilisation (Migration Multi-Tenant)

Afin de transformer complètement l'application héritée de Pacha Family en un produit générique et autonome pour chaque espace familial, les chantiers suivants doivent être menés.

🟢 Niveau 1 : Facile (Constantes et configurations globales)

[x] Configuration de base : Extraire la devise (CURRENCY) et la zone de vacances scolaires (ZONE_SCOLAIRE) du fichier config.php pour les stocker dans les paramètres d'espace en BDD.
[x] Suppression des IDs statiques : Supprimer les IDs parents fixes (ID_ALEX = 2, ID_LAIA = 3) dans config.php au profit d'une lecture dynamique basée sur les utilisateurs réels de la famille connectée (liens via la table pf_people).
[x] Charte graphique dynamique : Remplacer les couleurs codées en dur (bleu/orange) par des sélecteurs natifs dans l'espace "Paramètres", en générant les variables CSS et leurs nuances (via color-mix()) à la volée.
[ ] Filtres API Éducation Nationale : Rendre dynamique la zone de l'API (zones LIKE '%Zone C%' dans family-calendar.js) pour s'adapter à la région de chaque foyer.
[ ] Identifiant Planka : Variabiliser le project_id Planka par défaut écrit en dur dans planka/api.php.

🟡 Niveau 2 : Intermédiaire (Listes et dictionnaires en dur)

[ ] Gestion des membres (Cadeaux) : Dans gift-list.php, remplacer la liste d'enfants ($children) et d'adultes ($baseAdults, $extraAdults) codée en dur par une lecture dynamique des membres du foyer déclarés en BDD.
[ ] Occasions festives (Cadeaux) : Rendre configurables les occasions spéciales (TIO, NOEL, ROIS, ANNIV, SANT).
[ ] Configuration des catégories (Budget) : Dans budget/views/suivi.php, migrer le tableau $categoriesConfig (FMCG, Essence, École, etc.), leurs couleurs et leurs suggestions de magasins associés vers un stockage paramétrable.
[ ] Déductions du Reste à venir (Budget) : Rendre dynamiques les libellés de catégories ciblés pour le calcul automatique du reste à venir (Estimacio escola, Estimation gasolina, etc.).
[ ] Types de carburants (Garage) : Variabiliser la liste statique des carburants dans garage.php.

🔴 Niveau 3 : Complexe (Logique métier et Schéma SQL)

[x] Refonte relationnelle du Budget (Prévisionnel) : Refonte totale de budget_prev.php. Modification de la table pf_alloc_values pour basculer sur des colonnes génériques (amount_p1, amount_p2) et suppression définitive de toute logique conditionnelle liée aux prénoms des concepteurs originaux.
[ ] Refonte globale de la répartition (Budget) : Étendre le modèle relationnel (alloc_id, user_id, amount) au reste de l'application pour gérer n'importe quel nombre d'adultes (1, 2, 3 ou plus).
[ ] Destinations de transferts (Budget) : Rendre dynamiques les cibles de virements prévisionnels (vers L.Pol, vers L.Pep, etc.) en fonction des comptes épargne créés par la famille.
[ ] Onglets d'Épargne : Générer dynamiquement les sous-onglets de la vue epargne.php à partir des membres réels au lieu des blocs statiques Alex, Laia et Nens.
[ ] Types de Garde (Calendrier) : Supprimer les types d'événements et compteurs codés en dur (OFF_CAROLE, EXTRA_OFF_CAROLE, CENTRE, AVIS, PEP_SICK) pour permettre à chaque foyer de définir ses propres modalités de garde et compteurs de congés associés.
[ ] Cycles de Congés : Rendre configurables les mois de début de calcul des droits aux congés (Août pour les CP, date d'anniversaire personnalisée pour les JA) par profil utilisateur.

---

### 🔨 Budget — onglet Chantiers
Vue optionnelle `?tab=chantiers` (`modules/budget/views/chantiers.php`, JS `modules/budget/chantiers.js`, API `modules/budget/includes/api/projects.php`, tables créées au besoin par `includes/projects_schema.php` : `pf_projects`, `pf_project_items`, `pf_project_tools`, `pf_project_links`). À activer dans Paramètres → Modules → Budget.
- Une carte par chantier (statut, total TTC, main d'œuvre, budget cible, progression « acheté »), page de détail avec lignes matériaux et main d'œuvre (prix TTC par défaut, case « Prix HT » + TVA par ligne : les deux prix sont stockés), calculateur de dimensions (surface / volume cliquables pour remplir une quantité), matériel à emprunter, liens, notes.
- Bouton « Provision » : crée ou met à jour une ligne dans l'onglet Provisions (par défaut : le reste à acheter).

### 📈 Budget — onglet Analyse

Onglet `?tab=analyse` du module Budget (`modules/budget/views/analyse.php`, données : `modules/budget/includes/api/analyse-data.php`, lecture seule).
Les opérations de la famille sont chargées une fois, puis filtrées et agrégées dans le navigateur (Chart.js 4 embarqué dans `modules/budget/vendor/`).

- **Flux** : dépenses, revenus ou solde net ; **regroupement** par catégorie, type de poste (fixe / estimation / hors budget), poste du budget, libellé, ou total seul (les plus petites séries sont regroupées en « Autres »).
- **Période** : préréglages (3, 6, 12 mois, année, tout) ou mois de début / fin ; rattachement au mois de gestion ou à la date réelle ; granularité mois / semaine / jour.
- **Filtres** : catégories (puces), montant min / max, recherche dans le libellé (`a, b` = ou), inclure l'épargne.
- **Affichage** : barres empilées, barres, courbes, aires ; cumul ; comparaison avec la période précédente ; moyenne mobile ; cartes de synthèse (total, moyenne / mois, pic, nombre d'opérations, variation).
- **Détail** : clic sur une barre ou une part du camembert = liste des opérations correspondantes (triable) ; export CSV de la sélection ; filtres mémorisés dans le navigateur.

### ⚖️ Garage — Comparateur de coût

Onglet « Comparateur » de `/garage.php` : compare le coût réel par mois, par an et au km d'un même véhicule **acheté neuf, d'occasion, en location longue durée (LLD) ou en leasing (LOA)**.
Un *scénario* = marque / modèle / année + mode d'acquisition + tous les frais ; il est enregistré (table `pf_garage_tco`, créée automatiquement, API `modules/garage/api.php?action=tco`) et se retrouve par filtres marque / modèle / année / mode. Pré-remplissage possible depuis « Mes véhicules ».

- **Achat** : prix, valeur de revente (bouton « Estimer »), carte grise, malus, bonus, frais divers, crédit (apport, taux, durée : intérêts réellement payés sur la durée de détention), coût d'opportunité de l'argent immobilisé.
- **LLD / leasing** : loyer, apport / 1er loyer majoré, frais de dossier, dépôt de garantie, kilomètres inclus et prix du km excédentaire, remise en état, entretien / assurance inclus, levée d'option (leasing).
- **Usage** : énergie (L ou kWh), assurance, entretien, pneus, contrôle technique (selon l'âge), taxes, stationnement, divers, réparations imprévues, lignes libres (ponctuelles / mensuelles / annuelles).
- **Évolutions v2.8.0** : énergie « Hybride rechargeable » (2 coûts : essence + électricité, part de km en électrique) ; durée saisie uniquement pour les locations (les achats sont comparés sur la durée de la location sélectionnée, 48 mois sinon, revente estimée automatiquement si vide) ; carte grise réservée à l'achat, malus / aides au neuf uniquement ; prime CEE (électrique neuf, barème par décile de revenus + bonus batterie européenne) ; garanties réservées aux locations ; entretien d'une location : contrat sec / pack entretien / intégral (champs masqués selon le contrat, avec « Afficher quand même ») et assurance incluse masquable ; rendement de l'argent immobilisé supprimé.
- **Listes prédéfinies** marque / modèle (≈ 30 marques, avec « Autre » en saisie libre) et année de mise en circulation ; durée de simulation en mois ou en années.
- **Garanties optionnelles** : garantie mécanique (pannes, assistance, véhicule de prêt) et protection pécuniaire (solde du financement + apport), avec leur coût mensuel.
- **Usage (détail)** : assurance en €/mois ou €/an, pneus au remplacement (jeu été + jeu hiver) ou en budget annuel, entretien courant + pièces d'usure, mensualité du crédit affichée.
- **Verdict** : solution la plus avantageuse en tête du tableau, et tableau « selon votre profil d'usage » (meilleur choix pour 5 000 à 30 000 km/an).
- **Comparaison** : tableau (mensuel, annuel, au km, total, détail par poste) + graphique empilé ; le moins cher est mis en évidence. Calcul pur dans `modules/garage/assets/tco-calc.js` ; les montants sont des estimations basées sur les saisies.

## 🧾 Tricount

Module de dépenses partagées « tout-venant » (en plus du Tricount familial du Budget et des comptes de Cadeaux).

- **Groupes** : chaque utilisateur crée ses propres tricounts (week-end, courses partagées…), visibles par lui seul
- **Participants** : simples prénoms (pas besoin d'avoir un compte HouseHub)
- **Dépenses** : titre, montant, date, qui a payé, pour qui (parts égales, reste d'arrondi réparti)
- **Soldes** : qui est en positif / négatif, et la liste minimale de remboursements pour tout équilibrer
- **Remboursement en un clic** : enregistre un virement qui met à jour les soldes
- **Technique** : tables `pf_tc_*` créées automatiquement, montants en centimes, jeton CSRF sur les écritures

---

## 📌 Versioning

| Version | Changements                                                                                                               |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| v3.3.0  | Todo : sous-tâches (sans rappel), cloche pour activer/désactiver le rappel |
| v3.2.0  | Module Tricount : groupes de dépenses partagées, soldes, remboursements simplifiés |
| v3.1.0  | Voyages : audit et correctifs (recherche de lieu avec secours, notes conservées, réordonnancement par position), dépenses générales, « payé » en un clic, budget par catégorie, compte à rebours, points à vérifier, résumé jour par jour, checklist, duplication, export .ics ; Menu de la semaine : refonte mobile en cartes par jour |
| v3.0.0  | Vue « apps » mobile (Paramètres › Affichage mobile) : accueil en icônes façon smartphone, bouton Accueil flottant, apps réorganisables par glisser-déposer |
| v2.9.0  | Module Sport : calendrier et résultats PSG / FC Barcelone (football-data.org), cache en base, un appel par équipe toutes les 6 h |
| v2.8.0  | Comparateur : hybride rechargeable, durée réservée aux locations, prime CEE, packs d'entretien LLD, champs masquables |
| v2.7.0  | Garage / Comparateur : listes marque/modèle/année, garantie mécanique, protection pécuniaire, pneus été/hiver, durée en mois/années, verdict et profils d'usage |
| v2.6.0  | Garage : onglet « Comparateur » (coût mensuel / annuel / au km : neuf, occasion, LLD, leasing ; scénarios enregistrés par marque / modèle / année) |
| v2.5.0  | Budget : nouvel onglet « Analyse » (graphiques d'évolution des dépenses / revenus / solde net, filtres avancés, comparaison avec la période précédente, export CSV) |
| v2.4.0  | Cadeaux : refonte mobile (onglets par fête, chips de filtre, cartes, ＋ flottant, fiche d'ajout rapide, case « acheté », onglet Comptes) |
| v2.3.0  | Multi-tenant (p.2) : Refonte BDD Budget (p1, p2), suppression IDs statiques et thèmes de profils dynamiques (color-mix()) |
| v2.2.0  | Multi-tenant (p.1) : Paramètres dynamiques du foyer (€, Zone) via BDD + script migration                                  |
| v2.1.0  | Module Planka : Kanban natif connecté à Planka via API proxy PHP                                                          |
| v2.0.0  | Module PrintVault : viewer 3D STL/3MF/GCode, stockage local, trajectoires GCode illimitées                                |
| v1.5.0  | Modules Todo (rappels Discord), Mémo, Courses (liste partagée)                                                            |
| v1.4.0  | Synchronisation CalDAV iOS                                                                                                |
| v1.3.0  | Optimisation SQL — suppression des requêtes N+1, temps de réponse ÷3                                                      |
| v1.2.0  | Modernisation UI — Toasts, confirmations sur-mesure                                                                       |
| v1.1.0  | Refonte expérience mobile (Bottom Sheets)                                                                                 |
| v1.0.0  | Version stable initiale — Budget, Calendrier, Voyages, Cadeaux, Garage                                                    |
