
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

import { auth } from "../firebase/firebase";
import RazorpayCheckout from "react-native-razorpay";
import {
  type OrderResult,
  startRazorpayPayment,
  submitOrderRequest,
  verifyRazorpayPayment,
} from "../services/orderApi";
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

    orderInProgress.current = true;
    setLoading(true);

    try {
      const checkoutPayload = {
        customerName: name.trim(),
        phone: phone.trim(),
        deliveryAddress: {
          address: address.trim(),
          city: city.trim(),
          pincode: pincode.trim(),
        },

        items: cartItems.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
      };

      let order: OrderResult;
      let successTitle = "Order Placed Successfully!";
      if (paymentMethod === "ONLINE") {
        const paymentAttempt = await startRazorpayPayment(checkoutPayload, currentUser);

        if (paymentAttempt.kind === "completed") {
          order = paymentAttempt.order;
        } else if (paymentAttempt.kind === "verify") {
          order = await verifyRazorpayPayment(
            paymentAttempt.requestId,
            paymentAttempt.proof,
            currentUser
          );
          successTitle = "Payment Successful!";
        } else {
          let proof: Awaited<ReturnType<typeof RazorpayCheckout.open>>;
          try {
            proof = await RazorpayCheckout.open({
              key: paymentAttempt.order.keyId,
              order_id: paymentAttempt.order.razorpayOrderId,
              amount: String(paymentAttempt.order.amountPaise),
              currency: "INR",
              name: "Califnco Water Purifier",
              description: "Water purifier order",
              prefill: {
                name: name.trim(),
                contact: phone.trim(),
                email: currentUser.email || "",
              },
              theme: { color: "#0877C9" },
            });
          } catch {
            Alert.alert(
              "Payment not completed",
              "Checkout was closed or did not complete. Your cart is saved. If your bank shows a successful payment, do not pay again; retry this checkout to verify it."
            );
            return;
          }

          order = await verifyRazorpayPayment(
            paymentAttempt.requestId,
            proof,
            currentUser
          );
          successTitle = "Payment Successful!";
        }
      } else {
        order = await submitOrderRequest("customer", checkoutPayload, currentUser);
      }

      // Clear cart only after successful order creation.
      clearCart();

      Alert.alert(
        successTitle,
        `Your Order ID:\n${order.orderId}`,
        [
          {
            text: "View My Orders",
            onPress: () => navigation.replace("MyOrders"),
          },
        ],
        { cancelable: false }
      );
    } catch (error: any) {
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

        <Text style={fieldLabelStyle}>Full name</Text>
        <TextInput
          style={inputStyle}
          placeholder="Enter your full name"
          placeholderTextColor="#718096"
          value={name}
          onChangeText={setName}
          editable={!loading}
        />

        <Text style={fieldLabelStyle}>Mobile number</Text>
        <TextInput
          style={inputStyle}
          placeholder="Enter your 10-digit mobile number"
          placeholderTextColor="#718096"
          keyboardType="phone-pad"
          maxLength={10}
          value={phone}
          onChangeText={setPhone}
          editable={!loading}
        />

        <Text style={fieldLabelStyle}>Delivery address</Text>
        <TextInput
          style={inputStyle}
          placeholder="House number, street, area, landmark"
          placeholderTextColor="#718096"
          multiline
          textAlignVertical="top"
          value={address}
          onChangeText={setAddress}
          editable={!loading}
        />

        <Text style={fieldLabelStyle}>City</Text>
        <TextInput
          style={inputStyle}
          placeholder="Enter your city"
          placeholderTextColor="#718096"
          value={city}
          onChangeText={setCity}
          editable={!loading}
        />

        <Text style={fieldLabelStyle}>PIN code</Text>
        <TextInput
          style={inputStyle}
          placeholder="Enter your 6-digit PIN code"
          placeholderTextColor="#718096"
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
