# dr.narendran.master_admin_backend

Standalone Master Admin REST API for managing hospital tenants.

## Local setup

1. Use Node.js 22.11 or newer and make sure `node --version` and `npm --version` work in your terminal. If you use NVM for Windows, activate an installed Node version with `nvm use`. If PowerShell blocks `npm.ps1`, use `npm.cmd` in the commands below.
2. Run `npm ci` to install dependencies from the lockfile.
3. Copy `.env.example` to `.env` if you do not already have one. Set `DATABASE_URL` to your PostgreSQL connection string and `JWT_SECRET` to a secret of at least 32 characters.
4. Run `npm run dev` to start the API. The default port is `5001`.

Run `npm test` for tests, `npm run typecheck` for TypeScript checks, and `npm run build` to compile. Start the compiled API with `npm start`.
