# RestaurantOS — Phases 1–5

RestaurantOS is a modern, multi-tenant-ready Restaurant Management Web Application built with the MERN stack (**MongoDB, Express.js, React.js, Node.js, Socket.IO**) and **Tailwind CSS**.

### Implemented Phases

- **Phase 1 (Foundation)**:
  - Strictly separated `frontend/` and `backend/` architecture
  - JWT Authentication & bcrypt password hashing
  - 7-Role Hierarchical RBAC & Multi-tenant `restaurantId` isolation
  - Restaurant Profile, Settings, Staff User Management, and Roles & Permissions Matrix
- **Phase 2 (Menu, Tables, QR & Customer Ordering)**:
  - **Menu Management**: Categories, Food Items (portions, customization groups, veg/non-veg/vegan, spice levels, ingredients, allergens, kitchen station assignment), Deals & Offers, and Availability Management
  - **Table & QR System**: Visual floor cards, cryptographic QR tokens (hashed + encrypted in DB), PNG download, branded printable QR sheets, and instant QR revocation/regeneration
  - **Mobile-First Customer QR Ordering**: Separate customer layout (`/menu/:restaurantSlug/table/:qrToken`), customization modal, persistent table-scoped cart, and server-authoritative checkout
- **Phase 3 (Staff Dashboard, KDS, Station Routing & Real-Time Socket.IO)**:
  - **Staff & Waiter Dashboard** (`/staff/*`): Overview KPIs, New/Active/Preparing/Ready/Served/History queues, Accept/Reject (mandatory reason), atomic one-click **SEND TO KITCHEN**, priority management, and Mark Served
  - **Kitchen Station Management** (`/admin/kitchen-stations`): 6 auto-seeded default stations, staff-to-station assignment, fallback warnings, and live ticket counts
  - **Kitchen Display System (KDS)** (`/kds`): Full-screen dark touch display with live clock, server-timestamped elapsed timers, priority indicators, delay alerts, sound toggle, and station-locked access
  - **Real-Time Socket.IO Sync & Notifications**: Authenticated restaurant/station/session rooms, live customer tracking updates, reconnection resync, and persistent notification center
- **Phase 4 (POS, Billing, Invoices, Payments, Refunds & Sales Reports)**:
  - **POS Terminal** (`/pos/terminal`): Table-linked and Walk-In orders, combined single active table bills (`BillingSession`) across all "Order More Dishes" rounds, Manager/Owner discounts, configurable CGST/SGST & Service Charge, bill rounding, and server-calculated totals
  - **Immutable GST Invoices** (`/pos/invoices`): Unique invoice numbers, preserved restaurant & item snapshots across combined order rounds, PDF download (`jsPDF`), and receipt print layout
  - **Multi-Method Payments & Refunds** (`/pos/transactions`): Cash, UPI, Card, Split Payments, Partial Payments with balance tracking, Razorpay gateway + HMAC signature/webhook verification, idempotency protection, and audited full/partial Refunds
  - **Customer Split Bill Calculator**: Equal 2/3/4/5+ friend share calculator with single full-bill checkout on `/menu/:restaurantSlug/table/:qrToken/order/:orderId`
  - **Sales & Billing Dashboard** (`/pos/reports`): Live revenue KPIs, payment method breakdown, daily sales vs refunds Recharts charts, date filters, CSV export, and billing audit logs
- **Phase 5 (Inventory, Recipes, Auto Stock Deduction, Suppliers, Employees & Reservations)**:
  - **Inventory Management** (`/admin/inventory`): Ingredients, atomic Stock In / Stock Out / Adjustment / Wastage, low-stock & out-of-stock alerts, stock valuation, and filterable movement history
  - **Recipe Management** (`/admin/recipes`): Menu-item-linked recipes, compatible unit conversion (`kg`/`gram`, `litre`/`ml`, `piece`, `packet`), estimated ingredient costing, and unconfigured dish tracking
  - **Automatic Stock Deduction**: Idempotent order-confirmation deduction with multi-dish ingredient aggregation, missing-recipe warnings, configurable insufficient-stock policy (`block` / `allow_shortage`), and cancellation stock reversal (`StockConsumption`)
  - **Supplier & Purchase Management** (`/admin/suppliers`): Vendor directory, linked ingredients, and idempotent purchase invoice recording synced atomically to inventory
  - **Employee, Attendance & Shift Management** (`/admin/employees`, `/admin/attendance`, `/admin/shifts`): Linked `User` + `EmployeeProfile`, duplicate-safe daily check-in/out, conflict-free shift scheduling, waiter-table & kitchen-station assignments, and operational activity logs
  - **Table Reservation Management** (`/admin/reservations`): Timezone-aware booking calendar, capacity validation, overlapping reservation prevention, and safe table status integration

---

## Project Folder Structure

```text
restaurant-management/
├── README.md
├── API_DOCS.md
├── .gitignore
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tests/
│   │   └── phase1.test.js
│   └── src/
│       ├── app.js
│       ├── server.js
│       ├── config/
│       │   ├── db.js
│       │   ├── env.js
│       │   └── roles.js
│       ├── controllers/
│       │   ├── authController.js
│       │   ├── restaurantController.js
│       │   ├── roleController.js
│       │   └── userController.js
│       ├── middleware/
│       │   ├── authMiddleware.js
│       │   ├── errorMiddleware.js
│       │   ├── rbacMiddleware.js
│       │   └── validateMiddleware.js
│       ├── models/
│       │   ├── Restaurant.js
│       │   └── User.js
│       ├── routes/
│       │   ├── authRoutes.js
│       │   ├── index.js
│       │   ├── restaurantRoutes.js
│       │   ├── roleRoutes.js
│       │   └── userRoutes.js
│       ├── services/
│       │   ├── authService.js
│       │   ├── restaurantService.js
│       │   └── userService.js
│       ├── utils/
│       │   ├── AppError.js
│       │   ├── asyncHandler.js
│       │   ├── jwt.js
│       │   └── response.js
│       └── validators/
│           ├── authValidator.js
│           ├── restaurantValidator.js
│           └── userValidator.js
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── App.jsx
        ├── main.jsx
        ├── index.css
        ├── assets/
        ├── components/
        │   ├── common/
        │   │   ├── ConfirmDialog.jsx
        │   │   └── UserFormModal.jsx
        │   └── ui/
        │       ├── Badge.jsx
        │       ├── Button.jsx
        │       ├── Card.jsx
        │       ├── EmptyState.jsx
        │       ├── Input.jsx
        │       ├── Modal.jsx
        │       ├── Select.jsx
        │       ├── Spinner.jsx
        │       └── StatCard.jsx
        ├── context/
        │   ├── AuthContext.jsx
        │   └── ToastContext.jsx
        ├── hooks/
        │   ├── useAuth.js
        │   └── useToast.js
        ├── layouts/
        │   ├── AdminLayout.jsx
        │   └── AuthLayout.jsx
        ├── pages/
        │   ├── admin/
        │   │   ├── OverviewPage.jsx
        │   │   ├── RestaurantProfilePage.jsx
        │   │   ├── RolesPermissionsPage.jsx
        │   │   ├── SettingsPage.jsx
        │   │   ├── UnauthorizedPage.jsx
        │   │   └── UsersPage.jsx
        │   └── auth/
        │       ├── ForgotPasswordPage.jsx
        │       ├── LoginPage.jsx
        │       └── RegisterPage.jsx
        ├── routes/
        │   ├── AppRoutes.jsx
        │   └── ProtectedRoute.jsx
        ├── services/
        │   ├── api.js
        │   ├── authService.js
        │   ├── restaurantService.js
        │   ├── roleService.js
        │   └── userService.js
        └── utils/
            ├── formatters.js
            └── roles.js
```

---

## Prerequisites

- **Node.js** v18+ (tested with v24.20.0)
- **npm** v9+
- **MongoDB Atlas** cluster URI (or local MongoDB server for development)

---

## Installation & Setup

### 1. Backend Setup

```bash
cd restaurant-management/backend
npm install
cp .env.example .env
```

Edit `backend/.env` and configure:
- `MONGODB_URI`: Your MongoDB Atlas connection string (or local `mongodb://127.0.0.1:27017/restaurantos`)
- `JWT_SECRET`: A strong random secret key
- `CLIENT_URL`: Frontend URL (default `http://localhost:5173`)
- Optional `SMTP_*` variables for Forgot Password email delivery (without SMTP, Forgot Password explicitly reports pending email configuration)
- Optional Razorpay Online Payment Gateway variables (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) — required only if enabling live Razorpay online payments and refunds; Cash, UPI, Card, Split, and Partial payments work out of the box.

Start the backend:
```bash
npm run dev
```

### 2. Frontend Setup

```bash
cd restaurant-management/frontend
npm install
cp .env.example .env
```

Ensure `frontend/.env` points to your backend API:
```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:
```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Testing

Run the Phase 1–5 backend integration suites (covering auth, RBAC, tenant isolation, menu/QR/ordering, staff/KDS/Socket.IO, POS/GST/payments/refunds, and Phase 5 inventory/recipes/auto-deduction/suppliers/employees/reservations/concurrency):

```bash
cd restaurant-management/backend
npm test
```

Build the frontend production bundle to verify compilation:

```bash
cd restaurant-management/frontend
npm run build
```

---

## Security Highlights

- **No Self-Assigned Super Admin**: Public registration (`POST /api/auth/register`) strictly creates `restaurant_owner` accounts and rejects attempts to pass `super_admin` or staff roles.
- **Role Hierarchy Guards**: Managers cannot create/edit Restaurant Owners or Super Admins; Restaurant Owners cannot assign `super_admin`.
- **Server-Side Logout & Deactivation**: Logging out or deactivating a staff member increments `tokenVersion`, immediately invalidating previously issued JWT tokens.
- **Strict Tenant Isolation**: All restaurant and user queries scope automatically to `req.user.restaurantId` for non-Super Admin accounts.
- **No Sensitive Leaks**: `passwordHash` and `tokenVersion` are excluded at both schema (`select: false`) and serialization (`toJSON`) levels.

---

## API Documentation

See [API_DOCS.md](./API_DOCS.md) for detailed endpoint specifications, request/response examples, and permission requirements.
