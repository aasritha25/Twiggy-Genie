import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppShell from "./components/AppShell";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CartProvider } from "./context/CartContext";
import AuthPage from "./pages/AuthPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import GeniePage from "./pages/GeniePage";
import HomePage from "./pages/HomePage";
import LandingPage from "./pages/LandingPage";
import LocationPage from "./pages/LocationPage";
import MenuPage from "./pages/MenuPage";
import OrderHistoryPage from "./pages/OrderHistoryPage";
import OrderTrackingPage from "./pages/OrderTrackingPage";
import ProfilePage from "./pages/ProfilePage";
import ProfileSetupPage from "./pages/ProfileSetupPage";
import RestaurantsPage from "./pages/RestaurantsPage";
import SearchPage from "./pages/SearchPage";

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm text-stone-500">Loading Twiggy Genie...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function HomeOrLanding() {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm text-stone-500">Loading Twiggy Genie...</div>;
  return user ? <Navigate to="/home" replace /> : <LandingPage />;
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeOrLanding />} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />

            <Route
              element={
                <ProtectedRoute>
                  <AppShell />
                </ProtectedRoute>
              }
            >
              <Route path="/home" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/restaurants" element={<RestaurantsPage />} />
              <Route path="/restaurants/:id" element={<MenuPage />} />
              <Route path="/genie" element={<GeniePage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/orders" element={<OrderHistoryPage />} />
              <Route path="/orders/:id" element={<OrderTrackingPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/profile-setup" element={<ProfileSetupPage />} />
              <Route path="/location" element={<LocationPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  );
}
