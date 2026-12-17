
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Alert,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";

import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

import { db } from "../firebase/firebase";
import styles from "../styles/CustomersHomeScreen.styles";
import { useCart } from "../context/CartContext";
import CustomerBottomNav from "../components/CustomerBottomNav";

import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../Navigator/AppNavigator";

type Product = {
  id: string;
  name: string;
  price: number;
  imageUrl?: string;
  category: string;
  description?: string;
  active?: boolean;
};

type Props = NativeStackScreenProps<
  RootStackParamList,
  "CustomerHome"
>;

export default function CustomerHomeScreen({
  navigation,
  route,
}: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const { addToCart } = useCart();

  // Fetch active products from Firestore
  useEffect(() => {
    const productsQuery = query(
      collection(db, "products"),
      where("active", "==", true)
    );

    const unsubscribe = onSnapshot(
      productsQuery,
      (snapshot) => {
        const productList: Product[] = snapshot.docs.map((item) => {
          const data = item.data();

          return {
            id: item.id,
            name: data.name ?? "Unnamed Product",
            price: Number(data.price ?? 0),
            imageUrl: data.imageUrl ?? "",
            category: data.category ?? "Other",
            description: data.description ?? "",
            active: data.active,
          };
        });

        setProducts(productList);
        setLoading(false);
      },
      (error) => {
        console.error("Firestore products error:", error);
        setLoading(false);
        Alert.alert("Error", "Unable to load products.");
      }
    );

    return unsubscribe;
  }, []);

  // Handle category selected from Categories screen
  useEffect(() => {
    const category = route.params?.selectedCategory;

    if (category) {
      setSelectedCategory(category);
      setSearch("");

      navigation.setParams({
        selectedCategory: undefined,
      });
    }
  }, [route.params?.selectedCategory, navigation]);

  // Generate categories dynamically from Firestore
  const categories = useMemo(() => {
    const uniqueCategories = Array.from(
      new Set(
        products
          .map((product) => product.category.trim())
          .filter((category) => category.length > 0)
      )
    );

    return ["All", ...uniqueCategories];
  }, [products]);

  // Filter products by search and category
  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.category.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        selectedCategory === "All" ||
        product.category.toLowerCase() === selectedCategory.toLowerCase();

      return matchesSearch && matchesCategory;
    });
  }, [products, search, selectedCategory]);

  // Add product to cart
  const handleAddToCart = (product: Product) => {
    addToCart(product);

    Alert.alert(
      "Added to Cart",
      `${product.name} has been added to your cart.`
    );
  };

  // Open Product Details screen
  const handleProductPress = (product: Product) => {
    navigation.navigate("ProductDetails", {
      product,
    });
  };

  // Product card
  const renderProduct = ({ item }: { item: Product }) => (
    <TouchableOpacity
      style={styles.productCard}
      activeOpacity={0.85}
      onPress={() => handleProductPress(item)}
    >
      {item.imageUrl ? (
        <Image
          source={{ uri: item.imageUrl }}
          style={styles.productImage}
          resizeMode="contain"
        />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.placeholderText}>No Image</Text>
        </View>
      )}

      <Text style={styles.productName} numberOfLines={2}>
        {item.name}
      </Text>

      <Text style={styles.productCategory}>
        {item.category}
      </Text>

      <Text style={styles.productPrice}>
        ₹{item.price.toLocaleString("en-IN")}
      </Text>

      <TouchableOpacity
        style={styles.addButton}
        onPress={() => handleAddToCart(item)}
      >
        <Text style={styles.addButtonText}>Add to Cart</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top"]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>CALIFNCO</Text>
            <Text style={styles.headerSubtitle}>
              Pure water. Better living.
            </Text>
          </View>
        </View>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Text style={styles.searchIcon}>🔍</Text>

          <TextInput
            style={styles.searchInput}
            placeholder="Search water purifiers, filters..."
            placeholderTextColor="#8A94A6"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        {/* Banner */}
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>
            Pure Water for Every Home
          </Text>

          <Text style={styles.bannerDescription}>
            Discover quality water purification products.
          </Text>
        </View>

        {/* Categories */}
        <Text style={styles.sectionTitle}>Categories</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.categoryScroll}
        >
          {categories.map((category) => (
            <TouchableOpacity
              key={category}
              style={[
                styles.categoryButton,
                selectedCategory === category &&
                  styles.selectedCategory,
              ]}
              onPress={() => setSelectedCategory(category)}
            >
              <Text
                style={[
                  styles.categoryText,
                  selectedCategory === category &&
                    styles.selectedCategoryText,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Products */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {selectedCategory === "All"
              ? "Our Products"
              : selectedCategory}
          </Text>

          <Text style={styles.productCount}>
            {filteredProducts.length} products
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#0877C9"
            style={styles.loader}
          />
        ) : filteredProducts.length === 0 ? (
          <Text style={styles.emptyText}>
            No products found.
          </Text>
        ) : (
          <FlatList
            data={filteredProducts}
            renderItem={renderProduct}
            keyExtractor={(item) => item.id}
            numColumns={2}
            scrollEnabled={false}
            columnWrapperStyle={styles.productRow}
            contentContainerStyle={styles.productList}
          />
        )}
      </ScrollView>

      <CustomerBottomNav activeTab="Home" />
    </SafeAreaView>
  );
}
