import React, { useState } from "react";
import {
  View,
  Text,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { C, styles, Field, Button, Err } from "../components/ui";
import { publicApi } from "../api";
export default function Auth({ onLogin }) {
  const [mode, setMode] = useState("login"),
    [form, setForm] = useState({
      email: "",
      password: "",
      firstName: "",
      lastName: "",
      token: "",
      newPassword: "",
    }),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const change = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const switchMode = (m) => {
    setMode(m);
    setError("");
    setMessage("");
  };
  const submit = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const email = form.email.trim().toLowerCase();
      if (!email) throw Error("Enter your email.");
      if (mode === "login") {
        if (!form.password) throw Error("Enter your password.");
        const r = await publicApi("/user/login", {
          method: "POST",
          body: { email, password: form.password },
        });
        await onLogin(r.token);
      }
      if (mode === "signup") {
        if (
          !form.firstName.trim() ||
          !form.lastName.trim() ||
          form.password.length < 6
        )
          throw Error(
            "Enter your name and a password of at least 6 characters.",
          );
        const b = await publicApi("/business/my");
        if (!b.business?.id)
          throw Error(
            "Restaurant has not been configured. Contact your administrator.",
          );
        const r = await publicApi("/user/signup", {
          method: "POST",
          body: {
            businessId: b.business.id,
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            email,
            password: form.password,
          },
        });
        await onLogin(r.token);
      }
      if (mode === "forgot") {
        await publicApi("/user/forgot-password", {
          method: "POST",
          body: { email },
        });
        setMode("reset");
        setMessage(
          "Check your email for the reset link. Open it in your browser, or paste its link or token below.",
        );
      }
      if (mode === "reset") {
        await publicApi("/user/reset-password", {
          method: "POST",
          body: {
            email,
            token: form.token.match(/[?&]token=([^&]+)/)?.[1]
              ? decodeURIComponent(form.token.match(/[?&]token=([^&]+)/)[1])
              : form.token.trim(),
            newPassword: form.newPassword,
          },
        });
        setMode("login");
        setMessage("Password reset. Sign in using your new password.");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: C.deep }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          padding: 22,
          gap: 22,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: "center", gap: 9 }}>
          <Image
            source={require("../../assets/logo.jpg")}
            style={{
              width: 100,
              height: 100,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: C.gold,
            }}
          />
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "900" }}>
            Usama Lahori POS
          </Text>
          <Text style={{ color: "#e8ce9e", fontSize: 13 }}>
            Restaurant management system
          </Text>
        </View>
        <View
          style={[
            styles.card,
            {
              width: "100%",
              maxWidth: 440,
              alignSelf: "center",
              padding: 22,
              gap: 15,
            },
          ]}
        >
          <Text style={styles.heading}>
            {
              {
                login: "Welcome back",
                signup: "Create account",
                forgot: "Forgot password",
                reset: "Reset password",
              }[mode]
            }
          </Text>
          <Text style={styles.sub}>
            {mode === "login"
              ? "Sign in to continue to your dashboard."
              : "Use your restaurant account email."}
          </Text>
          <Err error={error} />
          {message && <Text style={{ color: C.green }}>{message}</Text>}
          {mode === "signup" && (
            <>
              <Field
                label="First name"
                value={form.firstName}
                onChangeText={(v) => change("firstName", v)}
              />
              <Field
                label="Last name"
                value={form.lastName}
                onChangeText={(v) => change("lastName", v)}
              />
            </>
          )}
          <Field
            label="Email address"
            value={form.email}
            onChangeText={(v) => change("email", v)}
            keyboardType="email-address"
          />
          {["signup", "login"].includes(mode) && (
            <Field
              label="Password"
              value={form.password}
              onChangeText={(v) => change("password", v)}
              secureTextEntry
            />
          )}
          {mode === "reset" && (
            <>
              <Field
                label="Reset link or token"
                value={form.token}
                onChangeText={(v) => change("token", v)}
              />
              <Field
                label="New password"
                value={form.newPassword}
                onChangeText={(v) => change("newPassword", v)}
                secureTextEntry
              />
            </>
          )}
          <Button
            label={
              busy
                ? "Please wait…"
                : {
                    login: "Sign in",
                    signup: "Sign up",
                    forgot: "Send reset email",
                    reset: "Reset password",
                  }[mode]
            }
            disabled={busy}
            onPress={submit}
          />
          {mode === "login" ? (
            <>
              <TouchableOpacity onPress={() => switchMode("forgot")}>
                <Text
                  style={{
                    textAlign: "center",
                    color: C.wine,
                    fontWeight: "700",
                  }}
                >
                  Forgot password?
                </Text>
              </TouchableOpacity>
              <Button
                secondary
                label="Create account"
                onPress={() => switchMode("signup")}
              />
            </>
          ) : (
            <Button
              secondary
              label="Back to sign in"
              onPress={() => switchMode("login")}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
