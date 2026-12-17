
import React, { useState } from "react";
import {
  Alert,
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { useDealerCart } from "../../context/DealerCartContext";
import { auth, db } from "../../firebase/firebase";

import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore";

export default function DealerCartScreen({ navigation }: any) {
  const {
    cartItems,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    subtotal,
    totalItems,
    clearCart,
  } = useDealerCart();

  const [loading, setLoading] = useState(false);

  const handleCheckout = async () => {
    if (cartItems.length === 0) {
      Alert.alert("Empty Cart", "Please add products before checkout.");
      return;
    }

    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert("Login Required", "Please log in again.");
      return;
    }

    try {
      setLoading(true);

      // Fetch dealer details
      const dealerRef = doc(db, "dealers", currentUser.uid);
      const dealerSnapshot = await getDoc(dealerRef);

      if (!dealerSnapshot.exists()) {
        Alert.alert("Error", "Dealer profile not found.");
        return;
      }

      const dealer = dealerSnapshot.data();

      if (
        dealer.role !== "DEALER" ||
        dealer.status !== "APPROVED"
      ) {
        Alert.alert(
          "Access Denied",
          "Your dealer account is not approved."
        );
        return;
      }

      // Prepare order items
      const orderItems = cartItems.map((item) => ({
        productId: item.product.id,
        productName: item.product.name,
        category: item.product.category,
        unitPrice: item.product.dealerPrice,
        quantity: item.quantity,
        totalPrice: item.product.dealerPrice * item.quantity,
      }));

      // Calculate order total
      const orderTotal = orderItems.reduce(
        (total, item) => total + item.totalPrice,
        0
      );

      // Save bulk order in Firestore
      const orderData = {
        userId: currentUser.uid,
        orderType: "DEALER_BULK",

        dealerName: dealer.name || "",
        businessName: dealer.businessName || "",
        email: dealer.email || currentUser.email || "",
        phone: dealer.phone || "",
        businessAddress: dealer.businessAddress || "",

        items: orderItems,
        totalItems,
        totalAmount: orderTotal,

        paymentMethod: "MANUAL",
        paymentStatus: "PENDING",
        orderStatus: "PLACED",

        createdAt: serverTimestamp(),
      };

      const orderRef = await addDoc(
        collection(db, "orders"),
        orderData
      );

      // Clear cart only after successful order creation
      clearCart();

      Alert.alert(
        "Order Placed Successfully",
        `Your bulk order has been placed.\n\nOrder ID: ${orderRef.id}\nTotal: ₹${orderTotal.toLocaleString("en-IN")}`,
        [
          {
            text: "OK",
            onPress: () => navigation.navigate("DealerDashboard"),
          },
        ]
      );
    } catch (error: any) {
      console.error("Bulk order error:", error);

      Alert.alert(
        "Order Failed",
        error.message || "Unable to place your order. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Text style={styles.brand}>CALIFNCO</Text>
        <Text style={styles.heading}>Bulk Cart</Text>
        <Text style={styles.subtitle}>
          Review your wholesale order.
        </Text>
      </View>

      {cartItems.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>Your bulk cart is empty</Text>
          <Text style={styles.emptyText}>
            Add products from the wholesale catalog.
          </Text>

          <TouchableOpacity
            style={styles.shopButton}
            onPress={() => navigation.navigate("DealerProducts")}
          >
            <Text style={styles.shopButtonText}>Browse Products</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <FlatList
            data={cartItems}
            keyExtractor={(item) => item.product.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.productName}>
                  {item.product.name}
                </Text>

                <Text style={styles.category}>
                  {item.product.category}
                </Text>

                <Text style={styles.price}>
                  ₹{item.product.dealerPrice.toLocaleString("en-IN")} per unit
                </Text>

                <View style={styles.bottomRow}>
                  <View style={styles.quantityContainer}>
                    <TouchableOpacity
                      style={styles.quantityButton}
                      onPress={() => decreaseQuantity(item.product.id)}
                      disabled={loading}
                    >
                      <Text style={styles.quantityButtonText}>−</Text>
                    </TouchableOpacity>

                    <Text style={styles.quantity}>{item.quantity}</Text>

                    <TouchableOpacity
                      style={styles.quantityButton}
                      onPress={() => increaseQuantity(item.product.id)}
                      disabled={loading}
                    >
                      <Text style={styles.quantityButtonText}>+</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.itemTotal}>
                    ₹{(
                      item.product.dealerPrice * item.quantity
                    ).toLocaleString("en-IN")}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={() => removeFromCart(item.product.id)}
                  disabled={loading}
                >
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              </View>
            )}
          />

          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total Units</Text>
              <Text style={styles.summaryValue}>{totalItems}</Text>
            </View>

            <View style={styles.summaryRow}>
              <Text style={styles.totalLabel}>Order Total</Text>
              <Text style={styles.totalAmount}>
                ₹{subtotal.toLocaleString("en-IN")}
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.checkoutButton,
                loading && styles.disabledButton,
              ]}
              onPress={handleCheckout}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.checkoutButtonText}>
                  Place Bulk Order
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </>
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
  productName: {
    fontSize: 17,
    fontWeight: "700",
    color: "#102A43",
  },
  category: {
    color: "#087E8B",
    fontSize: 12,
    marginTop: 5,
  },
  price: {
    color: "#627D98",
    fontSize: 13,
    marginTop: 12,
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 14,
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
    height: 36,
    justifyContent: "center",
    alignItems: "center",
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
  itemTotal: {
    color: "#087E8B",
    fontSize: 17,
    fontWeight: "800",
  },
  removeText: {
    color: "#C0392B",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 14,
  },
  summary: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#E5EDF5",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  summaryLabel: {
    color: "#627D98",
    fontSize: 14,
  },
  summaryValue: {
    color: "#102A43",
    fontWeight: "700",
  },
  totalLabel: {
    color: "#102A43",
    fontSize: 16,
    fontWeight: "700",
  },
  totalAmount: {
    color: "#087E8B",
    fontSize: 20,
    fontWeight: "800",
  },
  checkoutButton: {
    backgroundColor: "#087E8B",
    padding: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 8,
  },
  disabledButton: {
    opacity: 0.6,
  },
  checkoutButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 15,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 25,
  },
  emptyTitle: {
    fontSize: 19,
    fontWeight: "700",
    color: "#102A43",
  },
  emptyText: {
    color: "#627D98",
    marginTop: 8,
    textAlign: "center",
  },
  shopButton: {
    backgroundColor: "#087E8B",
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: 8,
    marginTop: 20,
  },
  shopButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
});
