import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Clock, Search, Star, X } from "lucide-react";
import { apiFetch } from "../api";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { FOOD_CATEGORIES, getDishImage, getRestaurantBanner } from "../data/foodImages";

export default function SearchPage() {
  const { user } = useAuth();
  const { addItem } = useCart();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState(searchParams.get("query") || "");
  const [selectedCuisine, setSelectedCuisine] = useState(searchParams.get("cuisine") || "");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState("");
  const [toast, setToast] = useState("");

  const popularCuisines = FOOD_CATEGORIES.filter((c) => c.id !== "all");

  useEffect(() => {
    const q = query.trim();
    const c = selectedCuisine.trim();
    if (!q && !c) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (user?.city) params.set("city", user.city);
        if (q) params.set("query", q);
        if (c) params.set("cuisine", c);
        const data = await apiFetch(`/api/restaurants?${params.toString()}`);
        if (!cancelled) {
          setResults(data.restaurants || []);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedCuisine, user?.city]);

  const handleCuisineClick = (cat) => {
    if (cat.cuisine) {
      const next = selectedCuisine === cat.cuisine ? "" : cat.cuisine;
      setSelectedCuisine(next);
      setQuery("");
      setSearchParams(next ? { cuisine: next } : {});
    } else if (cat.query) {
      setSelectedCuisine("");
      setQuery(cat.query);
      setSearchParams({ query: cat.query });
    }
  };

  const handleClear = () => {
    setQuery("");
    setSelectedCuisine("");
    setSearchParams({});
  };

  const handleAddDish = async (dishId, dishName) => {
    setAddingId(dishId);
    try {
      await addItem(dishId, 1);
      setToast(`${dishName} added to cart`);
      setTimeout(() => setToast(""), 2500);
    } catch (err) {
      setToast(err.message || "Unable to add dish");
      setTimeout(() => setToast(""), 3000);
    } finally {
      setAddingId("");
    }
  };

  const hasActiveSearch = Boolean(query.trim() || selectedCuisine.trim());

  return (
    <div className="max-w-4xl mx-auto pt-6 pb-16 px-2 space-y-8">
      {/* Centered Swiggy-style Search Input */}
      <div className="relative">
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (selectedCuisine) setSelectedCuisine("");
          }}
          placeholder="Search for restaurants and food"
          className="w-full h-12 pl-4 pr-12 rounded-lg border border-stone-300 bg-white text-sm text-twiggy-charcoal placeholder-stone-500 shadow-sm focus:outline-none focus:border-twiggy-orange focus:ring-2 focus:ring-blue-100"
        />
        {hasActiveSearch ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear search"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-stone-500 hover:text-twiggy-charcoal"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <Search className="w-5 h-5 text-stone-500 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
      </div>

      {/* Popular Cuisines Row */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-twiggy-charcoal">Popular Cuisines</h2>
        <div className="flex items-start gap-5 overflow-x-auto pb-2">
          {popularCuisines.map((cat) => {
            const active =
              (cat.cuisine && selectedCuisine === cat.cuisine) ||
              (cat.query && query.toLowerCase() === cat.query.toLowerCase());
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleCuisineClick(cat)}
                className="group flex flex-col items-center gap-2 shrink-0 w-20 focus:outline-none"
              >
                <div
                  className={`w-16 h-16 rounded-full overflow-hidden border-2 transition ${
                    active
                      ? "border-twiggy-orange ring-2 ring-blue-200 scale-105"
                      : "border-stone-200 group-hover:border-twiggy-orange"
                  }`}
                >
                  <img
                    src={cat.image}
                    alt={cat.label}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span
                  className={`text-xs text-center leading-tight ${
                    active ? "font-bold text-twiggy-orange" : "font-medium text-stone-600"
                  }`}
                >
                  {cat.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-twiggy-charcoal text-white text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg">
          {toast}
        </div>
      )}

      {/* Search Results */}
      {hasActiveSearch && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-600">
              {loading
                ? "Searching..."
                : `${results.length} matching restaurant${results.length === 1 ? "" : "s"} in ${
                    user?.city || "your city"
                  }`}
            </h3>
          </div>

          {!loading && results.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-sm text-stone-500">
              No restaurants or dishes matched your search. Try another keyword or cuisine.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {results.map((r) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col"
                >
                  <Link to={`/restaurants/${r.id}`} className="flex gap-3 p-3.5 items-center">
                    <img
                      src={getRestaurantBanner(r.cuisine, r.id)}
                      alt={r.name}
                      className="w-20 h-20 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <h4 className="font-bold text-twiggy-charcoal text-sm truncate">
                        {r.name}
                      </h4>
                      <div className="flex items-center gap-2 text-xs text-stone-600">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                          <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" />
                          {r.rating}
                        </span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {r.eta_minutes ? `${r.eta_minutes} mins` : "25-30 mins"}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 truncate">{r.cuisine}</p>
                    </div>
                  </Link>

                  {r.matching_dishes && r.matching_dishes.length > 0 && (
                    <div className="border-t border-stone-100 px-3.5 py-2.5 bg-stone-50/70 space-y-2">
                      {r.matching_dishes.slice(0, 2).map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={getDishImage(d.name, r.cuisine, r.id)}
                              alt={d.name}
                              className="w-9 h-9 rounded-lg object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-twiggy-charcoal truncate">
                                {d.name}
                              </p>
                              <p className="text-stone-500">₹{d.price}</p>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={addingId === d.id}
                            onClick={() => handleAddDish(d.id, d.name)}
                            className="px-3 py-1 rounded-lg bg-white border border-stone-300 hover:border-twiggy-orange text-twiggy-orange font-bold text-xs shadow-sm disabled:opacity-50 shrink-0"
                          >
                            {addingId === d.id ? "..." : "+ Add"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
