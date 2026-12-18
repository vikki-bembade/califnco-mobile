import AsyncStorage from "@react-native-async-storage/async-storage";
import { type User } from "firebase/auth";
import { collection, doc } from "firebase/firestore";
import { auth, db } from "../firebase/firebase";

type OrderKind = "customer" | "dealer-bulk";

export type OrderResult = {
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

export type RazorpayPaymentProof = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayAttempt = {
  requestId: string;
  fingerprint: string;
  state?: "pending" | "completed";
  verification?: RazorpayPaymentProof;
};

type RazorpayCreateResponse =
  | {
      success: true;
      status: "CREATED";
      requestId: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: "INR";
      keyId: string;
    }
  | {
      success: true;
      status: "PAID";
      orderId: string;
      totalItems: number;
      totalAmount: number;
      paymentMethod: string;
      paymentStatus: string;
      orderStatus: string;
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
      (storedAttempt.state !== undefined &&
        !["pending", "completed"].includes(storedAttempt.state)) ||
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

function getRazorpayAttemptStorageKey(uid: string): string {
  return `califnco:razorpay-attempt:${uid}`;
}

async function getOrCreateRazorpayAttempt(
  uid: string,
  payloadFingerprint: string
): Promise<{ storageKey: string; attempt: RazorpayAttempt }> {
  const storageKey = getRazorpayAttemptStorageKey(uid);
  const storedValue = await AsyncStorage.getItem(storageKey);

  if (storedValue) {
    let storedAttempt: RazorpayAttempt;
    try {
      storedAttempt = JSON.parse(storedValue) as RazorpayAttempt;
    } catch {
      throw new Error(
        "A previous online payment result could not be recovered. Do not pay again; contact support."
      );
    }

    if (
      typeof storedAttempt.requestId !== "string" ||
      typeof storedAttempt.fingerprint !== "string" ||
      (storedAttempt.verification !== undefined &&
        (typeof storedAttempt.verification.razorpay_order_id !== "string" ||
          typeof storedAttempt.verification.razorpay_payment_id !== "string" ||
          typeof storedAttempt.verification.razorpay_signature !== "string"))
    ) {
      throw new Error(
        "A previous online payment result could not be recovered. Do not pay again; contact support."
      );
    }

    if (storedAttempt.state === "completed") {
      // A previous verified order only remained in local storage because
      // cleanup failed; it must not block a new checkout.
    } else if (storedAttempt.fingerprint === payloadFingerprint) {
      return { storageKey, attempt: storedAttempt };
    } else if (storedAttempt.verification) {
      throw new Error(
        "A previous payment is still being verified. Restore the same checkout details and retry verification; do not pay again."
      );
    }
  }

  const attempt: RazorpayAttempt = {
    requestId: doc(collection(db, "orders")).id,
    fingerprint: payloadFingerprint,
    state: "pending",
  };
  await AsyncStorage.setItem(storageKey, JSON.stringify(attempt));
  return { storageKey, attempt };
}

async function postPaymentRequest<T>(
  path: string,
  body: Record<string, unknown>,
  currentUser: User,
  timeoutMessage: string
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const signedInUser = auth.currentUser;
  if (!signedInUser || signedInUser.uid !== currentUser.uid) {
    throw new Error("Please sign in again before paying.");
  }

  const idToken = await signedInUser.getIdToken();
  let response: Response;
  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    const request = fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${idToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    const timeout = new Promise<never>((_resolve, reject) => {
      timeoutHandle = setTimeout(() => reject(new Error(timeoutMessage)), 30000);
    });
    response = await Promise.race([request, timeout]);
  } catch (error) {
    if (error instanceof Error && error.message === timeoutMessage) throw error;
    throw new Error(timeoutMessage);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }

  let responseBody: (T & { success?: boolean; message?: string }) | undefined;
  try {
    responseBody = await response.json();
  } catch {
    throw new Error(timeoutMessage);
  }
  if (!response.ok || !responseBody || responseBody.success !== true) {
    throw new Error(responseBody?.message || "Unable to confirm the online payment.");
  }
  return responseBody;
}

export type RazorpayCheckoutStart =
  | {
      kind: "checkout";
      requestId: string;
      order: Extract<RazorpayCreateResponse, { status: "CREATED" }>;
    }
  | { kind: "verify"; requestId: string; proof: RazorpayPaymentProof }
  | { kind: "completed"; order: OrderResult };

export async function startRazorpayPayment(
  payload: Record<string, unknown>,
  currentUser: User
): Promise<RazorpayCheckoutStart> {
  const signedInUser = auth.currentUser;
  if (!signedInUser || signedInUser.uid !== currentUser.uid) {
    throw new Error("Please sign in again before paying.");
  }
  const serializedPayload = JSON.stringify(payload);
  if (!serializedPayload) throw new Error("Checkout details could not be prepared.");
  const { storageKey, attempt } = await getOrCreateRazorpayAttempt(
    signedInUser.uid,
    fingerprint(serializedPayload)
  );

  if (attempt.verification) {
    return {
      kind: "verify",
      requestId: attempt.requestId,
      proof: attempt.verification,
    };
  }

  const response = await postPaymentRequest<RazorpayCreateResponse>(
    "/payments/razorpay/create-order",
    { ...payload, requestId: attempt.requestId },
    currentUser,
    "Payment setup could not be confirmed. Retry the same checkout without changing details."
  );

  if (response.status === "PAID") {
    await AsyncStorage.setItem(storageKey, JSON.stringify({ ...attempt, state: "completed" })).catch(
      () => undefined
    );
    await AsyncStorage.removeItem(storageKey).catch(() => undefined);
    return {
      kind: "completed",
      order: { ...response, idempotentReplay: true },
    };
  }

  if (
    !response.keyId.startsWith("rzp_test_") ||
    response.amountPaise <= 0 ||
    !Number.isSafeInteger(response.amountPaise)
  ) {
    throw new Error("Razorpay Test Mode did not return valid checkout details.");
  }

  return { kind: "checkout", requestId: attempt.requestId, order: response };
}

export async function verifyRazorpayPayment(
  requestId: string,
  proof: RazorpayPaymentProof,
  currentUser: User
): Promise<OrderResult> {
  const signedInUser = auth.currentUser;
  if (!signedInUser || signedInUser.uid !== currentUser.uid) {
    throw new Error("Please sign in again to verify your payment. Do not pay again.");
  }
  const storageKey = getRazorpayAttemptStorageKey(signedInUser.uid);
  const storedValue = await AsyncStorage.getItem(storageKey);
  let attempt: RazorpayAttempt | null = null;
  try {
    attempt = storedValue ? (JSON.parse(storedValue) as RazorpayAttempt) : null;
  } catch {
    // The callback is still held in memory; saving a replacement lets the
    // server retry it safely using the same idempotent payment intent.
  }
  if (!attempt || attempt.requestId !== requestId) {
    throw new Error("This payment result could not be matched to checkout. Do not pay again; contact support.");
  }

  const verificationAttempt: RazorpayAttempt = {
    ...attempt,
    state: "pending",
    verification: proof,
  };
  await AsyncStorage.setItem(storageKey, JSON.stringify(verificationAttempt));

  const response = await postPaymentRequest<OrderResult & { idempotentReplay?: boolean }>(
    "/payments/razorpay/verify",
    { requestId, ...proof },
    currentUser,
    "Payment verification timed out. Do not pay again; retry verification."
  );
  if (
    typeof response.orderId !== "string" ||
    typeof response.totalAmount !== "number" ||
    typeof response.totalItems !== "number"
  ) {
    throw new Error("Payment verification is uncertain. Do not pay again; retry verification.");
  }

  await AsyncStorage.setItem(
    storageKey,
    JSON.stringify({ requestId, fingerprint: attempt.fingerprint, state: "completed" })
  ).catch(() => undefined);
  await AsyncStorage.removeItem(storageKey).catch(() => undefined);
  return response;
}
