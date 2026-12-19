# Deployment

The app runs on one VPS at https://gopagym.my.id. Nginx serves the frontend build and passes requests on to the backend and the chatbot. PM2 keeps those two running, and the database stays on Supabase.

| Part | How it runs | Public address |
|---|---|---|
| Frontend | Static files in `/var/www/gopagym`, served by Nginx | `/` |
| Backend | PM2 app `gopa-gym-backend` on port 3000 | `/api/` |
| Chatbot | PM2 app `gopa-gym-chatbot` on `127.0.0.1:8000` | `/api/v1/chat` through the backend, and `/chatbot/` |
| Database | Supabase, outside the VPS | none |

The VPS is a SumoPod server with Ubuntu 24.04, 2 vCPUs and 4 GB of RAM. It has 4 GB because the chatbot loads an IndoBERT model of about 500 MB when it starts.

## Server

Update the system, and reboot if the upgrade asks for it. Then open only SSH, HTTP and HTTPS. SumoPod's own firewall lets every port through, so without ufw the backend and chatbot ports would be public too.

```bash
sudo apt update && sudo apt upgrade -y
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Install Node.js 24 from NodeSource, Git and PM2, then clone the repo. The backend needs Node.js 22.12 or newer, and Ubuntu's own Node.js is older.

```bash
curl -fsSL https://deb.nodesource.com/setup_24.x -o nodesource_setup.sh
sudo bash nodesource_setup.sh
sudo apt install -y nodejs git
sudo npm install -g pm2
git clone https://github.com/Kaadarma/Gopa-Gym.git ~/Gopa-Gym
```

## Backend

```bash
cd ~/Gopa-Gym/backend
npm ci --omit=dev
```

`npm ci` also generates the Prisma Client. Then create `backend/.env` with these values and run `chmod 600 .env`:

| Variable | Value |
|---|---|
| `PORT` | `3000` |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | The Supabase pooler URL (port 6543), the same as in a laptop's `.env` |
| `JWT_SECRET` | A new value from `openssl rand -hex 32`, so a token made on a laptop does not work on the server |
| `CORS_ORIGIN` | `https://gopagym.my.id` |
| `CHATBOT_URL` | `http://127.0.0.1:8000`, the chatbot on the same server |

`DIRECT_URL` and `SEED_ADMIN_PASSWORD` are left out, because migrations and the seed never run on the server. The server's time zone does not matter to the backend, because every date is calculated in WITA.

```bash
pm2 start npm --name gopa-gym-backend -- start
```

## Chatbot

```bash
sudo apt install -y python3-venv
python3 -m venv ~/venv-chatbot
~/venv-chatbot/bin/pip install -r ~/Gopa-Gym/chatbot/requirements.txt
```

The virtual environment sits outside the repo, because `chatbot/.gitignore` does not ignore it. `requirements.txt` installs the CPU-only build of PyTorch.

Create `chatbot/.env` and run `chmod 600 .env`:

| Variable | Value |
|---|---|
| `GEMINI_API_KEY` | The Gemini API key |
| `CHATBOT_CORS_ORIGINS` | `https://gopagym.my.id` |

Start it from the `chatbot` folder, because it reads the knowledge base and `.env` from there. Run only one worker, because chat sessions are kept in memory.

```bash
cd ~/Gopa-Gym/chatbot
pm2 start ~/venv-chatbot/bin/uvicorn --name gopa-gym-chatbot --interpreter ~/venv-chatbot/bin/python -- chatbot_api:app --host 127.0.0.1 --port 8000
```

The first start downloads the model from Hugging Face. To start both apps again after a reboot, run `pm2 startup`, run the `sudo` command it prints, then run `pm2 save`.

## Frontend

```bash
cd ~/Gopa-Gym/frontend
npm ci
```

Create `frontend/.env.production.local`:

| Variable | Value |
|---|---|
| `VITE_API_URL` | `https://gopagym.my.id` |
| `VITE_CHATBOT_URL` | `https://gopagym.my.id/api/v1` |

The chatbot goes through the backend, which saves every answer in `chat_logs`. Vite puts these values into the public JavaScript, so never put a password or key in a `VITE_` variable. When `VITE_API_URL` is set, the login page hides the demo accounts and logs in through the backend.

```bash
npm run build
sudo mkdir -p /var/www/gopagym
sudo cp -r dist/. /var/www/gopagym/
```

The build is copied to `/var/www`, because Nginx may not be allowed to read files in the home folder.

## Domain, Nginx and HTTPS

1. In SumoPod's DNS settings for `gopagym.my.id`, add an A record from `@` to the VPS's public IP address.
2. Install Nginx and Certbot:

   ```bash
   sudo apt install -y nginx certbot python3-certbot-nginx
   ```

3. Write the rate limits to `/etc/nginx/conf.d/gopagym-limit.conf`. Each IP gets about 5 login attempts and 20 chatbot messages per minute, and Nginx answers `429` after that.

   ```nginx
   # Batas request per IP: login biar password gak bisa ditebak berkali-kali, chatbot biar server gak kebanjiran
   limit_req_zone $binary_remote_addr zone=login:10m rate=5r/m;
   limit_req_zone $binary_remote_addr zone=chatbot:10m rate=20r/m;
   limit_req_status 429;
   ```

4. Write the site to `/etc/nginx/sites-available/gopagym`:

   ```nginx
   server {
       listen 80;
       server_name gopagym.my.id;

       root /var/www/gopagym;
       index index.html;

       location / {
           try_files $uri $uri/ /index.html;
       }

       location /api/ {
           proxy_pass http://127.0.0.1:3000;
       }

       # Login dipisah biar bisa dikasih batas request sendiri, ~* biar /api/v1/auth/LOGIN atau /api/v1/auth/login/ gak lolos dari batasnya
       location ~* ^/api/v1/auth/login/?$ {
           limit_req zone=login burst=5 nodelay;
           proxy_pass http://127.0.0.1:3000;
       }

       # Chatbot lewat backend dibatasi juga, ~* biar /api/v1/Chat atau /api/v1/chat/ gak lolos dari batasnya
       location ~* ^/api/v1/chat/?$ {
           limit_req zone=chatbot burst=10 nodelay;
           proxy_pass http://127.0.0.1:3000;
       }

       location /chatbot/ {
           limit_req zone=chatbot burst=10 nodelay;
           proxy_pass http://127.0.0.1:8000/;
       }
   }
   ```

5. Turn it on in place of the default site:

   ```bash
   sudo ln -s /etc/nginx/sites-available/gopagym /etc/nginx/sites-enabled/
   sudo rm /etc/nginx/sites-enabled/default
   sudo nginx -t && sudo systemctl reload nginx
   ```

6. Get the HTTPS certificate. Certbot adds the HTTPS settings and the redirect from HTTP to the site file, and renews the certificate by itself. The QR scanner needs HTTPS, because browsers only allow the camera on a secure page.

   ```bash
   sudo certbot --nginx -d gopagym.my.id
   sudo certbot renew --dry-run
   ```

## Daily Backup

Supabase's free plan makes no backups, so a cron job on the server saves the whole database every night at 03:00. The server's clock is UTC+8, the same as WITA.

The script is `~/backup-gopa-gym/backup.js`, kept outside the repo. It reads every table in one read-only transaction and writes `gopa-gym-<date>.json` next to itself. The folder is `chmod 700`, because the files hold members' personal data.

Add this line with `crontab -e`:

```
0 3 * * * node /home/ubuntu/backup-gopa-gym/backup.js >> /home/ubuntu/backup-gopa-gym/backup.log 2>&1 && find /home/ubuntu/backup-gopa-gym -name 'gopa-gym-*.json' -mtime +30 -delete
```

Files older than 30 days are deleted only after a backup succeeds. Restoring from these files has not been tested yet.

## Database

- The server uses the team's shared Supabase database, which holds the gym's real members.
- Migrations are applied from a laptop with the steps in [Changing the schema](../backend/README.md#changing-the-schema). The server never runs `prisma migrate`.
- Never run the seed against this database. It would add a second admin account, `admin@example.com`, with the password from `SEED_ADMIN_PASSWORD`, and five sample members.
- The Postman collection writes test rows to this database too (see [Testing with Postman](../backend/README.md#testing-with-postman)).
- Staff log in with the admin account in the `users` table. Its email and password are shared privately, never in the repo.

## Updating

After a merge to `main`, pull on the server:

```bash
cd ~/Gopa-Gym && git pull
```

Then run what the change needs:

| Changed | Run |
|---|---|
| `backend/` | `pm2 restart gopa-gym-backend`. Run `npm ci --omit=dev` in `backend/` first if `package-lock.json` changed. |
| `frontend/` | In `frontend/`, `npm run build`, then `sudo cp -r dist/. /var/www/gopagym/`. Run `npm ci` first if `package-lock.json` changed. |
| `chatbot/` | `pm2 restart gopa-gym-chatbot`. Run the `pip install` above first if `requirements.txt` changed. |
| A migration | Apply it from a laptop. Then run `npx prisma generate` in `backend/` on the server before restarting the backend, so the Prisma Client knows the new schema. |

When a change needs new code on both sides, restart the backend before copying the new frontend build.

## Check After Deploying

```bash
curl -s -o /dev/null -w "%{http_code} " https://gopagym.my.id/
curl -s -o /dev/null -w "%{http_code} " https://gopagym.my.id/api/v1/packages
curl -s -o /dev/null -w "%{http_code}\n" https://gopagym.my.id/api/v1/members
curl -s https://gopagym.my.id/chatbot/health
```

The first three should print `200 200 401`, because the member list needs a login. The last should print `{"status":"ok"}`. Then log in on the site, and check that the members load and the chatbot answers.
