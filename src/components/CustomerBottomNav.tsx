
import React from "react";
import {
  Text,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { RootStackParamList } from "../Navigator/AppNavigator";
import { useCart } from "../context/CartContext";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type Props = {
  activeTab: "Home" | "Categories" | "Cart" | "MyOrders" | "Profile";
};

export default function CustomerBottomNav({ activeTab }: Props) {
  const navigation = useNavigation<NavigationProp>();
  const insets = useSafeAreaInsets();
  const { totalItems } = useCart();

  const tabs = [
    { name: "Home", label: "Home", icon: "⌂" },
    { name: "Categories", label: "Categories", icon: "▦" },
    { name: "Cart", label: "Cart", icon: "🛒" },
    { name: "MyOrders", label: "My Orders", icon: "📦" },
    { name: "Profile", label: "Profile", icon: "👤" },
  ] as const;

  const handleNavigation = (tab: typeof tabs[number]["name"]) => {
    if (tab === "Home") {
      navigation.navigate("CustomerHome", {
        selectedCategory: "All",
      });
    } else if (tab === "Categories") {
      navigation.navigate("Categories");
    } else if (tab === "Cart") {
      navigation.navigate("Cart");
    } else if (tab === "MyOrders") {
      navigation.navigate("MyOrders");
    } else {
      navigation.navigate("Profile");
    }
  };

  return (
    <View
      style={[
        styles.container,
        { paddingBottom: Math.max(insets.bottom, 8) },
      ]}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.name;

        return (
          <TouchableOpacity
            key={tab.name}
            style={styles.tab}
            onPress={() => handleNavigation(tab.name)}
          >
            <Text style={[styles.icon, isActive && styles.activeText]}>
              {tab.icon}
              {tab.name === "Cart" && totalItems > 0
                ? ` ${totalItems}`
                : ""}
            </Text>

            <Text style={[styles.label, isActive && styles.activeText]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    paddingTop: 10,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  icon: {
    fontSize: 20,
    color: "#718096",
  },
  label: {
    fontSize: 10,
    color: "#718096",
    marginTop: 4,
  },
  activeText: {
    color: "#087F8C",
    fontWeight: "bold",
  },
});
