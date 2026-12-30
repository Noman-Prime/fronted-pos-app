import React from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Image,
  Pressable,
  Modal,
  useWindowDimensions,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
export const C = {
  wine: "#4a0e12",
  deep: "#2b070a",
  gold: "#d4af37",
  paper: "#f6f1ea",
  cream: "#f7edd9",
  white: "#fffdfa",
  ink: "#1a0505",
  muted: "#78676a",
  line: "#e4d8cb",
  green: "#247a4c",
  red: "#bd3535",
};
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.paper },
  content: { padding: 16, paddingBottom: 30, gap: 14 },
  heading: { fontSize: 26, fontWeight: "800", color: C.wine },
  sub: { fontSize: 13, color: C.muted, lineHeight: 19 },
  label: { fontSize: 13, fontWeight: "700", color: C.wine, marginBottom: 6 },
  text: { fontSize: 15, color: C.ink },
  strong: { fontSize: 16, fontWeight: "800", color: C.wine },
  card: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.line,
    padding: 14,
    gap: 10,
  },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: C.ink,
    minHeight: 48,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  rule: { height: 1, backgroundColor: C.line },
  btn: {
    backgroundColor: C.wine,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 16,
    minHeight: 46,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 7,
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  error: {
    backgroundColor: "#fff1ee",
    borderColor: "#edc2bd",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    color: C.red,
  },
  empty: { textAlign: "center", padding: 28, color: C.muted },
  tag: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 11,
    paddingVertical: 9,
    backgroundColor: C.white,
  },
  modal: { flex: 1, backgroundColor: C.paper },
  header: {
    backgroundColor: C.deep,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  brand: { fontSize: 20, fontWeight: "900", color: "#fff" },
  headerSub: { fontSize: 12, color: "#e6cc9b" },
  section: { fontSize: 19, fontWeight: "800", color: C.wine },
});
export function Button({
  label,
  onPress,
  icon,
  secondary = false,
  danger = false,
  disabled = false,
  style,
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.btn,
        secondary && {
          backgroundColor: C.cream,
          borderColor: C.line,
          borderWidth: 1,
        },
        danger && { backgroundColor: C.red },
        disabled && { opacity: 0.5 },
        style,
      ]}
    >
      {icon && (
        <Ionicons name={icon} size={19} color={secondary ? C.wine : "#fff"} />
      )}
      <Text style={[styles.btnText, secondary && { color: C.wine }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry,
  multiline,
  autoCapitalize = "none",
}) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={String(value ?? "")}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#9e8f8d"
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        multiline={multiline}
        style={[
          styles.input,
          multiline && { height: 90, textAlignVertical: "top" },
        ]}
      />
    </View>
  );
}
export function Chips({ options, value, onChange }) {
  return (
    <View style={styles.wrap}>
      {options.map((o) => {
        const x = typeof o === "string" ? { label: o, value: o } : o;
        return (
          <TouchableOpacity
            accessibilityRole="button"
            key={x.value}
            onPress={() => onChange(x.value)}
            style={[
              styles.tag,
              value === x.value && {
                backgroundColor: C.wine,
                borderColor: C.wine,
              },
            ]}
          >
            <Text
              style={{
                color: value === x.value ? "#fff" : C.wine,
                fontWeight: "700",
                fontSize: 13,
              }}
            >
              {x.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
export function Page({ children, refreshControl }) {
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
    >
      {children}
    </ScrollView>
  );
}
export function Title({ title, subtitle }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={styles.heading}>{title}</Text>
      {subtitle && <Text style={styles.sub}>{subtitle}</Text>}
    </View>
  );
}
export function Err({ error }) {
  return error ? (
    <Text accessibilityRole="alert" style={styles.error}>
      {error}
    </Text>
  ) : null;
}
export const Busy = () => (
  <ActivityIndicator color={C.wine} size="large" style={{ padding: 24 }} />
);
export const Empty = ({ text = "No records found." }) => (
  <Text style={styles.empty}>{text}</Text>
);
export function Photo({ image, style }) {
  const uri =
    typeof image === "string" ? image : image?.url || image?.secure_url;
  return uri ? (
    <Image
      source={{ uri }}
      style={[
        {
          height: 105,
          width: "100%",
          borderRadius: 10,
          backgroundColor: C.cream,
        },
        style,
      ]}
      resizeMode="cover"
    />
  ) : (
    <View
      style={[
        {
          height: 90,
          borderRadius: 10,
          backgroundColor: C.cream,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Ionicons name="restaurant-outline" size={30} color={C.gold} />
    </View>
  );
}
export function ModalPage({ visible, onClose, title, children }) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View
          style={[
            styles.header,
            { paddingTop: Platform.OS === "android" ? 12 : 54 },
          ]}
        >
          <TouchableOpacity onPress={onClose} style={{ padding: 8 }}>
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.brand}>{title}</Text>
        </View>
        {children}
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Status({ value }) {
  let color = ["COMPLETED", "AVAILABLE", "ACTIVE"].includes(value)
    ? C.green
    : ["CANCELLED", "OCCUPIED", "INACTIVE"].includes(value)
      ? C.red
      : C.wine;
  return (
    <Text
      style={{
        color,
        fontWeight: "800",
        fontSize: 12,
        backgroundColor: color + "12",
        paddingHorizontal: 9,
        paddingVertical: 6,
        borderRadius: 8,
      }}
    >
      {String(value || "").replaceAll("_", " ")}
    </Text>
  );
}
export function Line({ label, value, strong = false }) {
  return (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 8,
      }}
    >
      <Text style={strong ? styles.strong : styles.sub}>{label}</Text>
      <Text style={strong ? styles.strong : styles.text}>{value}</Text>
    </View>
  );
}
