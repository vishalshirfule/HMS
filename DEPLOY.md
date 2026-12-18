# Deploying WardWise HMS on an Ubuntu VM

The app is one Docker container: a Node.js server that serves the web app, the API and live updates, and stores everything in a SQLite database on a Docker volume. All users share the same data. Staff sign in with their own accounts. Every saved change is logged with who made it.

## 1. Prepare the VM

Ubuntu 22.04 or 24.04, 1 vCPU and 1 GB RAM is enough for a small hospital demo.

Install Docker Engine and the Compose plugin by following the official guide: https://docs.docker.com/engine/install/ubuntu/

Open the web ports in the VM's firewall and, if it is a cloud VM, in its security group as well:

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp   # only if you will use HTTPS
```

## 2. Copy the project to the VM

From your computer, copy the project folder without `node_modules`, `dist` and `data`. The release archive (see the end of this file) already leaves them out.

```bash
scp wardwise-hms.tar.gz ubuntu@<vm-ip>:~
ssh ubuntu@<vm-ip>
mkdir wardwise-hms && tar -xzf wardwise-hms.tar.gz -C wardwise-hms && cd wardwise-hms
```

## 3. Configure and start

```bash
cp .env.example .env
nano .env                         # optional: set ADMIN_PASSWORD and STAFF_PASSWORD now, before the first start
docker compose up -d --build      # the first build takes a few minutes
docker compose logs app           # shows the user accounts and passwords on the first start
```

Open `http://<vm-ip>/` and sign in as `admin`.

| Username | Role | Sees |
|---|---|---|
| admin | Owner / Admin | Everything, plus Masters and Users & activity |
| frontdesk | Front desk | Dashboard, patients, OPD, wards, billing |
| doctor | Doctor | OPD, wards, patients, lab |
| nurse | Nurse | Wards, patients |
| billing | Billing & TPA desk | Billing, claims, patients, wards |
| pharmacy | Pharmacist | Pharmacy, patients |
| lab | Lab technician | Lab, patients |

**The passwords in `.env` are used only once, when the accounts are first created.** Changing them later in `.env` has no effect; use `reset-password` (below) or the Users screen instead. If a password contains `# Deploying WardWise HMS on an Ubuntu VM

The app is one Docker container: a Node.js server that serves the web app, the API and live updates, and stores everything in a SQLite database on a Docker volume. All users share the same data. Staff sign in with their own accounts. Every saved change is logged with who made it.

## 1. Prepare the VM

Ubuntu 22.04 or 24.04, 1 vCPU and 1 GB RAM is enough for a small hospital demo.

Install Docker Engine and the Compose plugin by following the official guide: https://docs.docker.com/engine/install/ubuntu/

Open the web ports in the VM's firewall and, if it is a cloud VM, in its security group as well:

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp   # only if you will use HTTPS
```

## 2. Copy the project to the VM

From your computer, copy the project folder without `node_modules`, `dist` and `data`. The release archive (see the end of this file) already leaves them out.

```bash
scp wardwise-hms.tar.gz ubuntu@<vm-ip>:~
ssh ubuntu@<vm-ip>
mkdir wardwise-hms && tar -xzf wardwise-hms.tar.gz -C wardwise-hms && cd wardwise-hms
```

## 3. Configure and start

```bash
cp .env.example .env
nano .env                         # optional: set ADMIN_PASSWORD and STAFF_PASSWORD now, before the first start
docker compose up -d --build      # the first build takes a few minutes
docker compose logs app           # shows the user accounts and passwords on the first start
```

Open `http://<vm-ip>/` and sign in as `admin`.

| Username | Role | Sees |
|---|---|---|
| admin | Owner / Admin | Everything, plus Masters and Users & activity |
| frontdesk | Front desk | Dashboard, patients, OPD, wards, billing |
| doctor | Doctor | OPD, wards, patients, lab |
| nurse | Nurse | Wards, patients |
| billing | Billing & TPA desk | Billing, claims, patients, wards |
| pharmacy | Pharmacist | Pharmacy, patients |
| lab | Lab technician | Lab, patients |

 or `#`, wrap it in single quotes in `.env`.

If you left the passwords empty in `.env`, they are generated and printed once in `docker compose logs app`. The non-admin accounts all share one password. Change them from the user menu at the top right, or edit any user under **Users & activity**.

## 4. HTTPS (recommended when the site is reachable from the internet)

You need a domain name with an A record pointing to the VM's public IP. Then, in `.env`:

```bash
DOMAIN=hms.yourdomain.in
HMS_PORT=127.0.0.1:8080
TRUST_PROXY=true
```

```bash
docker compose --profile https up -d --build
```

Caddy gets and renews a Let's Encrypt certificate on its own. Open `https://hms.yourdomain.in/`.

## If sign-in doesn't work

| What you see | Cause | Fix |
|---|---|---|
| "Wrong username or password" | The accounts were created before you set the passwords in `.env` | `docker compose exec app node server/cli.js reset-password admin 'YourPassword'` (same for other usernames) |
| "Too many failed attempts" | 5 wrong tries from your network | Wait 15 minutes, or restart the app: `docker compose restart app` |
| "Password accepted, but the browser refused the sign-in cookie" | `COOKIE_SECURE=true` while opening the site with http:// | Remove `COOKIE_SECURE` from `.env` and run `docker compose up -d`, or use the HTTPS setup |
| The page doesn't open at all | Port blocked, or `HMS_PORT=127.0.0.1:8080` without the HTTPS profile | Open port 80/443 in the firewall and cloud security group; for HTTPS start with `--profile https` |

To start completely fresh (deletes all records and accounts): `docker compose down -v`, then `docker compose up -d --build`. The passwords in `.env` are then used.

## Everyday commands

```bash
docker compose ps                                          # running? healthy?
docker compose logs -f app                                 # live server log
docker compose restart app
docker compose exec app node server/cli.js list-users
docker compose exec app node server/cli.js reset-password admin   # prints a new password
docker compose exec app node server/cli.js backup          # writes /data/backup-<time>.db
docker compose cp app:/data/backup-<time>.db ./            # copy a backup out of the container
```

**Update to a new version:** copy the new files over the old ones (keep `.env`), then run `docker compose up -d --build`. The data volume is kept.

**Start over with fresh sample data:** sign in as admin and choose **Reset to sample data** in the user menu. Accounts and the activity log are kept. To wipe everything, including accounts, run `docker compose down -v` (this deletes the database volume).

## Good to know

- **Sample data.** The first start fills the hospital with sample records dated that day. After that the data is real and persistent: tomorrow's OPD queue starts empty, as in a real hospital. Use **Reset to sample data** before a demo to get a full "today" again.
- **Simulated integrations.** ABHA verification, ABDM linking, WhatsApp sharing and insurer replies are simulated inside the app. Nothing is sent to the National Health Authority, insurers or WhatsApp.
- **Not for real patient data yet.** Before using it with real patients, the app needs at least HTTPS, regular off-VM backups, a privacy notice and consent flow under the DPDP Act, real ABDM sandbox and production certification, and a security review.
- **Permissions.** Only the admin can change setup data (rates, doctors, wards, packages, tests) and manage users; the server enforces this. Other roles see only their screens, but the server does not yet limit which clinical or billing records each role may edit.

## Running it on your own computer (development)

```bash
npm install
npm run server      # API on http://localhost:3000 (prints the passwords on first start; data in ./data)
npm run dev         # web app with live reload on http://localhost:5173, forwarding /api to the server
```

`npm run build && npm start` runs the production version on port 3000.
