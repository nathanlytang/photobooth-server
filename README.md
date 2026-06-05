# photobooth-server

Gallery sharing server for the photobooth application. Receives photos from the photobooth, generates thumbnails, and serves an elegant gallery UI where guests can view and download their photos via a share link / QR code.

## Setup

```bash
pnpm install
cp config.example.json config.json
# Edit config.json — set your baseUrl, authToken, etc.
```

## Development

```bash
pnpm dev          # Starts both API server and Vite dev server
pnpm dev:server   # API server only (port 4000)
pnpm dev:client   # Vite dev server only (port 5173)
```

## Production

```bash
pnpm build        # Build the React frontend
pnpm start        # Start the production server
```

## Configuration

| Key | Description | Default |
|-----|-------------|---------|
| `port` | Server port | `4000` |
| `baseUrl` | Public URL for share links | `http://localhost:4000` |
| `uploadsDir` | Directory for uploaded photos | `./uploads` |
| `authToken` | Shared secret for photobooth auth | *(required)* |
| `shareExpiryDays` | Auto-delete shares after N days (0 = never) | `30` |
| `thumbnailMaxDimension` | Max thumbnail dimension in px | `800` |

The `authToken` may also be supplied via the `PHOTOBOOTH_AUTH_TOKEN` environment variable, which overrides `config.json`. It must be at least 32 characters. Generate one with:

```bash
openssl rand -hex 32
```

## Production deployment (LXC + nginx + systemd)

Architecture: nginx terminates TLS and reverse-proxies `/api/*` to the Node process bound to `127.0.0.1:4000`. nginx serves the built SPA directly from `dist/client/`. The Node service is supervised by systemd (auto-restart on failure, auto-start on boot).

Reference files:

- `deploy/photobooth-server.service` — systemd unit (sandboxed, env-file driven)
- `deploy/nginx.conf.example` — nginx site config with rate limiting and security headers

### One-time setup on the LXC container

```bash
# 1. System user + directories
sudo useradd --system --no-create-home --shell /usr/sbin/nologin photobooth
sudo mkdir -p /opt/photobooth-server /var/lib/photobooth-server/uploads /etc/photobooth-server
sudo chown -R root:photobooth /opt/photobooth-server /etc/photobooth-server
sudo chown -R photobooth:photobooth /var/lib/photobooth-server
sudo chmod 750 /opt/photobooth-server /etc/photobooth-server

# 2. Auth token in an env file (mode 600)
sudo tee /etc/photobooth-server/env >/dev/null <<EOF
PHOTOBOOTH_AUTH_TOKEN=$(openssl rand -hex 32)
NODE_ENV=production
EOF
sudo chown root:photobooth /etc/photobooth-server/env
sudo chmod 640 /etc/photobooth-server/env

# 3. Install Node 20+ and nginx (Debian/Ubuntu shown)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs nginx certbot python3-certbot-nginx ufw fail2ban
sudo npm install -g pnpm

# 4. Firewall
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

### Deploy the app

```bash
# On a build machine (or on the box):
git clone <repo> /opt/photobooth-server
cd /opt/photobooth-server
pnpm install --frozen-lockfile
pnpm build
pnpm prune --prod   # drop dev deps for the runtime install

# config.json — keep authToken empty/placeholder; the env var overrides it.
sudo cp config.example.json config.json
sudo sed -i 's|"./uploads"|"/var/lib/photobooth-server/uploads"|' config.json
sudo sed -i 's|http://localhost:4000|https://gallery.example.com|' config.json
sudo chown root:photobooth config.json && sudo chmod 640 config.json

# systemd
sudo cp deploy/photobooth-server.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now photobooth-server
journalctl -u photobooth-server -n 50
```

### nginx + TLS

```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/photobooth-server
# Edit the file: replace gallery.example.com, then enable the rate-limit zones
# in /etc/nginx/conf.d/photobooth-limits.conf (snippet at top of the example).
sudo ln -s /etc/nginx/sites-available/photobooth-server /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# Issue + auto-renew the cert
sudo certbot --nginx -d gallery.example.com
```

### Updating

```bash
cd /opt/photobooth-server
sudo -u photobooth git pull
sudo -u photobooth pnpm install --frozen-lockfile
sudo -u photobooth pnpm build
sudo -u photobooth pnpm prune --prod
sudo systemctl restart photobooth-server
```

### Operational notes

- **Why systemd, not pm2:** LXC has systemd natively; `Restart=on-failure` + `systemctl enable` cover crash-restart and boot-start. pm2 would just add a redundant supervisor.
- **Why not nginx alone:** the app does dynamic work (auth, multer uploads, sharp thumbnailing, archiver zip streaming, cleanup job). nginx serves static files only — keep the Node process.
- **Backups:** `uploadsDir` is the only stateful data. Snapshot or rsync it nightly.
- **Disk:** uploads grow until `shareExpiryDays` prunes them. Alert when the volume passes 80%.
- **Logs:** `journalctl -u photobooth-server -f`. nginx access/error logs are in `/var/log/nginx/`.
- **Health check:** `curl http://127.0.0.1:4000/api/health` (also reachable through nginx at `https://<host>/api/health`).

