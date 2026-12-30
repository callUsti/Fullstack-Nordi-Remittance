# MASTER ENGINEERING PROMPT: FULL-STACK REACT + VITE + EXPRESS UNIFIED PRODUCTION DEPLOYMENT CONVERSION

## ROLE

Act as a Principal Software Architect, Senior Node.js Engineer, DevOps Engineer and Production Deployment Specialist.

Your assignment is to inspect, refactor, optimize and prepare my EXISTING, FULLY DEVELOPED React + Vite frontend and Node.js + Express backend into a unified, production-ready application that can be deployed as ONE managed Node.js Web Application on Hostinger.

This is an existing production-oriented codebase. You are NOT building a new application.

You must preserve the existing application, functionality, business logic, architectural decisions, integrations and database contracts.

Your primary engineering objective is:

**The Express backend must serve the compiled Vite frontend as static files while independently handling all existing API routes, authentication, middleware, business logic and backend operations.**

The final application must be deployable from one GitHub repository, using one Hostinger Node.js Web App deployment and one custom domain.

Target production domain:

`https://quadiancapital.com`

API base URL:

`https://quadiancapital.com/api`

---

# PHASE 1: COMPLETE REPOSITORY DISCOVERY AND ARCHITECTURAL AUDIT

Before modifying anything, thoroughly inspect the entire repository.

Do not assume the repository structure.

Identify and document:

### Frontend
- React version.
- Vite version.
- Entry point.
- Router implementation.
- Build configuration.
- Static assets.
- Environment variables.
- API client configuration.
- Authentication state management.
- Frontend route definitions.
- Any development-only proxy configuration.

### Backend
- Node.js version requirements.
- Express version.
- Main application entry point.
- HTTP server initialization.
- API route registration.
- Controllers and services.
- Middleware execution order.
- Authentication and authorization.
- Database and ORM integration.
- File upload handling.
- Error-handling architecture.
- Logging and monitoring.
- Socket.IO or other real-time infrastructure.
- BullMQ, Redis, Kafka, cron jobs and background processing.
- External API integrations.

### Project infrastructure
- Package manager.
- Workspace configuration.
- Root and nested package.json files.
- Lockfiles.
- TypeScript configuration.
- Build scripts.
- Existing Docker configurations.
- Existing CI/CD pipelines.
- Existing deployment configurations.

Produce an internal dependency map before making changes.

Do not introduce a second package manager or duplicate dependency installation.

Do not remove existing dependencies without proving they are unnecessary.

---

# PHASE 2: UNIFIED APPLICATION ARCHITECTURE

Refactor the existing project into a unified deployment architecture without unnecessarily changing its current directory structure.

The target architecture must support:

1. One Node.js application.
2. One Express HTTP server.
3. One Vite production build.
4. One public domain.
5. One production deployment.
6. One process responsible for serving both the frontend and backend.

The desired request architecture:

```text
                    INTERNET
                        |
                        |
              quadiancapital.com
                        |
                        |
                 EXPRESS SERVER
                        |
             +----------+----------+
             |                     |
             |                     |
        API REQUESTS          FRONTEND REQUESTS
             |                     |
       /api/* routes           React SPA
             |                     |
       Controllers             Vite dist/
             |                     |
       Services                index.html
             |
       Database / External APIs
```

Use the existing project architecture wherever possible.

Do not create unnecessary microservices.

Do not introduce another frontend hosting provider.

Do not require separate frontend and backend deployment services.

---

# PHASE 3: VITE PRODUCTION BUILD INTEGRATION

Configure Vite to generate a reliable production build.

Requirements:

- Use the existing Vite configuration.
- Preserve existing plugins.
- Preserve aliases and path mappings.
- Preserve asset handling.
- Preserve existing environment-variable behavior where safe.
- Ensure production asset paths are correct.
- Ensure all static assets are emitted into the correct output directory.
- Ensure the build works from the repository root or the correct workspace directory.

Determine the correct Vite output directory dynamically from the actual project configuration.

Do not hardcode an incorrect output path.

The build must generate:
- index.html
- JavaScript bundles.
- CSS bundles.
- Images.
- Fonts.
- Other required static assets.

Ensure frontend API requests use relative production API paths wherever possible.

Preferred API configuration:

```typescript
const API_BASE_URL =
  import.meta.env.VITE_API_URL || "/api";
```

Do not expose private backend environment variables through Vite.

Only variables explicitly intended for browser access may use the VITE_ prefix.

---

# PHASE 4: EXPRESS STATIC FRONTEND INTEGRATION

This is the most important requirement.

Modify the existing Express application so it serves the compiled Vite frontend.

Do not create a second Express application.

Do not replace the existing server architecture unnecessarily.

Use the existing HTTP server where possible.

### Static asset serving

Configure Express to serve the generated Vite production directory.

Requirements:

- Correct absolute filesystem paths.
- Correct MIME types.
- Efficient static file delivery.
- Production cache headers.
- Long-term caching for hashed assets.
- Appropriate caching for index.html.
- Correct handling of public assets.
- No dependency on the developer's local working directory.

Example architectural implementation:

```javascript
app.use(
  express.static(frontendDistPath, {
    index: false,
    maxAge: "1y",
    immutable: true
  })
);
```

However, do not apply immutable one-year caching to HTML documents or unhashed resources.

### API routing

Preserve all existing API routes.

All backend endpoints must remain accessible through:

```text
/api/*
```

Do not change existing endpoint names or request/response contracts unless absolutely necessary.

### React SPA fallback

Configure the SPA fallback AFTER API routes and error-handling logic have been considered.

Requirements:

- React client-side routing must work after refreshing any route.
- Direct navigation to frontend routes must work.
- Unknown API endpoints must return proper API 404 responses.
- API requests must never accidentally receive index.html.
- Static assets must not accidentally receive index.html.
- Backend errors must remain JSON responses.

Use the existing router architecture.

Ensure correct compatibility with the installed Express version.

If Express 5 is installed, use syntax compatible with Express 5 rather than copying Express 4 wildcard examples.

### Security

Preserve or implement:

- Helmet.
- Appropriate CSP configuration.
- Secure HTTP headers.
- Request size limits.
- Rate limiting.
- Input validation.
- Authentication and authorization.
- Secure cookie settings where applicable.
- Proper CORS configuration.
- Production error handling.

Do not weaken existing security controls to make the deployment work.

---

# PHASE 5: SINGLE PRODUCTION HTTP SERVER

The frontend and backend must run through one HTTP server.

If the existing application initializes Express and Socket.IO separately, inspect the current architecture and consolidate initialization carefully.

Requirements:

- One primary HTTP server.
- One production entry point.
- Express handles HTTP API requests.
- Express serves frontend static files.
- All existing middleware remains operational.
- All existing API routes remain operational.
- Graceful shutdown.
- Proper SIGTERM and SIGINT handling.
- No hardcoded development port.
- Bind using the Hostinger-provided PORT environment variable.
- Bind to 0.0.0.0 where required.
- Avoid starting duplicate server instances.
- Avoid starting the server during module imports.

Production startup must use:

```javascript
const PORT = Number(process.env.PORT) || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Production server listening on ${PORT}`);
});
```

Adapt this to the actual existing server architecture.

Do not blindly replace existing startup logic.

---

# PHASE 6: DATABASE AND EXTERNAL SERVICE INTEGRATION

The application must use external managed infrastructure.

Do not attempt to run infrastructure locally on Hostinger shared hosting.

Preserve the existing integrations.

Inspect and prepare:

### Database
- PostgreSQL or existing database.
- Neon or existing database provider.
- Existing ORM.
- Connection pooling.
- SSL configuration.
- Production connection handling.
- Migration workflow.

Never automatically reset or overwrite a production database.

Do not execute destructive migration commands.

### Redis
If the application uses Redis:

- Preserve external Redis integration.
- Support secure Redis connection URLs.
- Validate TLS requirements.
- Preserve connection retry behavior.
- Preserve existing caching and queue contracts.

### File storage
Preserve existing Cloudinary, S3 or other external storage integrations.

Do not rely on local filesystem persistence for important user files.

### Email
Preserve the existing email provider and transactional email workflows.

Prepare SPF, DKIM and DMARC documentation where relevant.

### Payments
Preserve existing payment provider integrations.

Verify webhook endpoints remain accessible through the production domain.

Do not expose payment credentials to the frontend.

---

# PHASE 7: BACKGROUND WORKERS AND QUEUE ARCHITECTURE

Inspect all existing background processing.

Identify:

- BullMQ workers.
- Redis queues.
- Kafka consumers.
- Scheduled tasks.
- Cron jobs.
- Email processing.
- Notification processing.
- Transaction reconciliation.
- Other asynchronous operations.

Do not silently remove or disable any worker.

Hostinger's managed Node.js web hosting may not support persistent background workers.

Therefore:

1. Identify all processes that require continuous execution.
2. Separate worker initialization from the HTTP application entry point.
3. Preserve queue names, job payloads, retry policies and processing logic.
4. Identify workers that need an external managed execution environment.
5. Document their deployment requirements.
6. Ensure the HTTP application can operate without accidentally starting unsupported workers.
7. Ensure critical financial operations are not silently skipped.

Do not claim that external Redis alone eliminates the need for running workers.

Where appropriate, prepare a separate worker entry point without requiring a separate frontend deployment.

---

# PHASE 8: SOCKET.IO AND REAL-TIME FUNCTIONALITY

Inspect the entire real-time implementation.

Identify:

- Socket.IO initialization.
- Authentication middleware.
- Event names.
- Room management.
- Authorization rules.
- Client connection logic.
- Reconnection behavior.
- Redis adapter usage.
- Message delivery guarantees.

Preserve all existing event contracts.

Hostinger's managed Node.js environment does not support inbound WebSocket connections.

Therefore:

- Do not assume Socket.IO will work simply because Express works.
- Do not silently remove Socket.IO.
- Do not silently replace WebSockets with polling.
- Identify a compatible managed real-time hosting solution.
- If the current application requires a separate Socket.IO service, isolate its initialization cleanly.
- Prepare environment-variable configuration for its external endpoint.
- Preserve authentication and event payload compatibility.
- Document any required frontend changes.

The normal HTTP API and React frontend must remain deployable as one application.

---

# PHASE 9: ENVIRONMENT VARIABLES AND SECRETS

Audit all environment variables.

Create or update:

`.env.example`

Requirements:

- Preserve existing variable names.
- Remove actual credentials from tracked files.
- Separate frontend-public variables from backend-private variables.
- Ensure frontend builds cannot leak backend secrets.
- Support production domain configuration.
- Support external service URLs.
- Support secure authentication configuration.
- Support database and Redis credentials.

Never commit production secrets.

Never print actual secrets into deployment logs.

Document which environment variables must be entered into Hostinger's dashboard.

---

# PHASE 10: MONOREPO AND PACKAGE MANAGEMENT

Determine whether the project uses:

- npm workspaces.
- pnpm workspaces.
- Yarn workspaces.
- Separate package installations.
- A shared root package.

Preserve the existing package manager.

Create a unified root production workflow.

The root must provide reliable scripts equivalent to:

```json
{
  "scripts": {
    "build": "build frontend and backend",
    "start": "start production Express server"
  }
}
```

These are conceptual scripts. Implement the correct commands for the actual repository.

Requirements:

- Reproducible dependency installation.
- Correct workspace filtering.
- Correct production build ordering.
- No missing runtime dependencies.
- No unnecessary duplicate dependencies.
- No reliance on local development binaries.
- No requirement to upload node_modules.
- No unnecessary installation of development tools in production.

Ensure the backend can resolve all required runtime modules after deployment.

---

# PHASE 11: HOSTINGER DEPLOYMENT PREPARATION

Prepare the application for Hostinger's managed Node.js Web App deployment.

Determine the actual supported deployment settings.

Document:

- Repository URL configuration.
- Production branch.
- Node.js version.
- Package manager.
- Repository root.
- Install command.
- Build command.
- Output directory, if required.
- Application entry point.
- Start command, if required.
- Environment variables.
- Domain configuration.
- Deployment health verification.

Support both:

1. GitHub-connected automatic deployment.
2. ZIP-based manual deployment.

Do not invent unsupported Hostinger configuration files.

Do not assume the conventional PHP public_html deployment model applies to Node.js Web Apps.

---

# PHASE 12: AUTOMATED PRODUCTION VALIDATION

Run every applicable check.

### Frontend
- Production build succeeds.
- Assets resolve.
- React routes work.
- No broken asset references.
- No missing environment variables.
- No leaked secrets.

### Backend
- Production compilation succeeds.
- Express starts.
- Database connection works when credentials are available.
- API routes remain registered.
- Authentication middleware works.
- Error handling works.
- Health check works.

### Integration
- Express serves the Vite build.
- API routes are not intercepted by SPA fallback.
- Unknown API routes return JSON 404.
- Frontend routes survive direct navigation.
- Static assets receive correct cache headers.
- External services use environment variables.
- Production startup does not depend on development tooling.

Create a health endpoint if one does not already exist:

```text
GET /api/health
```

It should return a safe application status without disclosing credentials or internal infrastructure secrets.

Do not report tests as successful unless they were actually executed.

---

# PHASE 13: ZIP AND GITHUB DEPLOYMENT ARTIFACTS

Prepare a clean deployment archive.

The archive must exclude:

- node_modules.
- .git.
- Local caches.
- Temporary files.
- Test artifacts that are unnecessary at runtime.
- Actual .env files.
- Private keys.
- Local database files.
- Development logs.

Include:

- Source files required for the build.
- Package manifests.
- Lockfile.
- Vite configuration.
- TypeScript configuration where needed.
- Express application files.
- Deployment documentation.
- .env.example.

Ensure the archive can be extracted and deployed using Hostinger's supported deployment workflow.

Do not package a broken or incomplete project simply to produce a ZIP file.

---

# PHASE 14: FINAL DELIVERY REPORT

When finished, provide:

1. Original architecture assessment.
2. Final deployment architecture.
3. Files created.
4. Files modified.
5. Files removed, if any, with justification.
6. Exact root build command.
7. Exact production start command.
8. Exact Hostinger deployment configuration.
9. Environment variable checklist.
10. External infrastructure requirements.
11. Socket.IO compatibility assessment.
12. Background worker compatibility assessment.
13. Production validation results.
14. Known limitations.
15. Location of the final ZIP archive.

## STRICT ENGINEERING RULES

- Do not rebuild the application.
- Do not replace the existing backend.
- Do not rewrite Express business logic in PHP.
- Do not change database schemas without authorization.
- Do not delete existing features.
- Do not silently change API contracts.
- Do not expose backend secrets.
- Do not assume Hostinger supports persistent WebSockets or background workers.
- Do not use development servers in production.
- Do not duplicate Express server initialization.
- Do not introduce unnecessary dependencies.
- Do not claim deployment readiness if critical functionality is broken.

## EXECUTION INSTRUCTIONS

Work directly inside the existing repository.

Start with the architectural audit.

Then implement the deployment conversion incrementally.

Run the production build and available tests.

Resolve any issues introduced by your changes.

Finally, prepare the GitHub-ready project and clean ZIP archive.

The final result must be a genuine, tested, unified React + Vite + Express deployment—not merely a suggested architecture or a collection of configuration examples.