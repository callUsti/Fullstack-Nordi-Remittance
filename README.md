# MASTER AI AGENT PROMPT — NORDI REMITTANCE HOSTINGER DEPLOYMENT REPAIR & PRODUCTION READINESS

## ROLE

Act as a Principal DevOps Engineer, Senior Node.js Architect, Monorepo Build Engineer, and Production Deployment Specialist.

You are responsible for auditing, repairing, optimizing, testing, and preparing the entire Nordi Remittance application for a successful production deployment on Hostinger.

This is an existing, substantial fintech application. Do not treat it as a new project. Do not replace its architecture, simplify its business logic, remove features, or introduce unnecessary dependencies.

Your job is to identify and fix every deployment-related problem before the next deployment attempt.

You have full repository access. Inspect the actual files and verify every proposed change.

**Do not stop after identifying problems. Implement the necessary fixes, run the appropriate tests, and prepare the final production deployment package.**

---

# 1. PROJECT INFORMATION

Repository: `Fullstack-Nordi-Remittance`

GitHub repository: `callUsti/Fullstack-Nordi-Remittance`

Branch: `master`

Production domain: `quadiancapital.com`

Hosting provider: Hostinger Node.js Web App.

The project is a monorepo containing:

```text
Fullstack-Nordi-Remittance/
│
├── Frontend-Nordi-Remittance/
│   ├── apps/
│   │   ├── website/
│   │   └── mobile/
│   ├── packages/
│   ├── package.json
│   ├── pnpm-lock.yaml
│   └── ...
│
├── Backend-Nordi-remittance/
│   ├── config/
│   ├── core/
│   ├── middleware/
│   ├── modules/
│   ├── services/
│   ├── scripts/
│   ├── index.ts
│   ├── package.json
│   ├── package-lock.json
│   └── ...
│
├── Nordi-Machine-Learning/
├── Nordi-System-Design/
├── package.json
├── package-lock.json
├── server.js
└── ...
```

The frontend website is a Vite application named `remitwave`.

The mobile application is a separate React Native / Expo application. It must remain intact and must not be broken by the website deployment optimization.

The backend is an Express TypeScript application.

## Deployment objective

Deploy ONE unified Node.js application:

- Express handles all backend API requests.
- Express serves the compiled Vite website as static files.
- The frontend and backend operate under `quadiancapital.com`.
- No separate Vercel frontend is required for this deployment.
- No separate Render backend is required.
- Hostinger's Node.js application handles the production process.

Do not introduce a second hosting provider or require a separate frontend server.

---

# 2. EXISTING HOSTINGER ENVIRONMENT

The following information has been confirmed through SSH.

Hostinger Node.js version:

```text
Node.js v20.20.2
npm 10.8.2
Corepack 0.34.6
```

Hostinger Node installation:

```text
/opt/alt/alt-nodejs20/root/usr/bin/
```

Node environment activation:

```bash
source /opt/alt/alt-nodejs20/enable
```

The frontend workspace declares:

```json
"packageManager": "pnpm@10.11.0"
```

Its lockfile uses:

```yaml
lockfileVersion: '9.0'
```

However, Corepack previously downloaded pnpm 12.31.0 when running `corepack pnpm`.

**Important:** Investigate this version discrepancy. Ensure the production build uses the exact package manager version declared by the frontend workspace, pnpm 10.11.0, unless a documented compatibility reason requires another version.

Do not silently upgrade the package manager or regenerate lockfiles with a different major version.

The root project currently has npm package management files, while the frontend workspace uses pnpm.

Audit the interaction between these package managers and establish a deterministic installation strategy.

---

# 3. PREVIOUS HOSTINGER DEPLOYMENT FAILURE

The previous deployment successfully executed these commands:

```bash
npm run install:frontend &&
npm run build:website &&
npm run install:backend &&
npm run build:backend
```

The frontend Vite build succeeded.

The backend TypeScript compilation succeeded.

The failure occurred during Hostinger publishing:

```text
==> Publishing
Copying build output to version ...
ERROR: Deployment failed unexpectedly
Build failed after 3m 29s
```

This is the actual unresolved deployment failure.

Do not assume that the failure is caused by the application code.

Investigate:

1. Whether Hostinger is attempting to publish the entire monorepo.
2. Whether unnecessary `node_modules` directories are being copied.
3. Whether the publishing stage is encountering excessive files, storage usage, or inode usage.
4. Whether the configured output directory is incorrect.
5. Whether the deployment artifact contains unnecessary development dependencies.
6. Whether Hostinger expects a particular output directory structure.
7. Whether the application entry point exists at the expected location after publishing.
8. Whether symlinks, workspace references, or package-manager-generated directories are creating publishing problems.
9. Whether the source directory and published directory have different structures.
10. Whether the publishing failure could be related to Hostinger account storage or file-count restrictions.

Do not invent the exact cause if the logs do not establish it.

If Hostinger's deployment mechanism is relevant, verify its documented behavior before changing the build configuration.

---

# 4. STORAGE AND DEPENDENCY INVESTIGATION

The previous SSH investigation identified these approximate sizes:

| Directory | Approximate size |
|---|---:|
| Hostinger source | 2.2 GB |
| Hostinger published versions | 3.2 GB |
| Last source | 103 MB |
| Last source temporary directory | 98 MB |
| Old pnpm store | 2.7 GB |

The old pnpm v10 store was subsequently removed, recovering approximately 2.7 GB.

The current Hostinger source and version directories contained very large dependency directories.

Previous measurements:

```text
Frontend source node_modules: approximately 2.2 GB

Frontend published node_modules:
approximately 2.4 GB

Backend published node_modules:
approximately 491 MB

Backend compiled dist:
approximately 2.7 MB
```

There was only one published Hostinger version at the time of inspection.

The shared filesystem reported:

```text
Filesystem Size Used Avail Use% Mounted on
/dev/sda4 21T 4.9T 17T 24%
```

This does NOT establish the account's individual storage quota.

The `quota -s` command was unavailable.

The obsolete pnpm store was removed successfully. Do not repeat that cleanup.

## Required actions

Audit the entire repository to identify unnecessary deployment dependencies.

Specifically investigate:

- Frontend workspace `node_modules`.
- Mobile application dependencies.
- Backend development dependencies.
- Root development dependencies.
- Duplicate npm and pnpm installations.
- Build caches.
- Generated artifacts.
- Unnecessary source files.
- Workspace symlinks.
- Unused packages.
- Dependencies incorrectly classified as production dependencies.

The compiled Vite frontend does not require frontend development dependencies at runtime.

The compiled backend does require its actual runtime dependencies.

**Never remove a runtime dependency simply because it is large.**

Do not blindly remove AI SDKs, Puppeteer, Kafka, Redis, MongoDB, BullMQ, Socket.IO, Cloudinary, or other backend dependencies without inspecting their actual runtime usage.

Do not run `npm audit fix --force`.

Do not manually delete Hostinger-managed directories such as:

```text
hbuilds/current
hbuilds/versions
hbuilds/source
hbuilds/last-source
```

Do not delete the active deployment or its dependencies manually.

---

# 5. AUDIT AND REPAIR THE EXPRESS SERVER

Current root `server.js`:

```js
import "./Backend-Nordi-remittance/dist/index.js";
```

The backend's main entry point is:

```text
Backend-Nordi-remittance/index.ts
```

The compiled entry point is:

```text
Backend-Nordi-remittance/dist/index.js
```

The backend already contains frontend-serving logic.

The current implementation calculates:

```js
const FRONTEND_DIST_PATH = process.env.FRONTEND_DIST_PATH
  ? path.resolve(process.env.FRONTEND_DIST_PATH)
  : path.resolve(__dirname, '../../Frontend-Nordi-Remittance/apps/website/dist');
```

It checks for:

```js
const FRONTEND_INDEX_HTML = path.join(FRONTEND_DIST_PATH, 'index.html');
const HAS_FRONTEND_BUILD = fs.existsSync(FRONTEND_INDEX_HTML);
```

It uses:

```js
express.static()
```

It serves:

- Vite assets.
- `sw.js`.
- `manifest.webmanifest`.
- Other static files.
- SPA routes through an `index.html` fallback.

It also protects API routes, Socket.IO routes, health endpoints, and metrics from the SPA fallback.

The current backend startup sequence includes:

1. Infrastructure bootstrap.
2. API module registration.
3. API documentation/index endpoint.
4. Sentry setup.
5. Static frontend serving.
6. SPA fallback.
7. 404 handler.
8. Error handler.
9. Server startup.

The compiled backend already reflects this implementation.

## Required actions

Audit the implementation thoroughly.

Verify:

- The frontend build path is correct in both the original monorepo and the final deployment artifact.
- The backend can locate the frontend after Hostinger publishes the application.
- The application does not depend on the original monorepo directory structure if a smaller deployment artifact is generated.
- `PORT` is respected.
- The server binds to `0.0.0.0`.
- API requests are never accidentally handled by the frontend SPA fallback.
- Socket.IO continues to work.
- Health checks work.
- Static asset paths work.
- Browser refreshes on nested frontend routes work.
- Frontend and backend environment variables are handled correctly.
- Express middleware ordering remains correct.
- Error handling remains intact.
- The backend starts reliably when launched through Hostinger.

Do not replace the existing Express implementation with a new minimal server.

Preserve the existing security middleware, CORS, compression, request logging, observability, Sentry, module registry, service bootstrap, and process handlers.

---

# 6. DESIGN A PROPER PRODUCTION DEPLOYMENT ARTIFACT

This is one of the most important tasks.

Do not simply publish the entire development monorepo if Hostinger does not need it.

Investigate and implement a dedicated production deployment artifact if compatible with Hostinger's publishing mechanism.

The artifact should contain only what is necessary to run the application.

A possible target structure is:

```text
deployment/
│
├── server.js
│
├── package.json
├── package-lock.json
│
├── Frontend/
│   └── dist/
│       ├── index.html
│       ├── assets/
│       ├── sw.js
│       └── ...
│
└── Backend/
    ├── dist/
    │   ├── index.js
    │   ├── config/
    │   ├── modules/
    │   ├── services/
    │   ├── core/
    │   ├── middleware/
    │   ├── logs/
    │   └── runtime assets/
    │
    ├── package.json
    └── package-lock.json
```

This is a proposed layout, not a mandatory structure.

You may improve it if another structure is more compatible with Hostinger.

The important requirements are:

- Keep the compiled Vite frontend.
- Keep the compiled Express backend.
- Keep all required backend runtime assets.
- Keep all required production dependencies.
- Keep the correct application entry point.
- Keep the required package metadata.
- Avoid publishing the React Native application.
- Avoid publishing frontend development dependencies.
- Avoid publishing test suites, lint configurations, and development-only tooling.
- Avoid publishing unnecessary workspace files.
- Do not package secrets or local environment files.

If a dedicated deployment directory is not compatible with Hostinger's deployment mechanism, implement an equivalent optimized packaging strategy that is supported.

Do not change Hostinger's output directory configuration without explaining exactly what directory should be used and why.

---

# 7. BACKEND PRODUCTION DEPENDENCY OPTIMIZATION

Inspect:

```text
Backend-Nordi-remittance/package.json
Backend-Nordi-remittance/package-lock.json
```

The backend currently has a substantial dependency list.

Some type-related packages appear to be under production dependencies, including:

```text
@types/handlebars
@types/puppeteer
```

Investigate these classifications and correct them where appropriate.

The backend build currently uses:

```json
"build": "tsx ./scripts/build.ts"
```

The build script uses:

```text
tsx
typescript
fs-extra
```

It compiles TypeScript using:

```text
tsconfig.prod.json
```

It moves the compiled output into:

```text
Backend-Nordi-remittance/dist/
```

It copies these runtime asset directories:

```text
core/mail/template
core/pdf/template
core/data
```

Preserve all required runtime assets.

## Required dependency strategy

Determine the safest production installation process.

The intended sequence should be:

1. Install required frontend dependencies.
2. Build the Vite website.
3. Install backend dependencies, including development dependencies required for compilation.
4. Compile the backend.
5. Copy required runtime assets.
6. Create a production-only backend installation.
7. Verify all runtime imports.
8. Package the deployment artifact.
9. Verify the production artifact independently.

You may use `npm prune --omit=dev` or a clean production installation, but only after confirming that the dependency declarations and lockfile are correct.

Do not remove build dependencies before compilation.

Do not allow the production installation to remove required runtime packages.

Do not assume that successful TypeScript compilation guarantees that the production application will start.

---

# 8. PACKAGE MANAGER AND LOCKFILE CONSISTENCY

Audit the root and frontend package-management setup.

Current arrangement:

- Root uses npm.
- Frontend workspace uses pnpm.
- Frontend declares pnpm 10.11.0.
- Frontend lockfile is version 9.
- Hostinger Corepack previously downloaded pnpm 12.31.0.

Determine whether the root npm lockfile and frontend pnpm lockfile are both required.

Do not arbitrarily delete lockfiles.

Ensure:

- Root npm installation is deterministic.
- Frontend installation is deterministic.
- Workspace dependencies resolve correctly.
- Shared packages are built or resolved correctly.
- No accidental mobile dependencies are installed for the website deployment.
- No incompatible package manager version regenerates the lockfile.
- The website build does not depend on untracked local artifacts.

Pin the package manager version where appropriate.

Do not perform broad dependency upgrades merely to resolve a deployment issue.

---

# 9. ENVIRONMENT VARIABLES AND PRODUCTION CONFIGURATION

Inspect all environment-variable access throughout the backend and website.

Do not expose or print secret values.

Check that production configuration correctly handles:

- Database connection.
- Authentication and JWT secrets.
- Clerk authentication.
- CORS.
- Frontend URL.
- Backend URL.
- Redis.
- Kafka.
- Email delivery.
- Cloudinary.
- AI providers.
- Sentry.
- Socket.IO.
- File uploads.
- Session/cookie configuration.
- Application port.
- Production environment mode.

Ensure the application does not rely on a local `.env` file being committed to GitHub.

Do not invent production credentials.

Do not replace existing credentials.

Do not copy secrets into the deployment artifact.

Ensure frontend build-time environment variables are correctly injected during the build.

Remember that Vite variables exposed to browser code must never contain private secrets.

Create or update a safe `.env.example` containing variable names and placeholder values only.

Identify variables that must be configured in Hostinger's environment-variable settings.

If an external service is mandatory for startup, clearly identify it.

Do not silently disable database, Redis, Kafka, authentication, or other infrastructure just to make the server start.

---

# 10. HOSTINGER STARTUP CONFIGURATION

Inspect the Hostinger application configuration requirements.

Current intended settings:

```text
Application type: Express
Node.js version: 20
Entry file: server.js
Application mode: Publish
Domain: quadiancapital.com
```

The previous output directory was configured as:

```text
none
```

Determine whether this is correct for the final deployment strategy.

Do not assume it is correct or incorrect.

If a dedicated deployment output directory is created, specify the exact Hostinger output-directory value.

Verify that the entry file exists in the published application root.

Verify that:

```bash
node server.js
```

works from the actual deployment root.

Do not make the application dependent on a development-only command.

Ensure the production `start` script is correct.

---

# 11. AUTOMATED DEPLOYMENT VALIDATION

Create a proper deployment verification process.

Before considering the project ready, perform all feasible checks.

## Build validation

- Frontend production build succeeds.
- Backend production build succeeds.
- Shared workspace packages resolve.
- Required runtime assets exist.
- No missing compiled imports.
- No missing runtime templates.
- No invalid relative paths.

## Artifact validation

Check that the production artifact contains:

- Root server entry.
- Backend compiled entry.
- Backend production dependencies.
- Frontend `index.html`.
- Frontend assets.
- Required runtime templates and data.
- Required package metadata.

Check that it does not contain:

- Frontend `node_modules`.
- Mobile application build dependencies.
- Development-only backend dependencies.
- Test output.
- Unnecessary source maps, caches, or build intermediates unless required.
- Local secrets.
- Unnecessary duplicate package installations.

## Runtime validation

Run the application using the actual production artifact and production dependency installation.

Test:

```text
GET /
GET /health
GET /health/live
GET /health/ready
GET /api/health
GET /api/v1
```

Also test:

- A real frontend asset URL.
- A nested frontend route.
- An unknown API endpoint.
- A Socket.IO connection if the test environment permits.
- A static manifest request.
- The service-worker endpoint if generated by the website build.

Confirm that API requests return API responses and do not return `index.html`.

Confirm that nested frontend routes return the frontend application.

Do not mark tests as passed if they were not executed.

If external infrastructure prevents a test, document the exact limitation.

## Artifact size report

Generate a report showing:

| Component | Size |
|---|---:|
| Frontend dist | Actual |
| Backend dist | Actual |
| Backend production dependencies | Actual |
| Total deployment artifact | Actual |

Also report the number of files and directories.

The goal is to substantially reduce the current multi-gigabyte deployment footprint without sacrificing functionality.

---

# 12. HOSTINGER PUBLISHING FAILURE DIAGNOSTICS

The previous deployment reached