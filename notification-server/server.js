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
    requireOnlyKeys(body.deliveryAddress, ["address", "city", "pincode"], "Delivery address");
    const deliveryAddress = {
      address: requireText(body.deliveryAddress.address, "Delivery address", 500),
      city: requireText(body.deliveryAddress.city, "City", 100),
      pincode: requireText(body.deliveryAddress.pincode, "PIN code", 6),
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

async function createOrderTransaction(kind, uid, verifiedEmail, request) {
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
          paymentMethod: "COD",
          paymentStatus: "PENDING",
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

    return {
      replay: false,
      orderId,
      totalItems,
      totalAmount,
      paymentMethod: kind === "customer" ? "COD" : "MANUAL",
      paymentStatus: "PENDING",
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
