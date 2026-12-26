import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Clock, MapPin, Minus, Plus, Receipt, ShoppingBag, Trash2, UtensilsCrossed } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { FOOD_CATEGORIES } from "../data/foodImages";

export default function CartPage() {
  const { user } = useAuth();
  const { cart, updateQty, removeItem, clearCart } = useCart();
  const navigate = useNavigate();

  const [cutleryNeeded, setCutleryNeeded] = useState(false);
  const [cookingNote, setCookingNote] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [showBillDetails, setShowBillDetails] = useState(true);

  if (!cart || !cart.items || cart.items.length === 0) {
    const quickCravings = FOOD_CATEGORIES.filter((c) =>
      ["biryani", "north_indian", "street_food", "desserts"].includes(c.id)
    );

    return (
      <div className="max-w-xl mx-auto py-8 space-y-6">
        <div className="bg-white rounded-3xl border border-stone-200 p-8 sm:p-10 text-center space-y-5 shadow-sm">
          <div className="relative w-32 h-32 mx-auto">
            <img
              src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=320&q=80"
              alt="Fresh food waiting for your cart"
              className="w-32 h-32 rounded-full object-cover border-4 border-blue-50 shadow-md"
            />
            <span className="absolute -bottom-1 -right-1 w-10 h-10 rounded-full bg-twiggy-orange text-white flex items-center justify-center shadow-md border-2 border-white">
              <ShoppingBag className="w-4 h-4" />
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold text-twiggy-charcoal">
              Your Food Cart is empty
            </h1>
            <p className="text-sm text-stone-500 max-w-sm mx-auto">
              You can browse restaurants near you or ask Twiggy Genie to build a meal.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link
              to="/restaurants"
              className="px-6 py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-bold shadow-sm transition"
            >
              See Restaurants Near You
            </Link>
            <Link
              to="/search"
              className="px-5 py-3 rounded-xl border border-stone-200 hover:border-twiggy-orange text-twiggy-charcoal text-sm font-semibold transition"
            >
              Search Dishes
            </Link>
          </div>
        </div>

        {/* Simple Quick Cravings Strip */}
        <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-stone-400 text-center">
            Popular Cravings
          </p>
          <div className="grid grid-cols-4 gap-3">
            {quickCravings.map((cat) => (
              <Link
                key={cat.id}
                to={`/restaurants?cuisine=${encodeURIComponent(cat.cuisine)}`}
                className="group flex flex-col items-center gap-1.5 text-center"
              >
                <img
                  src={cat.image}
                  alt={cat.label}
                  className="w-14 h-14 rounded-full object-cover border border-stone-200 group-hover:border-twiggy-orange group-hover:scale-105 transition"
                />
                <span className="text-xs font-semibold text-stone-600 group-hover:text-twiggy-orange">
                  {cat.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-8">
      {/* Top Gradient Header Card */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-500 via-twiggy-orange to-blue-700 text-white p-5 shadow-md space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-blue-100 font-bold">
                Food Cart
              </div>
              <h1 className="text-lg font-extrabold truncate">{cart.restaurant_name}</h1>
            </div>
          </div>

          <button
            type="button"
            onClick={clearCart}
            className="text-xs font-semibold px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 transition shrink-0"
          >
            Clear Cart
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-50 bg-black/15 rounded-2xl px-3.5 py-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <MapPin className="w-3.5 h-3.5 shrink-0 text-blue-100" />
            <span className="truncate">
              {user?.address_label || "Home"} | {user?.address || user?.city || "Select Location"}
            </span>
          </div>
          {cart.estimated_eta_minutes && (
            <span className="inline-flex items-center gap-1 font-bold text-white shrink-0">
              <Clock className="w-3.5 h-3.5 text-blue-100" /> ~{cart.estimated_eta_minutes} mins
            </span>
          )}
        </div>
      </div>

      {/* Items Card */}
      <div className="bg-white rounded-3xl border border-stone-200 shadow-sm overflow-hidden">
        <div className="divide-y divide-stone-100">
          {cart.items.map((item) => (
            <div key={item.dish_id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`mt-1 w-3.5 h-3.5 rounded-[3px] border-[1.5px] inline-flex items-center justify-center shrink-0 ${
                    item.veg_type === "veg" ? "border-twiggy-orange" : "border-red-600"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      item.veg_type === "veg" ? "bg-emerald-600" : "bg-red-600"
                    }`}
                  />
                </span>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-twiggy-charcoal truncate">{item.name}</div>
                  <div className="text-xs text-stone-500">₹{item.unit_price_rupees} each</div>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="flex items-center border border-twiggy-orange rounded-xl bg-blue-50/40">
                  <button
                    type="button"
                    onClick={() => updateQty(item.dish_id, item.quantity - 1)}
                    className="p-1.5 text-twiggy-orangeDark hover:bg-blue-100 rounded-l-xl"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 text-xs font-extrabold text-blue-900">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.dish_id, item.quantity + 1)}
                    className="p-1.5 text-twiggy-orangeDark hover:bg-blue-100 rounded-r-xl"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="w-14 text-right font-bold text-sm text-twiggy-charcoal">
                  ₹{item.line_total_rupees}
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.dish_id)}
                  className="text-stone-400 hover:text-red-600 transition"
                  aria-label="Remove item"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Cooking Requests & Cutlery */}
        <div className="px-4 py-3 bg-stone-50 border-t border-stone-100 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowNoteInput((v) => !v)}
            className="px-3 py-1.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700 hover:border-blue-400 transition"
          >
            ✎ Cooking requests
          </button>
          <button
            type="button"
            onClick={() => setCutleryNeeded((v) => !v)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition ${
              cutleryNeeded
                ? "border-twiggy-orange bg-blue-50 text-twiggy-orangeDark"
                : "border-stone-200 bg-white text-stone-700"
            }`}
          >
            <UtensilsCrossed className="w-3.5 h-3.5" />
            {cutleryNeeded ? "Cutlery Added" : "Cutlery Needed"}
          </button>
        </div>

        {showNoteInput && (
          <div className="px-4 pb-3 bg-stone-50">
            <input
              type="text"
              value={cookingNote}
              onChange={(e) => setCookingNote(e.target.value)}
              placeholder="e.g. Less spicy, extra napkins..."
              className="w-full px-3 py-2 rounded-xl border border-stone-200 text-xs bg-white focus:outline-none focus:border-twiggy-orange"
            />
          </div>
        )}
      </div>

      {/* Bill Summary Card */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 shadow-sm space-y-3">
        <button
          type="button"
          onClick={() => setShowBillDetails((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-twiggy-orange flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <div className="font-extrabold text-sm text-twiggy-charcoal">
                To Pay ₹{cart.total_rupees}
              </div>
              {cart.delivery_fee_rupees === 0 && (
                <div className="text-[11px] font-semibold text-twiggy-orange">
                  Free delivery unlocked!
                </div>
              )}
            </div>
          </div>
          <span className="text-xs font-semibold text-blue-500">
            {showBillDetails ? "Hide details" : "View details"}
          </span>
        </button>

        {showBillDetails && (
          <div className="pt-3 border-t border-stone-100 space-y-2 text-xs text-stone-600">
            <div className="flex justify-between">
              <span>Item Total</span>
              <span className="font-semibold text-twiggy-charcoal">₹{cart.subtotal_rupees}</span>
            </div>
            <div className="flex justify-between">
              <span>Delivery Fee</span>
              <span className="font-semibold text-twiggy-orange">
                {cart.delivery_fee_rupees === 0 ? "FREE" : `₹${cart.delivery_fee_rupees}`}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Taxes (5% GST)</span>
              <span className="font-semibold text-twiggy-charcoal">₹{cart.taxes_rupees}</span>
            </div>
            <div className="flex justify-between font-extrabold text-sm text-twiggy-charcoal pt-2 border-t border-stone-100">
              <span>Total</span>
              <span>₹{cart.total_rupees}</span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Proceed to Pay Bar */}
      <div className="bg-white rounded-3xl border border-stone-200 p-4 shadow-md flex items-center justify-between gap-4">
        <div>
          <div className="text-lg font-extrabold text-twiggy-charcoal">₹{cart.total_rupees}</div>
          <div className="text-[11px] font-semibold text-twiggy-orange">
            UPI · Card · Net Banking · Razorpay
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/checkout")}
          className="px-8 py-3.5 rounded-2xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-extrabold text-sm shadow-md transition"
        >
          Proceed to Pay
        </button>
      </div>
    </div>
  );
}
