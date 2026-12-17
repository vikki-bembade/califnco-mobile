
import React from "react";

import AppNavigator from "./src/Navigator/AppNavigator";
import { CartProvider } from "./src/context/CartContext";
import { DealerCartProvider } from "./src/context/DealerCartContext";

export default function App() {
  return (
    <CartProvider>
      <DealerCartProvider>
        <AppNavigator />
      </DealerCartProvider>
    </CartProvider>
  );
}
