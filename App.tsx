
import React, { useEffect } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

import AppNavigator from "./src/Navigator/AppNavigator";
import { CartProvider } from "./src/context/CartContext";
import { DealerCartProvider } from "./src/context/DealerCartContext";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export default function App() {
  useEffect(() => {
    if (Platform.OS === "android") {
      Notifications.setNotificationChannelAsync("default", {
        name: "Default",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#087ECA",
      });
    }
  }, []);

  return (
    <CartProvider>
      <DealerCartProvider>
        <AppNavigator />
      </DealerCartProvider>
    </CartProvider>
  );
}
