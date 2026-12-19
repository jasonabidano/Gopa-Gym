# API Contract (draft v0.5)

Shared contract between `backend/` and `frontend/` in the Gopa-Gym monorepo. Status: **waiting for review by the frontend**. Nothing marked *planned* is built yet, so it can still change.

## General Rules

| Topic | Rule |
|---|---|
| Base URL | `http://localhost:3000/api/v1` locally. Production URL follows after deployment. |
| Format | JSON in and out. Send `Content-Type: application/json`. |
| IDs | UUID strings, for example `"8f3c1d2e-..."`. Never numbers. |
| Dates | `YYYY-MM-DD` in WITA (Asia/Makassar), for example `"2026-12-19"`. |
| Timestamps | ISO 8601 in UTC, for example `"2026-11-30T13:05:00.000Z"`. |
| Money | Integer rupiah, for example `100000`. |
| Enums | Lowercase English values. The frontend maps them to labels: `activation` → Aktivasi, `renewal` → Perpanjangan, `cash` → Tunai. |
| Field names | camelCase, exactly as listed below. |
| Auth | `Authorization: Bearer <token>` from [Login](#login-built) on every endpoint except health, login, the package list, a member's photo and the chatbot. Only `admin` accounts can use them, except [`GET /me` and `PUT /me/password`](#members-own-data-built), which are only for `member` accounts. |

### Response shapes

```json
{ "status": "success", "message": "Paket berhasil ditambahkan", "data": { "package": {} } }
{ "status": "fail", "message": "Harga minimal 1" }
{ "status": "error", "message": "Terjadi kesalahan pada server" }
```
 
`message` is Indonesian and safe to show to staff as is. Status codes: `200` ok, `201` created, `400` invalid input, `401` not logged in, `403` no access, `404` not found, `500` server error, `503` the chatbot cannot be reached.

### Membership dates

- `endDate` is the **last active day**, inclusive. A 30-day package starting `2026-12-01` ends `2026-12-30`.
- A member is active when `startDate <= today <= endDate` (today in WITA).
- The frontend shows `startDate` and `endDate` from the API and does not calculate them itself.

## Health (built)

`GET /health` → `200`

## Login (built)

`POST /auth/login`

```json
{ "email": "admin@example.com", "password": "rahasia" }
```

Response `data`:

```json
{
  "accessToken": "eyJhbGciOi...",
  "user": { "id": "uuid", "name": "Admin Gopa Gym", "role": "admin", "memberId": null }
}
```

- `200`, message `Login berhasil`. The token lasts one day. Send it as `Authorization: Bearer <token>`.
- The server takes the recorder from the token, so no body has a `staffId`.
- On every endpoint except health, login, the package list, a member's photo and the chatbot, no token gets `401` `Silakan login terlebih dahulu`, and an invalid or expired token gets `401` `Sesi login tidak valid, silakan login ulang`. Log in again to get a new token.
- A `member` account gets `403` `Akses hanya untuk admin` on those endpoints, and reads its own data from [`GET /me`](#members-own-data-built).
- `memberId` is set for a `member` account and `null` for an admin. Member accounts are made with [`POST /members`](#members-built), or added later to an existing member with `PUT /members/:id`.
- Letter case and spaces around `email` are ignored.
- `401` `Email atau password salah` for an unknown email, a wrong password or a deactivated account or member. All three get the same message, so it does not show which emails exist. `400` for an empty field.
- The seeded admin is `admin@example.com`, with the password from `SEED_ADMIN_PASSWORD` in the backend `.env`.

## Packages (built)

**Package object**

```json
{
  "id": "uuid",
  "name": "Bulanan",
  "durationDays": 30,
  "price": 100000,
  "description": "Data contoh",
  "isActive": true,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/packages` | | `200` `data.packages[]`. Add `?active=true` for packages on sale only |
| GET | `/packages/:id` | | `200` `data.package` |
| POST | `/packages` | `name`, `durationDays`, `price`, `description?` | `201` `data.package` |
| PUT | `/packages/:id` | same as POST, plus `isActive?` | `200` `data.package` |
| DELETE | `/packages/:id` | | `200`, deletes the package for good |

Rules: `name` up to 100 characters, `durationDays` 1 to 3650, `price` at least 1. Unknown or malformed `id` gives `404`. DELETE only works while no membership uses the package. A used package gets `400` `Paket sudah dipakai di riwayat membership, tidak bisa dihapus. Nonaktifkan saja.`, because old memberships still point to it, so take it off sale with PUT `isActive: false` instead.

`GET /packages` works without a token, because the landing page shows the packages. The other package endpoints need an admin token.

## Members (built)

**Member object**

```json
{
  "id": "uuid",
  "memberCode": "GPA-0001",
  "qrToken": "A360086B",
  "fullName": "Member Contoh 1",
  "phone": "081200000001",
  "address": "Desa Buitan, Manggis",
  "gender": "male",
  "birthDate": null,
  "photoUrl": null,
  "joinedAt": "2026-11-28",
  "isActive": true,
  "hasAccount": false,
  "membershipStatus": "active",
  "membershipEndDate": "2026-12-27",
  "createdAt": "timestamp"
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/members` | | `200` `data.members[]`. `?search=` matches name, code or phone. `?active=true` hides deactivated members |
| GET | `/members/:id` | | `200` `data.member` |
| POST | `/members` | `fullName`, `phone`, `address`, `gender?`, `birthDate?`, `joinedAt?`, `email?`, `password?` | `201` `data.member` |
| PUT | `/members/:id` | same as POST, plus `isActive?` | `200` `data.member` |
| DELETE | `/members/:id` | | `200`, deactivates the member |

Rules:

- `phone` and `address` are required (the gym's SOP). `phone` is 8 to 20 digits, spaces, `+` or `-`. `birthDate` and `joinedAt` are `YYYY-MM-DD`, `joinedAt` defaults to today.
- `memberCode` is made by the server: the next number after the highest code, for example `GPA-0006`.
- `qrToken` is made by the server and cannot be set. The member's QR holds `memberCode|qrToken`, for example `GPA-0001|A360086B`.
- `photoUrl` is set by the server when a photo is uploaded, see [Member Photo](#member-photo-built). POST and PUT ignore it.
- `membershipStatus` is `active`, `expired` or `none`, taken from the member's latest period that is not voided.
- DELETE never removes the row, because payments and check-ins still point to it. `PUT` with `isActive: true` brings the member back.
- `email` and `password` make the member's login account, with the role `member`. Both are optional, but must be sent together (`400` `Email dan password harus diisi bersamaan`). `email` must be a valid email that no other account uses (`400` `Email sudah digunakan akun lain`), and `password` needs at least 8 characters. Leave both out for a member without an account.
- On PUT, `email` and `password` give an account to a member who has none yet, for example one registered before member accounts existed. A member who already has an account gets `400` `Member sudah memiliki akun login`, because PUT never changes an existing account. `hasAccount` shows which members have one.

## Member Photo (built)

| Method | Path | Body | Success |
|---|---|---|---|
| PUT | `/members/:id/photo` | `photo` | `200` `data.photoUrl`, message `Foto berhasil disimpan` |
| GET | `/members/:id/photo` | | `200`, the image itself instead of JSON |
| DELETE | `/members/:id/photo` | | `200`, message `Foto berhasil dihapus` |

Rules:

- `photo` is a data URL of a JPG, PNG or WEBP image of at most 500 KB, for example `data:image/jpeg;base64,/9j/4AAQ...`. A new upload replaces the old photo.
- `photoUrl` is a path such as `/api/v1/members/<id>/photo?v=1797516744225`, the same one the member object returns. `v` changes on every upload, so the browser does not show an old photo from its cache.
- The path has no host. Put the API host in front of it when the frontend runs on another host, as in local development.
- `GET` works without a token, because an `<img>` tag cannot send one. `PUT` and `DELETE` need an admin token.
- `400` `Foto harus berupa gambar JPG, PNG, atau WEBP` for another format, and `400` `Ukuran foto maksimal 500 KB` for a bigger photo. A body over 1 MB gets `413` `Ukuran body terlalu besar`.
- `404` `Member tidak ditemukan` on PUT and DELETE for an unknown member, and `404` `Foto tidak ditemukan` on GET and DELETE when the member has no photo.

## Member's Own Data (built)

`GET /me` with the token of a `member` account. The member is taken from the token, so a member only ever gets their own data.

Response `data`:

```json
{
  "member": { "id": "uuid", "memberCode": "GPA-0001", "qrToken": "A360086B", "fullName": "Member Contoh 1" },
  "memberships": [{ "id": "uuid", "type": "activation", "startDate": "2026-12-01", "endDate": "2026-12-30" }],
  "lastCheckin": { "checkinDate": "2026-12-16", "checkedInAt": "timestamp" }
}
```

- `member` is the full [Member object](#members-built), shortened above. The member's QR holds `memberCode|qrToken`.
- `memberships` are full [Membership objects](#memberships-built), newest first. Voided periods are left out.
- `lastCheckin` is `null` before the member's first check-in.
- An admin token gets `403` `Akses hanya untuk member`.
- A member who is deactivated while logged in gets `401` `Sesi login tidak valid, silakan login ulang`. Login refuses them until an admin brings the member back.

### Change password: `PUT /me/password`

```json
{ "currentPassword": "rahasia-lama", "newPassword": "rahasia-baru" }
```

- `200`, message `Password berhasil diubah`. The current token keeps working, and the next login needs the new password.
- `newPassword` needs at least 8 characters.
- `400` `Password saat ini salah` when `currentPassword` is wrong. It is `400`, not `401`, so the member is not logged out.
- An admin token gets `403` and a deactivated member gets `401`, the same as `GET /me`.

## Memberships (built)

**Membership object**

```json
{
  "id": "uuid",
  "memberId": "uuid",
  "type": "activation",
  "startDate": "2026-12-01",
  "endDate": "2026-12-30",
  "price": 100000,
  "package": { "id": "uuid", "name": "Bulanan", "durationDays": 30 },
  "payment": { "id": "uuid", "amount": 100000, "method": "cash", "paidAt": "timestamp", "note": null },
  "createdAt": "timestamp",
  "voidedAt": null,
  "voidedBy": null,
  "voidReason": null
}
```

`voidedAt`, `voidedBy` and `voidReason` are filled when the period is voided.

### Activate or renew: `POST /memberships`

```json
{
  "memberId": "uuid",
  "packageId": "uuid",
  "startDate": "2026-12-01",
  "payment": { "method": "cash", "amount": 100000, "note": "" }
}
```

- The server decides the type. If the member is still active, it is a `renewal` and starts the day after the current `endDate`. Otherwise it is an `activation` that starts on `startDate` (default: today).
- `startDate` is optional and only used for activation. It may be in the past (old members from the paper log) but not after today.
- An activation that starts before today is old data from the paper log. Its payment's `paidAt` becomes the start date, and the recaps skip it.
- The recorder is the admin from the login token.
- `payment.method` is `cash`, `transfer` or `qris`. `payment.amount` is optional and defaults to the package price.
- Every activation or renewal creates exactly one payment, saved together.
- `201`, message `Membership berhasil diaktifkan` or `Membership berhasil diperpanjang`, `data.membership`.
- `404` for an unknown member or package. `400` for invalid input, a deactivated member (`Member sudah dinonaktifkan`), an unknown staff member, or an inactive package (`Paket sudah tidak dijual`).

### Void a membership: `POST /memberships/:id/void`

```json
{ "reason": "Salah pilih member" }
```

- `reason` is required, up to 500 characters. Any admin can void any period.
- Only the member's latest period that is not voided yet can be voided. Its payment is voided with it.
- A voided period is never deleted. It stays in the history and in `GET /transactions`, but it no longer counts for status, check-in or the next renewal, and no recap counts it.
- `200`, message `Membership berhasil dibatalkan`, `data.membership` with the void fields filled in.
- `404` for an unknown membership. `400` for invalid input, an unknown staff member, a period that is not the latest (`Hanya periode terakhir yang bisa dibatalkan`), or one that is already voided (`Membership sudah dibatalkan`).

### History: `GET /members/:id/memberships`

`200` `data.memberships[]`, newest first. Voided periods are included, with `voidedAt` filled.

### Status: `GET /members/:id/membership-status`

```json
{ "status": "active", "daysLeft": 19, "membership": {} }
```

`status` is `active`, `expired` or `none`. Voided periods are skipped. `membership` is the current period, or the last one when expired, or `null`. `daysLeft` counts to the last renewed period (`0` means today is the last day). Check-in uses the same rule on the server (`src/services/membership.js`).

Both member endpoints return `404` for an unknown member. They still work for a deactivated member, since `GET /members` lists deactivated members too.

## Check-in (built)

Two steps, like the frontend: look up the member, the staff compares the face with the photo, then saves the check-in.

**Check-in object**

```json
{
  "id": "uuid",
  "checkinDate": "2026-12-08",
  "checkedInAt": "timestamp",
  "method": "qr",
  "member": { "id": "uuid", "memberCode": "GPA-0001", "fullName": "Nama Member" },
  "checkedInBy": { "id": "uuid", "name": "Admin" }
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/checkins/lookup` | `qrValue` or `memberId` | `200` `data { member, status, daysLeft, membership, lastCheckinAt, blocked }`. Saves nothing |
| POST | `/checkins` | `qrValue` or `memberId` | `201` `data.checkin` |
| GET | `/checkins?date=2026-12-08` | | `200` `data { date, checkins[] }`, newest first. `date` defaults to today |
| GET | `/members/:id/checkins` | | `200` `data.checkins[]`, newest first |
| DELETE | `/checkins/:id` | | `200`, removes a check-in saved by mistake |

Rules:

- Send exactly one of `qrValue` (scan, `method: "qr"`) or `memberId` (manual search, `method: "manual"`).
- `qrValue` must be `GPA-0001|token`, case does not matter. A code without a token is rejected, so a QR cannot be made from the code alone.
- Every successful check-in, QR or manual, gives the member a new `qrToken`. An old QR or a screenshot stops working, so the frontend must show the latest token from the API.
- `member` in the lookup has `id`, `memberCode`, `fullName` and `photoUrl`. `status`, `daysLeft` and `membership` are the same as `GET /members/:id/membership-status`.
- `blocked` is `null` when check-in is allowed, otherwise the reason: `Member belum punya membership`, `Membership sudah habis` or `Member sudah check-in hari ini`. `POST /checkins` returns `400` with the same message.
- `400` `QR tidak valid` without a token, `QR tidak dikenal` for an unknown code, `QR sudah tidak berlaku, minta member menampilkan QR terbaru` for an old token, `Member sudah dinonaktifkan` for a deactivated member. `404` for an unknown `memberId`.
- One check-in per member per day (WITA). There is no check-out.

## Products (built)

**Product object**

```json
{
  "id": "uuid",
  "name": "Tamu Harian",
  "kind": "visit",
  "unit": "orang",
  "price": 10000,
  "isActive": true,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/products` | | `200` `data.products[]`. Add `?active=true` for products on sale only |
| GET | `/products/:id` | | `200` `data.product` |
| POST | `/products` | `name`, `kind`, `price`, `unit?` | `201` `data.product` |
| PUT | `/products/:id` | same as POST, plus `isActive?` | `200` `data.product` |
| DELETE | `/products/:id` | | `200`, sets `isActive: false` |

Rules:

- `name` up to 100 characters, `price` at least 1 and a multiple of 1000.
- `kind` is `visit` (daily visitors, no stock) or `goods` (supplements and water).
- `unit` is up to 20 characters. An empty or missing `unit` is saved as `null`, meaning it is not known yet. PUT replaces the whole product, so a PUT without `unit` clears it.
- The list shows active products first, then `visit` before `goods`, then by name.
- Unknown or malformed `id` gives `404`. DELETE never removes the row, because old sales still point to it.

## Sales (built)

One sale is one cashier transaction: daily visitors, water or supplements, one or more items.

**Sale object**

```json
{
  "id": "uuid",
  "total": 26000,
  "method": "cash",
  "soldAt": "timestamp",
  "recordedBy": "uuid",
  "note": null,
  "voidedAt": null,
  "voidedBy": null,
  "voidReason": null,
  "items": [
    { "id": "uuid", "saleId": "uuid", "productId": "uuid", "quantity": 2, "unitPrice": 10000, "subtotal": 20000 },
    { "id": "uuid", "saleId": "uuid", "productId": "uuid", "quantity": 1, "unitPrice": 6000, "subtotal": 6000 }
  ]
}
```

`voidedAt`, `voidedBy` and `voidReason` are filled when the sale is voided.

### Record a sale: `POST /sales`

```json
{
  "items": [
    { "productId": "uuid", "quantity": 2 },
    { "productId": "uuid", "quantity": 1 }
  ],
  "method": "cash",
  "note": ""
}
```

- `quantity` is a whole number, at least 1. A product may appear once.
- Every product must be active. The server copies its price into the item and calculates `subtotal` and `total`.
- The server sets the time. There is no date or amount field.
- The sale and its items are saved together.
- `method` is `cash`, `transfer` or `qris`. `note` is optional, up to 500 characters. An empty note is saved as `null`.
- `201`, message `Penjualan berhasil dicatat`, `data.sale`.
- `400` for invalid input, an unknown staff member, an unknown product (`Produk tidak ditemukan`) or an inactive product (`Produk Amino sudah tidak dijual`).

### Void a sale: `POST /sales/:id/void`

```json
{ "reason": "Salah input jumlah" }
```

- `reason` is required, up to 500 characters.
- Any admin can void any sale. The server saves who voided it and when.
- A voided sale is never deleted. It stays in the history and in `GET /transactions`, but no recap counts it.
- `200`, message `Penjualan berhasil dibatalkan`, `data.sale` with the void fields filled in.
- `404` for an unknown sale. `400` for invalid input, an unknown staff member, or a sale that is already voided (`Penjualan sudah dibatalkan`).

## Transactions (built)

`GET /transactions?date=2026-12-08` lists all money received on one day: membership payments and cashier sales, newest first. `date` is a WITA date and defaults to today.

```json
{
  "date": "2026-12-08",
  "transactions": [
    {
      "type": "sale",
      "id": "uuid",
      "time": "timestamp",
      "amount": 26000,
      "method": "cash",
      "note": null,
      "recordedBy": { "id": "uuid", "name": "Admin" },
      "voided": null,
      "isBackfill": false,
      "items": [
        { "name": "Tamu Harian", "quantity": 2, "unitPrice": 10000, "subtotal": 20000 },
        { "name": "Amino", "quantity": 1, "unitPrice": 6000, "subtotal": 6000 }
      ]
    },
    {
      "type": "membership",
      "id": "uuid",
      "time": "timestamp",
      "amount": 100000,
      "method": "transfer",
      "note": null,
      "recordedBy": { "id": "uuid", "name": "Admin" },
      "voided": null,
      "isBackfill": false,
      "membership": {
        "type": "renewal",
        "startDate": "2026-12-08",
        "endDate": "2027-01-06",
        "member": { "id": "uuid", "memberCode": "GPA-0001", "fullName": "Nama Member" },
        "package": { "id": "uuid", "name": "Bulanan" }
      }
    }
  ]
}
```

- `id` is the sale id or the membership id, the one the void endpoints take.
- `amount` is the sale total or the membership payment.
- `voided` is `null`, or `{ at, by: { id, name }, reason }`. Voided rows stay in the list so the history is complete.
- `isBackfill` is `true` for the payment of old data from the paper log, which the recaps skip. Sales are always `false`.
- `400` `Tanggal harus berformat YYYY-MM-DD` for a bad `date`.

## Daily Recap (built)

`GET /reports/daily?date=2026-12-08` sums the money received on one day. `date` is a WITA date and defaults to today. The numbers are only an example.

```json
{
  "date": "2026-12-08",
  "summary": {
    "visitors": 6,
    "visitTotal": 60000,
    "newMembers": 1,
    "renewals": 2,
    "membershipTotal": 300000,
    "productTotal": 18000,
    "cash": 330000,
    "transfer": 48000,
    "qris": 0,
    "voidedCount": 1,
    "voidedTotal": 10000,
    "total": 378000,
    "products": [{ "name": "Amino", "quantity": 3, "total": 18000 }],
    "byStaff": [
      { "id": "uuid", "name": "Staf A", "cash": 300000, "total": 300000 },
      { "id": "uuid", "name": "Staf B", "cash": 30000, "total": 78000 }
    ]
  }
}
```

- `total` equals `visitTotal + membershipTotal + productTotal`, and also `cash + transfer + qris`.
- `visitors` and `visitTotal` come from `visit` products. `products` lists only `goods`, and `productTotal` is their sum.
- `byStaff` is the money each admin recorded, and how much of it was cash.
- Voided rows and payments of old data from the paper log are not counted. `voidedCount` and `voidedTotal` are only there for checking.
- `400` `Tanggal harus berformat YYYY-MM-DD` for a bad `date`.
- There is no CSV endpoint. The frontend builds the day's CSV from the rows of [`GET /transactions`](#transactions-built) with its existing `downloadCsv`.

## Monthly Recap (built)

`GET /reports/monthly?month=2026-12` returns `summary` in the same shape as the [daily recap](#daily-recap-built) for the whole month, plus `days`: one row per date from the 1st to the end of the month, or to today for the current month. `month` is a WITA month and defaults to the current one. The numbers are only an example.

```json
{
  "month": "2026-12",
  "summary": {},
  "days": [
    {
      "date": "2026-12-01",
      "visitors": 5,
      "visitTotal": 50000,
      "newMembers": 0,
      "renewals": 1,
      "membershipTotal": 100000,
      "productTotal": 24000,
      "cash": 124000,
      "transfer": 0,
      "qris": 50000,
      "voidedCount": 0,
      "voidedTotal": 0,
      "total": 174000
    }
  ]
}
```

- A row has the numbers of `summary` without `products` and `byStaff`. Days without transactions are included with zeros.
- A month after the current one has no rows.
- `400` `Bulan harus berformat YYYY-MM` for a bad `month`.
- The frontend builds the CSV download from `days` with its existing `downloadCsv`.

## Yearly Recap (built)

`GET /reports/yearly?year=2026` returns `summary` in the same shape as the [daily recap](#daily-recap-built) for the whole year, plus `months`: one row per month from January to December, or to the current month for the current year. `year` is a WITA year and defaults to the current one. The numbers are only an example.

```json
{
  "year": "2026",
  "summary": {},
  "months": [
    {
      "month": "2026-01",
      "visitors": 150,
      "visitTotal": 1500000,
      "newMembers": 4,
      "renewals": 16,
      "membershipTotal": 2000000,
      "productTotal": 480000,
      "cash": 2780000,
      "transfer": 600000,
      "qris": 600000,
      "voidedCount": 1,
      "voidedTotal": 10000,
      "total": 3980000
    }
  ]
}
```

- A row is like a row of the [monthly recap](#monthly-recap-built), with `month` instead of `date`. Months without transactions are included with zeros.
- A year after the current one has no rows.
- `400` `Tahun harus berformat YYYY` for a bad `year`.
- The frontend builds the CSV download from `months` with its existing `downloadCsv`.

## Chatbot (built)

`POST /chat`, without a token, because visitors of the landing page use the chatbot too. The backend passes the message on to the chatbot API (`chatbot/chatbot_api.py`, `127.0.0.1:8000` locally or `/chatbot/` behind Nginx), saves the question and the answer in `chat_logs`, and returns the chatbot's answer.

```json
{ "message": "Gopa Gym buka jam berapa?", "session_id": "3f2b9c..." }
```

Response, exactly as the chatbot API sends it, without `status` and `data`, so the frontend only needs `VITE_CHATBOT_URL` pointed at `/api/v1`:

```json
{ "session_id": "3f2b9c...", "intent": "info_lokasi_jam_buka", "confidence": 0.97, "jawaban": "..." }
```

- `message` is required, up to 500 characters, otherwise `400`.
- `session_id` is optional (up to 64 characters). Leave it out on the first message; the chatbot returns a new 32-char hex `session_id`, which the client sends back on later turns. Sessions live in memory on a single worker with a 30-minute idle TTL; an unknown or expired `session_id` starts a fresh session.
- `confidence` is `0.0` to `1.0` from IndoBERT (`1.0` during `minta_rekomendasi` slot-filling or when a medical guardrail matches). Below `0.5`, the chatbot asks for clarification instead of guessing.
- `intent` is one of 14 labels: `sapaan`, `info_harga_paket`, `info_lokasi_jam_buka`, `info_fasilitas`, `info_suplemen`, `info_member_wanita`, `jam_ramai`, `daftar_member`, `perpanjang_member`, `cek_membership`, `minta_rekomendasi`, `tanya_diet_kesehatan`, `keluhan`, `di_luar_topik`.
- `minta_rekomendasi` starts a 6-slot recommendation flow in the session (height, weight, age, sessions/week, goal, injury state; reply `batal`/`cancel`/`keluar` to abort), ending when Gemini builds the program plan.
- `di_luar_topik` returns a polite refusal template; medical/injury questions hit a safety template (`tanya_diet_kesehatan`) instead of calling Gemini.
- The field names come from the chatbot API, so they are snake_case, unlike the rest of this contract.
- `503` `Chatbot sedang tidak dapat dihubungi` when the chatbot API is down or answers with an error, for example when Gemini is unavailable. Nothing is saved, and the frontend answers from its own keyword list.
- Direct service endpoints (documented in [`chatbot/README.md`](../chatbot/README.md)): `GET /chatbot/health` → `{"status":"ok"}` and `POST /chatbot/chat` (Swagger UI at `/docs` locally).

## Cashier and Recap (planned)

Replaces the manual end-of-shift form. Every payment is saved when it happens, together with the user who recorded it, and the recaps per day, month and year are calculated from those rows. There is no grouping by shift. Rules and reasons: [shift-recap-design.md](shift-recap-design.md) (design v0.5).

- Every endpoint here is for the `admin` role. There is no owner role (team meeting, 8 Dec).
- The recorder comes from the login token.
- Dates are in WITA. Phase 2 (stock) is built if there is time before the final deadline on 20 Dec.

| Phase | Method | Path | Use |
|---|---|---|---|
| 2 | POST | `/stock-movements` | Record stock that arrived (`in`) or a shelf count (`count`) |
| 2 | GET | `/reports/stock` | Current stock and the difference found at the last count, per product |

Already built: [Products](#products-built), [Sales](#sales-built), [Transactions](#transactions-built), [voiding a membership](#void-a-membership-post-membershipsidvoid), the [daily recap](#daily-recap-built), the [monthly recap](#monthly-recap-built) and the [yearly recap](#yearly-recap-built).

## Other Endpoints (planned, owners to confirm)

| Area | Owner | Proposal |
|---|---|---|
| Payments | Putu Eka | The transaction list is `GET /transactions` (see Cashier and Shift Recap). Payments are created through `POST /memberships` |
| Chatbot | Juana | **Built** as [`POST /chat`](#chatbot-built), which passes messages on to the chatbot API |
| Analytics | Dwira, Jason | Contract follows from the Data Science API |

## Decisions Needed

The frontend currently differs from the backend on these points. Each has a recommendation; please confirm or answer in the team chat.

| # | Topic | Frontend now | Backend now | Recommendation |
|---|---|---|---|---|
| 1 | Login | email + password | email + password | **Done.** See [Login](#login-built). |
| 2 | QR value | `code\|token`, token changes after every check-in | `code\|token`, token required | **Done.** Same as the frontend, except a code without a token is rejected. |
| 3 | Member code | `GPA-0001` | `GPA-0001` | **Done.** The backend uses `GPA-0001` too. |
| 4 | End date | `start + duration`, gives one extra day | last active day, inclusive | **Use the backend rule** and read dates from the API. |
| 5 | Payments | optional, standalone transactions, Debit method | one payment per period, no Debit | **One payment per period.** Daily visitors and products go through the cashier (`POST /sales`) instead of standalone transactions. Add Debit only if Gopa Gym accepts it. |
| 6 | Owner role | disabled | admin, member | **Done.** Admin only (team meeting, 8 Dec). The gym owner uses an admin account. |
| 7 | Admin page access | editable per page | fixed per role | **Fixed per role for the MVP.** Editable access can come later. |
| 8 | Deleting | members are deactivated, a package can be deactivated or deleted for good | members and products are deactivated, a package is deleted only while no membership uses it | **Done.** History, recaps and analytics keep their old rows, because a used package can only be deactivated. |
| 9 | Field names | `name`, `code`, `start`, `end`, `joinDate` | `fullName`, `memberCode`, `startDate`, `endDate`, `joinedAt` | **Use the API names** from this document. |
