
import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";

import { auth, db } from "../firebase/firebase";

export default function DealerRegistrationScreen({ navigation }: any) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleRegistration = async () => {
    if (
      !name.trim() ||
      !email.trim() ||
      !phone.trim() ||
      !businessName.trim() ||
      !businessAddress.trim() ||
      !password ||
      !confirmPassword
    ) {
      Alert.alert("Validation Error", "Please fill in all fields.");
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      Alert.alert("Validation Error", "Please enter a valid email.");
      return;
    }

    if (!/^\d{10}$/.test(phone.trim())) {
      Alert.alert("Validation Error", "Enter a valid 10-digit phone number.");
      return;
    }

    if (password.length < 6) {
      Alert.alert("Validation Error", "Password must contain at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert("Validation Error", "Passwords do not match.");
      return;
    }

    try {
      setLoading(true);

      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      const uid = credential.user.uid;

      await setDoc(doc(db, "dealers", uid), {
        uid,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        businessName: businessName.trim(),
        businessAddress: businessAddress.trim(),
        role: "DEALER",
        status: "PENDING",
        createdAt: serverTimestamp(),
      });

      Alert.alert(
        "Registration Submitted",
        "Your dealer application has been submitted successfully. You can log in after admin approval.",
        [
          {
            text: "OK",
            onPress: () => navigation.replace("Login"),
          },
        ]
      );
    } catch (error: any) {
      console.log("Dealer Registration Error:", error);

      Alert.alert(
        "Registration Failed",
        error.code === "auth/email-already-in-use"
          ? "This email is already registered."
          : error.message || "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backButton}>← Back to Login</Text>
          </TouchableOpacity>

          <Text style={styles.logo}>CALIFNCO</Text>
          <Text style={styles.heading}>Dealer Registration</Text>
          <Text style={styles.subtitle}>
            Register your business and become our dealer partner.
          </Text>

          <View style={styles.form}>
            <Text style={styles.label}>Dealer Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your full name"
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Phone Number</Text>
            <TextInput
              style={styles.input}
              placeholder="10-digit phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              maxLength={10}
            />

            <Text style={styles.label}>Business Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter business name"
              value={businessName}
              onChangeText={setBusinessName}
            />

            <Text style={styles.label}>Business Address</Text>
            <TextInput
              style={[styles.input, styles.addressInput]}
              placeholder="Enter complete business address"
              value={businessAddress}
              onChangeText={setBusinessAddress}
              multiline
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Create password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
            />

            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Confirm password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
            />

            <TouchableOpacity
              style={[styles.button, loading && styles.disabledButton]}
              onPress={handleRegistration}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Submit Registration</Text>
              )}
            </TouchableOpacity>

            <Text style={styles.note}>
              Your account will remain pending until an administrator
              approves your application.
            </Text>
          </View>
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
    padding: 22,
    paddingBottom: 35,
  },
  backButton: {
    color: "#087ECA",
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 25,
  },
  logo: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#087ECA",
    textAlign: "center",
    letterSpacing: 2,
  },
  heading: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#172B4D",
    textAlign: "center",
    marginTop: 18,
  },
  subtitle: {
    color: "#64748B",
    textAlign: "center",
    marginTop: 8,
    marginBottom: 22,
  },
  form: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    elevation: 3,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#334155",
    marginTop: 15,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 9,
    padding: 13,
    fontSize: 15,
    color: "#172B4D",
  },
  addressInput: {
    minHeight: 85,
    textAlignVertical: "top",
  },
  button: {
    backgroundColor: "#087ECA",
    padding: 16,
    borderRadius: 9,
    alignItems: "center",
    marginTop: 28,
  },
  disabledButton: {
    opacity: 0.6,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  note: {
    color: "#64748B",
    fontSize: 12,
    textAlign: "center",
    marginTop: 18,
    lineHeight: 18,
  },
});
