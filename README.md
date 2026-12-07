# RestaurantOS — Phase 1 & Phase 2

RestaurantOS is a modern, multi-tenant-ready Restaurant Management Web Application built with the MERN stack (**MongoDB, Express.js, React.js, Node.js**) and **Tailwind CSS**.

### Implemented Phases

- **Phase 1 (Foundation)**:
  - Strictly separated `frontend/` and `backend/` architecture
  - JWT Authentication & bcrypt password hashing
  - 7-Role Hierarchical RBAC & Multi-tenant `restaurantId` isolation
  - Restaurant Profile, Settings, Staff User Management, and Roles & Permissions Matrix
- **Phase 2 (Menu, Tables, QR & Customer Ordering)**:
  - **Menu Management**: Categories, Food Items (portions, customization groups, veg/non-veg/vegan, spice levels, ingredients, allergens, kitchen station assignment), Deals & Offers (percentage, fixed, combo), and Availability Management (instant toggle + optional time schedule)
  - **Image Uploads**: Local multer image upload endpoint (`/api/uploads/image`) with instant UI preview + URL support
  - **Table & QR System**: Visual floor cards, waiter assignment, table statuses, auto-generated cryptographic QR tokens (hashed + encrypted in DB), PNG download, branded printable QR sheets, and instant QR revocation/regeneration
  - **Mobile-First Customer QR Ordering**: Separate customer layout (`/menu/:restaurantSlug/table/:qrToken`), category navigation, search & diet filters, allergen warnings, customization modal, persistent table-scoped cart, server-authoritative checkout pricing, and Order Confirmation & Tracking (`/menu/:restaurantSlug/table/:qrToken/order/:orderId`) with initial status **Pending Staff Approval**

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

Run the Phase 1 & Phase 2 backend integration suites (covers auth, RBAC, tenant isolation, categories, menu items, portions, allergens, offers, tables, QR token security, cart price protection, table session isolation, and order creation):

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
