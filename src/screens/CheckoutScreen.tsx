
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../Navigator/AppNavigator";

import { auth, db } from "../firebase/firebase";

import {
  addDoc,
  collection,
  serverTimestamp,
} from "firebase/firestore";

import { useCart } from "../context/CartContext";

type Props = NativeStackScreenProps<RootStackParamList, "Checkout">;

export default function CheckoutScreen({ navigation }: Props) {
  const { cartItems, subtotal, totalItems, clearCart } = useCart();

  const [loading, setLoading] = useState(false);
  const orderInProgress = useRef(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("COD");

  // Prevent leaving Checkout while an order is being saved.
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (event) => {
      if (orderInProgress.current) {
        event.preventDefault();

        Alert.alert(
          "Order Processing",
          "Please wait until your order is saved successfully."
        );
      }
    });

    return unsubscribe;
  }, [navigation]);

  const handleContinue = async () => {
    // Prevent duplicate taps and duplicate orders.
    if (orderInProgress.current) return;

    if (
      !name.trim() ||
      !phone.trim() ||
      !address.trim() ||
      !city.trim() ||
      !pincode.trim()
    ) {
      Alert.alert("Required", "Please complete all delivery details.");
      return;
    }

    if (!/^[6-9]\d{9}$/.test(phone)) {
      Alert.alert("Invalid Phone", "Enter a valid 10-digit mobile number.");
      return;
    }

    if (!/^\d{6}$/.test(pincode)) {
      Alert.alert("Invalid PIN", "Enter a valid 6-digit PIN code.");
      return;
    }

    if (cartItems.length === 0) {
      Alert.alert("Empty Cart", "Please add products before checkout.");
      return;
    }

    const currentUser = auth.currentUser;

    if (!currentUser) {
      Alert.alert("Login Required", "Please log in again.");
      return;
    }

    if (paymentMethod === "ONLINE") {
      Alert.alert(
        "Coming Soon",
        "Online payment is not available yet. Please select Cash on Delivery."
      );
      return;
    }

    orderInProgress.current = true;
    setLoading(true);

    try {
      const orderData = {
        userId: currentUser.uid,
        customerName: name.trim(),
        email: currentUser.email ?? "",
        phone: phone.trim(),

        deliveryAddress: {
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        },

        items: cartItems.map(({ product, quantity }) => ({
          productId: product.id,
          productName: product.name,
          price: product.price,
          quantity,
          itemTotal: product.price * quantity,
        })),

        totalItems,
        totalAmount: subtotal,

        paymentMethod,
        paymentStatus: "PENDING",
        orderStatus: "PLACED",

        createdAt: serverTimestamp(),
      };

      // Wait until Firestore confirms the order write.
      const orderRef = await addDoc(
        collection(db, "orders"),
        orderData
      );

      // Clear cart only after successful order creation.
      clearCart();

      Alert.alert(
        "Order Placed Successfully!",
        `Your Order ID:\n${orderRef.id}`,
        [
          {
            text: "View My Orders",
            onPress: () => navigation.replace("MyOrders"),
          },
        ],
        { cancelable: false }
      );
    } catch (error: any) {
      console.error("Order Creation Error:", error);

      Alert.alert(
        "Order Failed",
        error.message || "Unable to place your order."
      );
    } finally {
      orderInProgress.current = false;
      setLoading(false);
    }
  };

  const inputStyle = {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE4ED",
    borderRadius: 10,
    padding: 14,
    marginTop: 12,
    fontSize: 15,
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#F4F7FC" }}
      edges={["top", "bottom"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 20, paddingBottom: 35 }}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          disabled={loading}
          onPress={() => navigation.goBack()}
          style={{ marginBottom: 15, opacity: loading ? 0.4 : 1 }}
        >
          <Text style={{ color: "#0877C9", fontSize: 16, fontWeight: "600" }}>
            ← Back to Cart
          </Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 26, fontWeight: "bold", color: "#17324D" }}>
          Checkout
        </Text>

        <Text style={{ color: "#7B8794", marginTop: 6 }}>
          Enter your delivery information
        </Text>

        <Text style={{ fontSize: 18, fontWeight: "bold", marginTop: 25 }}>
          Delivery Details
        </Text>

        <TextInput
          style={inputStyle}
          placeholder="Full Name"
          value={name}
          onChangeText={setName}
          editable={!loading}
        />

        <TextInput
          style={inputStyle}
          placeholder="Mobile Number"
          keyboardType="phone-pad"
          maxLength={10}
          value={phone}
          onChangeText={setPhone}
          editable={!loading}
        />

        <TextInput
          style={inputStyle}
          placeholder="Full Delivery Address"
          multiline
          value={address}
          onChangeText={setAddress}
          editable={!loading}
        />

        <TextInput
          style={inputStyle}
          placeholder="City"
          value={city}
          onChangeText={setCity}
          editable={!loading}
        />

        <TextInput
          style={inputStyle}
          placeholder="PIN Code"
          keyboardType="number-pad"
          maxLength={6}
          value={pincode}
          onChangeText={setPincode}
          editable={!loading}
        />

        <Text style={{ fontSize: 18, fontWeight: "bold", marginTop: 25 }}>
          Payment Method
        </Text>

        <TouchableOpacity
          disabled={loading}
          onPress={() => setPaymentMethod("COD")}
          style={{
            padding: 15,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: paymentMethod === "COD" ? "#0877C9" : "#DCE4ED",
            borderRadius: 10,
            marginTop: 12,
          }}
        >
          <Text>
            {paymentMethod === "COD" ? "🔘" : "⚪"} Cash on Delivery
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          disabled={loading}
          onPress={() => setPaymentMethod("ONLINE")}
          style={{
            padding: 15,
            backgroundColor: "#FFFFFF",
            borderWidth: 1,
            borderColor: paymentMethod === "ONLINE" ? "#0877C9" : "#DCE4ED",
            borderRadius: 10,
            marginTop: 10,
          }}
        >
          <Text>
            {paymentMethod === "ONLINE" ? "🔘" : "⚪"} Online Payment
          </Text>
        </TouchableOpacity>

        <View
          style={{
            backgroundColor: "#FFFFFF",
            padding: 18,
            borderRadius: 12,
            marginTop: 25,
          }}
        >
          <Text style={{ fontSize: 18, fontWeight: "bold" }}>
            Order Summary
          </Text>

          <Text style={{ marginTop: 12 }}>Total Items: {totalItems}</Text>

          <Text
            style={{
              fontSize: 20,
              fontWeight: "bold",
              color: "#0877C9",
              marginTop: 12,
            }}
          >
            Total: ₹{subtotal.toLocaleString("en-IN")}
          </Text>
        </View>

        <TouchableOpacity
          onPress={handleContinue}
          disabled={loading}
          style={{
            backgroundColor: loading ? "#8ABCE0" : "#0877C9",
            padding: 17,
            borderRadius: 12,
            marginTop: 25,
            alignItems: "center",
          }}
        >
          {loading ? (
            <>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={{ color: "#FFFFFF", marginTop: 8 }}>
                Placing Order... Please Wait
              </Text>
            </>
          ) : (
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 17,
                fontWeight: "bold",
              }}
            >
              Place Order
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
