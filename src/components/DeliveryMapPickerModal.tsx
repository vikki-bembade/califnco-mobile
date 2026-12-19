import React, { useCallback, useState } from "react";
import {
  Modal,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import DeliveryMapSurface from "./DeliveryMapSurface";
import {
  isDeliveryMapLocation,
  type DeliveryMapLocation,
} from "../types/deliveryMapLocation";

type Props = {
  initialLocation: DeliveryMapLocation | null;
  onClose: () => void;
  onConfirm: (location: DeliveryMapLocation) => void;
};

export default function DeliveryMapPickerModal({
  initialLocation,
  onClose,
  onConfirm,
}: Props) {
  const [selectedLocation, setSelectedLocation] =
    useState<DeliveryMapLocation | null>(initialLocation);

  const handleLocationChange = useCallback(
    async (location: DeliveryMapLocation) => {
      if (isDeliveryMapLocation(location)) setSelectedLocation(location);
    },
    []
  );

  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: "#F4F7FC" }}
        edges={["top", "bottom"]}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}
        >
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Cancel map selection"
            style={{ paddingVertical: 8, paddingRight: 14 }}
          >
            <Text style={{ color: "#0877C9", fontWeight: "700", fontSize: 16 }}>
              Cancel
            </Text>
          </TouchableOpacity>
          <Text
            style={{
              flex: 1,
              color: "#17324D",
              fontSize: 18,
              fontWeight: "700",
              textAlign: "center",
              marginRight: 56,
            }}
          >
            Choose delivery location
          </Text>
        </View>

        <View style={{ flex: 1, overflow: "hidden" }}>
          <DeliveryMapSurface
            initialLocation={initialLocation}
            onLocationChange={handleLocationChange}
            dom={{
              style: { flex: 1 },
              scrollEnabled: false,
              userAgent: "CalifncoMobile/1.0",
            }}
          />
        </View>

        <View
          style={{
            backgroundColor: "#FFFFFF",
            paddingHorizontal: 18,
            paddingTop: 14,
            paddingBottom: 12,
            borderTopWidth: 1,
            borderTopColor: "#DCE4ED",
          }}
        >
          <Text style={{ color: "#64748B", fontSize: 12 }}>
            {selectedLocation
              ? `Pin: ${selectedLocation.latitude.toFixed(6)}, ${selectedLocation.longitude.toFixed(6)}`
              : "Move the map to choose a location."}
          </Text>
          <TouchableOpacity
            disabled={!selectedLocation}
            onPress={() => {
              if (selectedLocation) onConfirm(selectedLocation);
            }}
            accessibilityRole="button"
            accessibilityLabel="Use selected delivery location"
            style={{
              backgroundColor: selectedLocation ? "#0877C9" : "#94A3B8",
              padding: 15,
              borderRadius: 10,
              alignItems: "center",
              marginTop: 10,
            }}
          >
            <Text style={{ color: "#FFFFFF", fontSize: 16, fontWeight: "700" }}>
              Use this location
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
