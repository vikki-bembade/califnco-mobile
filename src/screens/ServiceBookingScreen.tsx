import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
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
  preferredDate: string;
  preferredTime: string;
  status: string;
  createdAt?: { toDate?: () => Date; toMillis?: () => number };
};

export default function ServiceBookingScreen({ navigation }: Props) {
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [productName, setProductName] = useState("");
  const [serviceAddress, setServiceAddress] = useState("");
  const [issueDescription, setIssueDescription] = useState("");
  const [preferredDate, setPreferredDate] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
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
      () => {
        setBookingsError(true);
        historyLoaded = true;
        finishLoading();
      }
    );

    return unsubscribe;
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
    const cleanDate = preferredDate.trim();
    const cleanTime = preferredTime.trim();

    if (
      cleanName.length < 2 ||
      !/^[6-9]\d{9}$/.test(cleanPhone) ||
      cleanProductName.length < 2 ||
      cleanAddress.length < 5 ||
      cleanIssue.length < 5 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) ||
      cleanTime.length < 2
    ) {
      Alert.alert(
        "Check the details",
        "Enter your name, valid phone, product, address, issue, preferred date (YYYY-MM-DD), and time."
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
        preferredDate: cleanDate,
        preferredTime: cleanTime,
        status: "REQUESTED",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setProductName("");
      setServiceAddress("");
      setIssueDescription("");
      setPreferredDate("");
      setPreferredTime("");
      Alert.alert("Request submitted", "Your service request is now in the admin service desk.");
    } catch {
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
    marginTop: 10,
    fontSize: 15,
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
          <TextInput style={inputStyle} placeholder="Full name" maxLength={120} value={customerName} onChangeText={setCustomerName} editable={!submitting} />
          <TextInput style={inputStyle} placeholder="10-digit mobile number" keyboardType="phone-pad" maxLength={10} value={phone} onChangeText={setPhone} editable={!submitting} />
          <TextInput style={inputStyle} placeholder="Purifier / product name" maxLength={120} value={productName} onChangeText={setProductName} editable={!submitting} />
          <TextInput style={[inputStyle, { minHeight: 76, textAlignVertical: "top" }]} placeholder="Service address" maxLength={500} multiline value={serviceAddress} onChangeText={setServiceAddress} editable={!submitting} />
          <TextInput style={[inputStyle, { minHeight: 76, textAlignVertical: "top" }]} placeholder="Describe the issue" maxLength={1000} multiline value={issueDescription} onChangeText={setIssueDescription} editable={!submitting} />
          <TextInput style={inputStyle} placeholder="Preferred date (YYYY-MM-DD)" maxLength={10} value={preferredDate} onChangeText={setPreferredDate} editable={!submitting} />
          <TextInput style={inputStyle} placeholder="Preferred time (for example, 10:00 AM)" maxLength={40} value={preferredTime} onChangeText={setPreferredTime} editable={!submitting} />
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
              <Text style={{ color: "#627D98", marginTop: 5 }}>Preferred: {booking.preferredDate} · {booking.preferredTime}</Text>
              <Text style={{ color: "#087E8B", fontWeight: "700", marginTop: 8 }}>Status: {booking.status}</Text>
            </View>
          ))
        )}
      </ScrollView>
      <CustomerBottomNav activeTab="Profile" />
    </SafeAreaView>
  );
}
