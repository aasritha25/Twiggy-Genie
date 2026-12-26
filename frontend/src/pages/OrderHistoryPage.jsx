import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { apiFetch } from "../api";
import { useCart } from "../context/CartContext";
import { getDishImage } from "../data/foodImages";

function formatOrderDate(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-IN", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function OrderHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reorderingId, setReorderingId] = useState("");
  const [error, setError] = useState("");
  const { addItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch("/api/orders")
      .then((d) => setOrders(d.orders || []))
      .finally(() => setLoading(false));
  }, []);

  const handleReorder = async (order) => {
    setError("");
    setReorderingId(order.order_id);
    try {
      for (const item of order.items || []) {
        await addItem(item.dish_id, item.quantity);
      }
      navigate("/cart");
    } catch (err) {
      setError(err.message || "Unable to reorder items right now.");
    } finally {
      setReorderingId("");
    }
  };

  if (loading) return <div className="text-sm text-stone-500">Loading order history...</div>;

  return (
    <div className="max-w-4xl mx-auto space-y-5 py-2">
      <h1 className="text-2xl font-extrabold text-twiggy-charcoal">Past Orders</h1>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3">
          <p className="text-sm text-stone-600">You haven't placed any orders yet.</p>
          <Link
            to="/restaurants"
            className="inline-block px-5 py-2.5 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-semibold transition"
          >
            Browse Restaurants
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const firstDish = o.items?.[0]?.dish_name || "";
            const thumb = getDishImage(firstDish, o.restaurant_cuisine, o.restaurant_id);
            const itemsSummary = (o.items || [])
              .map((i) => `${i.dish_name} x ${i.quantity}`)
              .join(", ");

            return (
              <div
                key={o.order_id}
                className="bg-white rounded-2xl border border-stone-200 p-5 shadow-sm hover:shadow-md transition space-y-4"
              >
                {/* Top Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex gap-4">
                    <img
                      src={thumb}
                      alt={o.restaurant_name}
                      className="w-28 h-20 rounded-xl object-cover shrink-0 border border-stone-100"
                    />
                    <div className="space-y-1">
                      <h2 className="font-bold text-base text-twiggy-charcoal">
                        {o.restaurant_name}
                      </h2>
                      <p className="text-xs text-stone-500">
                        {o.city || "Hyderabad"}
                      </p>
                      <p className="text-[11px] text-stone-400 font-medium">
                        ORDER #{o.order_id} | {formatOrderDate(o.placed_at)}
                      </p>
                      <Link
                        to={`/orders/${o.order_id}`}
                        className="inline-block pt-1 text-xs font-extrabold text-twiggy-orange hover:underline tracking-wide uppercase"
                      >
                        VIEW DETAILS
                      </Link>
                    </div>
                  </div>

                  {/* Status Right Side */}
                  <div className="flex items-center gap-2 text-xs font-semibold shrink-0">
                    {o.status === "DELIVERED" ? (
                      <>
                        <span className="text-stone-600">
                          Delivered on {formatOrderDate(o.updated_at)}
                        </span>
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      </>
                    ) : o.status === "CANCELLED" ? (
                      <>
                        <span className="text-red-600">Cancelled</span>
                        <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                      </>
                    ) : (
                      <Link
                        to={`/orders/${o.order_id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-twiggy-orange border border-blue-200 hover:bg-blue-100 transition"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {o.status.replaceAll("_", " ")} ·{" "}
                          {o.remaining_eta_minutes ?? o.estimated_eta_minutes} mins
                        </span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Dashed Divider */}
                <div className="border-t border-dashed border-stone-200 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <p className="text-twiggy-charcoal font-medium">{itemsSummary}</p>
                  <p className="text-stone-600 font-semibold shrink-0">
                    Total Paid: <span className="text-twiggy-charcoal font-bold">₹{o.total_rupees}</span>
                  </p>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={reorderingId === o.order_id}
                    onClick={() => handleReorder(o)}
                    className="px-6 py-2 rounded-lg bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-xs font-extrabold uppercase tracking-wider shadow-sm disabled:opacity-50 transition"
                  >
                    {reorderingId === o.order_id ? "Adding..." : "REORDER"}
                  </button>
                  <Link
                    to={`/orders/${o.order_id}`}
                    className="px-6 py-2 rounded-lg border border-twiggy-orange text-twiggy-orange hover:bg-blue-50 text-xs font-extrabold uppercase tracking-wider transition"
                  >
                    {o.status === "DELIVERED" || o.status === "CANCELLED" ? "HELP" : "TRACK ORDER"}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
