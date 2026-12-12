import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  Clock,
  Flame,
  Receipt,
  Search,
  ShoppingBag,
  Sparkles,
  Tag,
  Utensils,
} from 'lucide-react';
import { CartDrawer } from '../../components/customer/CartDrawer';
import { DishDetailModal } from '../../components/customer/DishDetailModal';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageLoader } from '../../components/ui/Spinner';
import { useToast } from '../../hooks/useToast';
import { customerService } from '../../services/customerService';
import { extractApiError, formatCurrency } from '../../utils/formatters';

function getCartStorageKey(slug, token) {
  return `restaurantos_cart_${slug}_${token}`;
}

export function CustomerMenuPage() {
  const { restaurantSlug, qrToken } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [menuData, setMenuData] = useState(null);
  const [sessionOrders, setSessionOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeCategoryId, setActiveCategoryId] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState('all');

  const [selectedDish, setSelectedDish] = useState(null);
  const [editingCartEntry, setEditingCartEntry] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);

  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem(getCartStorageKey(restaurantSlug, qrToken));
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        getCartStorageKey(restaurantSlug, qrToken),
        JSON.stringify(cartItems)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cartItems, restaurantSlug, qrToken]);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await customerService.getMenu(restaurantSlug, qrToken);
      setMenuData(data);

      try {
        const orders = await customerService.listSessionOrders(restaurantSlug, qrToken);
        setSessionOrders(orders || []);
      } catch {
        setSessionOrders([]);
      }
    } catch (err) {
      setError(
        extractApiError(
          err,
          'Unable to load this table menu. Please scan the latest QR code on your table.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [restaurantSlug, qrToken]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const filteredItems = useMemo(() => {
    const items = menuData?.items || [];
    return items.filter((item) => {
      if (activeCategoryId !== 'all' && item.categoryId?._id !== activeCategoryId) {
        return false;
      }
      if (dietFilter !== 'all' && item.foodType !== dietFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const text = `${item.name} ${item.shortDescription} ${(item.ingredients || []).join(' ')}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [menuData, activeCategoryId, dietFilter, searchQuery]);

  const featuredItems = useMemo(
    () => (menuData?.items || []).filter((item) => item.isFeatured && item.isOrderableNow),
    [menuData]
  );

  const handleConfirmDish = (entry) => {
    if (editingCartEntry) {
      setCartItems((prev) =>
        prev.map((item) =>
          item.cartId === editingCartEntry.cartId ? { ...entry, cartId: item.cartId } : item
        )
      );
      setEditingCartEntry(null);
      toast.success('Cart item updated.');
      return;
    }

    const signature = JSON.stringify({
      menuItemId: entry.menuItemId,
      portionName: entry.portionName,
      spiceLevel: entry.spiceLevel,
      customizations: entry.customizations,
      specialInstructions: entry.specialInstructions,
    });

    setCartItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.signature === signature);
      if (existingIdx >= 0) {
        return prev.map((i, idx) =>
          idx === existingIdx ? { ...i, quantity: i.quantity + entry.quantity } : i
        );
      }
      return [
        ...prev,
        {
          ...entry,
          cartId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          signature,
        },
      ];
    });
    toast.success(`Added ${entry._preview?.name} to cart.`);
  };

  const handleUpdateQuantity = (cartId, nextQty) => {
    if (nextQty <= 0) {
      setCartItems((prev) => prev.filter((i) => i.cartId !== cartId));
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => (i.cartId === cartId ? { ...i, quantity: nextQty } : i))
    );
  };

  const handleRemoveItem = (cartId) => {
    setCartItems((prev) => prev.filter((i) => i.cartId !== cartId));
  };

  const handleEditCartEntry = (entry) => {
    const matchedDish = menuData?.items?.find((i) => i._id === entry.menuItemId);
    if (!matchedDish) return;
    setCartOpen(false);
    setEditingCartEntry(entry);
    setSelectedDish(matchedDish);
  };

  const handleOrderPlaced = (order) => {
    setCartItems([]);
    localStorage.removeItem(getCartStorageKey(restaurantSlug, qrToken));
    setCartOpen(false);
    toast.success(`Order ${order.orderNumber} submitted for staff approval!`);
    navigate(`/menu/${restaurantSlug}/table/${qrToken}/order/${order._id}`);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50">
        <PageLoader label="Opening digital menu..." />
      </div>
    );
  }

  if (error || !menuData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 px-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="h-7 w-7" />
        </div>
        <h1 className="font-display text-xl font-bold text-slate-900">QR Code Unavailable</h1>
        <p className="mt-2 max-w-md text-sm text-slate-600">{error}</p>
      </div>
    );
  }

  const { restaurant, table, categories, offers, activeBillingSession, activeBillingOrders } =
    menuData;
  const currency = restaurant.currency || 'INR';
  const totalCartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const trackingOrderTargetId =
    activeBillingOrders?.[activeBillingOrders.length - 1]?._id || sessionOrders[0]?._id;

  return (
    <div className="min-h-screen bg-stone-50 pb-24">
      {/* Sticky Customer Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            {restaurant.logo ? (
              <img
                src={restaurant.logo}
                alt={restaurant.name}
                className="h-10 w-10 shrink-0 rounded-xl border border-stone-200 object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white">
                <Utensils className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate font-display text-base font-bold text-slate-900">
                {restaurant.name}
              </h1>
              <div className="flex items-center gap-1.5">
                <Badge variant="indigo">Table {table.tableNumber}</Badge>
                <span className="text-xs text-slate-500">{table.section}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {trackingOrderTargetId && (
              <Link
                to={`/menu/${restaurantSlug}/table/${qrToken}/order/${trackingOrderTargetId}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Receipt className="h-4 w-4 text-indigo-600" />
                <span>
                  {activeBillingSession
                    ? `Active Bill (${activeBillingOrders?.length || 1}) · ${formatCurrency(
                        activeBillingSession.grandTotal,
                        currency
                      )}`
                    : 'My Orders'}
                </span>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Cart</span>
              {totalCartCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-amber-500 px-1 text-[11px] font-bold text-slate-950">
                  {totalCartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Search & Diet Filter Bar */}
        <div className="mx-auto max-w-4xl space-y-2.5 px-4 pb-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes, flavors, or ingredients..."
              className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2 pl-9 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'veg', label: 'Veg' },
              { id: 'non_veg', label: 'Non-Veg' },
              { id: 'vegan', label: 'Vegan' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDietFilter(f.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  dietFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'border border-stone-200 bg-white text-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 pt-5">
        {/* Promotional Offers Banner */}
        {offers.length > 0 && (
          <section className="flex gap-3 overflow-x-auto pb-1">
            {offers.map((offer) => (
              <div
                key={offer._id}
                className="min-w-[260px] flex-1 rounded-2xl bg-gradient-to-r from-indigo-600 to-slate-900 p-4 text-white shadow-sm"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                  <Tag className="h-3.5 w-3.5" />
                  Special Offer
                </div>
                <h2 className="mt-1 font-display text-base font-bold">{offer.title}</h2>
                <p className="mt-0.5 text-xs text-slate-200">
                  {offer.description ||
                    (offer.minimumOrderValue > 0
                      ? `Valid on orders above ${formatCurrency(offer.minimumOrderValue, currency)}`
                      : 'Applied automatically at checkout')}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* Category Navigation Pills */}
        <section className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveCategoryId('all')}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              activeCategoryId === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-100'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              onClick={() => setActiveCategoryId(cat._id)}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                activeCategoryId === cat._id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-stone-200 bg-white text-slate-700 hover:bg-stone-100'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </section>

        {/* Featured Section */}
        {activeCategoryId === 'all' && !searchQuery && featuredItems.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-amber-500" />
              <h2 className="font-display text-lg font-bold text-slate-900">Chef&apos;s Featured</h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {featuredItems.slice(0, 4).map((item) => {
                const displayPrice =
                  item.portionSizes?.length > 0
                    ? Math.min(...item.portionSizes.map((p) => p.price))
                    : item.discountedPrice ?? item.price;

                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => {
                      setEditingCartEntry(null);
                      setSelectedDish(item);
                    }}
                    className="flex items-center gap-3.5 rounded-2xl border border-amber-200/80 bg-white p-3 text-left shadow-sm transition-shadow hover:shadow-md"
                  >
                    {item.images?.[0] ? (
                      <img
                        src={item.images[0]}
                        alt={item.name}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                        <Utensils className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <Badge variant="amber">Featured</Badge>
                      <h3 className="mt-1 truncate text-sm font-bold text-slate-900">{item.name}</h3>
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                        {item.shortDescription || item.description}
                      </p>
                      <p className="mt-1.5 text-sm font-bold text-indigo-600">
                        {item.portionSizes?.length > 0 ? 'From ' : ''}
                        {formatCurrency(displayPrice, currency)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Food Listing */}
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold text-slate-900">Menu</h2>
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-slate-500">
              No dishes match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {filteredItems.map((item) => {
                const displayPrice =
                  item.portionSizes?.length > 0
                    ? Math.min(...item.portionSizes.map((p) => p.price))
                    : item.discountedPrice ?? item.price;

                return (
                  <div
                    key={item._id}
                    className={`flex gap-3.5 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs ${
                      !item.isOrderableNow ? 'opacity-65' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-xs border ${
                              item.foodType === 'non_veg'
                                ? 'border-rose-600'
                                : 'border-emerald-600'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                item.foodType === 'non_veg' ? 'bg-rose-600' : 'bg-emerald-600'
                              }`}
                            />
                          </span>
                          {item.isBestseller && <Badge variant="amber">Bestseller</Badge>}
                          {!item.isOrderableNow && <Badge variant="rose">Unavailable</Badge>}
                        </div>

                        <h3 className="mt-1.5 text-base font-bold text-slate-900">{item.name}</h3>
                        <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                          {item.shortDescription || item.description || 'Prepared fresh to order'}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3 w-3 text-orange-500" />
                            {item.spiceLevel}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {item.preparationTime}m
                          </span>
                          {item.allergens?.length > 0 && (
                            <span className="font-medium text-amber-700">
                              Allergens: {item.allergens.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between">
                        <div>
                          <span className="text-sm font-bold text-slate-900">
                            {item.portionSizes?.length > 0 ? 'From ' : ''}
                            {formatCurrency(displayPrice, currency)}
                          </span>
                          {!item.portionSizes?.length &&
                            item.discountedPrice !== null &&
                            item.discountedPrice !== undefined && (
                              <span className="ml-1.5 text-xs text-slate-400 line-through">
                                {formatCurrency(item.price, currency)}
                              </span>
                            )}
                        </div>

                        <Button
                          size="sm"
                          disabled={!item.isOrderableNow}
                          onClick={() => {
                            setEditingCartEntry(null);
                            setSelectedDish(item);
                          }}
                        >
                          {item.isOrderableNow ? '+ Add' : 'Sold Out'}
                        </Button>
                      </div>
                    </div>

                    {item.images?.[0] && (
                      <img
                        src={item.images[0]}
                        alt={item.name}
                        className="h-28 w-28 shrink-0 rounded-xl object-cover"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Mobile Floating Cart Bar */}
      {totalCartCount > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-md px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-indigo-600 px-5 py-3.5 text-white shadow-xl hover:bg-indigo-700"
          >
            <div className="text-left">
              <p className="text-xs font-medium text-indigo-100">
                {totalCartCount} item(s) in cart
              </p>
              <p className="text-sm font-bold">Review &amp; Place Order</p>
            </div>
            <ShoppingBag className="h-5 w-5" />
          </button>
        </div>
      )}

      <DishDetailModal
        isOpen={Boolean(selectedDish)}
        onClose={() => {
          setSelectedDish(null);
          setEditingCartEntry(null);
        }}
        item={selectedDish}
        currency={currency}
        initialSelection={editingCartEntry}
        onConfirm={handleConfirmDish}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        restaurantSlug={restaurantSlug}
        qrToken={qrToken}
        restaurant={restaurant}
        table={table}
        cartItems={cartItems}
        offers={offers}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onEditItem={handleEditCartEntry}
        onOrderPlaced={handleOrderPlaced}
      />
    </div>
  );
}
