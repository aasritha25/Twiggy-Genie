import React from "react";
import { Link, useLocation } from "react-router-dom";
import { Clock, ShoppingBag } from "lucide-react";
import { useCart } from "../context/CartContext";

export default function FloatingCartBar() {
  const { cart } = useCart();
  const location = useLocation();

  if (!cart || !cart.items || cart.items.length === 0) return null;
  if (location.pathname === "/cart" || location.pathname === "/checkout") return null;

  const itemCount = cart.items.reduce((sum, it) => sum + it.quantity, 0);

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-4xl z-40">
      <Link
        to="/cart"
        className="bg-twiggy-orange hover:bg-twiggy-orangeDark text-white rounded-xl px-5 py-3.5 shadow-2xl flex items-center justify-between gap-4 transition"
      >
        <div className="flex items-center gap-3 text-sm font-bold">
          <span>
            {itemCount} item{itemCount > 1 ? "s" : ""} added
          </span>
          <span className="text-emerald-100">·</span>
          <span>₹{cart.total_rupees}</span>
          {cart.estimated_eta_minutes && (
            <span className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-emerald-50">
              · <Clock className="w-3.5 h-3.5" /> ETA ~{cart.estimated_eta_minutes} mins
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide">
          <span>VIEW CART</span>
          <ShoppingBag className="w-4 h-4" />
        </div>
      </Link>
    </div>
  );
}
