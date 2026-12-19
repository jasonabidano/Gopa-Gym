# Gopa Gym Backend

REST API backend for the Gopa Gym membership management and check-in application.
Part of the Asah 2026 Capstone Project (led by Dicoding, supported by GoTo), team A26-CS154.

## Tech Stack

- Node.js (>= 22)
- Express 5
- helmet (security headers) and cors
- bcryptjs and jsonwebtoken for login
- PostgreSQL on Supabase, accessed through Prisma ORM 7

## Environment Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env`, then adjust the values.

   | Variable | Description | Default |
   |---|---|---|
   | `PORT` | Port the server listens on | `3000` |
   | `NODE_ENV` | `development` or `production` | `development` |
   | `CORS_ORIGIN` | Frontend origins allowed to call the API, comma-separated. Leave empty in development to allow all origins | empty |
   | `DATABASE_URL` | Supabase pooled connection (port 6543), used by the app | required |
   | `DIRECT_URL` | Supabase direct connection (port 5432), used by migrations | required |
   | `SEED_ADMIN_PASSWORD` | Password for the dummy admin account (`admin@example.com`) created by the seed | required for seeding |
   | `JWT_SECRET` | Secret key that signs login tokens. Use a long random text | required |
   | `CHATBOT_URL` | Address of the chatbot API in `../chatbot`, which `POST /chat` passes messages on to | required for the chatbot |

   Both database URLs are in the Supabase dashboard under **Connect → ORMs → Prisma**. To make a `JWT_SECRET`, run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

3. Apply the database migrations:

   ```bash
   npx prisma migrate deploy
   ```

   `npm install` already generates the Prisma Client. Run `npx prisma generate` again only after pulling a schema change.

## Running the App

```bash
# development mode (auto-restarts on file changes)
npm run dev

# normal mode
npm start
```

The server runs at `http://localhost:3000`. Verify it by calling `GET /api/v1/health`.

## Database

The schema lives in `prisma/schema.prisma` and follows the ERD in `../docs/erd.dbml`. The whole team shares one Supabase database.

| Task | Command |
|---|---|
| Change the schema | See [Changing the schema](#changing-the-schema) |
| Apply existing migrations (new clone, deployment) | `npx prisma migrate deploy` |
| Fill a new, empty database with dummy data | `npx prisma db seed` |
| Browse the data in a local web UI | `npx prisma studio` |

The seed adds an admin account (`admin@example.com`), the gym's only package (monthly, Rp100.000), five sample members with active, expiring, expired, renewed and never-active memberships, and the cashier products: the daily visit, the gym's five supplements with their real prices, and water (its price is still a sample). It never contains real member data. Prices an admin has already changed are kept. Never run it against the shared database, which now holds the gym's real members. It would add a second admin account, `admin@example.com`, with the password from `SEED_ADMIN_PASSWORD`, and the five sample members.

`chat_logs` keeps every question the chatbot answered through `POST /chat`, with the intent and confidence from the chatbot's model.

`member_photos` keeps each member's photo, at most 500 KB, inside the database, so the app needs no separate file storage.

### Changing the schema

Never run `npx prisma migrate dev` on the shared database. When it finds a difference between the database and the migration files, it asks to reset the database, which deletes all data. Make a migration this way instead:

1. Pull `main` first, so `prisma/migrations` has every migration the database already has.
2. Edit `prisma/schema.prisma`, then print the SQL for the change. This only reads the database:

   ```bash
   npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
   ```

3. Check that the SQL only has your change, then save it as `prisma/migrations/<YYYYMMDDHHMMSS>_<change_name>/migration.sql`, using the current UTC time.
4. Apply it, then update the Prisma Client:

   ```bash
   npx prisma migrate deploy
   npx prisma generate
   ```

Commit the migration folder together with the schema change, and merge it soon: until then, the database has a migration that `main` does not.

## Project Structure

```
prisma/
├── schema.prisma             # Database models
└── migrations/               # SQL history of every schema change
prisma.config.js              # Prisma CLI settings (schema path, migration URL)
src/
├── app.js                    # Express app: middleware, routes, 404 handling
├── server.js                 # Starts the HTTP server
├── config.js                 # Reads environment variables in one place
├── db.js                     # The shared Prisma Client
├── errors.js                 # ClientError (400) and NotFoundError (404)
├── middlewares/
│   ├── errorHandler.js       # Turns every error into a JSON response
│   └── validate.js           # Joi body validation with Indonesian messages
├── routes/
│   ├── index.js              # Routes under /api/v1
│   ├── auth.routes.js
│   ├── checkins.routes.js
│   ├── members.routes.js
│   ├── memberships.routes.js
│   ├── packages.routes.js
│   ├── photos.routes.js
│   ├── products.routes.js
│   ├── reports.routes.js
│   ├── sales.routes.js
│   └── transactions.routes.js
├── services/
│   └── membership.js         # Active, expired or none: one rule shared with check-in
└── utils/
    └── date.js               # Dates in WITA
```

New folders (such as `controllers/`) are added only when a feature needs them.

## API Response Format

All endpoints are prefixed with `/api/v1` and return JSON in one of three shapes:

```json
{ "status": "success", "message": "...", "data": { } }
```

```json
{ "status": "fail", "message": "Explanation of what the client sent wrong" }
```

```json
{ "status": "error", "message": "Terjadi kesalahan pada server" }
```

`fail` is used for client errors (4xx) and `error` for unexpected server errors (5xx).

## API Endpoints

The full contract with the frontend, including planned endpoints, is in [docs/api-contract.md](../docs/api-contract.md).

| Method | Path | Description |
|---|---|---|
| GET | `/api/v1/health` | Check that the server is running |
| POST | `/api/v1/auth/login` | Log in with `email` and `password`. Returns an access token valid for one day and the user |
| GET | `/api/v1/me` | The logged-in member's own profile, membership history and last check-in. Member accounts only |
| PUT | `/api/v1/me/password` | Change the logged-in member's password. Send `currentPassword` and `newPassword` (at least 8 characters). Member accounts only |
| GET | `/api/v1/packages` | List all packages. Add `?active=true` to list only packages on sale |
| GET | `/api/v1/packages/:id` | Get one package |
| POST | `/api/v1/packages` | Create a package: `name`, `durationDays`, `price`, optional `description` |
| PUT | `/api/v1/packages/:id` | Update a package, same body as POST plus optional `isActive` |
| DELETE | `/api/v1/packages/:id` | Delete a package for good. A package that a membership uses is refused, so deactivate it with PUT `isActive: false` instead |
| GET | `/api/v1/members` | List members. `?search=` for name, code or phone, `?active=true` for active ones |
| GET | `/api/v1/members/:id` | Get one member with their membership status |
| POST | `/api/v1/members` | Add a member: `fullName`, `phone`, `address`, optional `gender`, `birthDate`, `joinedAt`, and an optional `email` with `password` for the member's login account |
| PUT | `/api/v1/members/:id` | Edit a member, plus optional `isActive`. An optional `email` with `password` gives a member who has no account yet their login account |
| DELETE | `/api/v1/members/:id` | Deactivate a member (kept for payment and check-in history) |
| PUT | `/api/v1/members/:id/photo` | Upload or replace a member's photo: `photo`, a JPG, PNG or WEBP data URL of at most 500 KB |
| GET | `/api/v1/members/:id/photo` | The member's photo as an image, for `<img>` tags |
| DELETE | `/api/v1/members/:id/photo` | Delete a member's photo |
| POST | `/api/v1/memberships` | Activate or renew a membership, saved with its payment. A start date before today marks old data from the paper log |
| POST | `/api/v1/memberships/:id/void` | Void the member's latest period with a `reason`. The period is kept and marked as voided |
| GET | `/api/v1/members/:id/memberships` | Membership history of a member, newest first |
| GET | `/api/v1/members/:id/membership-status` | `active`, `expired` or `none`, used before check-in |
| POST | `/api/v1/checkins/lookup` | Find a member by `qrValue` or `memberId` and say whether they can check in. Saves nothing |
| POST | `/api/v1/checkins` | Save a check-in, at most once a day per member |
| GET | `/api/v1/checkins` | Check-ins of one day, `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/members/:id/checkins` | Check-in history of a member, newest first |
| DELETE | `/api/v1/checkins/:id` | Remove a check-in saved by mistake |
| GET | `/api/v1/products` | List all products. Add `?active=true` to list only products on sale |
| GET | `/api/v1/products/:id` | Get one product |
| POST | `/api/v1/products` | Create a product: `name`, `kind` (`visit` or `goods`), `price` (a multiple of 1000), optional `unit` |
| PUT | `/api/v1/products/:id` | Update a product, same body as POST plus optional `isActive` |
| DELETE | `/api/v1/products/:id` | Deactivate a product (kept for sales history) |
| POST | `/api/v1/sales` | Record a cashier sale: `items` (`productId`, `quantity`), `method`, optional `note`. Prices are copied from the products |
| POST | `/api/v1/sales/:id/void` | Void a sale with a `reason`. The sale is kept and marked as voided |
| GET | `/api/v1/transactions` | Membership payments and sales of one day, newest first. Old data from the paper log has `isBackfill: true`. `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/reports/daily` | Recap of one day: daily visitors, new members and renewals, goods sold, and money per payment method and per admin. Voided rows and old data from the paper log are not counted. `?date=YYYY-MM-DD`, default today |
| GET | `/api/v1/reports/monthly` | Recap of one month in the same shape as the daily recap, plus one row per day up to today. `?month=YYYY-MM`, default this month |
| GET | `/api/v1/reports/yearly` | Recap of one year in the same shape as the daily recap, plus one row per month up to this month. `?year=YYYY`, default this year |
| POST | `/api/v1/chat` | Ask the chatbot: `message`, optional `session_id`. The question and the answer are saved in `chat_logs` |

Every endpoint except health, login, the package list (`GET /packages`, shown on the landing page), a member's photo (`GET /members/:id/photo`, since an `<img>` tag cannot send a token) and the chatbot (`POST /chat`) needs the token from login as `Authorization: Bearer <accessToken>`. Only admin accounts can use them, except `GET /me` and `PUT /me/password`, which are only for member accounts.

## Testing with Postman

Import `postman/gopa-gym.postman_collection.json` into Postman. The collection has its own `apiHost` variable (`http://localhost:3000`), so no environment is needed. Every request has a test that checks the expected status code.

Before logging in, fill in the `adminPassword` variable with the admin password, and replace `admin@example.com` in the body of "Login admin (berhasil)" with the admin's email. Both are shared privately, so never commit the collection with either of them in it.

Run the folders in order, or run the whole collection with the Collection Runner. Login saves `accessToken`, which the collection sends with every request, so log in first. The create requests save the IDs they get back (`packageId`, `memberId`, `membershipId`, `checkinId`, `productId`, `saleId`) for the requests after them. The test member also gets a login account with a new email and password on every run, and "Login member (berhasil)" saves `memberToken` for the member's own requests. "Ganti password member (berhasil)" then gives the member a new password, which the later logins use. "Tambah member tanpa akun (berhasil)" adds a second test member without an account and saves `oldMemberId`, and "Tambah akun ke member lama (berhasil)" then gives that member an account through `PUT /members/:id`. The last folder deactivates both test members.

The collection writes to the shared database. It adds a package `Tes Paket`, a member `Tes Member` with a photo and a login account, a second member `Tes Member Lama` with a login account, a membership and a check-in, a product `Tes Produk` with one sale, and one chatbot question in `chat_logs`. The chatbot request needs the chatbot API running at `CHATBOT_URL`. The requests delete the photo and the check-in, cancel the membership and the sale, and deactivate both members, the package and the product, but these rows still stay in the database, and the test members take up member codes. Delete them with `npx prisma studio` after testing, in this order: the payment and the sale items, then the membership and the sale, then the members, then their accounts in `users`, then the package and the product.

## Linting

```bash
npm run lint
```
