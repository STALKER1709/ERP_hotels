# ERP Hotels Cameroun

ERP/PMS hotelier hybride local + cloud pour les hotels du Cameroun (SaaS multi-tenant, 3 forfaits : Essentiel, Pro, Enterprise).

## Sommaire

- [Decisions d'architecture](#decisions-darchitecture)
- [Arborescence](#arborescence)
- [Modele de donnees](#modele-de-donnees)
- [Securite](#securite)
- [Licence et activation](#licence-et-activation)
- [Mode local / cloud](#mode-local--cloud)
- [Demarrage](#demarrage)
- [Tests](#tests)
- [Deploiement](#deploiement)
- [Etat d'avancement et roadmap](#etat-davancement-et-roadmap)

## Decisions d'architecture

| Sujet | Decision | Justification |
|---|---|---|
| Style d'architecture | Monolithe modulaire (NestJS) | Un seul deploiement a operer pour des hotels avec une connectivite limitee ; le decoupage en microservices est premature tant que la charge ne l'exige pas. Les modules sont neanmoins isoles (auth, licensing, hotels, rooms, reservations) pour pouvoir etre extraits plus tard si necessaire. |
| Organisation du code | Monorepo pnpm + Turborepo (`apps/web`, `apps/api`, `packages/shared`) | Types et schemas de validation (Zod) partages entre front et back, un seul pipeline CI, coherence garantie entre les deux. |
| Mode hors-ligne | PWA offline-first (service worker + cache) | Une seule base de code web plutot qu'une app desktop separee a distribuer/maintenir. Le shell applicatif et les dernieres donnees API restent disponibles en coupure reseau ; la Phase 2 ajoutera une file d'attente IndexedDB pour les mutations (reservations/paiements) creees hors-ligne. |
| Base de donnees | PostgreSQL + Prisma | Transactions ACID indispensables pour la caisse/facturation, migrations versionnees, typage genere. |
| Authentification | JWT d'acces (15 min) + refresh token opaque en cookie httpOnly (rotation a chaque usage) | Le payload JWT ne contient que l'ID utilisateur : les permissions/statut sont relus en base a chaque requete, donc une desactivation ou un changement de role est immediat. Le refresh token n'est jamais expose au JavaScript client (protection XSS), sa reutilisation apres revocation declenche une revocation defensive de toutes les sessions de l'utilisateur. |
| Mots de passe | scrypt natif Node.js (pas de dependance compilee) | Evite les alea de compilation native (bcrypt/argon2) tout en respectant les recommandations OWASP pour scrypt (N=16384, r=8, p=1), avec comparaison en temps constant. |
| Licence | Cle opaque generee serveur, seule son empreinte HMAC est stockee | La cle en clair n'est jamais persistee (comme un token API), la validation est toujours faite cote serveur (fail-closed), avec un "grace token" signe cache par le client pour continuer a fonctionner en coupure reseau. |
| RBAC | Permissions granulaires + roles nommes | Les guards verifient des permissions (`reservation:create`, `license:manage`, ...), jamais un nom de role en dur, pour rester ouverts a des roles personnalises futurs. |

## Arborescence

```
apps/
  api/                 API NestJS (TypeScript)
    prisma/            Schema Prisma + seed (plans, super-admin plateforme)
    src/
      auth/            Login, refresh/rotation, JWT strategy
      licensing/       Generation/activation/limites de licence
      hotels/          Onboarding client, gestion multi-site
      rooms/           Chambres, statuts, limites par forfait
      reservations/    Reservations, check-in/out, disponibilite
      audit/           Journal d'audit append-only
      security/        Hachage mot de passe (scrypt), HMAC
      common/          Guards RBAC/tenant, filtre d'exceptions, pipe Zod
  web/                 Frontend Next.js (App Router, TypeScript, Tailwind)
    src/app/           Pages (login, dashboard, hotels, rooms, reservations)
    src/lib/           Client API, contextes Auth/Hotel
    public/sw.js       Service worker (cache-first shell, network-first API)
packages/
  shared/              Constantes metier, permissions, schemas Zod partages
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
`Plan`, `License`, `Activation`, `Room`, `Guest`, `Reservation`, `Invoice`,
`InvoiceLine`, `Payment`, `CashSession`, `HousekeepingTask`, `MaintenanceTicket`,
`AuditLog`, `SyncEvent`.

## Securite

- Validation stricte de toutes les entrees via des schemas Zod partages (front + back), le back restant toujours l'autorite finale.
- RBAC par permissions granulaires (`packages/shared/src/permissions.ts`), verifie par un guard global fail-closed.
- Isolation multi-tenant en profondeur : un `TenantGuard` verifie que le `:hotelId` de l'URL appartient bien a l'organisation de l'utilisateur (defense contre l'IDOR), en plus du filtrage systematique des requetes par `organizationId`/`hotelId` issus du contexte utilisateur (jamais du seul parametre client).
- Mots de passe haches avec scrypt, comparaison en temps constant.
- Refresh tokens et cles de licence stockees uniquement sous forme d'empreinte HMAC-SHA256 (jamais en clair en base).
- Rate limiting global (`@nestjs/throttler`) + limite renforcee sur `/auth/login` (5 tentatives/min).
- En-tetes de securite HTTP via `helmet`.
- Filtre d'exceptions global : aucune stack trace ni detail interne renvoye au client ; tout est journalise cote serveur.
- Journal d'audit append-only (`AuditLog`) sur les actions sensibles : connexion, licence, creation/suppression, changements de statut de reservation.
- Aucun secret en dur : toutes les cles (JWT, HMAC de licence) sont validees au demarrage (`env.validation.ts`), l'application refuse de demarrer si elles sont absentes ou trop courtes (fail-closed).

## Licence et activation

1. Un `SUPER_ADMIN` plateforme "onboarde" un nouvel hotel (`POST /hotels/onboard`) : creation de l'organisation, des roles par defaut, du premier hotel, du compte `HOTEL_ADMIN`, et generation automatique d'une cle de licence pour le forfait choisi.
2. La cle est communiquee une seule fois en clair (comme un token API) ; seule son empreinte HMAC est stockee.
3. L'hotel active la cle (`POST /licensing/activate`) depuis un poste : verification du statut, de l'expiration, des limites de sites/appareils du forfait, puis creation d'une `Activation` liee a l'empreinte de l'appareil.
4. Le serveur renvoie un **grace token** signe (empreinte HMAC), mis en cache cote client, permettant de continuer a fonctionner pendant une coupure reseau (72h par defaut, `LICENSE_OFFLINE_GRACE_PERIOD_HOURS`).
5. Suspension, revocation et renouvellement sont geres par des endpoints dedies (`/licensing/:id/suspend|revoke|renew`), reserves a la permission `license:manage`.

## Mode local / cloud

Le frontend est une PWA (voir `apps/web/public/sw.js`) : le shell applicatif est mis en cache (cache-first) et reste utilisable hors-ligne, les dernieres reponses API lues restent disponibles (network-first avec repli cache). **Compromis assume pour la v1** : les mutations (creation de reservation, paiement, etc.) necessitent une connexion a l'API au moment de l'action ; la file d'attente offline avec rejeu automatique (IndexedDB + `SyncEvent`, deja modelisee cote base de donnees) est prevue en Phase 2, une fois le premier module valide en conditions reelles.

## Demarrage

Prerequis : Node.js >= 20, pnpm >= 10, Docker (pour Postgres/Redis en local).

```bash
pnpm install

# Base de donnees (via docker-compose, ou une instance Postgres existante)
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

41 tests unitaires couvrent les regles metier critiques : hachage/verification
de mot de passe, HMAC, generation de cles de licence, activation de licence
(limites de sites/appareils, expiration, suspension), guard RBAC, et le flux
d'authentification complet (login, rotation de refresh token, detection de
reutilisation). Les tests d'integration contre une vraie base Postgres et les
tests e2e frontend (Playwright) sont la prochaine etape, une fois un
environnement de CI avec base de donnees disponible.

## Deploiement

```bash
cp .env.example .env   # renseigner les secrets
docker compose up -d --build
```

Ceci demarre Postgres, Redis, l'API (port 3001) et le frontend (port 3000).
Les migrations Prisma doivent etre appliquees explicitement avant le premier
demarrage en production : `pnpm --filter @erp-hotels/api prisma:deploy`.

## Etat d'avancement et roadmap

### Livre dans cette version

- Socle technique complet (monorepo, validation partagee, securite, audit).
- Authentification, RBAC, isolation multi-tenant.
- Licences : generation, activation, limites par forfait, suspension/revocation/renouvellement.
- Hotels (onboarding + multi-site), Chambres, Reservations (creation avec detection de chevauchement, check-in/check-out, annulation), avec creation automatique d'une tache de housekeeping au depart.
- Frontend PWA : connexion, tableau de bord, gestion des chambres et des reservations, bilingue FR/EN.
- 41 tests unitaires sur les regles metier critiques.

### Phase 2 (prochaines etapes)

- Facturation/folios, caisse et paiements (mobile money, carte, credit) — modeles de donnees deja prets (`Invoice`, `Payment`, `CashSession`).
- Housekeeping et maintenance : ecrans dedies (les entites et le flux de creation automatique existent deja cote API).
- Reporting journalier (occupation, revenus par service).
- File d'attente offline (IndexedDB) avec rejeu automatique des mutations via `SyncEvent`.
- Tests d'integration API contre Postgres reel + tests e2e Playwright.
- Restaurant/bar POS, channel manager, CRM, tarifs dynamiques, SMS/WhatsApp — modules Enterprise listes dans le cadrage initial.
