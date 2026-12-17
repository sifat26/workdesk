# WorkDesk Single-VPS Deployment

Production bundle for an Ubuntu VPS (Azure Student Pack compatible): Caddy (HTTPS + static Angular SPA + `/api/*` reverse proxy), the .NET 10 API (no host ports), PostgreSQL 18, and a daily `pg_dump` backup loop. All secrets come from `.env`; nothing is hardcoded.

## 1. Prepare Ubuntu

```sh
sudo apt update && sudo apt upgrade -y
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

Install Docker Engine + Compose plugin (official convenience script or Docker's apt repository), then verify `docker --version` and `docker compose version`.

Point your DNS `A`/`AAAA` record (for example `workdesk.example.com`) at the VPS public IP and wait for propagation.

## 2. Configure and start

```sh
git clone <your-workdesk-repo-url> workdesk
cd workdesk/infrastructure/vps
cp .env.prod.example .env
chmod 600 .env
# Edit .env: set WORKDESK_DOMAIN and replace every REPLACE_WITH_* value.
# Generate secrets with: openssl rand -base64 48 (JWT_SIGNING_KEY), openssl rand -base64 32 (POSTGRES_PASSWORD)
docker compose -f docker-compose.prod.yml up -d --build
```

The `web` one-shot service builds the Angular app and exports static files into the `webdist` volume, then Caddy serves them. `postgres` and `backup` stay on the internal `backend` network; only Caddy publishes 80/443.

## 3. Run EF Core migrations

The compose file includes an optional `migrate` profile that runs `dotnet-ef database update` from the repository against the `backend` network:

```sh
docker compose -f docker-compose.prod.yml --profile migrate run --rm migrate
```

Re-run this command after pulling migrations in future releases.

## 4. Verify

```sh
docker compose -f docker-compose.prod.yml ps
curl -fsS https://$WORKDESK_DOMAIN/api/v1/health/live
curl -fsS https://$WORKDESK_DOMAIN/api/v1/health/ready
docker compose -f docker-compose.prod.yml exec backup ls -lh /backups
```

`backup` runs `backup.sh` immediately and then daily (`sleep 86400`), writing gzipped, timestamped dumps to the `workdesk_backups` volume and deleting dumps older than `BACKUP_RETENTION_DAYS` (default 14). To verify a restore without overwriting production, copy a dump and test against a scratch database; to restore in-place:

```sh
docker compose -f docker-compose.prod.yml exec backup sh /usr/local/bin/restore.sh /backups/workdesk-YYYYMMDDTHHMMSSZ.sql.gz
```

Copy `/backups` off the VPS periodically for real disaster recovery.

## 5. Chrome extension for the live domain

The unpacked extension keeps loopback host permissions by default. For production, add your domain to `apps/extension/manifest.json` under `host_permissions`:

```json
"host_permissions": ["http://127.0.0.1/*", "http://localhost/*", "https://workdesk.example.com/*"]
```

Then rebuild with `pnpm --filter @workdesk/extension build` and reload the unpacked extension from `apps/extension/dist` in `chrome://extensions`. Set the popup API Base URL to `https://workdesk.example.com`.

## Updating

```sh
git pull
cd infrastructure/vps
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml --profile migrate run --rm migrate
```
