# Nivas Living and NivasDesk

## Run (VS Code terminal, Node 18+)
Windows PowerShell:

    $env:ADMIN_EMAIL="you@example.com"; $env:ADMIN_PASSWORD="choose-a-long-password"; npm start

Mac or Linux:

    ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=choose-a-long-password npm start

## ERP demo logins

| Role | Email | Password |
|---|---|---|
| Owner | admin@localhost | localhost-password |
| Property manager | manager@localhost | manager-password |
| Front desk | frontdesk@localhost | frontdesk-password |
| Accountant | accountant@localhost | accountant-password |
| Security | security@localhost | security-password |
| Housekeeping | housekeeping@localhost | housekeeping-password |
| Kitchen | kitchen@localhost | kitchen-password |
| Tenant / Resident | tenant@localhost | tenant-password |

For a custom account list, set `USERS_JSON` to a JSON array of `{ "email", "password", "role" }` objects.

Website: http://localhost:3000   ERP: http://localhost:3000/erp/

## Deploy
Use a Node host that gives HTTPS and a persistent disk. Set ADMIN_EMAIL, ADMIN_PASSWORD,
NODE_ENV=production, TRUST_PROXY=1 and DATA_DIR (a folder on the persistent disk).
Start command: npm start. Without a persistent disk the data is lost on restart.
GitHub Pages cannot run this server.

## Limits
Data is one JSON file (a .bak copy of the previous save is kept).
Run one server only. Restarting signs you out. Do not store ID documents.
