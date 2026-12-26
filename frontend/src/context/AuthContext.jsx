import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { apiFetch, getToken, setToken } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [autoDetectingLocation, setAutoDetectingLocation] = useState(false);
  const autoAttemptedUserRef = useRef(null);

  const refreshProfile = async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiFetch("/api/auth/me");
      setUser(me);
    } catch {
      setToken("");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  // Automatically detect and confirm browser location like Swiggy after login
  useEffect(() => {
    if (!user || user.location_confirmed || user.is_eval_user) return;
    if (autoAttemptedUserRef.current === user.id) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    autoAttemptedUserRef.current = user.id;
    setAutoDetectingLocation(true);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude, accuracy } = pos.coords;
          const geo = await apiFetch("/api/location/reverse-geocode", {
            method: "POST",
            body: JSON.stringify({ lat: latitude, lng: longitude }),
          });
          if (geo?.city) {
            const res = await apiFetch("/api/auth/addresses/confirm", {
              method: "POST",
              body: JSON.stringify({
                lat: latitude,
                lng: longitude,
                accuracy_m: accuracy,
                formatted_address:
                  geo.formatted_address ||
                  [geo.locality, geo.city, geo.state].filter(Boolean).join(", "),
                street: geo.street || "",
                locality: geo.locality || "",
                city: geo.city,
                state: geo.state || "",
                postal_code: geo.postal_code || "",
                country: geo.country || "India",
                label: "Home",
              }),
            });
            if (res?.user) {
              setUser(res.user);
            }
          }
        } catch {
          // If reverse-geocode or city is unsupported, keep default until user picks manually
        } finally {
          setAutoDetectingLocation(false);
        }
      },
      () => {
        setAutoDetectingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, [user]);

  const login = async (payloadOrEmail, maybePassword) => {
    const body =
      typeof payloadOrEmail === "object"
        ? payloadOrEmail
        : { email: payloadOrEmail, password: maybePassword };
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(body),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const register = async (payload) => {
    const res = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  };

  const firebaseLogin = async (idToken) => {
    const res = await apiFetch("/api/auth/firebase-login", {
      method: "POST",
      body: JSON.stringify({ id_token: idToken }),
    });
    setToken(res.token);
    setUser(res.user);
    return res;
  };

  const sendEmailOtp = async (email) => {
    return apiFetch("/api/auth/email-otp/send", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
  };

  const verifyEmailOtp = async (email, otp) => {
    const res = await apiFetch("/api/auth/email-otp/verify", {
      method: "POST",
      body: JSON.stringify({ email, otp }),
    });
    setToken(res.token);
    setUser(res.user);
    return res;
  };

  const confirmDeliveryLocation = async (payload) => {
    const res = await apiFetch("/api/auth/addresses/confirm", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setUser(res.user);
    return res;
  };

  const fetchSavedAddresses = async () => {
    const res = await apiFetch("/api/auth/addresses");
    return res.addresses || [];
  };

  const selectSavedAddress = async (addressId) => {
    const res = await apiFetch(`/api/auth/addresses/${addressId}/select`, {
      method: "POST",
    });
    setUser(res.user);
    return res;
  };

  const deleteSavedAddress = async (addressId) => {
    return apiFetch(`/api/auth/addresses/${addressId}`, {
      method: "DELETE",
    });
  };

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setToken("");
    setUser(null);
  };

  const updateProfile = async (payload) => {
    const updated = await apiFetch("/api/auth/me", {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    setUser(updated);
    return updated;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        autoDetectingLocation,
        login,
        register,
        firebaseLogin,
        sendEmailOtp,
        verifyEmailOtp,
        confirmDeliveryLocation,
        fetchSavedAddresses,
        selectSavedAddress,
        deleteSavedAddress,
        logout,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
