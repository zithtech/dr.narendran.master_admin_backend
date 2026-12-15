# dr.narendran.master_admin_backend

Standalone Master Admin REST API for managing hospital tenants.

## Local setup

1. Use Node.js 22.11 or newer and make sure `node --version` and `npm --version` work in your terminal. If you use NVM for Windows, activate an installed Node version with `nvm use`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in the commands below.
2. Run `npm ci` to install dependencies from the lockfile.
3. Copy `.env.example` to `.env` if you do not already have one. Set `DATABASE_URL` to your PostgreSQL connection string and `JWT_SECRET` to a secret of at least 32 characters.
4. Run `npm run migrate:up` to create or update the master database tables.
5. Run `npm run dev` to start the API. The default port is `5001`.

Run `npm test` for tests, `npm run typecheck` for TypeScript checks, and `npm run build` to compile. Start the compiled API with `npm start`.

## Database migrations

The master database schema lives in `migrations/` (node-pg-migrate, tracked in the `pgmigrations_master` table). The API no longer creates or alters tables at startup or inside requests, so run migrations before starting a new version:

```bash
npm run migrate:up                          # apply pending master migrations (uses DATABASE_URL)
npm run migrate:down                        # roll back the most recent one
npm run migrate:create -- add-something     # scaffold a new migration
```

`migrations-tenant/` holds the hospital (tenant) database schema. Those migrations are applied to each tenant database when it is provisioned.
