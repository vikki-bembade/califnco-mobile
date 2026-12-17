
import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { useCart } from "../context/CartContext";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../Navigator/AppNavigator";
import CustomerBottomNav from "../components/CustomerBottomNav";

type Props = NativeStackScreenProps<RootStackParamList, "Cart">;

export default function CartScreen({ navigation }: Props) {
  const {
    cartItems,
    increaseQuantity,
    decreaseQuantity,
    removeFromCart,
    subtotal,
    totalItems,
  } = useCart();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#F4F7FC" }}
      edges={["top"]}
    >
      <View style={{ flex: 1 }}>
        <View style={{ padding: 20 }}>
          <Text style={{ fontSize: 26, fontWeight: "bold", color: "#17324D" }}>
            My Cart
          </Text>

          <Text style={{ color: "#7B8794", marginTop: 5 }}>
            {totalItems} items in your cart
          </Text>
        </View>

        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{ marginHorizontal: 20, marginBottom: 10 }}
        >
          <Text style={{ color: "#0877C9", fontWeight: "600", fontSize: 16 }}>
            ← Continue Shopping
          </Text>
        </TouchableOpacity>

        {cartItems.length === 0 ? (
          <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
            <Text style={{ fontSize: 18, color: "#7B8794" }}>
              Your cart is empty.
            </Text>
          </View>
        ) : (
          <>
            <FlatList
              style={{ flex: 1 }}
              data={cartItems}
              keyExtractor={(item) => item.product.id}
              contentContainerStyle={{ padding: 16 }}
              renderItem={({ item }) => (
                <View
                  style={{
                    backgroundColor: "#FFFFFF",
                    padding: 16,
                    marginBottom: 12,
                    borderRadius: 14,
                  }}
                >
                  <Text style={{ fontSize: 17, fontWeight: "bold", color: "#17324D" }}>
                    {item.product.name}
                  </Text>

                  <Text style={{ color: "#0877C9", fontSize: 16, marginTop: 8 }}>
                    ₹{item.product.price.toLocaleString("en-IN")}
                  </Text>

                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginTop: 14,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => decreaseQuantity(item.product.id)}
                      style={{ backgroundColor: "#E8F2FB", padding: 10, borderRadius: 8 }}
                    >
                      <Text style={{ fontSize: 18 }}>−</Text>
                    </TouchableOpacity>

                    <Text style={{ marginHorizontal: 18, fontSize: 16 }}>
                      {item.quantity}
                    </Text>

                    <TouchableOpacity
                      onPress={() => increaseQuantity(item.product.id)}
                      style={{ backgroundColor: "#E8F2FB", padding: 10, borderRadius: 8 }}
                    >
                      <Text style={{ fontSize: 18 }}>+</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => removeFromCart(item.product.id)}
                      style={{ marginLeft: "auto" }}
                    >
                      <Text style={{ color: "#DC3545", fontWeight: "600" }}>
                        Remove
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={{ marginTop: 12, fontWeight: "600", color: "#17324D" }}>
                    Item Total: ₹{(item.product.price * item.quantity).toLocaleString("en-IN")}
                  </Text>
                </View>
              )}
            />

            <View style={{ backgroundColor: "#FFFFFF", padding: 20 }}>
              <Text style={{ fontSize: 20, fontWeight: "bold", color: "#17324D" }}>
                Subtotal: ₹{subtotal.toLocaleString("en-IN")}
              </Text>

              <TouchableOpacity
                onPress={() => navigation.navigate("Checkout")}
                style={{
                  backgroundColor: "#0877C9",
                  padding: 16,
                  borderRadius: 12,
                  marginTop: 15,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "#FFFFFF", fontWeight: "bold", fontSize: 16 }}>
                  Proceed to Checkout
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      <CustomerBottomNav activeTab="Cart" />
    </SafeAreaView>
  );
}
