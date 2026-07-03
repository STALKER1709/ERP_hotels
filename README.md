# ERP Hotels Cameroun

ERP/PMS hotelier hybride local + cloud pour les hotels du Cameroun (SaaS multi-tenant, 3 forfaits : Essentiel, Pro, Enterprise).

## Sommaire

- [Decisions d'architecture](#decisions-darchitecture)
- [Arborescence](#arborescence)
- [Modele de donnees](#modele-de-donnees)
- [Securite](#securite)
- [Licence et activation](#licence-et-activation)
- [Mode local / cloud](#mode-local--cloud)
- [Jobs asynchrones (Redis/BullMQ)](#jobs-asynchrones-redisbullmq)
- [Observabilite](#observabilite)
- [Demarrage](#demarrage)
- [Tests](#tests)
- [CI/CD](#cicd)
- [Deploiement](#deploiement)
- [Sauvegardes](#sauvegardes)
- [Etat d'avancement et roadmap](#etat-davancement-et-roadmap)

## Decisions d'architecture

| Sujet | Decision | Justification |
|---|---|---|
| Style d'architecture | Monolithe modulaire (NestJS) | Un seul deploiement a operer pour des hotels avec une connectivite limitee ; le decoupage en microservices est premature tant que la charge ne l'exige pas. Les modules sont neanmoins isoles (auth, licensing, hotels, rooms, reservations, billing, housekeeping, maintenance, reporting) pour pouvoir etre extraits plus tard si necessaire. |
| Organisation du code | Monorepo pnpm + Turborepo (`apps/web`, `apps/api`, `packages/shared`) | Types et schemas de validation (Zod) partages entre front et back, un seul pipeline CI, coherence garantie entre les deux. |
| Mode hors-ligne | PWA offline-first (service worker + cache) | Une seule base de code web plutot qu'une app desktop separee a distribuer/maintenir. Le shell applicatif et les dernieres donnees API restent disponibles en coupure reseau ; la file d'attente de mutations offline (IndexedDB) est le prochain jalon (voir roadmap). |
| Base de donnees | PostgreSQL + Prisma | Transactions ACID indispensables pour la caisse/facturation, migrations versionnees, typage genere. |
| Authentification | JWT d'acces (15 min) + refresh token opaque en cookie httpOnly (rotation a chaque usage) | Le payload JWT ne contient que l'ID utilisateur : les permissions/statut sont relus en base a chaque requete, donc une desactivation ou un changement de role est immediat. Le refresh token n'est jamais expose au JavaScript client (protection XSS), sa reutilisation apres revocation declenche une revocation defensive de toutes les sessions de l'utilisateur. |
| Mots de passe | scrypt natif Node.js (pas de dependance compilee) | Evite les alea de compilation native (bcrypt/argon2) tout en respectant les recommandations OWASP pour scrypt (N=16384, r=8, p=1), avec comparaison en temps constant. |
| Licence | Cle opaque generee serveur, seule son empreinte HMAC est stockee | La cle en clair n'est jamais persistee (comme un token API), la validation est toujours faite cote serveur (fail-closed), avec un "grace token" signe cache par le client pour continuer a fonctionner en coupure reseau. |
| RBAC | Permissions granulaires + roles nommes | Les guards verifient des permissions (`reservation:create`, `license:manage`, ...), jamais un nom de role en dur, pour rester ouverts a des roles personnalises futurs. |
| Jobs asynchrones | BullMQ + Redis (deja provisionne dans docker-compose) | Les taches differees (relance de licence avant expiration) ne doivent pas bloquer une requete HTTP ni dependre d'un process cron externe fragile. |

## Arborescence

```
apps/
  api/                 API NestJS (TypeScript)
    prisma/            Schema Prisma + seed (plans, super-admin plateforme)
    src/
      auth/            Login, refresh/rotation, verrouillage de compte, reset password
      licensing/       Generation/activation/limites de licence
      hotels/          Onboarding client, gestion multi-site
      rooms/           Chambres, statuts, limites par forfait
      reservations/    Reservations, check-in/out, disponibilite
      billing/         Folios, lignes de facture, paiements, sessions de caisse
      housekeeping/    Taches de menage (transitions de statut, impact sur les chambres)
      maintenance/     Tickets de maintenance (transitions de statut, impact sur les chambres)
      reporting/       Occupation, revenus par categorie, encaissements du jour
      notifications/   Notifications in-app + abstraction email/SMS
      jobs/            File BullMQ, job de relance de licence avant expiration
      audit/           Journal d'audit append-only
      security/        Hachage mot de passe (scrypt), HMAC
      common/          Guards RBAC/tenant, filtre d'exceptions, pipe Zod, logger structure
  web/                 Frontend Next.js (App Router, TypeScript, Tailwind)
    src/app/           Pages (login, dashboard, hotels, rooms, reservations, billing, housekeeping, maintenance, reports)
    src/lib/           Client API, contextes Auth/Hotel
    public/sw.js       Service worker (cache-first shell, network-first API)
packages/
  shared/              Constantes metier, permissions, schemas Zod partages
scripts/               Sauvegarde/restauration de la base
.github/workflows/     Pipeline CI (typecheck, tests, build)
docker-compose.yml     Postgres + Redis + api + web
```

## Modele de donnees

Tenant racine = `Organization` (le client payeur). Un `Hotel` est un site physique ;
une organisation en forfait Enterprise peut avoir plusieurs hotels (multi-site).
Toutes les entites metier (chambres, reservations, factures, caisse, housekeeping,
maintenance) sont rattachees a un `hotelId`, et les entites transverses (clients,
roles, utilisateurs, licences) a un `organizationId` — c'est la base de
l'isolation multi-tenant. Voir `apps/api/prisma/schema.prisma` pour le detail
complet (entites, relations, index).

Entites principales : `Organization`, `Hotel`, `Role`, `User`, `RefreshToken`,
`PasswordResetToken`, `Notification`, `Plan`, `License`, `Activation`, `Room`,
`Guest`, `Reservation`, `Invoice`, `InvoiceLine`, `Payment`, `CashSession`,
`HousekeepingTask`, `MaintenanceTicket`, `AuditLog`, `SyncEvent`.

## Securite

- Validation stricte de toutes les entrees via des schemas Zod partages (front + back), le back restant toujours l'autorite finale.
- RBAC par permissions granulaires (`packages/shared/src/permissions.ts`), verifie par un guard global fail-closed.
- Isolation multi-tenant en profondeur : un `TenantGuard` verifie que le `:hotelId` de l'URL appartient bien a l'organisation de l'utilisateur (defense contre l'IDOR), en plus du filtrage systematique des requetes par `organizationId`/`hotelId` issus du contexte utilisateur (jamais du seul parametre client).
- Mots de passe haches avec scrypt, comparaison en temps constant.
- Refresh tokens, tokens de reinitialisation de mot de passe et cles de licence stockes uniquement sous forme d'empreinte HMAC-SHA256 (jamais en clair en base).
- Verrouillage de compte apres 5 echecs de connexion (15 minutes), avec journal d'audit dedie.
- Flux mot de passe oublie anti-enumeration (`/auth/forgot-password` repond toujours succes) : token a usage unique, expiration 1h, revocation de toutes les sessions actives lors de la reinitialisation.
- Rate limiting global (`@nestjs/throttler`) + limite renforcee sur `/auth/login`, `/auth/forgot-password`, `/auth/reset-password` (5 tentatives/min).
- En-tetes de securite HTTP via `helmet`.
- Filtre d'exceptions global : aucune stack trace ni detail interne renvoye au client ; tout est journalise cote serveur.
- Journal d'audit append-only (`AuditLog`) sur les actions sensibles : connexion, verrouillage de compte, licence, facturation, creation/suppression, changements de statut.
- Aucun secret en dur : toutes les cles (JWT, HMAC de licence) sont validees au demarrage (`env.validation.ts`), l'application refuse de demarrer si elles sont absentes ou trop courtes (fail-closed).

**Limite connue (documentee volontairement plutot que masquee)** : le rate
limiting (`@nestjs/throttler`) utilise un stockage en memoire par defaut, donc
non partage entre plusieurs instances de l'API. Suffisant pour un deploiement
mono-instance (la cible actuelle) ; un stockage Redis partage (`ThrottlerStorage`
personnalise) sera necessaire avant tout scaling horizontal de l'API.

## Licence et activation

1. Un `SUPER_ADMIN` plateforme "onboarde" un nouvel hotel (`POST /hotels/onboard`) : creation de l'organisation, des roles par defaut, du premier hotel, du compte `HOTEL_ADMIN`, et generation automatique d'une cle de licence pour le forfait choisi.
2. La cle est communiquee une seule fois en clair (comme un token API) ; seule son empreinte HMAC est stockee.
3. L'hotel active la cle (`POST /licensing/activate`) depuis un poste : verification du statut, de l'expiration, des limites de sites/appareils du forfait, puis creation d'une `Activation` liee a l'empreinte de l'appareil.
4. Le serveur renvoie un **grace token** signe (empreinte HMAC), mis en cache cote client, permettant de continuer a fonctionner pendant une coupure reseau (72h par defaut, `LICENSE_OFFLINE_GRACE_PERIOD_HOURS`).
5. Suspension, revocation et renouvellement sont geres par des endpoints dedies (`/licensing/:id/suspend|revoke|renew`), reserves a la permission `license:manage`.
6. Un job planifie (voir plus bas) notifie automatiquement les administrateurs d'hotel 15 jours avant l'expiration de leur licence.

## Mode local / cloud

Le frontend est une PWA (voir `apps/web/public/sw.js`) : le shell applicatif est mis en cache (cache-first) et reste utilisable hors-ligne, les dernieres reponses API lues restent disponibles (network-first avec repli cache). **Compromis assume pour la v1** : les mutations (creation de reservation, paiement, etc.) necessitent une connexion a l'API au moment de l'action ; la file d'attente offline avec rejeu automatique (IndexedDB + `SyncEvent`, deja modelisee cote base de donnees) est le prochain jalon de la roadmap.

## Jobs asynchrones (Redis/BullMQ)

Le Redis provisionne dans `docker-compose.yml` est utilise par **BullMQ**
(`apps/api/src/jobs`) pour les taches differees, en dehors du cycle
requete/reponse HTTP :

- `license-reminders` : job recurrent (quotidien, 7h) qui identifie les
  licences actives expirant dans les 15 prochains jours et notifie chaque
  `HOTEL_ADMIN` de l'organisation concernee (email en production, journalise
  en developpement faute de fournisseur SMTP configure — voir
  `notifications/providers`).

Ajouter un nouveau job : creer une queue (`BullModule.registerQueue`), un
`@Processor` associe, et l'enregistrer dans `QueueModule`.

## Observabilite

- **Logs structures** : en production (`NODE_ENV=production`), les logs sont
  emis en JSON (une ligne par entree : `timestamp`, `level`, `context`,
  `message`) via `StructuredLogger`, pour ingestion par un collecteur centralise
  (ELK, Loki, CloudWatch...). En developpement, le format lisible par defaut de
  Nest est conserve.
- **Health checks** : `GET /api/v1/health` (liveness — le process repond) et
  `GET /api/v1/health/ready` (readiness — verifie que PostgreSQL et Redis sont
  reellement joignables ; renvoie 503 si l'un des deux est en panne).
- **Erreurs** : point d'extension pour Sentry ou equivalent — non branche par
  defaut (aucun DSN disponible dans cet environnement), mais `AllExceptionsFilter`
  est le point d'insertion naturel pour transmettre les erreurs 5xx a un
  service de suivi d'erreurs.

## Demarrage

Prerequis : Node.js >= 20, pnpm >= 10, Docker (pour Postgres/Redis en local).

```bash
pnpm install

# Base de donnees + cache/file de jobs (via docker-compose, ou instances existantes)
docker compose up -d postgres redis

# Configuration
cp apps/api/.env.example apps/api/.env       # renseigner des secrets forts (openssl rand -base64 48)
cp apps/web/.env.example apps/web/.env.local

# Build du package partage (necessaire avant de lancer l'API ou le web)
pnpm --filter @erp-hotels/shared build

# Base de donnees : migrations + seed (plans + super-admin plateforme optionnel)
pnpm --filter @erp-hotels/api prisma:migrate
pnpm --filter @erp-hotels/api prisma:seed

# Lancer l'API et le frontend
pnpm --filter @erp-hotels/api dev     # http://localhost:3001
pnpm --filter @erp-hotels/web dev     # http://localhost:3000
```

Pour creer le premier client : connectez-vous avec le compte `PLATFORM_ADMIN_EMAIL`
(seed), puis appelez `POST /api/v1/hotels/onboard` pour creer l'organisation,
le premier hotel, son administrateur et generer la cle de licence.

## Tests

```bash
pnpm --filter @erp-hotels/api test
```

80 tests unitaires couvrent les regles metier critiques : authentification
(login, verrouillage de compte, reset password, rotation/reutilisation de
refresh token), licences (generation, activation, limites de sites/appareils,
expiration, suspension), reservations (chevauchement, transitions de statut),
facturation (solde, session de caisse obligatoire pour le cash, calcul d'ecart
de caisse), housekeeping/maintenance (transitions de statut valides), reporting
(taux d'occupation, revenus par categorie), et le job de relance de licence.

Les tests d'integration contre une vraie base Postgres et les tests e2e
frontend (Playwright) restent a ecrire (voir roadmap) : ils necessitent un
environnement avec base de donnees dediee, que cette session de developpement
n'a pas (pas de daemon Docker disponible ici).

## CI/CD

`.github/workflows/ci.yml` execute a chaque push/PR : installation, generation
du client Prisma, verification des types (`typecheck`), tests unitaires de
l'API, puis build complet (shared + api + web). Le lint (ESLint) n'est pas
encore configure pour `apps/api` et `packages/shared` (uniquement pour
`apps/web` via `eslint-config-next`) — c'est un gap connu, a corriger avant
d'ajouter le lint au pipeline CI.

## Deploiement

```bash
cp .env.example .env   # renseigner les secrets
docker compose up -d --build
```

Ceci demarre Postgres, Redis, l'API (port 3001) et le frontend (port 3000).
Les migrations Prisma doivent etre appliquees explicitement avant le premier
demarrage en production : `pnpm --filter @erp-hotels/api prisma:deploy`.

## Sauvegardes

```bash
DATABASE_URL="postgresql://..." ./scripts/backup-db.sh
```

Sauvegarde la base dans `./backups/erp-hotels-<horodatage>.sql.gz` (`pg_dump`
+ compression), et purge automatiquement les sauvegardes de plus de 30 jours
(`RETENTION_DAYS`, configurable). Restauration : `./scripts/restore-db.sh
<fichier>`.

**Recommandation production** : planifier ce script au moins une fois par
jour (cron/systemd timer) et copier les archives generees vers un stockage
distant (S3-compatible ou autre serveur) — une sauvegarde qui ne quitte jamais
la machine de l'hotel ne protege pas contre une panne materielle ou un vol.
Ceci n'est pas automatise dans cette version : c'est un script pret a
planifier, pas encore un service de sauvegarde gere.

## Etat d'avancement et roadmap

### Livre dans cette version

- Socle technique complet (monorepo, validation partagee, securite, audit, logs structures, health checks).
- Authentification, RBAC, isolation multi-tenant, verrouillage de compte, mot de passe oublie/reinitialisation.
- Licences : generation, activation, limites par forfait, suspension/revocation/renouvellement, relance automatique avant expiration (BullMQ).
- Hotels (onboarding + multi-site), Chambres, Reservations (creation avec detection de chevauchement, check-in/check-out, annulation).
- Facturation : folios ouverts automatiquement au check-in, charge de sejour ajoutee automatiquement au check-out, paiements (cash/carte/mobile money/credit) avec verification de solde, sessions de caisse avec calcul d'ecart.
- Housekeeping et maintenance : transitions de statut validees, impact automatique sur le statut des chambres.
- Reporting journalier : taux d'occupation, revenus par categorie, encaissements du jour.
- Notifications in-app + abstraction email/SMS (fournisseurs a brancher en production).
- Frontend PWA : connexion, tableau de bord, hotels, chambres, reservations, facturation/caisse, housekeeping, maintenance, rapports, mot de passe oublie/reinitialisation ; bilingue FR/EN.
- CI (typecheck + tests + build), script de sauvegarde/restauration de base.
- 80 tests unitaires sur les regles metier critiques.

### Phase 2 (prochaines etapes)

- File d'attente offline (IndexedDB) avec rejeu automatique des mutations via `SyncEvent`.
- Tests d'integration API contre Postgres reel + tests e2e Playwright ; ajout du lint (ESLint) au pipeline CI pour `apps/api`/`packages/shared`.
- Stockage Redis partage pour le rate limiting (prerequis au scaling horizontal de l'API).
- Automatisation des sauvegardes (au-dela du script pret a planifier) + copie vers un stockage distant.
- Integration reelle d'un fournisseur email/SMS (le point d'extension existe dans `notifications/providers`) et d'une passerelle mobile money (Orange Money / MTN MoMo).
- Restaurant/bar POS, channel manager, CRM, tarifs dynamiques — modules Enterprise listes dans le cadrage initial.
