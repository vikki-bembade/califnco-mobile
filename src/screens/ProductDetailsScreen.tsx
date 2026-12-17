
import React, { useState } from "react";
import {
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { RootStackParamList } from "../Navigator/AppNavigator";
import { useCart } from "../context/CartContext";

type Props = NativeStackScreenProps<
  RootStackParamList,
  "ProductDetails"
>;

export default function ProductDetailsScreen({
  navigation,
  route,
}: Props) {
  const { product } = route.params;
  const { addToCart } = useCart();

  const [quantity, setQuantity] = useState(1);

  const totalPrice = product.price * quantity;

  const increase = () => {
    setQuantity((previous) => previous + 1);
  };

  const decrease = () => {
    setQuantity((previous) => Math.max(1, previous - 1));
  };

  const handleAddToCart = () => {
    addToCart(product, quantity);

    Alert.alert(
      "Added to Cart",
      `${quantity} x ${product.name} added successfully.`,
      [
        {
          text: "Continue Shopping",
          style: "cancel",
        },
        {
          text: "View Cart",
          onPress: () => navigation.navigate("Cart"),
        },
      ]
    );
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#F4F7FC" }}
      edges={["top", "bottom"]}
    >
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View
          style={{
            paddingHorizontal: 20,
            paddingVertical: 15,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={{ fontSize: 25, color: "#17324D" }}>←</Text>
          </TouchableOpacity>

          <Text
            style={{
              fontSize: 18,
              fontWeight: "bold",
              color: "#17324D",
              marginLeft: 18,
            }}
          >
            Product Details
          </Text>
        </View>

        {/* Product Image */}
        <View
          style={{
            backgroundColor: "#FFFFFF",
            marginHorizontal: 20,
            borderRadius: 16,
            height: 280,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          {product.imageUrl ? (
            <Image
              source={{ uri: product.imageUrl }}
              style={{ width: "85%", height: "85%" }}
              resizeMode="contain"
            />
          ) : (
            <Text style={{ color: "#718096" }}>
              No Image Available
            </Text>
          )}
        </View>

        {/* Product Information */}
        <View style={{ padding: 20 }}>
          <Text
            style={{
              color: "#0877C9",
              fontSize: 14,
              fontWeight: "600",
            }}
          >
            {product.category}
          </Text>

          <Text
            style={{
              fontSize: 24,
              fontWeight: "bold",
              color: "#17324D",
              marginTop: 8,
            }}
          >
            {product.name}
          </Text>

          <Text
            style={{
              fontSize: 25,
              fontWeight: "bold",
              color: "#0877C9",
              marginTop: 15,
            }}
          >
            ₹{product.price.toLocaleString("en-IN")}
          </Text>

          {/* Availability */}
          <View
            style={{
              backgroundColor: product.active
                ? "#E5F7EC"
                : "#FDE8E8",
              padding: 10,
              borderRadius: 8,
              alignSelf: "flex-start",
              marginTop: 15,
            }}
          >
            <Text
              style={{
                color: product.active ? "#168044" : "#C53030",
                fontWeight: "600",
              }}
            >
              {product.active ? "Available" : "Unavailable"}
            </Text>
          </View>

          {/* Description */}
          <Text
            style={{
              fontSize: 18,
              fontWeight: "bold",
              color: "#17324D",
              marginTop: 25,
            }}
          >
            Product Description
          </Text>

          <Text
            style={{
              fontSize: 15,
              color: "#667085",
              lineHeight: 24,
              marginTop: 10,
            }}
          >
            {product.description || "No product description available."}
          </Text>

          {/* Quantity Selector */}
          <Text
            style={{
              fontSize: 18,
              fontWeight: "bold",
              color: "#17324D",
              marginTop: 25,
            }}
          >
            Select Quantity
          </Text>

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              marginTop: 15,
              gap: 20,
            }}
          >
            <TouchableOpacity
              onPress={decrease}
              disabled={quantity === 1}
              style={{
                width: 45,
                height: 45,
                borderRadius: 10,
                backgroundColor: quantity === 1 ? "#D1D5DB" : "#0877C9",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#FFFFFF", fontSize: 25 }}>−</Text>
            </TouchableOpacity>

            <Text
              style={{
                fontSize: 20,
                fontWeight: "bold",
                color: "#17324D",
              }}
            >
              {quantity}
            </Text>

            <TouchableOpacity
              onPress={increase}
              style={{
                width: 45,
                height: 45,
                borderRadius: 10,
                backgroundColor: "#0877C9",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#FFFFFF", fontSize: 25 }}>+</Text>
            </TouchableOpacity>
          </View>

          {/* Total Price */}
          <View
            style={{
              marginTop: 25,
              padding: 15,
              backgroundColor: "#FFFFFF",
              borderRadius: 12,
            }}
          >
            <Text style={{ color: "#718096", fontSize: 14 }}>
              Total Price ({quantity} items)
            </Text>

            <Text
              style={{
                fontSize: 25,
                fontWeight: "bold",
                color: "#0877C9",
                marginTop: 5,
              }}
            >
              ₹{totalPrice.toLocaleString("en-IN")}
            </Text>
          </View>

          {/* Add to Cart */}
          <TouchableOpacity
            onPress={handleAddToCart}
            disabled={product.active === false}
            style={{
              backgroundColor:
                product.active === false ? "#A0AEC0" : "#0877C9",
              padding: 16,
              borderRadius: 12,
              alignItems: "center",
              marginTop: 25,
              marginBottom: 25,
            }}
          >
            <Text
              style={{
                color: "#FFFFFF",
                fontSize: 16,
                fontWeight: "bold",
              }}
            >
              {product.active === false
                ? "Currently Unavailable"
                : "Add to Cart"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
