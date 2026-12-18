import AsyncStorage from "@react-native-async-storage/async-storage";
import { type User } from "firebase/auth";
import { collection, doc } from "firebase/firestore";
import { auth, db } from "../firebase/firebase";

type OrderKind = "customer" | "dealer-bulk";

type OrderResult = {
  success: true;
  orderId: string;
  totalItems: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  idempotentReplay: boolean;
};

type StoredAttempt = {
  requestId: string;
  fingerprint: string;
  state: "uncertain" | "completed";
};

const configuredApiUrl = process.env.EXPO_PUBLIC_ORDER_API_URL;

function getApiBaseUrl(): string {
  const baseUrl = configuredApiUrl?.trim().replace(/\/+$/, "");
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    throw new Error(
      "Order service is not configured. Set EXPO_PUBLIC_ORDER_API_URL to the order server URL."
    );
  }
  return baseUrl;
}

// This fingerprint is only used to notice a changed checkout while a result is
// uncertain. The server independently hashes and validates the full request.
function fingerprint(value: string): string {
  let first = 2166136261;
  let second = 2246822519;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 16777619);
    second = Math.imul(second ^ code, 3266489917);
  }
  return `${value.length}-${(first >>> 0).toString(16)}-${(second >>> 0).toString(16)}`;
}

function getAttemptStorageKey(uid: string, kind: OrderKind): string {
  return `califnco:order-attempt:${kind}:${uid}`;
}

async function getOrCreateAttempt(
  uid: string,
  kind: OrderKind,
  payloadFingerprint: string
): Promise<{ storageKey: string; attempt: StoredAttempt }> {
  const storageKey = getAttemptStorageKey(uid, kind);
  const storedValue = await AsyncStorage.getItem(storageKey);

  if (storedValue) {
    let storedAttempt: StoredAttempt;
    try {
      storedAttempt = JSON.parse(storedValue) as StoredAttempt;
    } catch {
      throw new Error(
        "A previous order attempt could not be recovered. Keep these checkout details and contact support before placing another order."
      );
    }

    if (
      typeof storedAttempt.requestId !== "string" ||
      typeof storedAttempt.fingerprint !== "string" ||
      !["uncertain", "completed"].includes(storedAttempt.state)
    ) {
      throw new Error(
        "A previous order attempt could not be recovered. Keep these checkout details and contact support before placing another order."
      );
    }

    if (storedAttempt.state === "uncertain") {
      if (storedAttempt.fingerprint !== payloadFingerprint) {
        throw new Error(
          "A previous order attempt has an uncertain result. Restore the same cart and checkout details, then retry it before starting another order."
        );
      }
      return { storageKey, attempt: storedAttempt };
    }
  }

  const attempt: StoredAttempt = {
    requestId: doc(collection(db, "orders")).id,
    fingerprint: payloadFingerprint,
    state: "uncertain",
  };
  await AsyncStorage.setItem(storageKey, JSON.stringify(attempt));
  return { storageKey, attempt };
}

export async function submitOrderRequest(
  kind: OrderKind,
  payload: Record<string, unknown>,
  currentUser: User
): Promise<OrderResult> {
  const baseUrl = getApiBaseUrl();
  const signedInUser = auth.currentUser;
  if (!signedInUser || signedInUser.uid !== currentUser.uid) {
    throw new Error("Please sign in again before placing your order.");
  }

  const idToken = await signedInUser.getIdToken();
  const serializedPayload = JSON.stringify(payload);
  if (!serializedPayload) {
    throw new Error("Checkout details could not be prepared for order submission.");
  }
  const payloadFingerprint = fingerprint(serializedPayload);
  const { storageKey, attempt } = await getOrCreateAttempt(
    signedInUser.uid,
    kind,
    payloadFingerprint
  );

  let response: Response;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    const request = fetch(`${baseUrl}/orders/${kind}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ ...payload, requestId: attempt.requestId }) || "{}",
    });
    const timeout = new Promise<never>((_resolve, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error("Order request timed out.")), 30000);
    });
    response = await Promise.race([request, timeout]);
  } catch {
    throw new Error(
      "The order result could not be confirmed. Your request ID is saved; retry with the same cart and checkout details to avoid a duplicate order."
    );
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }

  let responseBody: Partial<OrderResult> & {
    message?: string;
    outcome?: "not_created" | "uncertain";
  };
  try {
    responseBody = await response.json();
  } catch {
    throw new Error(
      "The order result could not be confirmed. Retry with the same cart and checkout details to avoid a duplicate order."
    );
  }

  if (!responseBody || typeof responseBody !== "object") {
    throw new Error(
      "The order result could not be confirmed. Retry with the same cart and checkout details to avoid a duplicate order."
    );
  }

  if (!response.ok) {
    if (responseBody.outcome === "not_created") {
      const rejectedAttempt: StoredAttempt = { ...attempt, state: "completed" };
      await AsyncStorage.setItem(storageKey, JSON.stringify(rejectedAttempt));
      await AsyncStorage.removeItem(storageKey);
    }
    throw new Error(
      responseBody.message ||
        (responseBody.outcome === "uncertain"
          ? "The order result is uncertain. Retry with the same checkout details."
          : "Unable to place the order.")
    );
  }

  if (
    responseBody.success !== true ||
    typeof responseBody.orderId !== "string" ||
    typeof responseBody.totalAmount !== "number" ||
    typeof responseBody.totalItems !== "number"
  ) {
    throw new Error(
      "The order result could not be confirmed. Retry with the same cart and checkout details to avoid a duplicate order."
    );
  }

  const completedAttempt: StoredAttempt = { ...attempt, state: "completed" };
  try {
    await AsyncStorage.setItem(storageKey, JSON.stringify(completedAttempt));
    await AsyncStorage.removeItem(storageKey);
  } catch {
    // The response is confirmed and the server remains idempotent if the local
    // cleanup cannot be completed.
  }

  return responseBody as OrderResult;
}
