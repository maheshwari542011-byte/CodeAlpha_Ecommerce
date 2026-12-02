# NovaCart — Smart Full-Stack E-Commerce Store (`CodeAlpha_EcommerceStore`)

A complete, runnable, end-to-end e-commerce web application built for **CodeAlpha Full-Stack Development Internship (Task 1)**. Beyond standard storefront CRUD, NovaCart integrates **intent-based natural-language product search**, a **3-item side-by-side comparison tray**, a **smart cart with dynamic free-shipping progress & save-for-later**, **4-stage visual order lifecycle tracking with printable/downloadable receipts**, **wishlist & saved addresses**, and a **role-protected Store Management / Admin console**.

---

## 1. Architecture Overview

- **Frontend (`frontend/`):** Modular HTML5, CSS3 design tokens, and build-free Vanilla ES Modules (`api.js`, `state.js`, `actions.js`, and dedicated UI components) plus 39 custom multi-angle SVG product visuals in `frontend/assets/products/`.
- **Backend (`backend/`):** Node.js + Express.js REST API serving JSON endpoints under `/api/*` and statically hosting `frontend/` on a single origin (`http://localhost:5000`) for zero-friction evaluation.
- **Database (`SQLite`):** Built-in `node:sqlite` (`DatabaseSync`, Node 22.5+ / 26+) with `PRAGMA foreign_keys = ON`, WAL mode, parameterized prepared statements, and atomic `BEGIN IMMEDIATE` transactions for checkout and order cancellation.
- **Auth & Security:** `bcryptjs` password hashing, JWT stored in `httpOnly` + `SameSite=Lax` cookies (with Bearer fallback), `helmet` security headers, input validation middleware, and centralized error handling.

```text
CodeAlpha_EcommerceStore/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── backend/
│   ├── package.json
│   ├── server.js
│   ├── tests/api.test.js
│   └── src/
│       ├── app.js
│       ├── config/env.js
│       ├── db/
│       │   ├── connection.js
│       │   ├── schema.js
│       │   └── seed.js
│       ├── middleware/
│       │   ├── auth.js
│       │   ├── errorHandler.js
│       │   └── validate.js
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── productRoutes.js
│       │   ├── cartRoutes.js
│       │   ├── orderRoutes.js
│       │   ├── wishlistRoutes.js
│       │   ├── addressRoutes.js
│       │   └── adminRoutes.js
│       ├── services/
│       │   ├── intentSearchService.js
│       │   └── pricingService.js
│       └── utils/jwt.js
└── frontend/
    ├── index.html
    ├── assets/products/
    ├── css/
    │   ├── tokens.css
    │   ├── base.css
    │   └── components.css
    └── js/
        ├── api.js
        ├── state.js
        ├── actions.js
        ├── utils.js
        ├── main.js
        └── components/
            ├── header.js
            ├── catalog.js
            ├── productModal.js
            ├── compareDrawer.js
            ├── cartDrawer.js
            ├── checkoutModal.js
            ├── ordersView.js
            ├── wishlistView.js
            ├── authModal.js
            └── adminView.js
```

---

## 2. Database Schema (ER Summary)

| Table | Purpose | Key Relationships |
|---|---|---|
| `users` | Customer & Admin accounts (`role`: `'customer' \| 'admin'`) | 1:N with `orders`, `cart_items`, `wishlist_items`, `addresses`, `reviews` |
| `products` | Catalog items, stock count, specs JSON, tags, use-cases, multi-angle images | 1:N with `reviews`, `order_items`, `cart_items`, `wishlist_items` |
| `reviews` | Verified product ratings & reviews (`UNIQUE(product_id, user_id)`) | N:1 `products`, N:1 `users` |
| `cart_items` | Active cart & Saved-for-Later items (`status`: `'active' \| 'saved'`) | N:1 `users`, N:1 `products` |
| `wishlist_items` | Bookmarked favorite products | N:1 `users`, N:1 `products` |
| `addresses` | Saved customer shipping addresses with `is_default` flag | N:1 `users` |
| `orders` | Order header, simulated payment status, shipping snapshot, lifecycle `timeline_json` | N:1 `users`, 1:N `order_items` |
| `order_items` | Immutable line-item price & product snapshot at checkout | N:1 `orders`, N:1 `products` |

---

## 3. API Endpoint Reference

### Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a new customer account & set HTTP-only JWT cookie
- `POST /api/auth/login` — Authenticate user & set HTTP-only JWT cookie
- `POST /api/auth/logout` — Clear auth cookie
- `GET /api/auth/me` — Fetch signed-in user profile *(Protected)*
- `PUT /api/auth/me` — Update display name *(Protected)*

### Catalog & Smart Discovery (`/api/products`)
- `GET /api/products` — List/filter/sort products; supports natural-language `q` intent parsing (`under $150`, `travel`, `top rated`, `budget`, etc.), `category`, `minPrice`, `maxPrice`, `minRating`, `inStock`, `sort`
- `GET /api/products/compare?ids=1,2,3` — Fetch up to 3 products and unified specification keys
- `GET /api/products/:id` — Product details + customer reviews
- `POST /api/products/:id/reviews` — Submit/update review & recompute average rating *(Protected)*

### Smart Cart (`/api/cart`) *(Protected)*
- `GET /api/cart` — Active cart items, Saved-for-Later items, and server-computed shipping/tax/grand total
- `POST /api/cart/items` — Add item to active cart (stock-validated)
- `PATCH /api/cart/items/:productId` — Update quantity
- `POST /api/cart/items/:productId/save-for-later` — Move active cart item to Saved for Later
- `POST /api/cart/items/:productId/move-to-cart` — Move saved item back to active cart
- `DELETE /api/cart/items/:productId?status=active|saved` — Remove item
- `POST /api/cart/merge` — Merge guest `localStorage` cart into database upon sign-in

### Orders, Wishlist & Addresses *(Protected)*
- `GET /api/orders` / `GET /api/orders/:id` — Order history & lifecycle timeline
- `POST /api/orders` — Atomic checkout (server-side price/stock check, stock decrement, cart clear)
- `POST /api/orders/:id/cancel` — Cancel `Confirmed`/`Packed` order and atomically restore stock
- `GET /api/wishlist`, `POST /api/wishlist/:productId/toggle`, `POST /api/wishlist/:productId/move-to-cart`
- `GET /api/addresses`, `POST /api/addresses`, `PATCH /api/addresses/:id/default`, `DELETE /api/addresses/:id`

### Store Management / Admin (`/api/admin`) *(Protected + `role=admin`)*
- `GET /api/admin/overview` — Revenue, active orders, fulfillment backlog, low-stock alerts
- `POST /api/admin/products`, `PUT /api/admin/products/:id`, `PATCH /api/admin/products/:id/stock`, `DELETE /api/admin/products/:id`
- `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`

---

## 4. Setup, Seed & Run Instructions

### Prerequisites
- **Node.js v22.5+** (tested on **Node v26.13.1**; uses built-in `node:sqlite`, so no C++ build tools are required)

### Installation & Local Startup
```bash
cd CodeAlpha_EcommerceStore

# 1. Copy environment template (optional in dev; safe dev defaults are included)
cp .env.example .env

# 2. Install backend dependencies
npm run install:backend

# 3. Seed database explicitly (also runs automatically on first boot when AUTO_SEED=true)
npm run seed

# 4. Start the full-stack server
npm start
```

Open **`http://localhost:5000`** in your browser.

> **Windows PowerShell note:** If `npm.ps1` is blocked by execution policy, use `npm.cmd` (e.g. `npm.cmd start`).

### Run Automated Integration Tests
```bash
npm test
```

### Pre-Seeded Demo Credentials
| Role | Email | Password |
|---|---|---|
| **Demo Customer** | `alex.demo@novacart.dev` | `DemoPass123!` |
| **Store Admin** | `admin@novacart.dev` | `AdminPass123!` |

*(Both accounts also have 1-click quick-switch buttons inside the header and Sign-In modal.)*

---

## 5. Two-Minute Demo Walkthrough (LinkedIn / Internship Submission)

1. **Intent-Based Smart Search (0:00–0:25):** Click the prompt chip `"wireless headphones under $150 for travel"`. Show the detected constraint badges (`Max $150`, `Use: TRAVEL`) and `"Why this matches"` tags on ranked cards.
2. **Product Details & Side-by-Side Comparison (0:25–0:50):** Click `+ Compare` on 2–3 items and open the **Comparison Modal** (lowest price & highest rating highlighted). Open a product modal to switch between the 3 studio angles and view specs/reviews.
3. **Smart Cart & Checkout (0:50–1:20):** Click **1-Click Demo Customer** to see the **Welcome Back** cart reminder banner, open the cart drawer to demonstrate the **$100 free-shipping progress bar** and **Save for Later**, then check out using a saved address and UPI/Card simulation.
4. **Visual Order Tracking, Receipt & Self-Service Cancel (1:20–1:40):** Open **My Orders**, showcase the 4-step tracker (`Confirmed → Packed → Shipped → Delivered`), open **View / Print Receipt**, and cancel a `Confirmed` order to show stock automatically restored.
5. **Admin Store Management (1:40–2:00):** Click **Admin Mode** in the top bar, inspect KPIs and low-stock alerts, adjust product stock (`+5`), and advance an order from `Confirmed` to `Packed` / `Shipped`.
