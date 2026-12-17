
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
import { auth, db } from "../../firebase/firebase";

import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy,
} from "firebase/firestore";

type DealerOrder = {
  id: string;
  orderType: string;
  totalItems: number;
  totalAmount: number;
  orderStatus: string;
  paymentStatus: string;
  items: {
    productName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }[];
  createdAt: any;
};

export default function DealerOrdersScreen({ navigation }: any) {
  const [orders, setOrders] = useState<DealerOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const currentUser = auth.currentUser;

    if (!currentUser) {
      setError("Please log in to view your orders.");
      setLoading(false);
      return;
    }

    const ordersQuery = query(
      collection(db, "orders"),
      where("userId", "==", currentUser.uid),
      where("orderType", "==", "DEALER_BULK"),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      ordersQuery,
      (snapshot) => {
        const orderList = snapshot.docs.map((document) => ({
          id: document.id,
          ...document.data(),
        })) as DealerOrder[];

        setOrders(orderList);
        setError("");
        setLoading(false);
      },
      (err) => {
        console.error("Dealer orders error:", err);
        setError(err.message);
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const formatDate = (timestamp: any) => {
    if (!timestamp?.toDate) return "Date unavailable";
    return timestamp.toDate().toLocaleString("en-IN");
  };

  const getStatusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "DELIVERED":
        return "#16803C";
      case "SHIPPED":
        return "#2563EB";
      case "PROCESSING":
        return "#D97706";
      case "CANCELLED":
        return "#DC2626";
      default:
        return "#087E8B";
    }
  };

  const renderOrder = ({ item }: { item: DealerOrder }) => (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.orderTitle}>Bulk Order</Text>
          <Text style={styles.orderId}>ID: {item.id}</Text>
        </View>

        <View
          style={[
            styles.statusBadge,
            { backgroundColor: getStatusColor(item.orderStatus) },
          ]}
        >
          <Text style={styles.statusText}>
            {item.orderStatus || "PLACED"}
          </Text>
        </View>
      </View>

      <Text style={styles.dateText}>
        {formatDate(item.createdAt)}
      </Text>

      <View style={styles.divider} />

      {item.items?.map((product, index) => (
        <View key={`${item.id}-${index}`} style={styles.productRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.productName}>
              {product.productName}
            </Text>
            <Text style={styles.productDetails}>
              ₹{product.unitPrice?.toLocaleString("en-IN")} × {product.quantity}
            </Text>
          </View>

          <Text style={styles.productTotal}>
            ₹{product.totalPrice?.toLocaleString("en-IN")}
          </Text>
        </View>
      ))}

      <View style={styles.divider} />

      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>Total Units</Text>
        <Text style={styles.summaryValue}>{item.totalItems}</Text>
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.summaryLabel}>Payment</Text>
        <Text style={styles.paymentStatus}>
          {item.paymentStatus || "PENDING"}
        </Text>
      </View>

      <View style={styles.summaryRow}>
        <Text style={styles.totalLabel}>Order Total</Text>
        <Text style={styles.totalAmount}>
          ₹{item.totalAmount?.toLocaleString("en-IN")}
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.navigate("DealerDashboard")}
        >
          <Text style={styles.backText}>← Dashboard</Text>
        </TouchableOpacity>

        <Text style={styles.brand}>CALIFNCO</Text>
        <Text style={styles.heading}>My Bulk Orders</Text>
        <Text style={styles.subtitle}>
          Track your wholesale orders.
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#087E8B"
          style={{ marginTop: 40 }}
        />
      ) : error ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          renderItem={renderOrder}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No bulk orders yet</Text>
              <Text style={styles.emptyText}>
                Your submitted wholesale orders will appear here.
              </Text>

              <TouchableOpacity
                style={styles.shopButton}
                onPress={() => navigation.navigate("DealerProducts")}
              >
                <Text style={styles.shopButtonText}>Browse Products</Text>
              </TouchableOpacity>
            </View>
          }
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
  backText: {
    color: "#087E8B",
    fontWeight: "700",
    fontSize: 14,
    marginBottom: 18,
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
    paddingBottom: 25,
    flexGrow: 1,
  },
  orderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: "#E5EDF5",
  },
  orderHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  orderTitle: {
    color: "#102A43",
    fontSize: 17,
    fontWeight: "800",
  },
  orderId: {
    color: "#829AB1",
    fontSize: 11,
    marginTop: 5,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  dateText: {
    color: "#829AB1",
    fontSize: 12,
    marginTop: 12,
  },
  divider: {
    height: 1,
    backgroundColor: "#E5EDF5",
    marginVertical: 14,
  },
  productRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  productName: {
    color: "#102A43",
    fontSize: 14,
    fontWeight: "700",
  },
  productDetails: {
    color: "#829AB1",
    fontSize: 12,
    marginTop: 4,
  },
  productTotal: {
    color: "#102A43",
    fontSize: 14,
    fontWeight: "700",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  summaryLabel: {
    color: "#627D98",
    fontSize: 13,
  },
  summaryValue: {
    color: "#102A43",
    fontWeight: "700",
  },
  paymentStatus: {
    color: "#D97706",
    fontSize: 12,
    fontWeight: "700",
  },
  totalLabel: {
    color: "#102A43",
    fontSize: 15,
    fontWeight: "800",
  },
  totalAmount: {
    color: "#087E8B",
    fontSize: 18,
    fontWeight: "800",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 25,
  },
  emptyTitle: {
    color: "#102A43",
    fontSize: 19,
    fontWeight: "800",
  },
  emptyText: {
    color: "#627D98",
    fontSize: 13,
    marginTop: 8,
    textAlign: "center",
  },
  errorText: {
    color: "#DC2626",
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
