# StockFlow Node Inventory System

StockFlow is a React and Node.js inventory management application migrated from the original PHP implementation. It preserves the original MySQL schema and core workflows for products, categories, suppliers, users, stock, purchases, reports, profiles, and contact messages.

## Features

- Role-based admin/staff authentication using JWT
- Products, categories, suppliers, and user management
- Stock add/remove transactions with quantity checks
- Purchases and automatic stock quantity updates
- Dashboard statistics and category inventory chart data
- Inventory, low-stock, and purchase reports
- Staff profile setup and photo uploads
- Public contact form and admin message inbox
- React/Vite responsive frontend

## Technology stack

- React 19, Vite, Axios, Bootstrap
- Node.js, Express 5
- MySQL 8 / MariaDB and `mysql2`
- JWT, bcryptjs, multer, helmet, CORS

## Project structure

```text
backend/
  src/config/database.js
  src/middleware/auth.js
  src/routes/api.js
  src/app.js
  src/server.js
  tests/
database/inventory.sql
frontend/
  src/
  public/
```

## Prerequisites

- Node.js 18 or newer
- npm
- MySQL or MariaDB

## Setup

```powershell
git clone https://github.com/Sourav1512/Node_inventory_system.git
cd Node_inventory_system
```

Create the database and import the schema:

```text
mysql -u root -p < database/inventory.sql
```

Copy environment templates and edit them:

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

`backend/.env` should contain:

```dotenv
PORT=8000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=inventory_system
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=1d
CORS_ORIGIN=http://localhost:5173
```

Install and start the backend:

```powershell
cd backend
npm install
npm start
```

In another terminal, install and start the frontend:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

Default seeded admin credentials are `admin@example.com` / `admin123`. Change this account password in a deployment environment.

## API

Public:

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/login` | Authenticate |
| POST | `/api/register` | Register staff |
| POST | `/api/verify-email` | Verify email token |
| POST | `/api/contact` | Submit contact message |

Authenticated:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/staff/profile` | Current staff profile |
| POST | `/api/staff/setup` | Complete staff setup |
| POST | `/api/staff/profile` | Update staff profile |
| GET | `/api/products` | List products |
| GET/POST/PUT/DELETE | `/api/categories`, `/api/categories/:id` | Category CRUD |
| GET/POST/PUT/DELETE | `/api/suppliers`, `/api/suppliers/:id` | Supplier CRUD |
| GET/POST/PUT/DELETE | `/api/products`, `/api/products/:id` | Product CRUD (admin writes) |
| GET/POST | `/api/stock`, `/api/stock/:action` | Stock transactions (admin writes) |
| GET/POST | `/api/purchases`, `/api/purchases` | Purchases (admin write) |
| GET | `/api/dashboard` | Dashboard statistics |
| GET | `/api/reports/:type` | `inventory`, `low-stock`, or `purchases` report |
| GET/POST/DELETE | `/api/contact`, `/api/contact/read`, `/api/contact/:id` | Admin contact inbox |
| GET/PUT/DELETE | `/api/users`, `/api/users/:id` | Admin user management |

Send authenticated requests with `Authorization: Bearer <token>`.

## Screenshot

![StockFlow dashboard](frontend/public/hero-dashboard.png)

## Tests

The test suite can run without a live database for authentication middleware coverage:

```powershell
cd backend
npm test
```

Database-backed operations require MySQL/MariaDB and should be verified against a disposable development database.

## Troubleshooting

- **Database connection refused:** verify MySQL is running and `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME`.
- **CORS error:** set `CORS_ORIGIN` to the frontend origin.
- **401 on API calls:** ensure the JWT is present and `JWT_SECRET` is the same across backend restarts.
- **Cannot import SQL on Windows:** run MySQL client in PowerShell and use `-e "source C:/path/database/inventory.sql"` if shell redirection is unavailable.

## Future improvements

- Move from shared route handlers to dedicated controllers/services
- Add comprehensive integration tests with a disposable test database
- Add refresh tokens and email delivery configuration
- Add migrations and seed tooling
- Add CI/CD and deployment configuration
