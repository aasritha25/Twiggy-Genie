import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Banknote, Building2, CreditCard, ShieldCheck, Smartphone, Zap } from "lucide-react";
import { apiFetch } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";

const PAYMENT_OPTIONS = [
  { id: "UPI", label: "UPI", sub: "GPay, PhonePe, Paytm, BHIM", icon: Smartphone },
  { id: "CARD", label: "Credit / Debit Card", sub: "Visa, Mastercard, RuPay", icon: CreditCard },
  { id: "NET_BANKING", label: "Net Banking", sub: "HDFC, ICICI, SBI, Axis", icon: Building2 },
  { id: "RAZORPAY", label: "Razorpay", sub: "Instant Razorpay Checkout", icon: Zap },
  { id: "COD", label: "Cash on Delivery", sub: "Pay by Cash or UPI at doorstep", icon: Banknote },
];

const UPI_APPS = [
  { id: "PhonePe", label: "PhonePe", badge: "Pe", color: "bg-purple-600" },
  { id: "GPay", label: "Google Pay", badge: "G", color: "bg-blue-500" },
  { id: "Paytm", label: "Paytm UPI", badge: "P", color: "bg-cyan-600" },
  { id: "Navi", label: "Navi UPI", badge: "N", color: "bg-emerald-600" },
  { id: "BHIM", label: "BHIM UPI", badge: "B", color: "bg-indigo-600" },
  { id: "CRED", label: "CRED Pay", badge: "C", color: "bg-slate-800" },
];

const NET_BANKS = [
  { id: "HDFC Bank", label: "HDFC Bank", badge: "HD", color: "bg-blue-700" },
  { id: "ICICI Bank", label: "ICICI Bank", badge: "IC", color: "bg-blue-700" },
  { id: "SBI", label: "State Bank of India", badge: "SB", color: "bg-blue-800" },
  { id: "Axis Bank", label: "Axis Bank", badge: "AX", color: "bg-rose-700" },
  { id: "Kotak", label: "Kotak Mahindra Bank", badge: "KM", color: "bg-red-600" },
  { id: "PNB", label: "Punjab National Bank", badge: "PN", color: "bg-blue-800" },
];

export default function CheckoutPage() {
  const { user } = useAuth();
  const { refreshCart } = useCart();
  const navigate = useNavigate();

  const [preview, setPreview] = useState(null);
  const [address, setAddress] = useState(user?.address || "");
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [selectedUpiApp, setSelectedUpiApp] = useState("PhonePe");
  const [selectedBank, setSelectedBank] = useState("HDFC Bank");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardName, setCardName] = useState("");
  const [upiModalOpen, setUpiModalOpen] = useState(false);
  const [upiPhone, setUpiPhone] = useState(user?.phone || "");
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    apiFetch("/api/orders/preview", { method: "POST", body: JSON.stringify({}) })
      .then(setPreview)
      .catch((err) => setError(err.message));
  }, []);

  const handlePlaceOrder = async () => {
    if (!preview) return;
    setError("");
    setPlacing(true);
    try {
      if (preview.requires_high_value_confirm && !preview.high_value_confirmed) {
        if (!highValueChecked) {
          throw new Error("Please check the high-value (>₹2,000) confirmation box first.");
        }
        await apiFetch("/api/orders/confirm-high-value", {
          method: "POST",
          body: JSON.stringify({ confirmation_id: preview.confirmation_id }),
        });
      }

      const order = await apiFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          confirmation_id: preview.confirmation_id,
          delivery_address: address,
          payment_method: paymentMethod,
        }),
      });
      await refreshCart();
      navigate(`/orders/${order.order_id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setPlacing(false);
    }
  };

  if (error && !preview) {
    return <div className="p-4 rounded-xl bg-red-50 text-red-700 text-sm">{error}</div>;
  }
  if (!preview) return <div className="text-sm text-stone-500">Generating secure order preview...</div>;

  return (
    <div className="max-w-xl mx-auto space-y-4 pb-8">
      {/* Payment Options Header */}
      <div className="bg-white rounded-3xl border border-stone-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate("/cart")}
              className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-700"
              aria-label="Back to cart"
            >
              ←
            </button>
            <div>
              <h1 className="text-lg font-extrabold text-twiggy-charcoal">Payment Options</h1>
              <p className="text-xs text-stone-500">
                {preview.items.reduce((s, i) => s + i.quantity, 0)} item(s) · Total: ₹
                {preview.total_rupees}
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono text-stone-400 hidden sm:inline">
            {preview.confirmation_id}
          </span>
        </div>

        <div className="pt-2 border-t border-stone-100 text-xs space-y-1">
          <div className="font-bold text-twiggy-charcoal">
            {preview.restaurant_name} ·{" "}
            <span className="text-twiggy-orange">Delivery in ~{preview.estimated_eta_minutes} mins</span>
          </div>
          <div className="text-stone-500 truncate">
            {user?.address_label || "Home"} | {address || user?.city}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
          {error}
        </div>
      )}

      {/* Order Summary */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <div className="font-bold text-twiggy-charcoal">{preview.restaurant_name}</div>
        {preview.items.map((it) => (
          <div key={it.dish_id} className="flex justify-between text-sm">
            <span>
              {it.quantity} × {it.name}
            </span>
            <span>₹{it.line_total_rupees}</span>
          </div>
        ))}
        <div className="border-t border-stone-200 pt-2 flex justify-between font-bold">
          <span>Total (incl. taxes &amp; delivery)</span>
          <span>₹{preview.total_rupees}</span>
        </div>
        <p className="text-xs text-stone-500">Estimated Delivery: ~{preview.estimated_eta_minutes} mins</p>
      </div>

      {/* Delivery Address */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <label className="block text-xs font-semibold text-stone-600">Delivery Address</label>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
        />

        {preview.requires_high_value_confirm && (
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              <strong>High-Value Order (&gt; ₹2,000):</strong> I explicitly confirm placing this order
              for ₹{preview.total_rupees}.
            </span>
          </label>
        )}
      </div>

      {/* Payment Options */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3">
        <h2 className="text-sm font-bold text-twiggy-charcoal">Select Payment Method</h2>
        <div className="grid sm:grid-cols-2 gap-2.5">
          {PAYMENT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = paymentMethod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentMethod(opt.id)}
                className={`p-3 rounded-xl border text-left flex items-center gap-3 transition ${
                  active
                    ? "border-twiggy-orange bg-blue-50 ring-2 ring-blue-200"
                    : "border-stone-200 hover:border-blue-300"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? "bg-twiggy-orange text-white" : "bg-stone-100 text-stone-600"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-twiggy-charcoal">{opt.label}</div>
                  <div className="text-[11px] text-stone-500">{opt.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {paymentMethod === "UPI" && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-bold text-stone-600">Select a UPI App</div>
            <div className="rounded-2xl border border-stone-200 divide-y divide-stone-100">
              {UPI_APPS.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => setSelectedUpiApp(app.id)}
                  className={`w-full px-4 py-3 flex items-center justify-between text-left transition ${
                    selectedUpiApp === app.id ? "bg-blue-50" : "hover:bg-stone-50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-8 h-8 rounded-lg ${app.color} text-white text-xs font-extrabold flex items-center justify-center`}
                    >
                      {app.badge}
                    </span>
                    <span className="text-sm font-semibold text-twiggy-charcoal">{app.label}</span>
                  </div>
                  <input
                    type="radio"
                    readOnly
                    checked={selectedUpiApp === app.id}
                    className="w-4 h-4 accent-twiggy-orange"
                  />
                </button>
              ))}
            </div>
          </div>
        )}

        {paymentMethod === "CARD" && (
          <div className="pt-2 space-y-2.5">
            <div className="text-xs font-bold text-stone-600">Enter Card Details</div>
            <div className="p-4 rounded-2xl border border-stone-200 bg-stone-50/60 space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={19}
                value={cardNumber}
                onChange={(e) => setCardNumber(e.target.value)}
                placeholder="Card Number (e.g. 4242 •••• •••• 4242)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:outline-none focus:border-twiggy-orange"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  maxLength={5}
                  value={cardExpiry}
                  onChange={(e) => setCardExpiry(e.target.value)}
                  placeholder="Valid Thru (MM/YY)"
                  className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:outline-none focus:border-twiggy-orange"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={cardCvv}
                  onChange={(e) => setCardCvv(e.target.value)}
                  placeholder="CVV"
                  className="px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:outline-none focus:border-twiggy-orange"
                />
              </div>
              <input
                type="text"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder="Name on Card"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:outline-none focus:border-twiggy-orange"
              />
            </div>
          </div>
        )}

        {paymentMethod === "NET_BANKING" && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-bold text-stone-600">Select a Bank</div>
            <div className="rounded-2xl border border-stone-200 divide-y divide-stone-100">
              {NET_BANKS.map((bank) => (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => setSelectedBank(bank.id)}
                  className={`w-full px-4 py-3 flex items-center justify-between text-left transition ${
                    selectedBank === bank.id ? "bg-blue-50" : "hover:bg-stone-50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-8 h-8 rounded-lg ${bank.color} text-white text-[11px] font-extrabold flex items-center justify-center`}
                    >
                      {bank.badge}
                    </span>
                    <span className="text-sm font-semibold text-twiggy-charcoal">{bank.label}</span>
                  </div>
                  <input
                    type="radio"
                    readOnly
                    checked={selectedBank === bank.id}
                    className="w-4 h-4 accent-twiggy-orange"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={placing}
        onClick={() => {
          if (paymentMethod === "UPI") {
            setUpiPhone(user?.phone || "");
            setUpiModalOpen(true);
          } else {
            handlePlaceOrder();
          }
        }}
        className="w-full py-3.5 rounded-2xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 transition shadow-md"
      >
        <ShieldCheck className="w-4 h-4" />
        {placing
          ? "Processing Payment & Placing Order..."
          : `Pay ₹${preview.total_rupees} via ${
              paymentMethod === "UPI"
                ? selectedUpiApp
                : paymentMethod === "NET_BANKING"
                ? selectedBank
                : PAYMENT_OPTIONS.find((p) => p.id === paymentMethod)?.label || paymentMethod
            }`}
      </button>

      {/* PhonePe / UPI Mobile Payment Modal */}
      {upiModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden">
            <div className="p-5 bg-gradient-to-r from-twiggy-orange to-blue-700 text-white flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-wider text-blue-100 font-bold">
                  {selectedUpiApp} Payment
                </div>
                <div className="text-xl font-extrabold">₹{preview.total_rupees}</div>
              </div>
              <button
                type="button"
                onClick={() => setUpiModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-sm font-bold"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  {selectedUpiApp} Linked Mobile Number
                </label>
                <div className="flex items-center border border-stone-300 rounded-xl overflow-hidden">
                  <span className="px-3 py-2.5 bg-stone-100 text-xs font-bold text-stone-700">
                    +91
                  </span>
                  <input
                    type="tel"
                    value={upiPhone}
                    onChange={(e) => setUpiPhone(e.target.value)}
                    placeholder="9876543210"
                    className="flex-1 px-3 py-2.5 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <a
                href={`upi://pay?pa=twiggygenie@ybl&pn=Twiggy%20Genie&am=${preview.total_rupees}&cu=INR&tn=${encodeURIComponent(
                  `Order ${preview.restaurant_name}`
                )}`}
                className="block w-full text-center py-2.5 rounded-xl border border-blue-500 text-blue-800 hover:bg-blue-50 text-xs font-bold transition"
              >
                Open {selectedUpiApp} App (Mobile UPI Intent)
              </a>

              <p className="text-[11px] text-stone-500 text-center">
                On mobile, tap above to launch {selectedUpiApp}. On desktop, click below once
                payment is approved on your phone.
              </p>

              <button
                type="button"
                disabled={placing}
                onClick={async () => {
                  setUpiModalOpen(false);
                  await handlePlaceOrder();
                }}
                className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-extrabold text-sm shadow-md transition"
              >
                {placing ? "Placing Order..." : `Confirm & Pay ₹${preview.total_rupees}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
