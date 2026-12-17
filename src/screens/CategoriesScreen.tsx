
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

import { db } from "../firebase/firebase";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../Navigator/AppNavigator";
import CustomerBottomNav from "../components/CustomerBottomNav";

type Props = NativeStackScreenProps<RootStackParamList, "Categories">;

type CategoryItem = {
  name: string;
  count: number;
};

export default function CategoriesScreen({ navigation }: Props) {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const productsQuery = query(
      collection(db, "products"),
      where("active", "==", true)
    );

    const unsubscribe = onSnapshot(
      productsQuery,
      (snapshot) => {
        const categoryMap = new Map<string, number>();

        snapshot.docs.forEach((item) => {
          const category = String(
            item.data().category ?? "Other"
          ).trim();

          categoryMap.set(
            category,
            (categoryMap.get(category) ?? 0) + 1
          );
        });

        const categoryList = Array.from(
          categoryMap,
          ([name, count]) => ({ name, count })
        ).sort((a, b) => a.name.localeCompare(b.name));

        setCategories(categoryList);
        setLoading(false);
      },
      (error) => {
        console.error("Category loading error:", error);
        setLoading(false);
        Alert.alert("Error", "Unable to load categories.");
      }
    );

    return unsubscribe;
  }, []);

  const handleCategoryPress = (category: string) => {
    navigation.navigate("CustomerHome", {
      selectedCategory: category,
    });
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#F4F7FC" }}
      edges={["top"]}
    >
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Text
          style={{
            fontSize: 26,
            fontWeight: "bold",
            color: "#17324D",
          }}
        >
          Categories
        </Text>

        <Text style={{ color: "#7B8794", marginTop: 6 }}>
          Explore products by category
        </Text>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#0877C9"
            style={{ marginTop: 40 }}
          />
        ) : categories.length === 0 ? (
          <Text style={{ marginTop: 30, color: "#718096" }}>
            No categories available.
          </Text>
        ) : (
          <View style={{ marginTop: 25 }}>
            {categories.map((category) => (
              <TouchableOpacity
                key={category.name}
                onPress={() => handleCategoryPress(category.name)}
                style={{
                  backgroundColor: "#FFFFFF",
                  padding: 20,
                  borderRadius: 12,
                  marginBottom: 14,
                  borderWidth: 1,
                  borderColor: "#E1E8F0",
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <View>
                  <Text
                    style={{
                      fontSize: 17,
                      fontWeight: "bold",
                      color: "#17324D",
                    }}
                  >
                    {category.name}
                  </Text>

                  <Text style={{ color: "#718096", marginTop: 5 }}>
                    {category.count} products
                  </Text>
                </View>

                <Text style={{ fontSize: 22, color: "#0877C9" }}>
                  →
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      <CustomerBottomNav activeTab="Categories" />
    </SafeAreaView>
  );
}
