import React, { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ClipboardList,
  Home,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  User as UserIcon,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import FloatingCartBar from "./FloatingCartBar";
import GenieSidebar from "./GenieSidebar";

export default function AppShell() {
  const { user, logout, autoDetectingLocation } = useAuth();
  const { cart } = useCart();
  const location = useLocation();
  const navigate = useNavigate();
  const [genieOpen, setGenieOpen] = useState(false);
  const [showGreetingBubble, setShowGreetingBubble] = useState(true);
  const [navSearch, setNavSearch] = useState("");

  const cartCount = (cart?.items || []).reduce((acc, it) => acc + it.quantity, 0);
  const isFullGeniePage = location.pathname === "/genie";

  const navItems = [
    { to: "/home", label: "Home", icon: Home },
    { to: "/restaurants", label: "Restaurants", icon: Store },
    { to: "/orders", label: "Orders", icon: ClipboardList },
    { to: "/profile", label: "Profile", icon: UserIcon },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-stone-50">
      {/* Top Navbar */}
      <header className="h-16 bg-twiggy-charcoal text-white px-4 lg:px-6 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-6">
          <Link to="/home" className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <span className="w-8 h-8 rounded-lg bg-twiggy-orange flex items-center justify-center text-white font-black">
              T
            </span>
            <span>
              Twiggy <span className="text-twiggy-orange">Genie</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-twiggy-orange text-white"
                      : "text-stone-300 hover:text-white hover:bg-white/10"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = navSearch.trim();
              navigate(q ? `/search?query=${encodeURIComponent(q)}` : "/search");
            }}
            className="hidden sm:flex items-center bg-white/10 border border-white/15 rounded-full px-3 py-1 text-xs focus-within:border-twiggy-orange"
          >
            <Search className="w-3.5 h-3.5 text-stone-300 mr-1.5" />
            <input
              type="text"
              value={navSearch}
              onFocus={() => {
                if (location.pathname !== "/search") {
                  navigate("/search");
                }
              }}
              onChange={(e) => setNavSearch(e.target.value)}
              placeholder="Search restaurants or food..."
              className="bg-transparent text-white placeholder-stone-300 focus:outline-none w-40 lg:w-48"
            />
          </form>
          {user && (
            <Link
              to="/location"
              className="hidden sm:inline-flex items-center gap-1.5 text-xs text-stone-200 bg-white/10 hover:bg-white/15 px-3 py-1.5 rounded-full transition"
              title={user.address || "Set delivery location"}
            >
              <MapPin className="w-3.5 h-3.5 text-twiggy-orange" />
              <span className="max-w-[160px] truncate">
                {autoDetectingLocation
                  ? "Detecting location..."
                  : user.location_confirmed && user.address
                    ? user.locality
                      ? `${user.locality}, ${user.city}`
                      : `${user.address_label || "Home"}: ${user.city}`
                    : `Set location (${user.city})`}
              </span>
            </Link>
          )}
          <button
            type="button"
            onClick={logout}
            title="Logout"
            className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10"
          >
            <LogOut className="w-4 h-4" />
          </button>
          {!isFullGeniePage && (
            <button
              type="button"
              onClick={() => setGenieOpen((v) => !v)}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-semibold border transition ${
                genieOpen
                  ? "bg-twiggy-orange text-white border-twiggy-orange shadow-sm"
                  : "bg-white text-twiggy-charcoal border-twiggy-orange hover:bg-blue-50"
              }`}
            >
              <span>Ask Genie</span>
              <Sparkles className={`w-4 h-4 ${genieOpen ? "text-white" : "text-twiggy-orange"}`} />
            </button>
          )}
        </div>
      </header>

      {/* Mobile Nav */}
      <div className="md:hidden flex items-center justify-around bg-white border-b border-stone-200 py-2 px-2">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium ${
                isActive ? "bg-blue-50 text-twiggy-orange" : "text-stone-600"
              }`
            }
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </NavLink>
        ))}
      </div>

      {/* Main Content + Right-Side Genie Chatbot */}
      <div className="flex-1 flex overflow-hidden relative h-[calc(100vh-4rem)]">
        <main className="flex-1 overflow-y-auto p-4 lg:p-6">
          <Outlet />
          <FloatingCartBar />
        </main>

        {/* Bottom-Left Floating Cart Box */}
        {location.pathname !== "/cart" && (
          <Link
            to="/cart"
            className="fixed bottom-5 left-5 z-40 flex items-center gap-2 px-4 py-3 rounded-2xl bg-white hover:bg-blue-50 text-twiggy-charcoal border border-stone-200 shadow-xl font-bold text-sm transition"
          >
            <ShoppingBag className="w-4 h-4 text-twiggy-orange" />
            <span>Cart</span>
            <span className="px-2 py-0.5 rounded-full bg-twiggy-orange text-white text-xs font-extrabold">
              {cartCount}
            </span>
          </Link>
        )}

        {/* Bottom-Right Floating Ask Genie Widget */}
        {!isFullGeniePage && !genieOpen && (
          <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-2.5">
            {showGreetingBubble && (
              <div className="bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-xl max-w-xs flex items-start gap-3 border border-white/10">
                <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                <p className="text-xs leading-relaxed">
                  Hi, I can help you find restaurants, check ETAs, or place an order!
                </p>
                <button
                  type="button"
                  onClick={() => setShowGreetingBubble(false)}
                  className="text-stone-400 hover:text-white text-sm leading-none"
                  aria-label="Dismiss greeting"
                >
                  ×
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setShowGreetingBubble(false);
                setGenieOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-twiggy-orange to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white font-bold text-sm shadow-2xl transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ask Genie</span>
            </button>
          </div>
        )}

        {/* Floating Bottom-Right Genie Chat Popup */}
        {!isFullGeniePage && genieOpen && (
          <div className="fixed bottom-5 right-5 z-50 w-[390px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[calc(100vh-6rem)] rounded-2xl shadow-2xl border border-stone-200 overflow-hidden bg-white flex flex-col">
            <GenieSidebar
              fullWidth
              onClose={() => {
                setShowGreetingBubble(false);
                setGenieOpen(false);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
