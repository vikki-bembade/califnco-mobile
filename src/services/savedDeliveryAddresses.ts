import {
  addDoc,
  collection,
  getDocs,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase/firebase";
import {
  isDeliveryMapLocation,
  type DeliveryMapLocation,
} from "../types/deliveryMapLocation";

export type SavedDeliveryAddress = {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  mapLocation?: DeliveryMapLocation;
  updatedAt?: { toMillis?: () => number };
};

export type DeliveryAddressInput = Omit<SavedDeliveryAddress, "id" | "updatedAt">;

function isAddress(value: Record<string, unknown>, id: string): value is Record<string, unknown> & SavedDeliveryAddress {
  return (
    typeof value.customerName === "string" &&
    typeof value.phone === "string" &&
    typeof value.address === "string" &&
    typeof value.city === "string" &&
    typeof value.pincode === "string" &&
    (value.mapLocation === undefined || isDeliveryMapLocation(value.mapLocation)) &&
    (value.updatedAt === undefined ||
      (typeof value.updatedAt === "object" && value.updatedAt !== null)) &&
    id.length > 0
  );
}

export async function loadSavedDeliveryAddresses(
  uid: string
): Promise<SavedDeliveryAddress[]> {
  const snapshot = await getDocs(
    collection(db, "users", uid, "savedAddresses")
  );

  return snapshot.docs
    .map((addressDoc) => {
      const data = addressDoc.data();
      if (!isAddress(data, addressDoc.id)) return null;
      return { ...data, id: addressDoc.id } as SavedDeliveryAddress;
    })
    .filter((address): address is SavedDeliveryAddress => address !== null)
    .sort(
      (left, right) =>
        (right.updatedAt?.toMillis?.() || 0) -
        (left.updatedAt?.toMillis?.() || 0)
    );
}

export async function saveDeliveryAddress(
  uid: string,
  address: DeliveryAddressInput,
  existingAddresses: SavedDeliveryAddress[]
): Promise<void> {
  const normalized = {
    customerName: address.customerName.trim(),
    phone: address.phone.trim(),
    address: address.address.trim(),
    city: address.city.trim(),
    pincode: address.pincode.trim(),
    ...(address.mapLocation ? { mapLocation: address.mapLocation } : {}),
  };
  const alreadySaved = existingAddresses.some(
    (saved) =>
      saved.customerName.trim() === normalized.customerName &&
      saved.phone.trim() === normalized.phone &&
      saved.address.trim() === normalized.address &&
      saved.city.trim() === normalized.city &&
      saved.pincode.trim() === normalized.pincode &&
      saved.mapLocation?.latitude === normalized.mapLocation?.latitude &&
      saved.mapLocation?.longitude === normalized.mapLocation?.longitude
  );

  if (alreadySaved) return;

  await addDoc(collection(db, "users", uid, "savedAddresses"), {
    ...normalized,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}
