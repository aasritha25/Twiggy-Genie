import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, Lock, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];

export default function AuthPage({ mode = "login" }) {
  const { login, register, sendEmailOtp, verifyEmailOtp } = useAuth();
  const navigate = useNavigate();

  const [loginMethod, setLoginMethod] = useState("otp"); // "otp" | "password"
  const [otpEmail, setOtpEmail] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", "", "", ""]);
  const [resendTimer, setResendTimer] = useState(0);
  const [infoMsg, setInfoMsg] = useState("");
  const otpRefs = useRef([]);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError("");
    setInfoMsg("");
    setLoading(true);
    try {
      const res = await sendEmailOtp(otpEmail.trim());
      setOtpSent(true);
      setOtpDigits(["", "", "", "", "", ""]);
      setResendTimer(res.resend_after_seconds || 30);
      setInfoMsg(res.message || `OTP sent to ${otpEmail.trim()}`);
      setTimeout(() => otpRefs.current[0]?.focus(), 50);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    const code = otpDigits.join("");
    if (code.length !== 6) {
      setError("Please enter the 6-digit OTP sent to your email.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await verifyEmailOtp(otpEmail.trim(), code);
      navigate("/home");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      pasted.forEach((ch, i) => {
        next[i] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (mode === "login") {
        await login({ identifier, password });
      } else {
        await register({
          full_name: fullName,
          email,
          phone,
          city,
          password,
        });
      }
      navigate("/home");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 grid lg:grid-cols-2">
      {/* Left Hero Photo & Slogan Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-twiggy-charcoal via-zinc-900 to-stone-900 text-white p-10 relative overflow-hidden">
        <div className="z-10">
          <Link to="/" className="inline-flex items-center gap-2.5 font-bold text-2xl">
            <span className="w-10 h-10 rounded-xl bg-twiggy-orange text-white flex items-center justify-center font-black">
              T
            </span>
            <span>
              Twiggy <span className="text-twiggy-orange">Genie</span>
            </span>
          </Link>
        </div>

        <div className="my-6 z-10 space-y-6">
          <div className="relative rounded-3xl overflow-hidden shadow-2xl border border-white/15 aspect-[16/10]">
            <img
              src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1000&q=85"
              alt="Fresh gourmet dishes ready for delivery"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
            <div className="absolute bottom-5 left-6 right-6">
              <span className="inline-block px-3 py-1 rounded-full bg-twiggy-orange/90 text-white text-[11px] font-bold uppercase tracking-wider mb-2">
                AI-Powered Food Delivery
              </span>
              <h2 className="text-2xl xl:text-3xl font-extrabold leading-snug">
                Your Cravings, Understood.
                <br />
                <span className="text-blue-300">Delivered Fast &amp; Safe.</span>
              </h2>
            </div>
          </div>

          <p className="text-stone-300 text-sm leading-relaxed max-w-md">
            Chat or speak in English or Hinglish to discover 120+ restaurants across 6 cities—with
            live ETA and dietary guardrails built in.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-blue-200 z-10">
          <Sparkles className="w-4 h-4 text-twiggy-orange" />
          <span>Twiggy Genie · Smart Food Ordering with Real-Time Tracking</span>
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-md border border-stone-200 p-7 space-y-5">
          <div className="text-center space-y-1">
            <Link
              to="/"
              className="lg:hidden inline-flex items-center gap-2 font-bold text-xl text-twiggy-charcoal"
            >
              <span className="w-8 h-8 rounded-lg bg-twiggy-orange text-white flex items-center justify-center font-black">
                T
              </span>
              Twiggy Genie
            </Link>
            <h1 className="text-xl font-bold text-twiggy-charcoal">
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-xs text-stone-500">
              {mode === "login"
                ? loginMethod === "otp"
                  ? "Sign in securely with a 6-digit OTP sent to your email"
                  : "Sign in with your email or mobile number and password"
                : "Sign up with your name, email, mobile number, location, and password"}
            </p>
          </div>

          {mode === "login" && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("otp");
                  setError("");
                  setInfoMsg("");
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                  loginMethod === "otp"
                    ? "bg-white text-twiggy-orange shadow-sm"
                    : "text-stone-600 hover:text-twiggy-charcoal"
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Email OTP
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMethod("password");
                  setError("");
                  setInfoMsg("");
                }}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                  loginMethod === "password"
                    ? "bg-white text-twiggy-orange shadow-sm"
                    : "text-stone-600 hover:text-twiggy-charcoal"
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                Password
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
              {infoMsg}
            </div>
          )}

          {mode === "login" && loginMethod === "otp" ? (
            !otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition"
                >
                  {loading ? "Sending OTP..." : "Send Email OTP"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex items-center justify-between text-xs text-stone-600 bg-stone-50 px-3 py-2 rounded-lg border border-stone-200">
                  <span className="truncate font-medium">{otpEmail}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setError("");
                      setInfoMsg("");
                    }}
                    className="text-twiggy-orange font-semibold hover:underline ml-2 shrink-0"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-2">
                    Enter 6-digit OTP
                  </label>
                  <div className="grid grid-cols-6 gap-2">
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        autoComplete={idx === 0 ? "one-time-code" : "off"}
                        maxLength={6}
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        className="w-full h-11 text-center text-base font-bold rounded-xl border border-stone-300 focus:outline-none focus:border-twiggy-orange focus:ring-2 focus:ring-blue-200"
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition"
                >
                  {loading ? "Verifying..." : "Verify & Sign In"}
                </button>

                <div className="text-center text-xs text-stone-500">
                  {resendTimer > 0 ? (
                    <span>Resend OTP in {resendTimer}s</span>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleSendOtp}
                      className="text-twiggy-orange font-semibold hover:underline"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </form>
            )
          ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === "register" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Asha Rao"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="asha@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Location</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Email or Mobile Number
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="asha@example.com or 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:border-twiggy-orange"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-twiggy-orange hover:bg-twiggy-orangeDark text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition"
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
          )}

          <p className="text-center text-xs text-stone-600">
            {mode === "login" ? (
              <>
                New to Twiggy Genie?{" "}
                <Link to="/register" className="text-twiggy-orange font-semibold hover:underline">
                  Create an account
                </Link>
              </>
            ) : (
              <>
                Already have an account?{" "}
                <Link to="/login" className="text-twiggy-orange font-semibold hover:underline">
                  Sign in
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
