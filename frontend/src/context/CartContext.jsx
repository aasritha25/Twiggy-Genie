import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "../api";
import { useAuth } from "./AuthContext";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(null);
  const [cartError, setCartError] = useState("");

  const refreshCart = useCallback(async () => {
    if (!user) {
      setCart(null);
      return;
    }
    try {
      const data = await apiFetch("/api/cart");
      setCart(data);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const modifyCart = async (payload) => {
    setCartError("");
    const data = await apiFetch("/api/cart/items", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setCart(data);
    return data;
  };

  const updateQty = async (dishId, quantity) => {
    setCartError("");
    const data = await apiFetch(`/api/cart/items/${dishId}`, {
      method: "PUT",
      body: JSON.stringify({ quantity }),
    });
    setCart(data);
    return data;
  };

  const removeItem = async (dishId) => {
    setCartError("");
    const data = await apiFetch(`/api/cart/items/${dishId}`, {
      method: "DELETE",
    });
    setCart(data);
    return data;
  };

  const clearCart = async () => {
    setCartError("");
    const data = await apiFetch("/api/cart", { method: "DELETE" });
    setCart(data);
    return data;
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        setCart,
        cartError,
        setCartError,
        refreshCart,
        modifyCart,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}
