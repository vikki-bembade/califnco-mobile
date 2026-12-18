
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "../../firebase/firebase";
import { RootStackParamList } from "../../Navigator/AppNavigator";
import { useDealerCart } from "../../context/DealerCartContext";

type Props = NativeStackScreenProps<
  RootStackParamList,
  "DealerDashboard"
>;

type DealerProfile = {
  name: string;
  email: string;
  phone: string;
  businessName: string;
  businessAddress: string;
  status: string;
};

export default function DealerDashboardScreen({
  navigation,
}: Props) {
  const [dealer, setDealer] = useState<DealerProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const { totalItems } = useDealerCart();

  useEffect(() => {
    const loadDealerProfile = async () => {
      try {
        const currentUser = auth.currentUser;

        if (!currentUser) {
          navigation.replace("Login");
          return;
        }

        const dealerRef = doc(db, "dealers", currentUser.uid);
        const dealerSnapshot = await getDoc(dealerRef);

        if (!dealerSnapshot.exists()) {
          await signOut(auth);
          navigation.reset({ index: 0, routes: [{ name: "Login" }] });
          return;
        }

        const data = dealerSnapshot.data();

        if (
          data.role !== "DEALER" ||
          data.status?.toUpperCase() !== "APPROVED"
        ) {
          await signOut(auth);
          navigation.reset({ index: 0, routes: [{ name: "Login" }] });
          return;
        }

        setDealer({
          name: data.name || "",
          email: data.email || "",
          phone: data.phone || "",
          businessName: data.businessName || "",
          businessAddress: data.businessAddress || "",
          status: data.status || "",
        });
      } catch (error) {
        console.log("Dealer Dashboard Error:", error);
        Alert.alert(
          "Error",
          "Unable to load dealer information. Please try again."
        );
      } finally {
        setLoading(false);
      }
    };

    loadDealerProfile();
  }, [navigation]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigation.reset({ index: 0, routes: [{ name: "Login" }] });
    } catch (error) {
      Alert.alert("Error", "Unable to logout. Please try again.");
    }
  };

  if (loading) {
    return (
      <SafeAreaView
        style={styles.loadingContainer}
        edges={["top", "bottom"]}
      >
        <ActivityIndicator size="large" color="#087ECA" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </SafeAreaView>
    );
  }

  if (!dealer) {
    return (
      <SafeAreaView
        style={styles.loadingContainer}
        edges={["top", "bottom"]}
      >
        <Text>Dealer information unavailable.</Text>
        <TouchableOpacity
          onPress={() =>
            navigation.reset({ index: 0, routes: [{ name: "Login" }] })
          }
        >
          <Text style={styles.link}>Back to Login</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>CALIFNCO</Text>
            <Text style={styles.headerSubtitle}>Dealer Portal</Text>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={handleLogout}
          >
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        </View>

        {/* Welcome Card */}
        <View style={styles.welcomeCard}>
          <Text style={styles.welcomeLabel}>Welcome back,</Text>
          <Text style={styles.dealerName}>{dealer.name}</Text>
          <Text style={styles.businessName}>{dealer.businessName}</Text>

          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>APPROVED DEALER</Text>
          </View>
        </View>

        {/* Dealer Services */}
        <Text style={styles.sectionTitle}>Dealer Services</Text>

        {/* Wholesale Products */}
        <TouchableOpacity
          style={styles.serviceCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("DealerProducts")}
        >
          <Text style={styles.serviceIcon}>🛍️</Text>

          <View style={styles.serviceInfo}>
            <Text style={styles.serviceTitle}>Wholesale Products</Text>
            <Text style={styles.serviceDescription}>
              Browse products and dealer-specific prices.
            </Text>
            <Text style={styles.serviceAction}>
              View Products →
            </Text>
          </View>
        </TouchableOpacity>

        {/* Bulk Orders / Checkout */}
        <TouchableOpacity
          style={styles.serviceCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("DealerCart")}
        >
          <Text style={styles.serviceIcon}>📦</Text>

          <View style={styles.serviceInfo}>
            <Text style={styles.serviceTitle}>Bulk Orders</Text>
            <Text style={styles.serviceDescription}>
              Place orders for multiple products.
            </Text>
            <Text style={styles.serviceAction}>
              {totalItems > 0
                ? `View Cart (${totalItems} units) →`
                : "Open Bulk Cart →"}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Bulk Cart */}
        <TouchableOpacity
          style={styles.serviceCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("DealerCart")}
        >
          <Text style={styles.serviceIcon}>🛒</Text>

          <View style={styles.serviceInfo}>
            <Text style={styles.serviceTitle}>Bulk Cart</Text>
            <Text style={styles.serviceDescription}>
              Review products, quantities and wholesale total.
            </Text>
            <Text style={styles.serviceAction}>
              {totalItems} units in cart →
            </Text>
          </View>
        </TouchableOpacity>

        {/* My Bulk Orders - Connected */}
        <TouchableOpacity
          style={styles.serviceCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate("DealerOrders")}
        >
          <Text style={styles.serviceIcon}>📋</Text>

          <View style={styles.serviceInfo}>
            <Text style={styles.serviceTitle}>My Bulk Orders</Text>
            <Text style={styles.serviceDescription}>
              Track your wholesale order history and status.
            </Text>
            <Text style={styles.serviceAction}>
              View Order History →
            </Text>
          </View>
        </TouchableOpacity>

        {/* Business Information */}
        <Text style={styles.sectionTitle}>Business Information</Text>

        <View style={styles.profileCard}>
          <ProfileRow label="Dealer Name" value={dealer.name} />
          <ProfileRow label="Business Name" value={dealer.businessName} />
          <ProfileRow label="Email" value={dealer.email} />
          <ProfileRow label="Phone" value={dealer.phone} />
          <ProfileRow
            label="Business Address"
            value={dealer.businessAddress}
          />
        </View>

        <Text style={styles.footer}>
          © 2026 Califnco Water Purifiers
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.profileRow}>
      <Text style={styles.profileLabel}>{label}</Text>
      <Text style={styles.profileValue}>
        {value || "Not provided"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8FC",
  },
  content: {
    padding: 20,
    paddingBottom: 35,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F4F8FC",
  },
  loadingText: {
    marginTop: 12,
    color: "#64748B",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 25,
  },
  logo: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#087ECA",
    letterSpacing: 1,
  },
  headerSubtitle: {
    color: "#64748B",
    marginTop: 3,
  },
  logoutButton: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  logoutText: {
    color: "#DC2626",
    fontWeight: "600",
  },
  welcomeCard: {
    backgroundColor: "#087ECA",
    padding: 22,
    borderRadius: 16,
    marginBottom: 28,
  },
  welcomeLabel: {
    color: "#DBEEFC",
    fontSize: 14,
  },
  dealerName: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "bold",
    marginTop: 5,
  },
  businessName: {
    color: "#E0F2FE",
    fontSize: 15,
    marginTop: 5,
  },
  statusBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 16,
  },
  statusText: {
    color: "#15803D",
    fontSize: 11,
    fontWeight: "bold",
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#172B4D",
    marginBottom: 14,
  },
  serviceCard: {
    backgroundColor: "#FFFFFF",
    padding: 17,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    elevation: 2,
  },
  serviceIcon: {
    fontSize: 27,
    marginRight: 14,
  },
  serviceInfo: {
    flex: 1,
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#172B4D",
  },
  serviceDescription: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 5,
  },
  serviceAction: {
    fontSize: 13,
    fontWeight: "700",
    color: "#087ECA",
    marginTop: 10,
  },
  profileCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 5,
    elevation: 2,
  },
  profileRow: {
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  profileLabel: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 5,
  },
  profileValue: {
    fontSize: 14,
    color: "#172B4D",
    fontWeight: "600",
  },
  link: {
    color: "#087ECA",
    marginTop: 12,
  },
  footer: {
    textAlign: "center",
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 25,
  },
});
