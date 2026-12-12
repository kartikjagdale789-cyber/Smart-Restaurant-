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
- `GET /api/customer/billing-session` — Returns the active unpaid `BillingSession`, all order rounds (`sessionOrders`), and flattened `allItems` for the caller's `x-table-session`
- `GET /api/customer/orders` — Lists orders belonging strictly to the caller's `x-table-session`
- `GET /api/customer/orders/:orderId` — Returns order details + linked `billingSession`, `sessionOrders` rounds, and combined `allItems` only if `order.tableSessionId` matches the caller's `x-table-session` (`403` otherwise)
- `POST /api/customer/orders/:orderId/pay/razorpay-order` — Initiates a single full-bill Razorpay gateway order across the entire active `BillingSession` (marks `sessionStatus: "PAYMENT_PENDING"`; returns `503` if Razorpay credentials are unconfigured)
- `POST /api/customer/orders/:orderId/pay/cancel-pending` — Safely restores `sessionStatus` from `"PAYMENT_PENDING"` to `"OPEN"` when checkout is dismissed before completion
- `POST /api/customer/orders/:orderId/pay/razorpay-verify` — Verifies HMAC-SHA256 `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` for the caller's `x-table-session`, settles the combined full bill in a single `Payment` transaction, closes `BillingSession` as `"PAID"`, marks all linked orders `"PAID"`, and emits `order:paid`, `staff:order-paid`, and `billing:session-updated`

---

## 9. Staff Order Management Endpoints (Protected — `view_staff_orders` / `verify_orders`)

- `GET /api/staff/orders` — Lists restaurant orders with `status` (`new`, `accepted`, `active`, `preparing`, `ready`, `served`, `history`), `search`, pagination, and live KPI `summary` (`newOrders`, `pendingVerification`, `preparing`, `readyToServe`, `activeTables`)
- `GET /api/staff/orders/:id` — Returns single order with populated `acceptedBy` and `kitchenTicketIds`
- `PATCH /api/staff/orders/:id/accept` — Verifies a `pending_verification` order (`verify_orders`)
- `PATCH /api/staff/orders/:id/reject` — Rejects an order with required `{ reason }` (`verify_orders`)
- `POST /api/staff/orders/:id/send-to-kitchen` — Atomically & idempotently groups items by `KitchenStation`, creates `KitchenTicket` per station, routes unmatched dishes to default fallback station with warning, and notifies KDS via Socket.IO (`verify_orders`)
- `PATCH /api/staff/orders/:id/served` — Marks a `ready` order as `served` while preserving separate `paymentStatus` (`verify_orders`)
- `PATCH /api/staff/orders/:id/priority` — Updates priority (`Normal` | `High` | `Urgent`) across order and active kitchen tickets (`manage_priority`)

---

## 10. Kitchen Stations & KDS Ticket Endpoints (Protected)

### Stations
- `GET /api/kitchen/stations` — Lists active/all stations (auto-seeds 6 default stations on first access; `kitchen_staff` sees only assigned stations) + `unassignedDishes` warnings (`operate_kds`)
- `POST /api/kitchen/stations` — Create station (`manage_stations`)
- `PUT /api/kitchen/stations/:id` — Update station, default flag, prep time, and `assignedEmployees` (`manage_stations`)
- `DELETE /api/kitchen/stations/:id` — Delete station (blocked if default or active tickets exist) (`manage_stations`)

### Tickets
- `GET /api/kitchen/tickets` — Lists tickets (`stationId`, `status`: `ACTIVE` | `NEW` | `ACCEPTED` | `PREPARING` | `READY` | `DELAYED` | `ALL`), triggers server-side delay detection, and strictly restricts `kitchen_staff` to assigned stations (`operate_kds`)
- `GET /api/kitchen/tickets/:id` — Ticket detail (`operate_kds`, station-isolated)
- `PATCH /api/kitchen/tickets/:id/accept` — `NEW` → `ACCEPTED` (`operate_kds`)
- `PATCH /api/kitchen/tickets/:id/start` — `NEW`/`ACCEPTED` → `PREPARING`, sets server `startedAt`, syncs parent order to `preparing` (`operate_kds`)
- `PATCH /api/kitchen/tickets/:id/ready` — `ACCEPTED`/`PREPARING` → `READY`, sets `readyAt`, and promotes parent order to `ready` only when all non-cancelled station tickets are `READY` (`operate_kds`)
- `PATCH /api/kitchen/tickets/:id/cancel` — Cancels ticket and re-evaluates parent order status (`manage_stations`)
- `PATCH /api/kitchen/tickets/:id/priority` — Updates ticket priority (`manage_priority`)

---

## 11. Notifications Endpoints (Protected — `view_notifications`)

- `GET /api/notifications` — Returns notifications scoped to the caller's restaurant, role, and assigned kitchen stations, plus `unreadCount`
- `PATCH /api/notifications/:id/read` — Marks notification read for caller
- `PATCH /api/notifications/read-all` — Marks all visible notifications read for caller

---

## 12. Real-Time Socket.IO Events

Handshake authentication requires either `auth: { token: "<JWT>" }` (staff/kitchen) or `auth: { tableSessionToken: "<token>" }` (customer). Rooms are assigned strictly server-side:

- **Customer Room** (`restaurant:{id}:session:{sessionId}`): `order:placed`, `order:accepted`, `order:rejected`, `order:preparing`, `order:ready`, `order:served`, `order:paid`, `billing:session-updated`
- **Staff Room** (`restaurant:{id}:staff`): `staff:new-order`, `staff:order-accepted`, `staff:order-rejected`, `staff:order-sent-to-kitchen`, `staff:order-preparing`, `staff:order-ready`, `staff:order-served`, `staff:order-delayed`, `staff:order-paid`, `billing:session-updated`
- **Kitchen Station Rooms** (`restaurant:{id}:station:{stationId}` & `restaurant:{id}:kds`): `kitchen:new-ticket`, `kitchen:ticket-accepted`, `kitchen:ticket-started`, `kitchen:ticket-ready`, `kitchen:ticket-cancelled`, `kitchen:ticket-priority`, `kitchen:ticket-delayed`
- **Notifications**: `notification:new`

---

## 13. Phase 4 — POS, Billing, Payments, Refunds & Sales Reports

### POS Endpoints (Protected — `operate_pos`)
- `GET /api/pos/workspace` — Returns tables with `activeBillingSession` (combined rounds, all items, subtotal, discount, GST, grand total), `billingSessions`, open walk-in/table orders, active categories, and orderable menu items
- `GET /api/pos/orders` — Lists POS-eligible orders
- `POST /api/pos/orders` — Creates a table or Walk-In (`tableId: null`) POS order linked to the table's active `BillingSession` (`sendToKitchen` optional)
- `PUT /api/pos/orders/:orderId/items` — Modifies items on unbilled/unpaid orders and recalculates subtotal, tax, service charge, and parent `BillingSession` on backend
- `PATCH /api/pos/orders/:orderId/discount` — Applies fixed/percentage discount (`apply_discount`: Owner/Manager only)
- `PATCH /api/pos/billing-sessions/:sessionId/discount` — Applies fixed/percentage discount across a combined `BillingSession` (`apply_discount`: Owner/Manager only)

### Billing & Invoices (Protected — `operate_pos`)
- `POST /api/billing/orders/:orderId/invoice` — Generates (or idempotently returns) an immutable combined `Invoice` for the order (resolving to its `BillingSession` if linked)
- `POST /api/billing/sessions/:sessionId/invoice` — Generates (or idempotently returns) the single combined GST `Invoice` across all active rounds of a `BillingSession`
- `GET /api/billing/invoices` — Lists invoices (`search`, `paymentStatus`, `from`, `to`, `page`, `limit`)
- `GET /api/billing/invoices/:id` — Returns full invoice snapshot alongside `payments` and `refunds`

### Payments
- `GET /api/payments/gateway-status` — Reports whether Razorpay credentials are configured
- `GET /api/payments` — Lists payment transactions (`method`, `status`, `invoiceId`, `from`, `to`)
- `POST /api/payments/invoices/:invoiceId/record` — Records Cash, UPI, Card, Partial, or Split payments (`{ payments: [{ method, amount, upiReference }] }`) with idempotency and overpayment protection
- `POST /api/payments/invoices/:invoiceId/razorpay/order` — Creates a Razorpay gateway order (returns `503` if unconfigured)
- `POST /api/payments/razorpay/verify` — Verifies HMAC-SHA256 `razorpay_signature` and records online payment
- `POST /api/payments/razorpay/webhook` — Public webhook verifying `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET`

### Refunds
- `GET /api/refunds` — Lists refund audit history (`operate_pos`)
- `POST /api/refunds/payments/:paymentId` — Processes partial or full refund (`process_refund`: Owner/Manager only), rejects excessive amounts, and calls Razorpay Refund API for gateway payments

### Sales Reports (Protected — `view_sales_reports`)
- `GET /api/reports/sales` — Returns `todaySales`, `periodSales`, `netSales`, `cashTotal`, `upiTotal`, `onlineTotal`, `cardTotal`, `totalRefunds`, `pendingPaymentsAmount`, `paidOrdersCount`, `unpaidOrdersCount`, `dailyBreakdown`, `paymentMethodBreakdown`, and `recentAuditLogs`

---

## 14. Phase 5 — Inventory, Recipes, Auto Stock Deduction, Suppliers, Employees & Reservations

### Staff Order Cancellation + Stock Reversal
- `PATCH /api/staff/orders/:id/cancel` — Cancels an order, cancels active kitchen tickets, and atomically reverses previously deducted recipe ingredients (`CANCELLATION_REVERSAL`) (`verify_orders`)

### Inventory Management (Protected — `manage_inventory`)
- `GET /api/inventory/management-overview` — Permission-scoped dashboard KPIs and recent activity feeds (`view_overview`)
- `GET /api/inventory` — Lists ingredients with search, category, status filters, stock valuation, and KPIs
- `POST /api/inventory` — Creates an ingredient with initial stock movement if opening stock > 0
- `GET /api/inventory/:id`, `PUT /api/inventory/:id`, `PATCH /api/inventory/:id/status`, `DELETE /api/inventory/:id`
- `GET /api/inventory/alerts` — Lists `LOW_STOCK` and `OUT_OF_STOCK` ingredients
- `GET /api/inventory/movements`, `GET /api/inventory/:id/history` — Filterable audit log of stock movements
- `POST /api/inventory/:id/stock-in`, `POST /api/inventory/:id/stock-out`, `POST /api/inventory/:id/adjustment`, `POST /api/inventory/:id/wastage` — Atomic non-negative stock operations

### Recipe Management
- `GET /api/recipes`, `GET /api/recipes/:id` — Lists recipes with live estimated ingredient cost & unconfigured dishes (`view_recipes`)
- `POST /api/recipes`, `PUT /api/recipes/:id`, `DELETE /api/recipes/:id` — Enforces unique recipe per `menuItemId`, inventory ownership, unit compatibility, and positive quantities (`manage_recipes`)

### Suppliers & Purchases (Protected — `manage_suppliers`)
- `GET /api/suppliers`, `POST /api/suppliers`, `GET /api/suppliers/:id`, `PUT /api/suppliers/:id`, `PATCH /api/suppliers/:id/status`, `DELETE /api/suppliers/:id`, `GET /api/suppliers/:id/purchases`
- `GET /api/purchases`, `POST /api/purchases`, `GET /api/purchases/:id` — Idempotent purchase recording (`idempotencyKey` + supplier invoice duplicate guard) that atomically increments stock and records `PURCHASE_IN` movements

### Employee Management, Attendance, Shifts & Assignments
- `GET /api/employees`, `POST /api/employees`, `GET /api/employees/:id`, `PUT /api/employees/:id`, `PATCH /api/employees/:id/status`, `PATCH /api/employees/:id/assignments`, `GET /api/employees/activity` (`manage_employees`)
- `GET /api/employees/attendance`, `POST /api/employees/attendance/check-in`, `POST /api/employees/attendance/check-out` — Timezone-aware daily attendance with duplicate check-in prevention (`self_attendance`; managers can manage all staff)
- `GET /api/employees/shifts` (`self_attendance`), `POST /api/employees/shifts`, `PUT /api/employees/shifts/:shiftId`, `DELETE /api/employees/shifts/:shiftId` (`manage_employees`) — Enforces non-overlapping shifts per employee

### Table Reservations (Protected — `manage_reservations`)
- `GET /api/reservations/availability` — Slot availability & seating capacity check in the restaurant's timezone
- `GET /api/reservations`, `POST /api/reservations`, `GET /api/reservations/:id`, `PUT /api/reservations/:id`, `PATCH /api/reservations/:id/status`, `DELETE /api/reservations/:id` — Enforces capacity limits, prevents double-booking overlaps, and safely syncs `available` <-> `reserved` table states without clobbering `occupied` tables
