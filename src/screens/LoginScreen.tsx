
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";

import { auth, db } from "../firebase/firebase";
import { RootStackParamList } from "../Navigator/AppNavigator";
import {
  registerPushNotifications,
  savePushToken,
} from "../notifications/registerPushNotifications";

type Props = NativeStackScreenProps<RootStackParamList, "Login">;
type AccountType = "CUSTOMER" | "DEALER";

export default function LoginScreen({ navigation }: Props) {
  const [accountType, setAccountType] =
    useState<AccountType>("CUSTOMER");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const registerDeviceToken = async (uid: string) => {
    try {
      const token = await registerPushNotifications();

      if (token) {
        await savePushToken(uid, token);
        console.log("Push token saved successfully.");
      }
    } catch (error) {
      // Notification failure should not prevent login.
      console.error("Unable to save push token:", error);
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert(
        "Validation Error",
        "Please enter email and password."
      );
      return;
    }

    try {
      setLoading(true);

      const userCredential = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );

      const uid = userCredential.user.uid;

      // CUSTOMER LOGIN
      if (accountType === "CUSTOMER") {
        const userDoc = await getDoc(doc(db, "users", uid));

        if (!userDoc.exists()) {
          await signOut(auth);
          Alert.alert("Login Failed", "Customer profile not found.");
          return;
        }

        const userData = userDoc.data();

        if (
          userData.role !== "CUSTOMER" ||
          userData.status?.toUpperCase() !== "ACTIVE"
        ) {
          await signOut(auth);
          Alert.alert(
            "Login Failed",
            "Customer account is not active."
          );
          return;
        }

        await registerDeviceToken(uid);

        navigation.replace("CustomerHome");
        return;
      }

      // DEALER LOGIN
      const dealerDoc = await getDoc(doc(db, "dealers", uid));

      if (!dealerDoc.exists()) {
        await signOut(auth);
        Alert.alert("Login Failed", "Dealer application not found.");
        return;
      }

      const dealerData = dealerDoc.data();
      const dealerStatus = dealerData.status?.toUpperCase();

      if (dealerData.role !== "DEALER") {
        await signOut(auth);
        Alert.alert("Login Failed", "Invalid dealer account.");
        return;
      }

      if (dealerStatus === "PENDING") {
        await signOut(auth);
        Alert.alert(
          "Approval Pending",
          "Your dealer registration is awaiting admin approval."
        );
        return;
      }

      if (dealerStatus !== "APPROVED") {
        await signOut(auth);
        Alert.alert(
          "Login Failed",
          "Your dealer account has not been approved."
        );
        return;
      }

      await registerDeviceToken(uid);

      console.log("Approved dealer. Opening Dealer Dashboard.");
      navigation.replace("DealerDashboard");

    } catch (error: any) {
      console.log("Login Error:", error);

      Alert.alert(
        "Login Failed",
        error.code === "auth/invalid-credential"
          ? "Invalid email or password."
          : error.message || "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterNavigation = () => {
    if (accountType === "CUSTOMER") {
      navigation.navigate("CustomerRegistration");
    } else {
      navigation.navigate("DealerRegistration");
    }
  };

  return (
    <SafeAreaView
      style={styles.container}
      edges={["top", "bottom"]}
    >
      <StatusBar
        barStyle="dark-content"
        back-groundColor="#F4F8FC"
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>CALIFNCO</Text>
            <Text style={styles.tagline}>
              Pure Water. Healthy Life.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.heading}>Welcome Back!</Text>
            <Text style={styles.subtitle}>
              Sign in to continue
            </Text>

            <Text style={styles.label}>Select Account Type</Text>

            <View style={styles.accountContainer}>
              {(["CUSTOMER", "DEALER"] as AccountType[]).map(
                (type) => (
                  <TouchableOpacity
                    key={type}
                    style={[
                      styles.accountButton,
                      accountType === type && styles.selectedAccount,
                    ]}
                    onPress={() => setAccountType(type)}
                  >
                    <Text
                      style={[
                        styles.accountText,
                        accountType === type && styles.selectedText,
                      ]}
                    >
                      {type === "CUSTOMER" ? "Customer" : "Dealer"}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>

            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              placeholderTextColor="#888"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your password"
              placeholderTextColor="#888"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <TouchableOpacity
              style={[
                styles.loginButton,
                loading && styles.disabledButton,
              ]}
              onPress={handleLogin}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.loginButtonText}>Login</Text>
              )}
            </TouchableOpacity>

            <View style={styles.registerContainer}>
              <Text style={styles.registerText}>
                Don't have an account?
              </Text>

              <TouchableOpacity onPress={handleRegisterNavigation}>
                <Text style={styles.registerLink}> Register</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.bottomText}>
            © 2026 Califnco Water Purifiers
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8FC",
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 22,
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: 35,
  },
  logo: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#087ECA",
    letterSpacing: 2,
  },
  tagline: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 6,
  },
  card: {
    backgroundColor: "#FFFFFF",
    padding: 24,
    borderRadius: 18,
    elevation: 4,
  },
  heading: {
    fontSize: 26,
    fontWeight: "bold",
    color: "#172B4D",
  },
  subtitle: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 6,
    marginBottom: 25,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 9,
    marginTop: 15,
  },
  accountContainer: {
    flexDirection: "row",
    gap: 12,
  },
  accountButton: {
    flex: 1,
    padding: 13,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    alignItems: "center",
  },
  selectedAccount: {
    backgroundColor: "#087ECA",
    borderColor: "#087ECA",
  },
  accountText: {
    color: "#334155",
    fontWeight: "600",
  },
  selectedText: {
    color: "#FFFFFF",
  },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    padding: 14,
    fontSize: 15,
    color: "#172B4D",
  },
  loginButton: {
    backgroundColor: "#087ECA",
    padding: 16,
    borderRadius: 9,
    alignItems: "center",
    marginTop: 28,
  },
  disabledButton: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  registerContainer: {
    flexDirection: "row",
    justifyContent: "center",
    marginTop: 22,
  },
  registerText: {
    color: "#64748B",
  },
  registerLink: {
    color: "#087ECA",
    fontWeight: "bold",
  },
  bottomText: {
    textAlign: "center",
    color: "#94A3B8",
    marginTop: 25,
    fontSize: 12,
  },
});
