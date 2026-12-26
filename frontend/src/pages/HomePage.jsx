import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Bot, Clock, MapPin, Search, Utensils } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function HomePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/search?query=${encodeURIComponent(q)}` : "/search");
  };

  return (
    <div className="space-y-8 -m-4 lg:-m-6">
      {/* Hero Banner in Light Blue & Emerald Green */}
      <section className="relative bg-gradient-to-br from-blue-500 via-twiggy-orange to-blue-700 text-white px-6 py-12 lg:py-16 overflow-hidden">
        <div className="max-w-5xl mx-auto text-center space-y-6 relative z-10">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Order food naturally. Discover
            <br className="hidden sm:inline" /> best restaurants.{" "}
            <span className="text-emerald-100">Twiggy Genie it!</span>
          </h1>

          {/* Location Pill + Search Bar */}
          <form
            onSubmit={handleSearch}
            className="max-w-3xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <Link
              to="/location"
              className="sm:w-64 bg-white text-twiggy-charcoal rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 shadow-md hover:bg-blue-50 transition"
            >
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-5 h-5 text-twiggy-orange shrink-0" />
                <span className="text-sm font-semibold truncate">
                  {user?.address || user?.city || "Select Location"}
                </span>
              </div>
              <span className="text-xs text-stone-400">▼</span>
            </Link>

            <div className="flex-1 bg-white rounded-2xl px-4 py-2 flex items-center gap-2 shadow-md">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for restaurant, item or more"
                className="flex-1 text-sm text-twiggy-charcoal py-1.5 focus:outline-none"
              />
              <button
                type="submit"
                className="p-2 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white transition"
                aria-label="Search"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* 3 Feature Cards */}
          <div className="grid md:grid-cols-3 gap-5 pt-4 text-left">
            <Link
              to="/restaurants"
              className="group bg-white text-twiggy-charcoal rounded-3xl p-6 shadow-lg hover:-translate-y-1 transition flex flex-col justify-between min-h-[210px] relative overflow-hidden"
            >
              <div className="space-y-1.5 z-10">
                <h2 className="text-xl font-black tracking-tight">FOOD DELIVERY</h2>
                <p className="text-xs font-semibold text-stone-500 uppercase">
                  From Restaurants
                </p>
                <span className="inline-block mt-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">
                  120+ RESTAURANTS
                </span>
              </div>
              <div className="flex items-end justify-between mt-6 z-10">
                <span className="w-10 h-10 rounded-full bg-twiggy-orange group-hover:bg-twiggy-orangeDark text-white flex items-center justify-center transition">
                  <ArrowRight className="w-5 h-5" />
                </span>
                <img
                  src="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=240&q=80"
                  alt="Food Delivery"
                  className="w-24 h-24 rounded-2xl object-cover shadow-md group-hover:scale-105 transition"
                />
              </div>
            </Link>

            <Link
              to="/genie"
              className="group bg-white text-twiggy-charcoal rounded-3xl p-6 shadow-lg hover:-translate-y-1 transition flex flex-col justify-between min-h-[210px] relative overflow-hidden"
            >
              <div className="space-y-1.5 z-10">
                <h2 className="text-xl font-black tracking-tight">GENIE AI</h2>
                <p className="text-xs font-semibold text-stone-500 uppercase">
                  Smart Chat &amp; Voice
                </p>
                <span className="inline-block mt-1 px-2.5 py-1 rounded-full bg-blue-50 text-twiggy-orangeDark text-[11px] font-bold">
                  ENGLISH · HINGLISH
                </span>
              </div>
              <div className="flex items-end justify-between mt-6 z-10">
                <span className="w-10 h-10 rounded-full bg-twiggy-orange group-hover:bg-blue-500 text-white flex items-center justify-center transition">
                  <Bot className="w-5 h-5" />
                </span>
                <img
                  src="https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=240&q=80"
                  alt="Genie AI"
                  className="w-24 h-24 rounded-2xl object-cover shadow-md group-hover:scale-105 transition"
                />
              </div>
            </Link>

            <Link
              to="/orders"
              className="group bg-white text-twiggy-charcoal rounded-3xl p-6 shadow-lg hover:-translate-y-1 transition flex flex-col justify-between min-h-[210px] relative overflow-hidden"
            >
              <div className="space-y-1.5 z-10">
                <h2 className="text-xl font-black tracking-tight">LIVE TRACKING</h2>
                <p className="text-xs font-semibold text-stone-500 uppercase">
                  Real-Time ETA &amp; Status
                </p>
                <span className="inline-block mt-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">
                  INSTANT SSE UPDATES
                </span>
              </div>
              <div className="flex items-end justify-between mt-6 z-10">
                <span className="w-10 h-10 rounded-full bg-twiggy-orange group-hover:bg-twiggy-orangeDark text-white flex items-center justify-center transition">
                  <Clock className="w-5 h-5" />
                </span>
                <img
                  src="https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=240&q=80"
                  alt="Live Tracking"
                  className="w-24 h-24 rounded-2xl object-cover shadow-md group-hover:scale-105 transition"
                />
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick CTA Strip */}
      <section className="max-w-5xl mx-auto px-6 pb-8">
        <div className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-500 flex items-center justify-center">
              <Utensils className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-twiggy-charcoal">
                Ready to explore {user?.city || "your city"}?
              </h3>
              <p className="text-xs text-stone-500">
                Browse veg, non-veg, Jain, North Indian, Chinese, Street Food, and Desserts.
              </p>
            </div>
          </div>
          <Link
            to="/restaurants"
            className="px-5 py-2.5 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-semibold flex items-center gap-2 transition"
          >
            Browse Restaurants <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
