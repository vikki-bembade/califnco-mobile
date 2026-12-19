
import React, { useCallback, useEffect, useRef, useState } from "react";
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
import DeliveryMapPickerModal from "../components/DeliveryMapPickerModal";
import {
  loadSavedDeliveryAddresses,
  saveDeliveryAddress,
  type SavedDeliveryAddress,
} from "../services/savedDeliveryAddresses";
import type { DeliveryMapLocation } from "../types/deliveryMapLocation";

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
  const [mapLocation, setMapLocation] = useState<DeliveryMapLocation | null>(null);
  const [mapPickerVisible, setMapPickerVisible] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("COD");
  const [savedAddresses, setSavedAddresses] = useState<SavedDeliveryAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [addressesLoading, setAddressesLoading] = useState(true);
  const [addressLoadFailed, setAddressLoadFailed] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(true);
  const [saveAddressForNextOrder, setSaveAddressForNextOrder] = useState(true);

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

  useEffect(() => {
    let active = true;
    const uid = auth.currentUser?.uid;

    if (!uid) {
      setAddressesLoading(false);
      return () => {
        active = false;
      };
    }

    loadSavedDeliveryAddresses(uid)
      .then((addresses) => {
        if (!active) return;
        setSavedAddresses(addresses);
        if (addresses.length > 0) {
          const mostRecent = addresses[0];
          setSelectedAddressId(mostRecent.id);
          setName(mostRecent.customerName);
          setPhone(mostRecent.phone);
          setAddress(mostRecent.address);
          setCity(mostRecent.city);
          setPincode(mostRecent.pincode);
          setMapLocation(mostRecent.mapLocation || null);
          setShowAddressForm(false);
        }
      })
      .catch(() => {
        if (active) setAddressLoadFailed(true);
      })
      .finally(() => {
        if (active) setAddressesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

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
          ...(mapLocation ? { mapLocation } : {}),
        },

        items: cartItems.map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
        })),
      };

      let order: OrderResult | undefined;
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
          let proof: Awaited<ReturnType<typeof RazorpayCheckout.open>> | undefined;
          let recoveredOrder: OrderResult | undefined;
          let recoveryMessage = "";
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
          } catch (error: unknown) {
            // Razorpay can capture a payment even when its native sheet
            // returns an error. Recheck the same server-side intent; this
            // does not create or reopen a payment.
            try {
              const recovery = await startRazorpayPayment(
                checkoutPayload,
                currentUser
              );
              if (recovery.kind === "completed") {
                recoveredOrder = recovery.order;
              } else if (recovery.kind === "verify") {
                recoveredOrder = await verifyRazorpayPayment(
                  recovery.requestId,
                  recovery.proof,
                  currentUser
                );
              } else {
                recoveryMessage =
                  "The server could not confirm a captured payment yet.";
              }
            } catch (recoveryError: unknown) {
              recoveryMessage =
                recoveryError instanceof Error
                  ? recoveryError.message
                      .replace(/rzp_(?:live|test)_[a-z0-9]+/gi, "[key hidden]")
                      .replace(/(key[_ -]?secret\s*[:=]\s*)\S+/gi, "$1[hidden]")
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 180)
                  : "Payment status could not be checked.";
            }

            if (recoveredOrder) {
              order = recoveredOrder;
              successTitle = "Payment Successful!";
            } else {
              const razorpayError =
                error && typeof error === "object"
                  ? (error as { code?: string | number; description?: string })
                  : undefined;
              const errorCode =
                typeof razorpayError?.code === "string" ||
                typeof razorpayError?.code === "number"
                  ? String(razorpayError.code)
                  : "";
              const errorDescription =
                typeof razorpayError?.description === "string"
                  ? razorpayError.description.replace(/\s+/g, " ").trim().slice(0, 180)
                  : "";
              const exceptionMessage =
                error instanceof Error
                  ? error.message
                      .replace(/rzp_(?:live|test)_[a-z0-9]+/gi, "[key hidden]")
                      .replace(/(key[_ -]?secret\s*[:=]\s*)\S+/gi, "$1[hidden]")
                      .replace(/\s+/g, " ")
                      .trim()
                      .slice(0, 180)
                  : "";
              const diagnostic = [
                errorCode ? `Code: ${errorCode}` : "",
                recoveryMessage,
                errorDescription || exceptionMessage,
              ].filter(Boolean).join(" — ");
              Alert.alert(
                "Payment not completed",
                `${diagnostic || "Razorpay checkout did not return a payment result."}\n\nYour cart is saved. The app checked the existing payment attempt without starting another payment. If the dashboard shows an authorized or captured payment, do not pay again; contact support if the app does not confirm the order.`
              );
              return;
            }
          }

          if (!recoveredOrder) {
            if (!proof) {
              throw new Error("Razorpay did not return a payment result.");
            }
            order = await verifyRazorpayPayment(
              paymentAttempt.requestId,
              proof,
              currentUser
            );
            successTitle = "Payment Successful!";
          }
        }
      } else {
        order = await submitOrderRequest("customer", checkoutPayload, currentUser);
      }

      if (!order) {
        throw new Error("The order result could not be confirmed. Do not pay again.");
      }

      let addressSaveFailed = false;
      if (showAddressForm && saveAddressForNextOrder) {
        let addressSaveTimer: ReturnType<typeof setTimeout> | undefined;
        try {
          const saved = await Promise.race([
            saveDeliveryAddress(
              currentUser.uid,
              {
                customerName: name,
                phone,
                address,
                city,
                pincode,
                ...(mapLocation ? { mapLocation } : {}),
              },
              savedAddresses
            )
              .then(() => true)
              .catch(() => false),
            new Promise<boolean>((resolve) => {
              addressSaveTimer = setTimeout(() => resolve(false), 3000);
            })
          ]);
          addressSaveFailed = !saved;
        } catch {
          // An address-book write must not undo or hide a confirmed order.
          addressSaveFailed = true;
        } finally {
          if (addressSaveTimer) clearTimeout(addressSaveTimer);
        }
      }

      // Clear cart only after successful order creation.
      clearCart();

      Alert.alert(
        successTitle,
        `Your Order ID:\n${order.orderId}${
          addressSaveFailed
            ? "\n\nYour order is placed, but we could not confirm that this address was saved for next time."
            : ""
        }`,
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

        {addressesLoading ? (
          <Text style={{ color: "#64748B", marginTop: 12 }}>
            Loading saved delivery addresses...
          </Text>
        ) : null}

        {addressLoadFailed ? (
          <Text style={{ color: "#B45309", marginTop: 12 }}>
            Saved addresses could not be loaded. You can still enter delivery details below.
          </Text>
        ) : null}

        {savedAddresses.length > 0 ? (
          <View style={{ marginTop: 12 }}>
            <Text style={{ color: "#334155", fontSize: 14, fontWeight: "600", marginBottom: 8 }}>
              Saved delivery addresses
            </Text>
            {savedAddresses.map((savedAddress) => {
              const selected = selectedAddressId === savedAddress.id && !showAddressForm;
              return (
                <TouchableOpacity
                  key={savedAddress.id}
                  disabled={loading}
                  onPress={() => {
                    setSelectedAddressId(savedAddress.id);
                    setName(savedAddress.customerName);
                    setPhone(savedAddress.phone);
                    setAddress(savedAddress.address);
                    setCity(savedAddress.city);
                    setPincode(savedAddress.pincode);
                    setMapLocation(savedAddress.mapLocation || null);
                    setShowAddressForm(false);
                  }}
                  style={{
                    backgroundColor: "#FFFFFF",
                    borderWidth: 1,
                    borderColor: selected ? "#0877C9" : "#DCE4ED",
                    borderRadius: 10,
                    padding: 12,
                    marginBottom: 8,
                  }}
                >
                  <Text style={{ color: "#1E293B", fontWeight: "600" }}>
                    {savedAddress.customerName} · {savedAddress.phone}
                  </Text>
                  <Text style={{ color: "#475569", marginTop: 4 }}>
                    {savedAddress.address}, {savedAddress.city} - {savedAddress.pincode}
                  </Text>
                  {savedAddress.mapLocation ? (
                    <Text style={{ color: "#64748B", fontSize: 12, marginTop: 4 }}>
                      Map pin saved
                    </Text>
                  ) : null}
                  {selected ? (
                    <Text style={{ color: "#0877C9", fontWeight: "600", marginTop: 6 }}>
                      Selected for this order
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              disabled={loading}
              onPress={() => {
                setSelectedAddressId(null);
                setName("");
                setPhone("");
                setAddress("");
                setCity("");
                setPincode("");
                setMapLocation(null);
                setSaveAddressForNextOrder(true);
                setShowAddressForm(true);
              }}
              style={{ paddingVertical: 8, alignSelf: "flex-start" }}
            >
              <Text style={{ color: "#0877C9", fontWeight: "700" }}>
                + Add a new address
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {showAddressForm ? (
          <>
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
              onChangeText={(value) => {
                setAddress(value);
                setMapLocation(null);
              }}
              editable={!loading}
            />

            <Text style={fieldLabelStyle}>City</Text>
            <TextInput
              style={inputStyle}
              placeholder="Enter your city"
              placeholderTextColor="#718096"
              value={city}
              onChangeText={(value) => {
                setCity(value);
                setMapLocation(null);
              }}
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
              onChangeText={(value) => {
                setPincode(value);
                setMapLocation(null);
              }}
              editable={!loading}
            />

            <View style={{ marginTop: 16 }}>
              <Text style={fieldLabelStyle}>Delivery location on map</Text>
              <Text style={{ color: "#64748B", fontSize: 12, marginTop: 4 }}>
                Select the exact drop-off point. Keep the street address, city, and PIN code above complete.
              </Text>
              <TouchableOpacity
                disabled={loading}
                onPress={() => setMapPickerVisible(true)}
                accessibilityRole="button"
                style={{
                  backgroundColor: "#FFFFFF",
                  borderWidth: 1,
                  borderColor: mapLocation ? "#0877C9" : "#DCE4ED",
                  borderRadius: 10,
                  padding: 14,
                  marginTop: 8,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "#0877C9", fontWeight: "700" }}>
                  {mapLocation ? "Update map pin" : "Choose on map"}
                </Text>
              </TouchableOpacity>
              {mapLocation ? (
                <Text style={{ color: "#475569", fontSize: 12, marginTop: 6 }}>
                  Pin selected: {mapLocation.latitude.toFixed(6)}, {mapLocation.longitude.toFixed(6)}
                </Text>
              ) : null}
            </View>

            <TouchableOpacity
              disabled={loading}
              onPress={() => setSaveAddressForNextOrder((value) => !value)}
              style={{ flexDirection: "row", alignItems: "center", marginTop: 14 }}
            >
              <Text style={{ color: saveAddressForNextOrder ? "#0877C9" : "#64748B", fontSize: 16 }}>
                {saveAddressForNextOrder ? "☑" : "□"}
              </Text>
              <Text style={{ color: "#475569", marginLeft: 8, flex: 1 }}>
                Save this address to your account for future orders
              </Text>
            </TouchableOpacity>
          </>
        ) : null}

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
      {mapPickerVisible ? (
        <DeliveryMapPickerModal
          initialLocation={mapLocation}
          onClose={() => setMapPickerVisible(false)}
          onConfirm={(location) => {
            setMapLocation(location);
            setMapPickerVisible(false);
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
