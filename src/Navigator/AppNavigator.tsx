
import React, { useEffect, useRef } from "react";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import * as Notifications from "expo-notifications";

import LoginScreen from "../screens/LoginScreen";
import CustomerHomeScreen from "../screens/CustomersHomeScreen";
import CategoriesScreen from "../screens/CategoriesScreen";
import CartScreen from "../screens/CartScreen";
import CheckoutScreen from "../screens/CheckoutScreen";
import MyOrdersScreen from "../screens/MyOrdersScreen";
import ProductDetailsScreen from "../screens/ProductDetailsScreen";
import ProfileScreen from "../screens/ProfileScreen";
import ServiceBookingScreen from "../screens/ServiceBookingScreen";
import DealerRegistrationScreen from "../screens/DealerRegistrationScreen";
import CustomerRegistrationScreen from "../screens/CustomerRegistrationScreen";

import DealerDashboardScreen from "../screens/dealer/DealerDashboardScreen";
import DealerProductsScreen from "../screens/dealer/DealerProductsScreen";
import DealerCartScreen from "../screens/dealer/DealerCartScreen";
import DealerOrdersScreen from "../screens/dealer/DealerOrdersScreen";

export type Product = {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
  category: string;
  description?: string;
  active?: boolean;
};

export type RootStackParamList = {
  Login: undefined;
  CustomerRegistration: undefined;
  CustomerHome: { selectedCategory?: string } | undefined;
  Categories: undefined;
  Cart: undefined;
  Checkout: undefined;
  MyOrders: undefined;
  Profile: undefined;
  ServiceBooking: undefined;
  ProductDetails: { product: Product };
  DealerRegistration: undefined;
  DealerDashboard: undefined;
  DealerProducts: undefined;
  DealerCart: undefined;
  DealerOrders: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export const navigationRef =
  createNavigationContainerRef<RootStackParamList>();

function handleNotificationNavigation(data: any) {
  if (!navigationRef.isReady()) return;

  if (data?.type === "ORDER_STATUS") {
    if (data.orderId) {
      navigationRef.navigate("MyOrders");
    } else {
      navigationRef.navigate("MyOrders");
    }
  }

  if (data?.type === "DEALER_STATUS") {
    navigationRef.navigate("DealerDashboard");
  }
}

export default function AppNavigator() {
  const handledNotificationRef = useRef(false);

  useEffect(() => {
    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        (response) => {
          const data =
            response.notification.request.content.data;

          handleNotificationNavigation(data);
        }
      );

    // Handle notification that opened the app from a closed state.
    Notifications.getLastNotificationResponseAsync().then(
      (response) => {
        if (response && !handledNotificationRef.current) {
          handledNotificationRef.current = true;

          const data =
            response.notification.request.content.data;

          handleNotificationNavigation(data);
        }
      }
    );

    return () => subscription.remove();
  }, []);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />

        <Stack.Screen
          name="CustomerRegistration"
          component={CustomerRegistrationScreen}
        />

        <Stack.Screen
          name="CustomerHome"
          component={CustomerHomeScreen}
        />

        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="Cart" component={CartScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="MyOrders" component={MyOrdersScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="ServiceBooking" component={ServiceBookingScreen} />

        <Stack.Screen
          name="ProductDetails"
          component={ProductDetailsScreen}
        />

        <Stack.Screen
          name="DealerRegistration"
          component={DealerRegistrationScreen}
        />

        <Stack.Screen
          name="DealerDashboard"
          component={DealerDashboardScreen}
        />

        <Stack.Screen
          name="DealerProducts"
          component={DealerProductsScreen}
        />

        <Stack.Screen
          name="DealerCart"
          component={DealerCartScreen}
        />

        <Stack.Screen
          name="DealerOrders"
          component={DealerOrdersScreen}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
