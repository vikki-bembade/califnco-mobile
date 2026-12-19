const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const { initializeApp, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
require("dotenv").config();

// Use a host-provided secret for deployments. The ignored local key remains a
// development-only fallback and is never read into logs or API responses.
const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)
  : require("./serviceAccountKey.json");

initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore();
const app = express();
const MAX_ORDER_LINES = 100;
const adminPanelOrigin = process.env.ADMIN_PANEL_ORIGIN?.replace(/\/+$/, "");

app.use(cors({
  origin(origin, callback) {
    if (
      !origin ||
      origin === "http://localhost:5173" ||
      origin === adminPanelOrigin
    ) {
      return callback(null, true);
    }
    return callback(new Error("Origin is not allowed."));
  },
}));
app.use(express.json({ limit: "64kb" }));

app.get("/", (req, res) => {
  res.json({ message: "Califnco Notification Server is running" });
});

class ApiError extends Error {
  constructor(status, message, outcome = "not_created") {
    super(message);
    this.status = status;
    this.outcome = outcome;
  }
}

async function requireFirebaseUser(req, res, next) {
  const authorization = req.get("authorization") || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return res.status(401).json({
      success: false,
      message: "A valid Firebase sign-in is required.",
      outcome: "not_created",
    });
  }

  try {
    req.firebaseUser = await getAuth().verifyIdToken(match[1]);
    return next();
  } catch (_error) {
    return res.status(401).json({
      success: false,
      message: "Your sign-in has expired. Please sign in again.",
      outcome: "not_created",
    });
  }
}

async function requireActiveAdmin(req, res, next) {
  try {
    const adminSnapshot = await db
      .collection("users")
      .doc(req.firebaseUser.uid)
      .get();
    const adminProfile = adminSnapshot.exists ? adminSnapshot.data() : null;

    if (
      adminProfile?.role?.toUpperCase() !== "ADMIN" ||
      adminProfile?.status?.toUpperCase() !== "ACTIVE"
    ) {
      return res.status(403).json({
        success: false,
        message: "An active administrator account is required.",
      });
    }

    return next();
  } catch (_error) {
    return res.status(500).json({
      success: false,
      message: "Unable to verify administrator access.",
    });
  }
}

function requireObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ApiError(400, `${label} must be an object.`);
  }
}

function requireOnlyKeys(value, allowedKeys, label) {
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    throw new ApiError(400, `${label} contains unsupported fields.`);
  }
}

function requireText(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new ApiError(400, `${label} is invalid.`);
  }
  return value.trim();
}

function normalizeMapLocation(value) {
  requireObject(value, "Map location");
  requireOnlyKeys(value, ["latitude", "longitude"], "Map location");

  if (
    typeof value.latitude !== "number" ||
    !Number.isFinite(value.latitude) ||
    value.latitude < -90 ||
    value.latitude > 90 ||
    typeof value.longitude !== "number" ||
    !Number.isFinite(value.longitude) ||
    value.longitude < -180 ||
    value.longitude > 180
  ) {
    throw new ApiError(400, "Map location coordinates are invalid.");
  }

  return { latitude: value.latitude, longitude: value.longitude };
}

function normalizeOrderRequest(kind, body) {
  requireObject(body, "Request");

  const allowedKeys = kind === "customer"
    ? ["requestId", "items", "customerName", "phone", "deliveryAddress"]
    : ["requestId", "items"];
  requireOnlyKeys(body, allowedKeys, "Request");

  const requestId = requireText(body.requestId, "Request ID", 128);
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(requestId)) {
    throw new ApiError(400, "Request ID is invalid.");
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > MAX_ORDER_LINES) {
    throw new ApiError(400, `An order must contain between 1 and ${MAX_ORDER_LINES} products.`);
  }

  const seenProductIds = new Set();
  const items = body.items.map((item) => {
    requireObject(item, "Order item");
    requireOnlyKeys(item, ["productId", "quantity"], "Order item");

    const productId = requireText(item.productId, "Product ID", 128);
    if (productId.includes("/")) {
      throw new ApiError(400, "Product ID is invalid.");
    }
    if (seenProductIds.has(productId)) {
      throw new ApiError(400, "Each product may appear only once in an order.");
    }
    seenProductIds.add(productId);

    if (!Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new ApiError(400, "Product quantities must be positive whole numbers.");
    }

    return { productId, quantity: item.quantity };
  });

  const normalized = { requestId, items };

  if (kind === "customer") {
    const name = requireText(body.customerName, "Customer name", 120);
    const phone = requireText(body.phone, "Phone number", 20);
    if (!/^[6-9]\d{9}$/.test(phone)) {
      throw new ApiError(400, "Enter a valid 10-digit phone number.");
    }

    requireObject(body.deliveryAddress, "Delivery address");
    requireOnlyKeys(
      body.deliveryAddress,
      ["address", "city", "pincode", "mapLocation"],
      "Delivery address"
    );
    const deliveryAddress = {
      address: requireText(body.deliveryAddress.address, "Delivery address", 500),
      city: requireText(body.deliveryAddress.city, "City", 100),
      pincode: requireText(body.deliveryAddress.pincode, "PIN code", 6),
      ...(body.deliveryAddress.mapLocation === undefined
        ? {}
        : { mapLocation: normalizeMapLocation(body.deliveryAddress.mapLocation) }),
    };
    if (!/^\d{6}$/.test(deliveryAddress.pincode)) {
      throw new ApiError(400, "Enter a valid 6-digit PIN code.");
    }

    normalized.customerName = name;
    normalized.phone = phone;
    normalized.deliveryAddress = deliveryAddress;
  }

  const requestHash = crypto
    .createHash("sha256")
    .update(JSON.stringify({ kind, ...normalized }))
    .digest("hex");

  return { ...normalized, requestHash };
}

function currencyInRupees(amountInPaise) {
  return amountInPaise / 100;
}

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

  // This project is deliberately locked to Razorpay Test Mode. Live keys must
  // never be accepted by this endpoint.
  if (!keyId?.startsWith("rzp_test_") || !keySecret) {
    throw new ApiError(
      503,
      "Razorpay Test Mode is not configured on the order server."
    );
  }

  return { keyId, keySecret };
}

function getPaymentIntentId(uid, requestId) {
  return crypto
    .createHash("sha256")
    .update(`razorpay-test:${uid}:${requestId}`)
    .digest("hex");
}

function isValidActiveCustomer(profile) {
  return profile?.role === "CUSTOMER" && profile?.status === "ACTIVE";
}

async function calculateCustomerCheckoutAmount(uid, request) {
  return db.runTransaction(async (transaction) => {
    const profileSnapshot = await transaction.get(db.collection("users").doc(uid));
    if (!profileSnapshot.exists || !isValidActiveCustomer(profileSnapshot.data())) {
      throw new ApiError(403, "An active customer account is required to pay online.");
    }

    const productSnapshots = [];
    for (const item of request.items) {
      const productRef = db.collection("products").doc(item.productId);
      productSnapshots.push({ item, snapshot: await transaction.get(productRef) });
    }

    let totalAmountPaise = 0;
    for (const { item, snapshot } of productSnapshots) {
      if (!snapshot.exists) {
        throw new ApiError(409, "A product in your cart is no longer available.");
      }
      const product = snapshot.data();
      if (
        product.active !== true ||
        typeof product.name !== "string" ||
        !product.name.trim()
      ) {
        throw new ApiError(409, "A product in your cart is no longer available.");
      }
      if (typeof product.price !== "number" || !Number.isFinite(product.price) || product.price <= 0) {
        throw new ApiError(409, "A product in your cart has an invalid price.");
      }
      if (!Number.isSafeInteger(product.stock) || product.stock < item.quantity) {
        throw new ApiError(409, "A product in your cart does not have enough stock.");
      }

      const unitPricePaise = Math.round(product.price * 100);
      const lineTotalPaise = unitPricePaise * item.quantity;
      if (
        !Number.isSafeInteger(unitPricePaise) ||
        unitPricePaise <= 0 ||
        !Number.isSafeInteger(lineTotalPaise)
      ) {
        throw new ApiError(409, "A product in your cart has an invalid price.");
      }
      totalAmountPaise += lineTotalPaise;
      if (!Number.isSafeInteger(totalAmountPaise)) {
        throw new ApiError(400, "The order total is too large.");
      }
    }

    return totalAmountPaise;
  });
}

async function createRazorpayOrder(config, amountPaise, intentId) {
  let response;
  try {
    response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: intentId.slice(0, 40),
      }),
    });
  } catch {
    throw new ApiError(
      502,
      "Unable to initialize the payment. Retry the same checkout; do not start another order.",
      "uncertain"
    );
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.id !== "string") {
    // Do not return or log the gateway response because it can contain account details.
    throw new ApiError(
      502,
      "Razorpay could not initialize this Test Mode payment.",
      response.status >= 500 ? "uncertain" : "not_created"
    );
  }
  return result.id;
}

async function getOrCreatePaymentIntent(uid, verifiedEmail, request) {
  const intentId = getPaymentIntentId(uid, request.requestId);
  const intentRef = db.collection("paymentIntents").doc(intentId);
  const existingSnapshot = await intentRef.get();

  const makeExistingResult = (intent) => {
    if (intent.userId !== uid || intent.requestHash !== request.requestHash) {
      throw new ApiError(
        409,
        "This payment attempt is already associated with different checkout details. Restore the original details or contact support.",
        "uncertain"
      );
    }
    if (intent.status === "VERIFIED") {
      return {
        completed: true,
        orderId: intent.orderId,
        totalItems: intent.totalItems,
        totalAmount: intent.totalAmount,
        paymentMethod: "RAZORPAY_TEST",
        paymentStatus: "PAID",
        orderStatus: "PLACED",
      };
    }
    if (intent.status !== "CREATED" || typeof intent.razorpayOrderId !== "string") {
      throw new ApiError(
        409,
        "The payment attempt needs support review. Do not pay again.",
        "uncertain"
      );
    }
    return {
      completed: false,
      requestId: request.requestId,
      razorpayOrderId: intent.razorpayOrderId,
      amountPaise: intent.amountPaise,
      currency: "INR",
    };
  };

  if (existingSnapshot.exists) {
    const existingIntent = existingSnapshot.data();
    const existing = makeExistingResult(existingIntent);
    if (existing.completed) return existing;

    const config = getRazorpayConfig();
    const gatewayPayments = await fetchRazorpayOrderPayments(
      config,
      existingIntent.razorpayOrderId
    );
    const capturedPayments = gatewayPayments.filter((payment) => payment.status === "captured");
    const authorizedPayments = gatewayPayments.filter((payment) => payment.status === "authorized");

    if (capturedPayments.length > 1) {
      throw new ApiError(
        409,
        "More than one payment was captured for this checkout. Do not pay again; contact support.",
        "uncertain"
      );
    }
    if (capturedPayments.length === 1) {
      const capturedPayment = capturedPayments[0];
      if (
        capturedPayment.order_id !== existingIntent.razorpayOrderId ||
        capturedPayment.amount !== existingIntent.amountPaise ||
        capturedPayment.currency !== "INR" ||
        typeof capturedPayment.id !== "string"
      ) {
        throw new ApiError(
          409,
          "The captured payment does not match this checkout. Do not pay again; contact support.",
          "uncertain"
        );
      }

      let recoveredOrder;
      try {
        recoveredOrder = await createOrderTransaction(
          "customer",
          uid,
          existingIntent.verifiedEmail || verifiedEmail || "",
          existingIntent.request,
          {
            intentRef,
            paymentMethod: "RAZORPAY_TEST",
            paymentStatus: "PAID",
            paymentId: capturedPayment.id,
            razorpayOrderId: existingIntent.razorpayOrderId,
            amountPaise: existingIntent.amountPaise,
          }
        );
      } catch (error) {
        console.error("Captured Razorpay payment needs order recovery:", intentRef.id);
        throw new ApiError(
          error instanceof ApiError ? error.status : 500,
          "Payment was received but the order needs confirmation. Do not pay again; contact support.",
          "uncertain"
        );
      }
      return {
        completed: true,
        orderId: recoveredOrder.orderId,
        totalItems: recoveredOrder.totalItems,
        totalAmount: recoveredOrder.totalAmount,
        paymentMethod: recoveredOrder.paymentMethod,
        paymentStatus: recoveredOrder.paymentStatus,
        orderStatus: recoveredOrder.orderStatus,
      };
    }
    if (authorizedPayments.length > 0) {
      throw new ApiError(
        409,
        "A payment is authorized and awaiting capture. Do not pay again; retry this checkout shortly.",
        "uncertain"
      );
    }
    return { ...existing, keyId: config.keyId };
  }

  const amountPaise = await calculateCustomerCheckoutAmount(uid, request);
  if (amountPaise <= 0) {
    throw new ApiError(400, "The order total must be greater than zero.");
  }
  const config = getRazorpayConfig();
  const razorpayOrderId = await createRazorpayOrder(config, amountPaise, intentId);
  const intent = {
    userId: uid,
    verifiedEmail: verifiedEmail || "",
    requestId: request.requestId,
    requestHash: request.requestHash,
    request: {
      requestId: request.requestId,
      items: request.items,
      customerName: request.customerName,
      phone: request.phone,
      deliveryAddress: request.deliveryAddress,
      requestHash: request.requestHash,
    },
    amountPaise,
    razorpayOrderId,
    status: "CREATED",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };

  const persistedIntent = await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(intentRef);
    if (snapshot.exists) return makeExistingResult(snapshot.data());
    transaction.create(intentRef, intent);
    return {
      completed: false,
      requestId: request.requestId,
      razorpayOrderId,
      amountPaise,
      currency: "INR",
    };
  });

  return persistedIntent.completed
    ? persistedIntent
    : { ...persistedIntent, keyId: config.keyId };
}

async function fetchRazorpayPayment(config, paymentId) {
  let response;
  try {
    response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`,
          Accept: "application/json",
        },
      }
    );
  } catch {
    throw new ApiError(
      502,
      "Payment verification is temporarily unavailable. Do not pay again; retry verification.",
      "uncertain"
    );
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || !result || typeof result.id !== "string") {
    throw new ApiError(
      502,
      "Payment verification is temporarily unavailable. Do not pay again; retry verification.",
      "uncertain"
    );
  }
  return result;
}

async function fetchRazorpayOrderPayments(config, orderId) {
  let response;
  try {
    response = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.keyId}:${config.keySecret}`).toString("base64")}`,
          Accept: "application/json",
        },
      }
    );
  } catch {
    throw new ApiError(
      502,
      "Payment status is temporarily unavailable. Do not pay again; retry this checkout.",
      "uncertain"
    );
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || !Array.isArray(result?.items)) {
    throw new ApiError(
      502,
      "Payment status is temporarily unavailable. Do not pay again; retry this checkout.",
      "uncertain"
    );
  }
  return result.items;
}

function hasValidRazorpaySignature(orderId, paymentId, signature, keySecret) {
  if (typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  const provided = Buffer.from(signature, "hex");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

async function createOrderTransaction(kind, uid, verifiedEmail, request, payment = null) {
  const orderId = crypto
    .createHash("sha256")
    .update(`${uid}:${request.requestId}`)
    .digest("hex");
  const orderRef = db.collection("orders").doc(orderId);
  const profileRef = db
    .collection(kind === "customer" ? "users" : "dealers")
    .doc(uid);

  return db.runTransaction(async (transaction) => {
    const profileSnapshot = await transaction.get(profileRef);
    if (!profileSnapshot.exists) {
      throw new ApiError(403, "Your account is not authorized to place this order.");
    }
    const profile = profileSnapshot.data();

    if (kind === "customer" && (profile.role !== "CUSTOMER" || profile.status !== "ACTIVE")) {
      throw new ApiError(403, "An active customer account is required to place this order.");
    }
    if (kind === "dealer" && (profile.role !== "DEALER" || profile.status !== "APPROVED")) {
      throw new ApiError(403, "An approved dealer account is required to place this order.");
    }

    const intentSnapshot = payment
      ? await transaction.get(payment.intentRef)
      : null;
    if (payment && (!intentSnapshot?.exists || intentSnapshot.data().userId !== uid)) {
      throw new ApiError(404, "The payment attempt could not be found.", "uncertain");
    }

    const existingOrder = await transaction.get(orderRef);
    if (existingOrder.exists) {
      const existing = existingOrder.data();
      if (existing.userId !== uid || existing.requestHash !== request.requestHash) {
        throw new ApiError(
          409,
          "This request ID is already associated with another order attempt. Retry the original checkout details.",
          "uncertain"
        );
      }
      if (
        payment &&
        (existing.paymentMethod !== payment.paymentMethod ||
          existing.razorpayPaymentId !== payment.paymentId)
      ) {
        throw new ApiError(409, "This payment has a different recorded result. Contact support before retrying.", "uncertain");
      }
      return {
        replay: true,
        orderId,
        totalItems: existing.totalItems,
        totalAmount: existing.totalAmount,
        paymentMethod: existing.paymentMethod,
        paymentStatus: existing.paymentStatus,
        orderStatus: existing.orderStatus,
      };
    }

    const productSnapshots = [];
    for (const item of request.items) {
      const productRef = db.collection("products").doc(item.productId);
      productSnapshots.push({
        item,
        ref: productRef,
        snapshot: await transaction.get(productRef),
      });
    }

    let totalItems = 0;
    let totalAmountPaise = 0;
    const orderItems = productSnapshots.map(({ item, snapshot }) => {
      if (!snapshot.exists) {
        throw new ApiError(409, "A product in your cart is no longer available.");
      }

      const product = snapshot.data();
      if (product.active !== true) {
        throw new ApiError(409, "A product in your cart is no longer available.");
      }

      if (typeof product.name !== "string" || !product.name.trim()) {
        throw new ApiError(409, "A product in your cart has invalid details.");
      }

      const unitPrice = kind === "customer" ? product.price : product.dealerPrice;
      if (typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new ApiError(409, "A product in your cart has an invalid price.");
      }

      if (!Number.isSafeInteger(product.stock) || product.stock < item.quantity) {
        throw new ApiError(409, "A product in your cart does not have enough stock.");
      }

      const unitPricePaise = Math.round(unitPrice * 100);
      const lineTotalPaise = unitPricePaise * item.quantity;
      if (unitPricePaise <= 0 || !Number.isSafeInteger(unitPricePaise) || !Number.isSafeInteger(lineTotalPaise)) {
        throw new ApiError(409, "A product in your cart has an invalid price.");
      }

      totalItems += item.quantity;
      totalAmountPaise += lineTotalPaise;
      if (!Number.isSafeInteger(totalItems) || !Number.isSafeInteger(totalAmountPaise)) {
        throw new ApiError(400, "The order total is too large.");
      }

      const lineTotal = currencyInRupees(lineTotalPaise);
      if (kind === "customer") {
        return {
          productId: item.productId,
          productName: product.name.trim(),
          price: currencyInRupees(unitPricePaise),
          quantity: item.quantity,
          itemTotal: lineTotal,
        };
      }

      return {
        productId: item.productId,
        productName: product.name.trim(),
        category: typeof product.category === "string" ? product.category : "",
        unitPrice: currencyInRupees(unitPricePaise),
        quantity: item.quantity,
        totalPrice: lineTotal,
      };
    });

    if (payment && totalAmountPaise !== payment.amountPaise) {
      throw new ApiError(
        409,
        "Payment was received, but the product total changed before the order could be confirmed. Do not pay again; contact support.",
        "uncertain"
      );
    }

    if (payment && intentSnapshot.data().status !== "CREATED") {
      throw new ApiError(409, "The payment attempt needs support review. Do not pay again.", "uncertain");
    }

    const totalAmount = currencyInRupees(totalAmountPaise);
    const orderData = kind === "customer"
      ? {
          userId: uid,
          customerName: request.customerName,
          email: verifiedEmail || profile.email || "",
          phone: request.phone,
          deliveryAddress: request.deliveryAddress,
          items: orderItems,
          totalItems,
          totalAmount,
          paymentMethod: payment?.paymentMethod || "COD",
          paymentStatus: payment?.paymentStatus || "PENDING",
          ...(payment
            ? {
                razorpayOrderId: payment.razorpayOrderId,
                razorpayPaymentId: payment.paymentId,
              }
            : {}),
          orderStatus: "PLACED",
          createdAt: FieldValue.serverTimestamp(),
          requestHash: request.requestHash,
        }
      : {
          userId: uid,
          orderType: "DEALER_BULK",
          dealerName: profile.name || "",
          businessName: profile.businessName || "",
          email: profile.email || verifiedEmail || "",
          phone: profile.phone || "",
          businessAddress: profile.businessAddress || "",
          items: orderItems,
          totalItems,
          totalAmount,
          paymentMethod: "MANUAL",
          paymentStatus: "PENDING",
          orderStatus: "PLACED",
          createdAt: FieldValue.serverTimestamp(),
          requestHash: request.requestHash,
        };

    // All reads and validation finish before any writes. Firestore commits the
    // stock changes and order create together, or commits none of them.
    for (const { item, ref, snapshot } of productSnapshots) {
      transaction.update(ref, { stock: snapshot.data().stock - item.quantity });
    }
    transaction.create(orderRef, orderData);
    if (payment) {
      transaction.update(payment.intentRef, {
        status: "VERIFIED",
        orderId,
        totalItems,
        totalAmount,
        razorpayPaymentId: payment.paymentId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    return {
      replay: false,
      orderId,
      totalItems,
      totalAmount,
      paymentMethod: payment?.paymentMethod || (kind === "customer" ? "COD" : "MANUAL"),
      paymentStatus: payment?.paymentStatus || "PENDING",
      orderStatus: "PLACED",
    };
  });
}

function orderEndpoint(kind) {
  return async (req, res) => {
    try {
      const request = normalizeOrderRequest(kind, req.body);
      const result = await createOrderTransaction(
        kind,
        req.firebaseUser.uid,
        req.firebaseUser.email || "",
        request
      );

      return res.status(result.replay ? 200 : 201).json({
        success: true,
        orderId: result.orderId,
        totalItems: result.totalItems,
        totalAmount: result.totalAmount,
        paymentMethod: result.paymentMethod,
        paymentStatus: result.paymentStatus,
        orderStatus: result.orderStatus,
        idempotentReplay: result.replay,
      });
    } catch (error) {
      const knownError = error instanceof ApiError;
      if (!knownError) {
        // Do not print request bodies, Firebase tokens, or credential details.
        console.error("Order request failed:", error && error.code ? String(error.code) : "internal");
      }

      return res.status(knownError ? error.status : 500).json({
        success: false,
        message: knownError ? error.message : "Unable to confirm the order result. Retry with the same checkout details.",
        outcome: knownError ? error.outcome : "uncertain",
      });
    }
  };
}

app.post("/orders/customer", requireFirebaseUser, orderEndpoint("customer"));
app.post("/orders/dealer-bulk", requireFirebaseUser, orderEndpoint("dealer"));

// Razorpay Test Mode only. The mobile client receives the public Key ID and
// server-created order ID; the Key Secret never leaves this server.
app.post("/payments/razorpay/create-order", requireFirebaseUser, async (req, res) => {
  try {
    const request = normalizeOrderRequest("customer", req.body);
    const result = await getOrCreatePaymentIntent(
      req.firebaseUser.uid,
      req.firebaseUser.email || "",
      request
    );

    if (result.completed) {
      return res.json({
        success: true,
        status: "PAID",
        orderId: result.orderId,
        totalItems: result.totalItems,
        totalAmount: result.totalAmount,
        paymentMethod: result.paymentMethod,
        paymentStatus: result.paymentStatus,
        orderStatus: result.orderStatus,
      });
    }

    return res.status(201).json({
      success: true,
      status: "CREATED",
      requestId: result.requestId,
      razorpayOrderId: result.razorpayOrderId,
      amountPaise: result.amountPaise,
      currency: result.currency,
      keyId: result.keyId,
    });
  } catch (error) {
    const knownError = error instanceof ApiError;
    if (!knownError) {
      console.error("Razorpay order initialization failed:", error && error.code ? String(error.code) : "internal");
    }
    return res.status(knownError ? error.status : 500).json({
      success: false,
      message: knownError ? error.message : "Unable to initialize the payment. Retry the same checkout.",
      outcome: knownError ? error.outcome : "uncertain",
    });
  }
});

app.post("/payments/razorpay/verify", requireFirebaseUser, async (req, res) => {
  try {
    requireObject(req.body, "Request");
    requireOnlyKeys(
      req.body,
      ["requestId", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature"],
      "Request"
    );
    const requestId = requireText(req.body.requestId, "Request ID", 128);
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(requestId)) {
      throw new ApiError(400, "Request ID is invalid.");
    }
    const razorpayOrderId = requireText(req.body.razorpay_order_id, "Razorpay order ID", 128);
    const razorpayPaymentId = requireText(req.body.razorpay_payment_id, "Razorpay payment ID", 128);
    const signature = requireText(req.body.razorpay_signature, "Razorpay signature", 128);
    if (
      razorpayOrderId.includes("/") ||
      razorpayPaymentId.includes("/") ||
      !/^[a-f0-9]{64}$/i.test(signature)
    ) {
      throw new ApiError(400, "Payment verification details are invalid.", "uncertain");
    }

    const uid = req.firebaseUser.uid;
    const intentRef = db
      .collection("paymentIntents")
      .doc(getPaymentIntentId(uid, requestId));
    const intentSnapshot = await intentRef.get();
    if (!intentSnapshot.exists || intentSnapshot.data().userId !== uid) {
      throw new ApiError(404, "The payment attempt could not be found.", "uncertain");
    }
    const intent = intentSnapshot.data();
    if (intent.requestId !== requestId || intent.razorpayOrderId !== razorpayOrderId) {
      throw new ApiError(409, "Payment details do not match this checkout.", "uncertain");
    }

    const config = getRazorpayConfig();
    if (!hasValidRazorpaySignature(razorpayOrderId, razorpayPaymentId, signature, config.keySecret)) {
      throw new ApiError(400, "Razorpay could not verify this payment result.", "uncertain");
    }

    if (intent.status === "VERIFIED") {
      if (intent.razorpayPaymentId !== razorpayPaymentId) {
        throw new ApiError(
          409,
          "This checkout already has a different verified payment. Do not pay again; contact support.",
          "uncertain"
        );
      }
      return res.json({
        success: true,
        orderId: intent.orderId,
        totalItems: intent.totalItems,
        totalAmount: intent.totalAmount,
        paymentMethod: "RAZORPAY_TEST",
        paymentStatus: "PAID",
        orderStatus: "PLACED",
        idempotentReplay: true,
      });
    }
    if (intent.status !== "CREATED") {
      throw new ApiError(409, "The payment attempt needs support review. Do not pay again.", "uncertain");
    }

    const gatewayPayment = await fetchRazorpayPayment(config, razorpayPaymentId);
    if (
      gatewayPayment.order_id !== razorpayOrderId ||
      gatewayPayment.amount !== intent.amountPaise ||
      gatewayPayment.currency !== "INR"
    ) {
      throw new ApiError(
        409,
        "The payment amount does not match this checkout. Do not pay again; contact support.",
        "uncertain"
      );
    }
    if (gatewayPayment.status !== "captured") {
      throw new ApiError(
        409,
        "Payment is not captured yet. Do not pay again; retry verification after capture.",
        "uncertain"
      );
    }

    let result;
    try {
      result = await createOrderTransaction(
        "customer",
        uid,
        intent.verifiedEmail || req.firebaseUser.email || "",
        intent.request,
        {
          intentRef,
          paymentMethod: "RAZORPAY_TEST",
          paymentStatus: "PAID",
          paymentId: razorpayPaymentId,
          razorpayOrderId,
          amountPaise: intent.amountPaise,
        }
      );
    } catch (error) {
      // A captured payment must never be presented as a normal failed attempt.
      console.error("Captured Razorpay payment needs order recovery:", intentRef.id);
      throw new ApiError(
        error instanceof ApiError ? error.status : 500,
        "Payment was received but the order needs confirmation. Do not pay again; contact support.",
        "uncertain"
      );
    }

    return res.status(result.replay ? 200 : 201).json({
      success: true,
      orderId: result.orderId,
      totalItems: result.totalItems,
      totalAmount: result.totalAmount,
      paymentMethod: result.paymentMethod,
      paymentStatus: result.paymentStatus,
      orderStatus: result.orderStatus,
      idempotentReplay: result.replay,
    });
  } catch (error) {
    const knownError = error instanceof ApiError;
    if (!knownError) {
      console.error("Razorpay verification failed:", error && error.code ? String(error.code) : "internal");
    }
    return res.status(knownError ? error.status : 500).json({
      success: false,
      message: knownError
        ? error.message
        : "Payment verification is uncertain. Do not pay again; retry verification.",
      outcome: knownError ? error.outcome : "uncertain",
    });
  }
});

// Only signed-in, active administrators can send notifications through this
// public endpoint. Never log or return the Firebase or Expo push tokens.
app.post("/send-notification", requireFirebaseUser, requireActiveAdmin, async (req, res) => {
  try {
    const { userId, title, body, data = {} } = req.body;

    if (!userId || !title || !body) {
      return res.status(400).json({
        success: false,
        message: "userId, title and body are required",
      });
    }

    const tokenDoc = await db.collection("deviceTokens").doc(userId).get();

    if (!tokenDoc.exists) {
      return res.status(404).json({
        success: false,
        message: "No push token found for this user",
      });
    }

    const expoPushToken = tokenDoc.data().expoPushToken;

    if (!expoPushToken?.startsWith("ExponentPushToken[")) {
      return res.status(400).json({
        success: false,
        message: "Invalid Expo push token",
      });
    }

    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: expoPushToken,
        sound: "default",
        title,
        body,
        data,
        priority: "high",
      }),
    });

    const result = await response.json().catch(() => null);

    if (!response.ok || result.data?.status !== "ok") {
      return res.status(502).json({
        success: false,
        message: "Expo rejected the notification",
      });
    }

    return res.json({
      success: true,
      message: "Notification accepted by Expo",
      result,
    });
  } catch (error) {
    console.error("Notification request failed:", error && error.code ? String(error.code) : "internal");
    return res.status(500).json({
      success: false,
      message: "Unable to send the notification.",
    });
  }
});

app.use((error, req, res, _next) => {
  if (error && error.status === 413) {
    return res.status(413).json({ success: false, message: "Request is too large." });
  }
  return res.status(400).json({ success: false, message: "Invalid request body." });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Califnco server listening on port ${PORT}`);
});
