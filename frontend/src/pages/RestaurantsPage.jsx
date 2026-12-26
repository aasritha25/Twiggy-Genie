import React, { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Clock, Search, Star } from "lucide-react";
import { apiFetch } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { FOOD_CATEGORIES, getDishImage } from "../data/foodImages";

export default function RestaurantsPage() {
  const { user } = useAuth();
  const { modifyCart } = useCart();
  const [searchParams] = useSearchParams();
  const [restaurants, setRestaurants] = useState([]);
  const [query, setQuery] = useState(searchParams.get("query") || "");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [cuisine, setCuisine] = useState("");
  const [dietFilter, setDietFilter] = useState("nonveg");
  const [allCities, setAllCities] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [isSupportedCity, setIsSupportedCity] = useState(true);
  const [unsupportedMessage, setUnsupportedMessage] = useState("");

  const carouselRef = useRef(null);
  const topChainsRef = useRef(null);

  const fetchRestaurants = async (overrideCuisine, overrideQuery) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const q = overrideQuery !== undefined ? overrideQuery : query;
      const c = overrideCuisine !== undefined ? overrideCuisine : cuisine;
      if (q) params.set("query", q);
      if (c) params.set("cuisine", c);
      if (dietFilter) params.set("diet", dietFilter);
      params.set("open_only", "false");
      if (allCities) params.set("all_cities", "true");
      params.set("limit", "200");
      const data = await apiFetch(`/api/restaurants?${params.toString()}`);
      setRestaurants(data.restaurants || []);
      setIsSupportedCity(data.is_supported_city !== false);
      setUnsupportedMessage(data.message || "");
    } catch {
      setRestaurants([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const qParam = searchParams.get("query") || "";
    const cParam = searchParams.get("cuisine") || "";
    setQuery(qParam);
    if (cParam && cParam !== cuisine) {
      setCuisine(cParam);
      const matched = FOOD_CATEGORIES.find((cat) => cat.cuisine === cParam);
      if (matched) setSelectedCategory(matched.id);
      fetchRestaurants(cParam, qParam);
    } else {
      fetchRestaurants(cuisine, qParam);
    }
  }, [searchParams, user?.city, user?.lat, user?.lng, dietFilter, cuisine, selectedCategory, allCities]);

  const handleCategoryClick = (cat) => {
    setSelectedCategory(cat.id);
    setCuisine(cat.cuisine);
    setQuery(cat.query);
    fetchRestaurants(cat.cuisine, cat.query);
  };

  const scrollCarousel = (dir) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  const scrollTopChains = (dir) => {
    if (!topChainsRef.current) return;
    topChainsRef.current.scrollBy({ left: dir * 360, behavior: "smooth" });
  };

  const handleQuickAdd = async (dishId, dishName) => {
    try {
      await modifyCart({ dish_id: dishId, quantity: 1, operation: "add" });
      setToast(`Added ${dishName} to cart`);
      setTimeout(() => setToast(""), 2500);
    } catch (err) {
      setToast(err.message);
      setTimeout(() => setToast(""), 4000);
    }
  };

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-20 right-6 z-40 px-4 py-2 rounded-xl bg-twiggy-charcoal text-white text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}

      {/* Personalized Food Options Carousel */}
      <section className="pb-6 border-b border-stone-200 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-twiggy-charcoal">
            {user?.full_name ? `${user.full_name.split(" ")[0]}, what's on your mind?` : "What's on your mind?"}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel(-1)}
              className="w-8 h-8 rounded-full bg-stone-200/80 hover:bg-stone-300 flex items-center justify-center text-stone-700"
              aria-label="Scroll left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel(1)}
              className="w-8 h-8 rounded-full bg-stone-200/80 hover:bg-stone-300 flex items-center justify-center text-stone-700"
              aria-label="Scroll right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex items-start gap-6 overflow-x-auto pb-1 scroll-smooth"
        >
          {FOOD_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCategoryClick(cat)}
                className="shrink-0 flex flex-col items-center gap-2 group w-24 focus:outline-none"
              >
                <div
                  className={`w-24 h-24 rounded-full overflow-hidden border-2 transition shadow-sm ${
                    active
                      ? "border-twiggy-orange ring-2 ring-blue-300 scale-105"
                      : "border-transparent group-hover:border-twiggy-orange"
                  }`}
                >
                  <img
                    src={cat.image}
                    alt={cat.label}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-200"
                  />
                </div>
                <span
                  className={`text-xs font-semibold text-center leading-tight ${
                    active ? "text-twiggy-orange font-bold" : "text-stone-700"
                  }`}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Top Restaurant Chains Horizontal Row */}
      {!loading && isSupportedCity && restaurants.length > 0 && (
        <section className="pb-6 border-b border-stone-200 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-twiggy-charcoal">
              Top restaurant chains in {user?.city || "your city"}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollTopChains(-1)}
                className="w-8 h-8 rounded-full bg-stone-200/80 hover:bg-stone-300 flex items-center justify-center text-stone-700"
                aria-label="Scroll top chains left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollTopChains(1)}
                className="w-8 h-8 rounded-full bg-stone-200/80 hover:bg-stone-300 flex items-center justify-center text-stone-700"
                aria-label="Scroll top chains right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={topChainsRef} className="flex gap-5 overflow-x-auto pb-2 scroll-smooth">
            {[...restaurants]
              .sort((a, b) => b.rating - a.rating)
              .slice(0, 8)
              .map((r) => {
                const topDish = (r.matching_dishes || [])[0];
                const banner = getDishImage(topDish?.name, r.cuisine, r.restaurant_id);
                const eta = r.estimated_delivery_minutes ?? topDish?.eta_minutes ?? 25;
                return (
                  <Link
                    key={`top-${r.restaurant_id}`}
                    to={`/restaurants/${r.restaurant_id}`}
                    className="shrink-0 w-64 group space-y-2"
                  >
                    <div className="relative aspect-[16/10] rounded-2xl overflow-hidden shadow-sm group-hover:shadow-md transition">
                      <img
                        src={banner}
                        alt={r.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-twiggy-orange to-blue-700 text-white text-[10px] font-bold shadow">
                        Free delivery
                      </span>
                    </div>
                    <div className="px-0.5 space-y-0.5">
                      <div className="font-bold text-sm text-twiggy-charcoal group-hover:text-twiggy-orange truncate">
                        {r.name}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-twiggy-charcoal">
                        <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center">
                          <Star className="w-2.5 h-2.5 fill-white" />
                        </span>
                        <span>{r.rating}</span>
                        <span className="text-stone-400">•</span>
                        <span>
                          {eta}-{eta + 5} mins
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 truncate">{r.cuisine}</p>
                      <p className="text-[11px] text-stone-400 truncate">{r.city}</p>
                    </div>
                  </Link>
                );
              })}
          </div>
        </section>
      )}

      {loading ? (
        <div className="text-sm text-stone-500 py-8">Loading restaurants...</div>
      ) : !isSupportedCity ? (
        <div className="bg-blue-50 p-8 rounded-2xl border border-blue-300 text-center space-y-3">
          <p className="text-sm font-semibold text-amber-900">
            {unsupportedMessage ||
              "Twiggy is not currently available at this location. Please select a supported delivery city."}
          </p>
          <Link
            to="/location"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-twiggy-orange text-white text-sm font-semibold hover:bg-twiggy-orangeDark"
          >
            Select Supported Delivery City
          </Link>
        </div>
      ) : restaurants.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-stone-200 text-center text-sm text-stone-600">
          No matching open restaurants found. Try another food option or ask Genie!
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold text-twiggy-charcoal">
              {allCities
                ? `All Restaurants (${restaurants.length})`
                : `Restaurants with online food delivery in ${user?.city || "your city"} (${restaurants.length})`}
            </h2>
            <button
              type="button"
              onClick={() => setAllCities((v) => !v)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition ${
                allCities
                  ? "bg-twiggy-orange text-white border-twiggy-orange"
                  : "bg-white text-twiggy-orange border-twiggy-orange hover:bg-blue-50"
              }`}
            >
              {allCities ? `Filter to ${user?.city || "My City"}` : "Show All 120+ Restaurants"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {restaurants.map((r) => {
              const topDish = (r.matching_dishes || [])[0];
              const banner = getDishImage(topDish?.name, r.cuisine, r.restaurant_id);
              const eta = r.estimated_delivery_minutes ?? topDish?.eta_minutes ?? 25;
              return (
                <div key={r.restaurant_id} className="group flex flex-col space-y-2.5">
                  <Link
                    to={`/restaurants/${r.restaurant_id}`}
                    className="block relative aspect-[16/10] rounded-2xl overflow-hidden shadow-sm group-hover:shadow-md transition"
                  >
                    <img
                      src={banner}
                      alt={r.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                    <span
                      className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-white text-[11px] font-bold shadow ${
                        r.is_open_now === false
                          ? "bg-stone-700/90"
                          : "bg-gradient-to-r from-twiggy-orange to-blue-700"
                      }`}
                    >
                      {r.is_open_now === false
                        ? "Closed"
                        : r.price_band <= 2
                        ? "Great Offers"
                        : "Free Delivery"}
                    </span>
                    {topDish && (
                      <div className="absolute bottom-2.5 left-3 right-3 text-white font-extrabold text-sm tracking-tight truncate">
                        {topDish.name} · ₹{topDish.price_rupees}
                      </div>
                    )}
                  </Link>

                  <div className="px-1 space-y-0.5">
                    <Link
                      to={`/restaurants/${r.restaurant_id}`}
                      className="block font-bold text-base text-twiggy-charcoal group-hover:text-twiggy-orange truncate"
                    >
                      {r.name}
                    </Link>
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-twiggy-charcoal">
                      <span className="w-4 h-4 rounded-full bg-emerald-600 text-white inline-flex items-center justify-center">
                        <Star className="w-2.5 h-2.5 fill-white" />
                      </span>
                      <span>{r.rating}</span>
                      <span className="text-stone-400">•</span>
                      <span>
                        {eta}-{eta + 5} mins
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 truncate">
                      {r.cuisine}
                      {r.distance_km != null ? ` · ${r.distance_km} km` : ""}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-stone-400">
                        {r.city} · {r.open_hours} IST
                      </span>
                      {topDish && (
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(topDish.dish_id, topDish.name)}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-blue-50 text-blue-800 hover:bg-twiggy-orange hover:text-white font-semibold transition"
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Explore Every Restaurants Near Me & App Download Strip */}
      <section className="pt-8 space-y-6">
        <div className="space-y-4">
          <h2 className="text-xl font-extrabold text-twiggy-charcoal">
            Explore Every Restaurants Near Me
          </h2>
          <div className="flex flex-wrap gap-4">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setCuisine("");
                setQuery("");
                fetchRestaurants("", "");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="px-6 py-4 rounded-xl bg-white border border-stone-200 hover:border-twiggy-orange text-sm font-semibold text-twiggy-charcoal shadow-sm transition"
            >
              Explore Restaurants Near Me
            </button>
            <button
              type="button"
              onClick={() => {
                setRestaurants((prev) => [...prev].sort((a, b) => b.rating - a.rating));
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="px-6 py-4 rounded-xl bg-white border border-stone-200 hover:border-twiggy-orange text-sm font-semibold text-twiggy-charcoal shadow-sm transition text-center"
            >
              Explore Top Rated
              <br />
              Restaurants Near Me
            </button>
          </div>
        </div>

        <div className="border-t border-stone-300 pt-6 pb-4">
          <div className="bg-slate-100/90 rounded-2xl px-6 py-5 flex flex-wrap items-center justify-between gap-4">
            <p className="text-lg font-extrabold text-twiggy-charcoal">
              For better experience, download the Twiggy Genie app now
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#google-play"
                onClick={(e) => {
                  e.preventDefault();
                  setToast("Twiggy Genie Android app coming soon!");
                  setTimeout(() => setToast(""), 2500);
                }}
                className="bg-black text-white rounded-xl px-4 py-2 flex items-center gap-2.5 hover:opacity-90 transition shadow-sm"
              >
                <span className="text-lg leading-none">▶</span>
                <div className="text-left leading-tight">
                  <div className="text-[9px] uppercase tracking-wider text-stone-300">GET IT ON</div>
                  <div className="text-sm font-bold">Google Play</div>
                </div>
              </a>
              <a
                href="#app-store"
                onClick={(e) => {
                  e.preventDefault();
                  setToast("Twiggy Genie iOS app coming soon!");
                  setTimeout(() => setToast(""), 2500);
                }}
                className="bg-black text-white rounded-xl px-4 py-2 flex items-center gap-2.5 hover:opacity-90 transition shadow-sm"
              >
                <span className="text-lg leading-none"></span>
                <div className="text-left leading-tight">
                  <div className="text-[9px] text-stone-300">Download on the</div>
                  <div className="text-sm font-bold">App Store</div>
                </div>
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
