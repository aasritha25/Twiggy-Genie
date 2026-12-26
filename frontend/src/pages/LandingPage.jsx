import React from "react";
import { Link } from "react-router-dom";
import { Bot, ShieldCheck, Sparkles, Utensils } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-white text-twiggy-charcoal flex flex-col">
      <header className="px-6 py-4 bg-twiggy-charcoal text-white flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-xl">
          <span className="w-9 h-9 rounded-lg bg-twiggy-orange flex items-center justify-center font-black">
            T
          </span>
          <span>
            Twiggy <span className="text-twiggy-orange">Genie</span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          {user ? (
            <Link
              to="/restaurants"
              className="px-4 py-2 rounded-lg bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-semibold"
            >
              Open Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="text-sm font-medium text-stone-200 hover:text-white">
                Login
              </Link>
              <Link
                to="/register"
                className="px-4 py-2 rounded-lg bg-twiggy-orange hover:bg-twiggy-orangeDark text-white text-sm font-semibold"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-6 py-16 grid lg:grid-cols-2 gap-12 items-center">
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-twiggy-orangeDark text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> India AI Open Round 2 · Powered by MCP
          </div>
          <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight">
            Order food naturally with <span className="text-twiggy-orange">Twiggy Genie</span>.
          </h1>
          <p className="text-stone-600 text-lg leading-relaxed">
            Speak or chat in English, Hindi, or Hinglish. Genie searches 120 restaurants and 3,000+ dishes
            across 6 cities while strictly enforcing your dietary preferences, allergen safety, budget, and
            delivery ETA.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to={user ? "/restaurants" : "/register"}
              className="px-6 py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold shadow-sm"
            >
              Start Ordering
            </Link>
            <Link
              to="/login"
              className="px-6 py-3 rounded-xl border border-stone-300 hover:border-twiggy-charcoal font-semibold"
            >
              Sign In
            </Link>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
            <Bot className="w-7 h-7 text-twiggy-orange" />
            <h3 className="font-bold">Right-Side Genie AI</h3>
            <p className="text-sm text-stone-600">
              Multi-turn chat, voice commands, streaming replies, and expandable MCP tool traces.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
            <ShieldCheck className="w-7 h-7 text-twiggy-orange" />
            <h3 className="font-bold">Hardened Guardrails</h3>
            <p className="text-sm text-stone-600">
              Server-enforced allergen blocking, veg/Jain/eggetarian checks, and prompt-injection defense.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-2">
            <Utensils className="w-7 h-7 text-twiggy-orange" />
            <h3 className="font-bold">Remote MCP Server</h3>
            <p className="text-sm text-stone-600">
              Genuine Streamable HTTP MCP endpoint at <code className="text-xs">/mcp</code> with 8 typed tools.
            </p>
          </div>
          <div className="p-5 rounded-2xl bg-twiggy-charcoal text-white space-y-2">
            <Sparkles className="w-7 h-7 text-twiggy-orange" />
            <h3 className="font-bold">Live SSE Tracking</h3>
            <p className="text-sm text-stone-300">
              Real-time order lifecycle updates from PLACED to DELIVERED with Haversine ETA.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
