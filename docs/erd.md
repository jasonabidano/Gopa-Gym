# ERD Gopa Gym (v0.5)

Diagram of the database tables. The full definition with notes is in [erd.dbml](erd.dbml), which can be pasted into [dbdiagram.io](https://dbdiagram.io).

Each box is a table. `PK` is the primary key, `FK` holds the `id` of the table after the arrow (`→ members`), and `UK` must be unique. A line marked `1` and `N` means one row on the `1` side has many rows on the `N` side. Gray italic columns are planned.

## Membership

![Membership tables](erd-membership.svg)

- `users.role` is `admin` or `member`. `members.user_id` is null until the member has a login account.
- `members.qr_token` makes the QR `member_code|qr_token` and changes after every check-in. `deleted_at` marks a deactivated member.
- `member_photos` holds at most one photo per member, with its type (JPG, PNG or WEBP). `members.photo_url` is the link the app shows the photo from, and it changes on every upload.
- `memberships.end_date` is the last active day. `price` is the package price at that time. `voided_at`, `voided_by` and `void_reason` are filled when a period is voided.
- `payments` has one row per membership. `is_backfill` marks old data from the paper log, which the recaps skip. `checkins` allows one row per member per day (WITA).

## Cashier and Recap

The recaps per day, month and year have no table of their own. They are calculated from `payments` and `sales`, together with the user who recorded each row. There is no grouping by shift. Daily visitors are sold as the product "Tamu harian", which has no stock. `stock_movements` belongs to phase 2 and is not built yet. The rules are in [shift-recap-design.md](shift-recap-design.md).

![Cashier tables](erd-cashier.svg)

- `products.kind` is `visit` or `goods`.
- `sales.total` and `sold_at` are set by the server. `sale_items.unit_price` keeps the price at the time of the sale.

## Chatbot

- `chat_logs` has one row per question the chatbot answered through `POST /chat`: the question, the answer, and the `intent` and `confidence` from the chatbot's model. `session_id` is the same for every message of one conversation. The table has no links to other tables.

## Not Built Yet

- The rest of the cashier endpoints: the recaps. Sales can be recorded and voided, memberships can be voided, and `GET /transactions` lists one day.
- `stock_movements`, in phase 2.
