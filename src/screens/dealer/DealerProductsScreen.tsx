
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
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

import { db } from "../../firebase/firebase";
import {
  DealerProduct,
  useDealerCart,
} from "../../context/DealerCartContext";

type Product = DealerProduct & {
  active: boolean;
};

export default function DealerProductsScreen({ navigation }: any) {
  const [products, setProducts] = useState<Product[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { cartItems, addToCart, totalItems } = useDealerCart();

  useEffect(() => {
    const productsQuery = query(
      collection(db, "products"),
      where("active", "==", true)
    );

    const unsubscribe = onSnapshot(
      productsQuery,
      (snapshot) => {
        const productList = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as Product[];

        setProducts(productList);
        setLoading(false);
        setError("");
      },
      (err) => {
        console.error("Dealer products error:", err);
        setError(err.message);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const getQuantity = (productId: string) => quantities[productId] || 1;

  const increaseQuantity = (product: Product) => {
    const currentQuantity = getQuantity(product.id);
    const cartQuantity =
      cartItems.find((item) => item.product.id === product.id)?.quantity || 0;

    if (currentQuantity + cartQuantity >= product.stock) {
      Alert.alert("Stock limit", "You cannot add more than the available stock.");
      return;
    }

    setQuantities((previous) => ({
      ...previous,
      [product.id]: currentQuantity + 1,
    }));
  };

  const decreaseQuantity = (productId: string) => {
    setQuantities((previous) => ({
      ...previous,
      [productId]: Math.max(1, (previous[productId] || 1) - 1),
    }));
  };

  const handleAddToCart = (product: Product) => {
    const quantity = getQuantity(product.id);

    if (product.stock <= 0) {
      Alert.alert("Out of stock", "This product is currently unavailable.");
      return;
    }

    if (!product.dealerPrice || product.dealerPrice <= 0) {
      Alert.alert(
        "Price unavailable",
        "Please contact the administrator for the wholesale price."
      );
      return;
    }

    const existingQuantity =
      cartItems.find((item) => item.product.id === product.id)?.quantity || 0;

    if (existingQuantity + quantity > product.stock) {
      Alert.alert(
        "Stock limit",
        `Only ${product.stock - existingQuantity} more units can be added.`
      );
      return;
    }

    addToCart(product, quantity);

    Alert.alert(
      "Added to bulk cart",
      `${product.name} (${quantity} units) added successfully.`
    );

    setQuantities((previous) => ({
      ...previous,
      [product.id]: 1,
    }));
  };

  const renderProduct = ({ item }: { item: Product }) => {
    const quantity = getQuantity(item.id);
    const isAvailable = item.stock > 0;
    const hasPrice = Number(item.dealerPrice) > 0;

    return (
      <View style={styles.card}>
        <View style={styles.productHeader}>
          <View style={styles.productInfo}>
            <Text style={styles.productName}>{item.name}</Text>
            <Text style={styles.category}>{item.category}</Text>
          </View>

          <Text style={[styles.stock, !isAvailable && styles.outOfStock]}>
            {isAvailable ? `${item.stock} in stock` : "Out of stock"}
          </Text>
        </View>

        {item.description ? (
          <Text style={styles.description}>{item.description}</Text>
        ) : null}

        <View style={styles.priceSection}>
          <View>
            <Text style={styles.priceLabel}>Wholesale Price</Text>
            <Text style={styles.price}>
              ₹{Number(item.dealerPrice || 0).toLocaleString("en-IN")}
            </Text>
          </View>

          <Text style={styles.unit}>Per unit</Text>
        </View>

        <View style={styles.actionSection}>
          <View style={styles.quantityContainer}>
            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => decreaseQuantity(item.id)}
              disabled={!isAvailable}
            >
              <Text style={styles.quantityButtonText}>−</Text>
            </TouchableOpacity>

            <Text style={styles.quantity}>{quantity}</Text>

            <TouchableOpacity
              style={styles.quantityButton}
              onPress={() => increaseQuantity(item)}
              disabled={!isAvailable}
            >
              <Text style={styles.quantityButtonText}>+</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.addButton,
              (!isAvailable || !hasPrice) && styles.disabledButton,
            ]}
            onPress={() => handleAddToCart(item)}
            disabled={!isAvailable || !hasPrice}
          >
            <Text style={styles.addButtonText}>
              {isAvailable && hasPrice ? "Add to Bulk Cart" : "Unavailable"}
            </Text>
          </TouchableOpacity>
        </View>

        {hasPrice && isAvailable ? (
          <Text style={styles.itemTotal}>
            Selected total: ₹
            {(Number(item.dealerPrice) * quantity).toLocaleString("en-IN")}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <View style={styles.navigationRow}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.navigate("DealerDashboard")}
          >
            <Text style={styles.backButtonText}>← Dashboard</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cartButton}
            onPress={() => navigation.navigate("DealerCart")}
          >
            <Text style={styles.cartButtonText}>
              🛒 Bulk Cart ({totalItems})
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.brand}>CALIFNCO</Text>
        <Text style={styles.heading}>Wholesale Products</Text>
        <Text style={styles.subtitle}>
          Browse products and view your exclusive dealer prices.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#087E8B"
          style={styles.loader}
        />
      ) : error ? (
        <Text style={styles.error}>
          Failed to load products: {error}
        </Text>
      ) : products.length === 0 ? (
        <Text style={styles.empty}>
          No active products are available currently.
        </Text>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8FC",
  },
  header: {
    padding: 20,
  },
  navigationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 18,
  },
  backButton: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: "#E0F2FE",
    borderRadius: 8,
  },
  backButtonText: {
    color: "#087E8B",
    fontSize: 13,
    fontWeight: "700",
  },
  cartButton: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    backgroundColor: "#087E8B",
    borderRadius: 8,
  },
  cartButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  brand: {
    color: "#087E8B",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 2,
  },
  heading: {
    color: "#102A43",
    fontSize: 24,
    fontWeight: "800",
    marginTop: 10,
  },
  subtitle: {
    color: "#627D98",
    fontSize: 14,
    marginTop: 6,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E5EDF5",
  },
  productHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  productInfo: {
    flex: 1,
    marginRight: 10,
  },
  productName: {
    fontSize: 17,
    fontWeight: "700",
    color: "#102A43",
  },
  category: {
    color: "#087E8B",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  stock: {
    color: "#26734D",
    fontSize: 12,
    fontWeight: "600",
  },
  outOfStock: {
    color: "#C0392B",
  },
  description: {
    color: "#627D98",
    fontSize: 13,
    marginTop: 12,
    lineHeight: 19,
  },
  priceSection: {
    borderTopWidth: 1,
    borderTopColor: "#E5EDF5",
    marginTop: 14,
    paddingTop: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  priceLabel: {
    color: "#627D98",
    fontSize: 12,
  },
  price: {
    color: "#087E8B",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 4,
  },
  unit: {
    color: "#829AB1",
    fontSize: 12,
  },
  actionSection: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    gap: 10,
  },
  quantityContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D9E2EC",
    borderRadius: 8,
  },
  quantityButton: {
    width: 36,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  quantityButtonText: {
    fontSize: 22,
    color: "#087E8B",
    fontWeight: "700",
  },
  quantity: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "700",
    color: "#102A43",
  },
  addButton: {
    flex: 1,
    backgroundColor: "#087E8B",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  disabledButton: {
    backgroundColor: "#9FB3C8",
  },
  addButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  itemTotal: {
    color: "#486581",
    fontSize: 12,
    fontWeight: "600",
    marginTop: 10,
    textAlign: "right",
  },
  loader: {
    marginTop: 50,
  },
  error: {
    color: "#C0392B",
    padding: 20,
  },
  empty: {
    color: "#627D98",
    textAlign: "center",
    marginTop: 50,
    padding: 20,
  },
});
