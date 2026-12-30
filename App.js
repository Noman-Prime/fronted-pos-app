import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StatusBar,
  Alert,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import { Ionicons } from "@expo/vector-icons";
import { makeApi } from "./src/api";
import {
  C,
  styles,
  Button,
  Page,
  Title,
  Err,
  ModalPage,
} from "./src/components/ui";
import Auth from "./src/screens/Auth";
import POS from "./src/screens/POS";
import Orders, { PaymentModal, Receipt } from "./src/screens/Orders";
import Admin from "./src/screens/Admin";
import Account from "./src/screens/Account";
const TOKEN_KEY = "usama_lahori_session_v1";
const emptyDraft = () => ({
  cart: [],
  orderType: "DINE_IN",
  tableId: "",
  discount: "0",
  orderId: null,
});
function Root() {
  const [token, setToken] = useState(null),
    [user, setUser] = useState(null),
    [loading, setLoading] = useState(true),
    [startupError, setStartupError] = useState(""),
    [tab, setTab] = useState("POS"),
    [draft, setDraft] = useState(emptyDraft),
    [payment, setPayment] = useState(null),
    [receipt, setReceipt] = useState(null),
    [selectedId, setSelectedId] = useState(null),
    [version, setVersion] = useState(0);
  const clearSession = useCallback(async () => {
    setToken(null);
    setUser(null);
    setDraft(emptyDraft());
    setPayment(null);
    setReceipt(null);
    setSelectedId(null);
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  }, []);
  const api = useMemo(
    () => makeApi(token, clearSession),
    [token, clearSession],
  );
  const startSession = useCallback(async (t, remember = true) => {
    if (!t) throw Error("The server did not return a session token.");
    const r = await makeApi(t)("/user/my");
    if (!r.user?.id || !r.user?.businessId)
      throw Error(
        "User profile is missing a business. Contact the administrator.",
      );
    if (remember) await SecureStore.setItemAsync(TOKEN_KEY, t);
    setToken(t);
    setUser(r.user);
    setTab(r.user.role === "ADMIN" ? "Admin" : "POS");
    setDraft(emptyDraft());
  }, []);
  const initialize = useCallback(async () => {
    setLoading(true);
    setStartupError("");
    try {
      const saved = await SecureStore.getItemAsync(TOKEN_KEY);
      if (saved) {
        try {
          await startSession(saved, false);
        } catch (e) {
          if ([401, 403, 404].includes(e.status)) await clearSession();
          else setStartupError(e.message);
        }
      }
    } catch (e) {
      setStartupError(e.message);
    } finally {
      setLoading(false);
    }
  }, [startSession, clearSession]);
  useEffect(() => {
    initialize();
  }, [initialize]);
  const logout = async () => {
    try {
      await api("/user/logout", { method: "PATCH", body: {} });
    } catch {
    } finally {
      await clearSession();
    }
  };
  const fetchMe = async () => {
    const r = await api("/user/my");
    setUser(r.user);
    return r.user;
  };
  const openOrder = (id) => {
    setSelectedId(id);
    setTab("Orders");
  };
  const editOrder = (o) => {
    setDraft({
      orderId: o.id,
      orderType: o.orderType,
      tableId: o.diningTableId || o.diningTable?.id || "",
      discount: String(o.discount || 0),
      cart: (o.items || []).map((i) => ({
        id: i.itemType === "DEAL" ? i.dealId : i.menuItemId,
        itemType: i.itemType,
        name: i.nameSnapshot,
        price: Number(i.unitPrice),
        quantity: Number(i.quantity),
      })),
    });
    setTab("POS");
  };
  const saved = (o) => {
    setDraft(emptyDraft());
    setVersion((v) => v + 1);
  };
  const completed = (order, change) => {
    setPayment(null);
    setReceipt({ order, change });
    setDraft(emptyDraft());
    setVersion((v) => v + 1);
    setTab("Receipts");
  };
  if (loading)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: C.deep,
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <Image
          source={require("./assets/logo.jpg")}
          style={{ width: 116, height: 116, borderRadius: 20 }}
        />
        <ActivityIndicator size="large" color={C.gold} />
      </View>
    );
  if (startupError && !user)
    return (
      <Page>
        <Title title="Connection problem" />
        <Err error={startupError} />
        <Button label="Retry" onPress={initialize} />
        <Button
          secondary
          label="Sign in again"
          onPress={async () => {
            await clearSession();
            setStartupError("");
          }}
        />
      </Page>
    );
  if (!user) return <Auth onLogin={startSession} />;
  const isAdmin = user.role === "ADMIN",
    allowed = ["ADMIN", "CASHIER", "MANAGER", "WORKER"].includes(user.role);
  if (!allowed)
    return (
      <Page>
        <Title
          title="Account pending"
          subtitle="An administrator must assign a POS role before you can access the system."
        />
        <Button
          label="Refresh account"
          onPress={async () => {
            try {
              await fetchMe();
            } catch (e) {
              Alert.alert("Unable to refresh", e.message);
            }
          }}
        />
        <Button secondary label="Sign out" onPress={logout} />
      </Page>
    );
  const tabs = [
    { name: "POS", icon: "restaurant-outline" },
    { name: "Orders", icon: "list-outline" },
    { name: "Receipts", icon: "receipt-outline" },
    ...(isAdmin ? [{ name: "Admin", icon: "grid-outline" }] : []),
    { name: "Account", icon: "person-outline" },
  ];
  let content;
  if (tab === "POS")
    content = (
      <POS
        key={"pos" + version}
        api={api}
        user={user}
        draft={draft}
        setDraft={setDraft}
        onPayment={setPayment}
        onSaved={saved}
        onOpenOrder={openOrder}
      />
    );
  if (tab === "Orders" || tab === "Receipts")
    content = (
      <Orders
        key={tab + version}
        api={api}
        user={user}
        receiptOnly={tab === "Receipts"}
        onEdit={editOrder}
        onPayment={setPayment}
        selectedId={selectedId}
        onSelectedHandled={() => setSelectedId(null)}
      />
    );
  if (tab === "Admin" && isAdmin)
    content = (
      <Admin
        key={"admin" + version}
        api={api}
        user={user}
        onOpenOrder={openOrder}
        onPOS={() => setTab("POS")}
      />
    );
  if (tab === "Account")
    content = (
      <Account api={api} user={user} onRefresh={fetchMe} onLogout={logout} />
    );
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={styles.header}>
        <Image
          source={require("./assets/logo.jpg")}
          style={{
            width: 43,
            height: 43,
            borderRadius: 9,
            borderWidth: 1,
            borderColor: C.gold,
          }}
        />
        <View style={{ flex: 1 }}>
          <Text style={styles.brand}>Usama Lahori POS</Text>
          <Text style={styles.headerSub}>
            {user.firstName} {user.lastName} · {user.role}
          </Text>
        </View>
        <TouchableOpacity
          accessibilityLabel="My account"
          onPress={() => setTab("Account")}
          style={{ padding: 6 }}
        >
          <Ionicons name="person-circle-outline" size={30} color="#fff" />
        </TouchableOpacity>
      </View>
      <View style={{ flex: 1 }}>
        {content || (
          <Page>
            <Title title="Access unavailable" />
            <Button label="Back to POS" onPress={() => setTab("POS")} />
          </Page>
        )}
      </View>
      <View style={appStyles.tabbar}>
        {tabs.map((t) => (
          <TouchableOpacity
            key={t.name}
            onPress={() => setTab(t.name)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.name }}
            style={appStyles.tab}
          >
            <Ionicons
              name={t.icon}
              size={23}
              color={tab === t.name ? C.wine : C.muted}
            />
            <Text
              style={{
                fontSize: 11,
                fontWeight: tab === t.name ? "800" : "500",
                color: tab === t.name ? C.wine : C.muted,
              }}
            >
              {t.name}
            </Text>
            {tab === t.name && <View style={appStyles.active} />}
          </TouchableOpacity>
        ))}
      </View>
      <PaymentModal
        api={api}
        order={payment}
        onClose={() => {
          setPayment(null);
          setVersion((v) => v + 1);
        }}
        onComplete={completed}
      />
      <ModalPage
        visible={!!receipt}
        title="Payment completed"
        onClose={() => setReceipt(null)}
      >
        <Page>
          <Receipt order={receipt?.order} change={receipt?.change} />
          <Button secondary label="Done" onPress={() => setReceipt(null)} />
        </Page>
      </ModalPage>
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={C.deep} />
      <SafeAreaView
        style={{ flex: 1, backgroundColor: C.deep }}
        edges={["top", "bottom", "left", "right"]}
      >
        <Root />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const appStyles = StyleSheet.create({
  tabbar: {
    backgroundColor: C.white,
    borderTopWidth: 1,
    borderColor: C.line,
    flexDirection: "row",
    paddingBottom: 5,
    paddingTop: 5,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 55,
    gap: 4,
  },
  active: { width: 18, height: 3, borderRadius: 2, backgroundColor: C.gold },
});
