# Deploy backend on Oracle Cloud Free Tier

This deploys the **FastAPI backend** on an Oracle Always Free VM. The frontend is
already on GitHub Pages.

There are two supported paths:

- **Option A — Tailscale Funnel (recommended for 1 GB VMs):** no Security List or
  DNS changes, no Postgres, public HTTPS via Tailscale. Uses
  `deploy/docker-compose.funnel.yml` (SQLite).
- **Option B — Caddy + Postgres on ports 80/443:** requires opening ingress in the
  Oracle VCN Security List and pointing a domain at the VM.

## Option A — Tailscale Funnel (no open ports)

1. Install Tailscale on the VM and join your tailnet (already done if
   `tailscale status` lists the machine). Funnel must be enabled once for the
   node at the URL the CLI prints.

2. Clone the repo and create the environment file:

   ```bash
   sudo mkdir -p /opt/adhd-life-organizer
   sudo chown $USER:$USER /opt/adhd-life-organizer
   git clone https://github.com/Arif-Abdul/adhd-life-organizer.git /opt/adhd-life-organizer
   cd /opt/adhd-life-organizer
   cp deploy/env.funnel.example .env
   nano .env   # SECRET_KEY, BACKEND_URL, CORS_ORIGINS, AI key (optional)
   ```

3. Start the API:

   ```bash
   docker compose -f deploy/docker-compose.funnel.yml up -d --build
   curl -s http://127.0.0.1:8000/api/v1/health
   ```

4. Publish it over HTTPS:

   ```bash
   sudo tailscale funnel --bg 8000
   sudo tailscale funnel status
   curl -s https://<machine>.<tailnet>.ts.net/api/v1/health
   ```

5. In GitHub repo **Settings → Secrets and variables → Actions → Variables**, set
   `NEXT_PUBLIC_API_URL=https://<machine>.<tailnet>.ts.net`, then re-run the
   "Deploy frontend to GitHub Pages" workflow.

## Option B — Caddy + Postgres on public ports

### 1) Create Oracle VM
- Create an **Always Free** Ampere (ARM) or AMD VM (Ubuntu 22.04/24.04 recommended).
- Open inbound ports in Oracle Security List / NSG: **80, 443** (and 22 for SSH).
- Point your API domain DNS `A` record to the VM public IP (e.g. `api.your-domain.com`).

## 2) Install Docker on the VM
SSH into the VM and run:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg git
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker $USER
newgrp docker
```

## 3) Clone repo and configure env
```bash
sudo mkdir -p /opt/adhd-life-organizer
sudo chown $USER:$USER /opt/adhd-life-organizer
git clone https://github.com/Arif-Abdul/adhd-life-organizer.git /opt/adhd-life-organizer
cd /opt/adhd-life-organizer
cp deploy/.env.oracle.example .env
# Edit .env with real values (DOMAIN, SECRET_KEY, DB password, BACKEND_URL, CORS_ORIGINS)
nano .env
```

**Important values:**
- `DOMAIN=api.your-domain.com`
- `BACKEND_URL=https://api.your-domain.com`
- `FRONTEND_URL=https://arif-abdul.github.io`
- `CORS_ORIGINS=https://arif-abdul.github.io`
- strong `SECRET_KEY` and `POSTGRES_PASSWORD`

## 4) Start services
```bash
cd /opt/adhd-life-organizer
docker compose -f deploy/docker-compose.oracle.yml --env-file .env up -d --build
docker compose -f deploy/docker-compose.oracle.yml ps
docker compose -f deploy/docker-compose.oracle.yml logs -f backend
```

Caddy will automatically provision HTTPS once DNS points to the VM.

## 5) Verify backend
```bash
curl -s https://api.your-domain.com/api/v1/health
```
Expected: `{"status":"ok"}`

## 6) Connect GitHub Pages frontend to this backend
In GitHub repo **Settings → Secrets and variables → Actions → Variables**, set:
- `NEXT_PUBLIC_API_URL` = `https://api.your-domain.com`

Then re-run the "Deploy frontend to GitHub Pages" workflow (or push a commit). The Pages site will use this backend.

## 7) Updating
```bash
cd /opt/adhd-life-organizer
git pull
docker compose -f deploy/docker-compose.oracle.yml --env-file .env up -d --build
```

## Notes
- The backend runs migrations automatically on container start.
- Postgres data is stored in the `pgdata` Docker volume.
- Keep `.env` private; never commit it.
- If you use Google Calendar, set Google OAuth redirect to `https://api.your-domain.com/api/v1/calendar/google/callback`.

