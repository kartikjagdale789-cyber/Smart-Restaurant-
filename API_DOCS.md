# RestaurantOS — Phase 1 API Documentation

Base URL: `http://localhost:5000/api`

All protected endpoints require the HTTP header:
```http
Authorization: Bearer <jwt_token>
```

Standard JSON envelope:
```json
{
  "success": true,
  "message": "Description",
  "data": {}
}
```

Error envelope:
```json
{
  "success": false,
  "message": "Error summary",
  "errors": {
    "fieldName": "Field-specific validation message"
  }
}
```

---

## 1. Health Check

### `GET /api/health`
Public endpoint reporting API and MongoDB connection status.

---

## 2. Authentication Endpoints

### `POST /api/auth/register`
Registers a new **Restaurant Owner** account. Rejects attempts to pass `super_admin` or other privileged roles (`403`).

**Request Body:**
```json
{
  "fullName": "Aarav Sharma",
  "email": "aarav@spicegarden.com",
  "phone": "+919876543210",
  "password": "Password123!"
}
```

**Response (`201 Created`):**
Returns `{ token, user, restaurant: null }`.

---

### `POST /api/auth/login`
Authenticates an active user and returns a JWT access token along with user profile and linked restaurant.

**Request Body:**
```json
{
  "email": "aarav@spicegarden.com",
  "password": "Password123!"
}
```

**Errors:**
- `401 Unauthorized` — Invalid email or password
- `403 Forbidden` — Account is inactive

---

### `POST /api/auth/logout` (Protected)
Increments the user's `tokenVersion` on the server, invalidating existing JWT tokens immediately.

---

### `GET /api/auth/me` (Protected)
Returns the currently authenticated user, granted permissions array, and linked restaurant.

---

### `POST /api/auth/forgot-password`
Accepts `{ "email": "..." }`. Returns explicit `{ emailConfigured: false, status: "pending", message: "..." }` when SMTP environment variables are not configured.

---

## 3. Restaurant Endpoints (Protected)

### `POST /api/restaurants`
Creates a restaurant profile and links it to the owner.
- **Allowed Roles:** `super_admin`, `restaurant_owner`

**Request Body:**
```json
{
  "name": "Spice Garden Bistro",
  "logo": "",
  "email": "contact@spicegarden.com",
  "phone": "+919876543211",
  "address": "42 MG Road",
  "city": "Bengaluru",
  "state": "Karnataka",
  "country": "India",
  "gstNumber": "29ABCDE1234F1Z5",
  "currency": "INR"
}
```

### `GET /api/restaurants/my`
Returns the restaurant associated with the authenticated user (`null` if not yet created).

### `GET /api/restaurants`
Lists all restaurants (`super_admin`) or returns the caller's own restaurant in an array.

### `GET /api/restaurants/:id`
Returns a single restaurant by ID. Rejects cross-tenant access (`403 Forbidden`).

### `PUT /api/restaurants/:id`
Updates restaurant profile fields and nested `settings` (`timezone`, `taxEnabled`, `defaultTaxRate`, `orderNotifications`, `lowStockAlerts`).
- **Allowed Roles:** `super_admin`, `restaurant_owner` (strictly scoped to own restaurant)

---

## 4. User Management Endpoints (Protected)

All endpoints below enforce strict `restaurantId` isolation.

### `POST /api/users`
Creates a staff user inside the caller's restaurant.
- **Permission:** `create_users` (`super_admin`, `restaurant_owner`, `manager`)
- **Assignable Roles:**
  - `restaurant_owner`: `manager`, `waiter`, `cashier`, `kitchen_staff`, `inventory_manager`
  - `manager`: `waiter`, `cashier`, `kitchen_staff`, `inventory_manager`
  - Nobody can assign `super_admin` via this endpoint.

### `GET /api/users`
Lists users scoped to the caller's restaurant along with live summary metrics (`totalEmployees`, `activeEmployees`, `inactiveEmployees`, `totalRegisteredUsers`, `roleBreakdown`).
- **Query Params:** `search`, `role`, `status`, `page`, `limit`
- **Permission:** `view_users`

### `GET /api/users/:id`
Fetches a single user within the same restaurant (`view_users`).

### `PUT /api/users/:id`
Updates staff user fields/role (`update_users`). Prevents self-role changes and equal/higher rank modifications.

### `PATCH /api/users/:id/status`
Activates or deactivates a user (`{ "status": "active" | "inactive" }`).
- **Permission:** `toggle_user_status`
- Prevents self-deactivation and immediately revokes active JWTs when deactivated.

---

## 5. Roles & Permissions Endpoint (Protected)

### `GET /api/roles`
Returns all 7 roles, descriptions, ranks, permission matrix, and assignable roles for the authenticated caller.

---

## 6. Menu & Category Management Endpoints (Protected — `manage_menu`)

### Categories
- `POST /api/categories` — Create category (`name`, `description`, `image`, `displayOrder`, `isActive`)
- `GET /api/categories` — List restaurant categories sorted by `displayOrder` with item counts
- `PUT /api/categories/:id` — Update category
- `DELETE /api/categories/:id` — Delete category (blocked if food items still reference it)

### Food Items
- `POST /api/menu` — Create dish with `portionSizes`, `customizationGroups`, `allergens`, `allergenVerified`, `spiceLevel`, `ingredients`, `kitchenStationId`, `availability`
- `GET /api/menu` — Paginated list with `search`, `categoryId`, `foodType`, `availability`, `featured` filters + summary counts
- `GET /api/menu/:id` — Get single dish details
- `PUT /api/menu/:id` — Update dish
- `PATCH /api/menu/:id/availability` — Update availability status (`available` | `unavailable` | `disabled`) and optional schedule (`scheduleEnabled`, `startTime`, `endTime`)
- `DELETE /api/menu/:id` — Delete dish

### Image Uploads
- `POST /api/uploads/image` — Multipart `image` upload (JPEG/PNG/WEBP/GIF, max 3MB), returns `{ url, path, filename }`

### Deals & Offers
- `POST /api/offers` — Create offer (`percentage`, `fixed`, or `combo`, `minimumOrderValue`, `applicableItems`, `startDate`, `endDate`)
- `GET /api/offers` — List offers scoped to restaurant
- `PUT /api/offers/:id` — Update offer
- `DELETE /api/offers/:id` — Delete offer

---

## 7. Table & QR Endpoints (Protected — `manage_tables`)

- `POST /api/tables` — Create table and auto-generate secure QR token (`super_admin`, `restaurant_owner`, `manager`)
- `GET /api/tables` — List floor tables with `assignedWaiterId` and active order reference
- `PUT /api/tables/:id` — Update table details/status (Waiters may update `status` only)
- `DELETE /api/tables/:id` — Delete table (blocked if active/pending orders exist)
- `GET /api/tables/:id/qr` — Retrieve QR link (`{CLIENT_URL}/menu/{restaurantSlug}/table/{qrToken}`), PNG data URL, and branding metadata
- `POST /api/tables/:id/generate-qr` — Generate fresh QR token and invalidate previous QR & sessions
- `POST /api/tables/:id/revoke-qr` — Revoke table QR and close active sessions

---

## 8. Customer QR Ordering Endpoints (Public, Rate-Limited, Session-Scoped)

- `GET /api/customer/menu/:restaurantSlug/:qrToken` — Validates QR token hash, opens/resumes an active `TableSession`, and returns active menu, categories, offers, and `session.sessionToken`
- `POST /api/customer/cart/validate` — Recomputes authoritative item/portion/customization prices, eligible offer discount, and tax on the backend
- `POST /api/customer/orders` — Requires valid `qrToken` + `x-table-session` header. Blocks unavailable items, ignores client-supplied prices, supports `idempotencyKey`, and creates `Order` with `orderStatus: "pending_verification"` and `paymentStatus: "unpaid"`
- `GET /api/customer/orders` — Lists orders belonging strictly to the caller's `x-table-session`
- `GET /api/customer/orders/:orderId` — Returns order details only if `order.tableSessionId` matches the caller's `x-table-session` (`403` otherwise)
