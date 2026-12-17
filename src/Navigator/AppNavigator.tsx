
import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import LoginScreen from "../screens/LoginScreen";
import CustomerHomeScreen from "../screens/CustomersHomeScreen";
import CategoriesScreen from "../screens/CategoriesScreen";
import CartScreen from "../screens/CartScreen";
import CheckoutScreen from "../screens/CheckoutScreen";
import MyOrdersScreen from "../screens/MyOrdersScreen";
import ProductDetailsScreen from "../screens/ProductDetailsScreen";
import ProfileScreen from "../screens/ProfileScreen";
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
  ProductDetails: { product: Product };
  DealerRegistration: undefined;
  DealerDashboard: undefined;
  DealerProducts: undefined;
  DealerCart: undefined;
  DealerOrders: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Login"
        screenOptions={{ headerShown: false }}
      >
        <Stack.Screen name="Login" component={LoginScreen} />

        <Stack.Screen
          name="CustomerRegistration"
          component={CustomerRegistrationScreen}
        />

        <Stack.Screen name="CustomerHome" component={CustomerHomeScreen} />
        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="Cart" component={CartScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="MyOrders" component={MyOrdersScreen} />
        <Stack.Screen name="Profile" component={ProfileScreen} />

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