
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

import { auth, db } from "../firebase/firebase";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../Navigator/AppNavigator";
import CustomerBottomNav from "../components/CustomerBottomNav";

type Order = {
  id: string;
  totalAmount: number;
  totalItems: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  items: {
    productName: string;
    quantity: number;
    price: number;
  }[];
  createdAt: any;
};

type Props = NativeStackScreenProps<
  RootStackParamList,
  "MyOrders"
>;

export default function MyOrdersScreen({ navigation }: Props) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let unsubscribeOrders: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      unsubscribeOrders?.();
      unsubscribeOrders = undefined;
      setOrders([]);
      setError("");

      if (!currentUser) {
        setError("Please log in to view your orders.");
        setLoading(false);
        return;
      }

      setLoading(true);

      const ordersQuery = query(
        collection(db, "orders"),
        where("userId", "==", currentUser.uid)
      );

      unsubscribeOrders = onSnapshot(
        ordersQuery,
        (snapshot) => {
          const orderList = snapshot.docs.map((orderDoc) => ({
            id: orderDoc.id,
            ...orderDoc.data(),
          })) as Order[];

          orderList.sort((a, b) => {
            const dateA = a.createdAt?.toMillis?.() ?? 0;
            const dateB = b.createdAt?.toMillis?.() ?? 0;
            return dateB - dateA;
          });

          setOrders(orderList);
          setLoading(false);
          setError("");
        },
        (err) => {
          if (auth.currentUser?.uid !== currentUser.uid) return;

          console.error("Orders fetch error:", err);
          setError("Unable to load orders. Please try again.");
          setLoading(false);
        }
      );
    });

    return () => {
      unsubscribeAuth();
      unsubscribeOrders?.();
    };
  }, []);

  const formatDate = (timestamp: any) => {
    if (!timestamp?.toDate) return "Date unavailable";

    return timestamp.toDate().toLocaleString("en-IN");
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top"]}
    >
      <View style={{ flex: 1 }}>
        {/* Back Button */}
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>
            ← Back to Home
          </Text>
        </TouchableOpacity>

        {/* Header */}
        <Text style={styles.heading}>My Orders</Text>

        <Text style={styles.subtitle}>
          Track your purchases
        </Text>

        {/* Loading */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator
              size="large"
              color="#087F8C"
            />
            <Text style={styles.message}>
              Loading your orders...
            </Text>
          </View>
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : orders.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.emptyTitle}>
              No orders yet
            </Text>

            <Text style={styles.message}>
              Your orders will appear here after checkout.
            </Text>
          </View>
        ) : (
          <FlatList
            data={orders}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <View style={styles.orderCard}>
                <Text style={styles.orderId}>
                  Order ID: {item.id}
                </Text>

                <Text style={styles.date}>
                  {formatDate(item.createdAt)}
                </Text>

                <View style={styles.divider} />

                {item.items?.map((product, index) => (
                  <View
                    key={`${item.id}-${index}`}
                    style={styles.productRow}
                  >
                    <Text style={styles.productName}>
                      {product.productName}
                    </Text>

                    <Text style={styles.quantity}>
                      x {product.quantity}
                    </Text>
                  </View>
                ))}

                <View style={styles.divider} />

                <Text style={styles.total}>
                  Total: ₹
                  {item.totalAmount?.toLocaleString("en-IN")}
                </Text>

                <Text style={styles.detail}>
                  Payment: {item.paymentMethod === "RAZORPAY_TEST"
                    ? "Razorpay (Test Mode)"
                    : item.paymentMethod} ({item.paymentStatus})
                </Text>

                <Text style={styles.detail}>
                  Order Status: {item.orderStatus}
                </Text>
              </View>
            )}
          />
        )}
      </View>

      {/* Shared Bottom Navigation */}
      <CustomerBottomNav activeTab="MyOrders" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F8FA",
    padding: 20,
  },
  backButton: {
    marginBottom: 15,
  },
  backButtonText: {
    fontSize: 16,
    color: "#087F8C",
    fontWeight: "bold",
  },
  heading: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#12343B",
  },
  subtitle: {
    fontSize: 14,
    color: "#718096",
    marginTop: 5,
    marginBottom: 20,
  },
  list: {
    paddingBottom: 25,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 15,
    elevation: 2,
  },
  orderId: {
    fontSize: 13,
    fontWeight: "bold",
    color: "#087F8C",
  },
  date: {
    fontSize: 12,
    color: "#718096",
    marginTop: 5,
  },
  divider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 12,
  },
  productRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  productName: {
    flex: 1,
    fontSize: 14,
    color: "#334155",
  },
  quantity: {
    fontSize: 14,
    color: "#334155",
    marginLeft: 10,
  },
  total: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#12343B",
    marginBottom: 8,
  },
  detail: {
    fontSize: 13,
    color: "#475569",
    marginTop: 4,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  message: {
    color: "#718096",
    marginTop: 10,
    textAlign: "center",
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#12343B",
  },
  error: {
    color: "#DC2626",
    textAlign: "center",
    marginTop: 20,
  },
});
