import React, { useState } from "react";
import { View, Text, Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  styles,
  Page,
  Title,
  Field,
  Button,
  Err,
  Photo,
  Status,
} from "../components/ui";
import { formWithImage } from "../api";
export default function Account({ api, user, onRefresh, onLogout }) {
  const [form, setForm] = useState({
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone || "",
      currentPassword: "",
      newPassword: "",
    }),
    [photo, setPhoto] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async (pass = false) => {
    setBusy(true);
    setError("");
    try {
      if (pass) {
        if (form.newPassword.length < 6)
          throw Error("New password must be at least six characters.");
        await api("/user/update/password", {
          method: "PATCH",
          body: {
            currentPassword: form.currentPassword,
            newPassword: form.newPassword,
          },
        });
        Alert.alert("Password changed", "Please sign in again.");
        onLogout();
      } else {
        await api("/user/update/" + user.id, {
          method: "PATCH",
          body: formWithImage(
            {
              firstName: form.firstName,
              lastName: form.lastName,
              email: form.email,
              phone: form.phone,
            },
            photo,
          ),
        });
        await onRefresh();
        Alert.alert("Saved", "Profile updated.");
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <Title title="My account" subtitle="Profile and account settings" />
      <View style={styles.card}>
        <Photo
          image={photo?.uri || user.image}
          style={{
            width: 82,
            height: 82,
            borderRadius: 41,
            alignSelf: "center",
          }}
        />
        <Status value={user.role} />
        <Button
          secondary
          label="Change profile photo"
          onPress={async () => {
            try {
              const r = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images"],
                quality: 0.8,
              });
              if (!r.canceled) setPhoto(r.assets[0]);
            } catch (e) {
              setError(e.message);
            }
          }}
        />
        <Err error={error} />
        {[
          ["firstName", "First name"],
          ["lastName", "Last name"],
          ["email", "Email"],
          ["phone", "Phone"],
        ].map(([k, l]) => (
          <Field
            key={k}
            label={l}
            value={form[k]}
            onChangeText={(v) => setForm((s) => ({ ...s, [k]: v }))}
            keyboardType={
              k === "email"
                ? "email-address"
                : k === "phone"
                  ? "phone-pad"
                  : "default"
            }
          />
        ))}
        <Button label="Save profile" disabled={busy} onPress={() => save()} />
      </View>
      <View style={styles.card}>
        <Text style={styles.section}>Change password</Text>
        <Field
          label="Current password"
          value={form.currentPassword}
          secureTextEntry
          onChangeText={(v) => setForm((s) => ({ ...s, currentPassword: v }))}
        />
        <Field
          label="New password"
          value={form.newPassword}
          secureTextEntry
          onChangeText={(v) => setForm((s) => ({ ...s, newPassword: v }))}
        />
        <Button
          label="Update password"
          disabled={busy}
          onPress={() => save(true)}
        />
      </View>
      <Button
        danger
        label="Sign out"
        icon="log-out-outline"
        onPress={onLogout}
      />
    </Page>
  );
}
