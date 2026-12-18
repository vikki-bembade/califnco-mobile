import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { auth, db } from "../firebase/firebase";
import { RootStackParamList } from "../Navigator/AppNavigator";
import CustomerBottomNav from "../components/CustomerBottomNav";

type Props = NativeStackScreenProps<RootStackParamList, "ServiceBooking">;

type ServiceBooking = {
  id: string;
  productName: string;
  issueDescription: string;
  serviceAddress: string;
  status: string;
  createdAt?: { toDate?: () => Date; toMillis?: () => number };
};

type ServiceProduct = {
  id: string;
  name: string;
};

export default function ServiceBookingScreen({ navigation }: Props) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [productName, setProductName] = useState("");
  const [products, setProducts] = useState<ServiceProduct[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState(false);
  const [productPickerVisible, setProductPickerVisible] = useState(false);
  const [serviceAddress, setServiceAddress] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [bookings, setBookings] = useState<ServiceBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [bookingsError, setBookingsError] = useState(false);
  const submissionInProgress = useRef(false);

  useEffect(() => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      navigation.replace("Login");
      return;
    }

    let profileLoaded = false;
    let historyLoaded = false;
    const finishLoading = () => {
      if (profileLoaded && historyLoaded) setLoading(false);
    };

    getDoc(doc(db, "users", currentUser.uid))
      .then((snapshot) => {
        if (snapshot.exists()) {
          const profile = snapshot.data();
          setCustomerName(profile.name || "");
          setPhone(profile.phone || "");
        }
      })
      .catch(() => {
        Alert.alert("Profile unavailable", "Enter your name and phone number to continue.");
      })
      .finally(() => {
        profileLoaded = true;
        finishLoading();
      });

    const bookingsQuery = query(
      collection(db, "serviceBookings"),
      where("userId", "==", currentUser.uid)
    );
    const unsubscribe = onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const rows = snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as ServiceBooking[];
        rows.sort(
          (a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
        setBookings(rows);
        setBookingsError(false);
        historyLoaded = true;
        finishLoading();
      },
      (error) => {
        const firebaseError = error as { code?: string; message?: string };
        console.error(
          "Service request history fetch failed:",
          firebaseError.code,
          firebaseError.message
        );
        setBookingsError(true);
        historyLoaded = true;
        finishLoading();
      }
    );

    const productsQuery = query(
      collection(db, "products"),
      where("active", "==", true)
    );
    const unsubscribeProducts = onSnapshot(
      productsQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((item) => ({
            id: item.id,
            name: String(item.data().name || "").trim(),
          }))
          .filter((product) => product.name.length > 0)
          .sort((a, b) => a.name.localeCompare(b.name));

        setProducts(rows);
        setProductsError(false);
        setProductsLoading(false);
        setProductName((selected) =>
          rows.some((product) => product.name === selected) ? selected : ""
        );
      },
      () => {
        setProducts([]);
        setProductsError(true);
        setProductsLoading(false);
      }
    );

    return () => {
      unsubscribe();
      unsubscribeProducts();
    };
  }, [navigation]);

  const handleSubmit = async () => {
    if (submissionInProgress.current) return;
    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert("Login Required", "Please sign in again before booking service.");
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanProductName = productName.trim();
    const cleanAddress = serviceAddress.trim();
    const cleanIssue = issueDescription.trim();

    if (
      cleanName.length < 2 ||
      !/^[6-9]\d{9}$/.test(cleanPhone) ||
      cleanProductName.length < 2 ||
      cleanAddress.length < 5 ||
      cleanIssue.length < 5
    ) {
      Alert.alert(
        "Check the details",
        "Enter your name, valid phone, product, service address, and issue description."
      );
      return;
    }

    submissionInProgress.current = true;
    setSubmitting(true);
    try {
      await addDoc(collection(db, "serviceBookings"), {
        userId: currentUser.uid,
        customerName: cleanName,
        email: currentUser.email || "",
        phone: cleanPhone,
        productName: cleanProductName,
        serviceAddress: cleanAddress,
        issueDescription: cleanIssue,
        status: "REQUESTED",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setProductName("");
      setServiceAddress("");
      setIssueDescription("");
      Alert.alert("Request submitted", "Your service request is now in the admin service desk.");
    } catch (error) {
      const firebaseError = error as { code?: string; message?: string };
      console.error(
        "Service request submission failed:",
        firebaseError.code,
        firebaseError.message
      );
      Alert.alert("Unable to submit", "Please check your connection and try again.");
    } finally {
      submissionInProgress.current = false;
      setSubmitting(false);
    }
  };

  const inputStyle = {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE4ED",
    borderRadius: 10,
    padding: 14,
    marginTop: 6,
    fontSize: 15,
    color: "#12343B",
  };

  const fieldLabelStyle = {
    color: "#334155",
    fontSize: 14,
    fontWeight: "600" as const,
    marginTop: 12,
  };

  if (loading) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#F4F7FC" }}>
        <ActivityIndicator size="large" color="#087E8B" />
        <Text style={{ marginTop: 10, color: "#627D98" }}>Loading service requests...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F4F7FC" }} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 35 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity disabled={submitting} onPress={() => navigation.goBack()} style={{ marginBottom: 14 }}>
          <Text style={{ color: "#087E8B", fontSize: 15, fontWeight: "600" }}>‹ Back to Profile</Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 25, fontWeight: "bold", color: "#17324D" }}>Book a Service</Text>
        <Text style={{ color: "#627D98", marginTop: 6 }}>Tell us what your purifier needs.</Text>

        <View style={{ backgroundColor: "#FFFFFF", padding: 16, borderRadius: 12, marginTop: 18 }}>
          <Text style={fieldLabelStyle}>Full name</Text>
          <TextInput style={inputStyle} placeholder="Enter your full name" placeholderTextColor="#718096" maxLength={120} value={customerName} onChangeText={setCustomerName} editable={!submitting} />

          <Text style={fieldLabelStyle}>Mobile number</Text>
          <TextInput style={inputStyle} placeholder="Enter your 10-digit mobile number" placeholderTextColor="#718096" keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={setPhone} editable={!submitting} />

          <Text style={fieldLabelStyle}>Purifier or product name</Text>
          <TouchableOpacity
            disabled={submitting || productsLoading || productsError || products.length === 0}
            onPress={() => setProductPickerVisible(true)}
            style={[inputStyle, { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }]}
            accessibilityRole="button"
            accessibilityLabel="Choose purifier or product"
          >
            <Text style={{ color: productName ? "#12343B" : "#718096", fontSize: 15 }}>
              {productName ||
                (productsLoading
                  ? "Loading products..."
                  : productsError
                    ? "Products unavailable"
                    : products.length === 0
                      ? "No active products available"
                      : "Select a product")}
            </Text>
            <Text style={{ color: "#718096", fontSize: 18 }}>⌄</Text>
          </TouchableOpacity>
          {productsError ? (
            <Text style={{ color: "#B42318", marginTop: 6 }}>
              Unable to load products. Check your connection and reopen this screen.
            </Text>
          ) : null}

          <Text style={fieldLabelStyle}>Service address</Text>
          <TextInput style={[inputStyle, { minHeight: 76, textAlignVertical: "top" }]} placeholder="House number, street, area, landmark" placeholderTextColor="#718096" maxLength={500} multiline value={serviceAddress} onChangeText={setServiceAddress} editable={!submitting} />

          <Text style={fieldLabelStyle}>Describe the issue</Text>
          <TextInput style={[inputStyle, { minHeight: 76, textAlignVertical: "top" }]} placeholder="Tell us what needs repair or servicing" placeholderTextColor="#718096" maxLength={1000} multiline value={issueDescription} onChangeText={setIssueDescription} editable={!submitting} />

          <Modal
            visible={productPickerVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setProductPickerVisible(false)}
          >
            <View style={pickerStyles.overlay}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => setProductPickerVisible(false)}
                accessibilityLabel="Close product list"
              />
              <View style={pickerStyles.card}>
                <Text style={pickerStyles.title}>Select a purifier or product</Text>
                <ScrollView style={pickerStyles.list}>
                  {products.map((product) => (
                    <TouchableOpacity
                      key={product.id}
                      onPress={() => {
                        setProductName(product.name);
                        setProductPickerVisible(false);
                      }}
                      style={pickerStyles.option}
                    >
                      <Text style={pickerStyles.optionText}>{product.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
                <TouchableOpacity
                  onPress={() => setProductPickerVisible(false)}
                  style={pickerStyles.cancelButton}
                >
                  <Text style={pickerStyles.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
          <TouchableOpacity
            disabled={submitting}
            onPress={handleSubmit}
            style={{ backgroundColor: submitting ? "#8ABCE0" : "#087E8B", padding: 16, borderRadius: 10, marginTop: 16, alignItems: "center" }}
          >
            {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "700" }}>Submit Service Request</Text>}
          </TouchableOpacity>
        </View>

        <Text style={{ fontSize: 19, fontWeight: "bold", color: "#17324D", marginTop: 26 }}>My Service Requests</Text>
        {bookingsError ? (
          <Text style={{ color: "#B42318", marginTop: 12 }}>Unable to load service requests.</Text>
        ) : bookings.length === 0 ? (
          <Text style={{ color: "#627D98", marginTop: 12 }}>No service requests yet.</Text>
        ) : (
          bookings.map((booking) => (
            <View key={booking.id} style={{ backgroundColor: "#FFFFFF", padding: 15, borderRadius: 11, marginTop: 12 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: "#17324D" }}>{booking.productName}</Text>
              <Text style={{ color: "#627D98", marginTop: 5 }}>{booking.issueDescription}</Text>
              <Text style={{ color: "#087E8B", fontWeight: "700", marginTop: 8 }}>Status: {booking.status}</Text>
            </View>
          ))
        )}
      </ScrollView>
      <CustomerBottomNav activeTab="Profile" />
    </SafeAreaView>
  );
}

const pickerStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },
  card: {
    maxHeight: "75%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 18,
  },
  title: {
    color: "#17324D",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  list: {
    flexGrow: 0,
  },
  option: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  optionText: {
    color: "#12343B",
    fontSize: 16,
  },
  cancelButton: {
    alignItems: "center",
    marginTop: 12,
    paddingVertical: 10,
  },
  cancelText: {
    color: "#087E8B",
    fontSize: 16,
    fontWeight: "700",
  },
});
