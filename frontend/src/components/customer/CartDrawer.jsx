import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { customerService } from '../../services/customerService';
import { extractApiError, formatCurrency } from '../../utils/formatters';
import { Button } from '../ui/Button';

export function CartDrawer({
  isOpen,
  onClose,
  restaurantSlug,
  qrToken,
  restaurant,
  table,
  cartItems,
  offers = [],
  onUpdateQuantity,
  onRemoveItem,
  onEditItem,
  onOrderPlaced,
}) {
  const [selectedOfferId, setSelectedOfferId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [specialInstructions, setSpecialInstructions] = useState('');
  const [validatedSummary, setValidatedSummary] = useState(null);
  const [validating, setValidating] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [checkoutKey] = useState(() => `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    if (!isOpen || cartItems.length === 0) {
      setValidatedSummary(null);
      return;
    }

    let active = true;
    async function validate() {
      setValidating(true);
      setValidationError('');
      try {
        const res = await customerService.validateCart({
          restaurantSlug,
          qrToken,
          offerId: selectedOfferId || null,
          items: cartItems.map((entry) => ({
            menuItemId: entry.menuItemId,
            portionName: entry.portionName,
            spiceLevel: entry.spiceLevel,
            specialInstructions: entry.specialInstructions,
            quantity: entry.quantity,
            customizations: entry.customizations,
          })),
        });
        if (active) setValidatedSummary(res);
      } catch (err) {
        if (active) {
          setValidationError(extractApiError(err, 'Could not validate cart items.'));
        }
      } finally {
        if (active) setValidating(false);
      }
    }

    validate();
    return () => {
      active = false;
    };
  }, [isOpen, cartItems, selectedOfferId, restaurantSlug, qrToken]);

  if (!isOpen) return null;

  const currency = restaurant?.currency || 'INR';

  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) return;
    setPlacing(true);
    setValidationError('');
    try {
      const order = await customerService.placeOrder({
        restaurantSlug,
        qrToken,
        offerId: selectedOfferId || null,
        customerName: customerName.trim(),
        specialInstructions: specialInstructions.trim(),
        idempotencyKey: checkoutKey,
        items: cartItems.map((entry) => ({
          menuItemId: entry.menuItemId,
          portionName: entry.portionName,
          spiceLevel: entry.spiceLevel,
          specialInstructions: entry.specialInstructions,
          quantity: entry.quantity,
          customizations: entry.customizations,
        })),
      });
      onOrderPlaced(order);
    } catch (err) {
      setValidationError(extractApiError(err, 'Unable to place order. Please review your cart.'));
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={onClose} />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Your Order Cart</h2>
              <p className="text-xs text-slate-500">
                {restaurant?.name} · Table {table?.tableNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {cartItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <ShoppingBag className="mb-3 h-10 w-10 text-slate-300" />
              <p className="text-sm font-semibold text-slate-700">Your cart is empty</p>
              <p className="mt-1 text-xs text-slate-500">
                Browse dishes and customize your meal to get started.
              </p>
            </div>
          ) : (
            <>
              {validationError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {validationError}
                </div>
              )}

              <div className="divide-y divide-slate-100">
                {cartItems.map((entry, idx) => {
                  const serverLine = validatedSummary?.validatedItems?.[idx];
                  const lineTotal =
                    serverLine?.lineTotal ??
                    (entry._preview?.unitPrice || 0) * entry.quantity;

                  return (
                    <div key={entry.cartId} className="py-3.5 first:pt-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-900">
                            {serverLine?.name || entry._preview?.name}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {entry.portionName && `Portion: ${entry.portionName} · `}
                            {entry.spiceLevel && `Spice: ${entry.spiceLevel}`}
                          </p>
                          {entry.customizations?.length > 0 && (
                            <p className="mt-0.5 text-xs text-slate-500">
                              {entry.customizations
                                .map((c) => `${c.groupName}: ${c.selectedLabels.join(', ')}`)
                                .join(' · ')}
                            </p>
                          )}
                          {entry.specialInstructions && (
                            <p className="mt-1 text-xs italic text-amber-700">
                              Note: {entry.specialInstructions}
                            </p>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {formatCurrency(lineTotal, currency)}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onEditItem(entry)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                          >
                            <Edit2 className="h-3 w-3" />
                            Customize
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(entry.cartId)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                            Remove
                          </button>
                        </div>

                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(entry.cartId, entry.quantity - 1)}
                            className="p-1.5 text-slate-600 hover:text-slate-900"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[1.75rem] text-center text-xs font-bold">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(entry.cartId, entry.quantity + 1)}
                            className="p-1.5 text-slate-600 hover:text-slate-900"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Offer Selector */}
              {offers.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Tag className="h-3.5 w-3.5 text-amber-600" />
                    Offers &amp; Deals
                  </div>
                  <select
                    value={selectedOfferId}
                    onChange={(e) => setSelectedOfferId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800"
                  >
                    <option value="">Auto-apply best eligible offer</option>
                    {offers.map((offer) => (
                      <option key={offer._id} value={offer._id}>
                        {offer.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Optional Guest Name & Order Instructions */}
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Your Name (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Riya (helps staff address your order)"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Order Note for Staff / Kitchen (optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="e.g. Bring drinks first, extra plates..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Authoritative Totals & Place Order */}
        {cartItems.length > 0 && (
          <div className="border-t border-slate-200 bg-slate-50 px-5 py-4 space-y-3">
            {validating ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Validating prices &amp; offers...
              </div>
            ) : validatedSummary ? (
              <div className="space-y-1.5 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrency(validatedSummary.subtotal, currency)}</span>
                </div>
                {validatedSummary.discount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>
                      Discount (
                      {validatedSummary.appliedOffers?.[0]?.title || 'Offer'})
                    </span>
                    <span>-{formatCurrency(validatedSummary.discount, currency)}</span>
                  </div>
                )}
                {validatedSummary.taxRate > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Estimated Tax ({validatedSummary.taxRate}%)</span>
                    <span>{formatCurrency(validatedSummary.tax, currency)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                  <span>Estimated Total</span>
                  <span>{formatCurrency(validatedSummary.totalAmount, currency)}</span>
                </div>
              </div>
            ) : null}

            <Button
              onClick={handlePlaceOrder}
              loading={placing}
              disabled={validating || Boolean(validationError)}
              className="w-full"
              size="lg"
            >
              <CheckCircle2 className="h-4 w-4" />
              Place Order (Pay Later)
            </Button>
            <p className="text-center text-[11px] text-slate-500">
              Your order will be sent to restaurant staff for verification before kitchen prep.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
