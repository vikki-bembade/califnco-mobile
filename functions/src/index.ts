
import { onDocumentUpdated } from "firebase-functions/v2/firestore";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

initializeApp();

const db = getFirestore();

async function sendPushNotification(
  userId: string,
  title: string,
  body: string,
  data: Record<string, string> = {}
) {
  const tokenDoc = await db.collection("deviceTokens").doc(userId).get();

  if (!tokenDoc.exists) {
    console.log(`No device token found for user: ${userId}`);
    return;
  }

  const token = tokenDoc.data()?.expoPushToken;

  if (!token || !token.startsWith("ExponentPushToken[")) {
    console.log(`Invalid Expo push token for user: ${userId}`);
    return;
  }

  const response = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      to: token,
      sound: "default",
      title,
      body,
      data,
      priority: "high",
    }),
  });

  const result = await response.json();
  console.log("Expo notification response:", result);
}

// CUSTOMER / DEALER ORDER STATUS NOTIFICATIONS
export const onOrderStatusChanged = onDocumentUpdated(
  "orders/{orderId}",
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    if (!before || !after) return;

    if (before.orderStatus === after.orderStatus) return;

    const userId = after.userId;

    if (!userId) return;

    await sendPushNotification(
      userId,
      "Order Status Updated",
      `Your order status is now ${after.orderStatus}.`,
      {
        type: "ORDER_STATUS",
        orderId: event.params.orderId,
        status: after.orderStatus,
      }
    );
  }
);

// DEALER APPROVAL / REJECTION NOTIFICATIONS
export const onDealerStatusChanged = onDocumentUpdated(
  "dealers/{dealerId}",
  async (event) => {
    const before = event.data?.before.data();
    const after = event.data?.after.data();

    if (!before || !after) return;

    if (before.status === after.status) return;

    if (!["APPROVED", "REJECTED"].includes(after.status)) return;

    const title =
      after.status === "APPROVED"
        ? "Dealer Application Approved"
        : "Dealer Application Rejected";

    const body =
      after.status === "APPROVED"
        ? "Congratulations! Your dealer account has been approved."
        : "Your dealer application has been rejected. Please contact our team.";

    await sendPushNotification(
      event.params.dealerId,
      title,
      body,
      {
        type: "DEALER_STATUS",
        status: after.status,
      }
    );
  }
);
