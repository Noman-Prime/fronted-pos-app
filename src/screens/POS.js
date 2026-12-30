import React, { useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  RefreshControl,
  useWindowDimensions,
  Alert,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  C,
  styles,
  Page,
  Title,
  Field,
  Chips,
  Button,
  Err,
  Busy,
  Empty,
  Photo,
  Status,
  Line,
  ModalPage,
} from "../components/ui";
import { list } from "../api";
import { useLoad } from "../hooks";
import {
  formatMoney,
  totals,
  orderPayload,
  typeLabel,
  remaining,
} from "../domain.mjs";
export default function POS({
  api,
  user,
  draft,
  setDraft,
  onPayment,
  onSaved,
  onOpenOrder,
}) {
  const { width } = useWindowDimensions(),
    [search, setSearch] = useState(""),
    [group, setGroup] = useState("all"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [cartOpen, setCartOpen] = useState(false);
  const {
    data,
    loading,
    error: loadError,
    refresh,
  } = useLoad(async () => {
    const [groups, items, deals, tables] = await Promise.all(
      ["groups", "items", "deals", "tables"].map((k) =>
        list(api, k, user.businessId),
      ),
    );
    return { groups, items, deals, tables };
  }, [api, user.businessId]);
  const { cart, orderType, tableId, discount, orderId } = draft;
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const result = totals(cart, discount);
  const products = useMemo(
    () =>
      [
        ...(data?.items || [])
          .filter((x) => x.active !== false)
          .map((x) => ({ ...x, itemType: "MENU_ITEM" })),
        ...(data?.deals || [])
          .filter((x) => x.active !== false)
          .map((x) => ({ ...x, itemType: "DEAL" })),
      ].filter(
        (x) =>
          (group === "all" ||
            (group === "deals"
              ? x.itemType === "DEAL"
              : x.groupId === group)) &&
          x.name?.toLowerCase().includes(search.trim().toLowerCase()),
      ),
    [data, group, search],
  );
  const add = (x) =>
    setDraft((d) => ({
      ...d,
      cart: d.cart.some((y) => y.id === x.id && y.itemType === x.itemType)
        ? d.cart.map((y) =>
            y.id === x.id && y.itemType === x.itemType
              ? { ...y, quantity: y.quantity + 1 }
              : y,
          )
        : [
            ...d.cart,
            {
              id: x.id,
              itemType: x.itemType,
              name: x.name,
              price: Number(x.price),
              quantity: 1,
            },
          ],
    }));
  const quantity = (x, delta) =>
    setDraft((d) => ({
      ...d,
      cart: d.cart
        .map((y) =>
          y.id === x.id && y.itemType === x.itemType
            ? { ...y, quantity: y.quantity + delta }
            : y,
        )
        .filter((y) => y.quantity > 0),
    }));
  const save = async (pay) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body = orderPayload({
        cart,
        orderType,
        tableId,
        discount,
        businessId: user.businessId,
      });
      const r = await api(
        orderId ? "/order/update/" + orderId : "/order/create",
        { method: orderId ? "PATCH" : "POST", body },
      );
      if (!r.order?.id)
        throw Error(
          "Server did not return the saved ticket. Refresh Orders before retrying.",
        );
      setCartOpen(false);
      onSaved(r.order);
      if (pay) onPayment(r.order);
      else
        Alert.alert(
          "Ticket saved",
          r.order.orderNumber || "Order saved successfully.",
        );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const reset = () =>
    Alert.alert("Clear ticket?", "Unsaved items will be removed.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Clear",
        style: "destructive",
        onPress: () => {
          setDraft({
            cart: [],
            orderType: "DINE_IN",
            tableId: "",
            discount: "0",
            orderId: null,
          });
          setError("");
        },
      },
    ]);
  const basket = (
    <>
      <View style={[styles.card, { gap: 12 }]}>
        <View style={[styles.row, { justifyContent: "space-between" }]}>
          <Text style={styles.section}>
            {orderId ? "Edit ticket" : "Current ticket"}
          </Text>
          <TouchableOpacity onPress={reset}>
            <Text style={{ color: C.red, fontWeight: "700" }}>Clear</Text>
          </TouchableOpacity>
        </View>
        <Chips
          value={orderType}
          onChange={(v) =>
            set({ orderType: v, tableId: v === "DINE_IN" ? tableId : "" })
          }
          options={["DINE_IN", "TAKEAWAY", "DELIVERY"].map((v) => ({
            label: typeLabel(v),
            value: v,
          }))}
        />
        {orderType === "DINE_IN" && (
          <>
            <Text style={styles.label}>Dining table</Text>
            <Chips
              value={tableId}
              onChange={(v) => set({ tableId: v })}
              options={(data?.tables || [])
                .filter((t) => t.status === "AVAILABLE" || t.id === tableId)
                .map((t) => ({ label: t.name, value: t.id }))}
            />
            {!data?.tables?.some(
              (t) => t.status === "AVAILABLE" || t.id === tableId,
            ) && (
              <Text style={styles.sub}>
                No available tables. Choose takeaway or open an existing ticket.
              </Text>
            )}
          </>
        )}
        {cart.length === 0 ? (
          <Empty text="Add menu items to begin." />
        ) : (
          cart.map((x) => (
            <View key={x.itemType + x.id} style={{ gap: 8 }}>
              <View style={[styles.row, { justifyContent: "space-between" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.strong}>{x.name}</Text>
                  <Text style={styles.sub}>{formatMoney(x.price)} each</Text>
                </View>
                <Text style={styles.strong}>
                  {formatMoney(x.price * x.quantity)}
                </Text>
              </View>
              <View style={styles.row}>
                <Button
                  secondary
                  label="−"
                  onPress={() => quantity(x, -1)}
                  style={{ paddingHorizontal: 16 }}
                />
                <Text style={styles.strong}>{x.quantity}</Text>
                <Button
                  secondary
                  label="+"
                  onPress={() => quantity(x, 1)}
                  style={{ paddingHorizontal: 16 }}
                />
              </View>
              <View style={styles.rule} />
            </View>
          ))
        )}
        <Field
          label="Discount (PKR)"
          value={discount}
          onChangeText={(v) => set({ discount: v })}
          keyboardType="decimal-pad"
        />
        <Line label="Subtotal" value={formatMoney(result.subtotal)} />
        <Line label="Discount" value={formatMoney(result.discount)} />
        <Line strong label="Amount due" value={formatMoney(result.total)} />
        <Err error={error} />
        <Button
          secondary
          label={busy ? "Saving…" : "Save open order"}
          disabled={busy || !cart.length}
          onPress={() => save(false)}
          icon="save-outline"
        />
        <Button
          label={busy ? "Saving…" : "Save & settle"}
          disabled={busy || !cart.length}
          onPress={() => save(true)}
          icon="wallet-outline"
        />
      </View>
    </>
  );
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      <Page
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={refresh}
            tintColor={C.wine}
          />
        }
      >
        <Title
          title="Point of Sale"
          subtitle="Select a category and add items to the ticket."
        />
        <Err error={loadError} />
        <Field
          label="Search menu"
          value={search}
          onChangeText={setSearch}
          placeholder="Search food, drinks or deals"
        />
        <Chips
          value={group}
          onChange={setGroup}
          options={[
            { label: "All", value: "all" },
            ...(data?.groups || []).map((g) => ({
              label: g.name,
              value: g.id,
            })),
            { label: "Deals", value: "deals" },
          ]}
        />
        <View
          style={{ flexDirection: "row", gap: 15, alignItems: "flex-start" }}
        >
          <View style={{ flex: 1 }}>
            {loading && !data ? (
              <Busy />
            ) : products.length === 0 ? (
              <Empty text="No matching menu items." />
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                {products.map((x) => (
                  <TouchableOpacity
                    key={x.itemType + x.id}
                    onPress={() => add(x)}
                    style={[
                      styles.card,
                      {
                        width:
                          width < 400 ? "48%" : width < 800 ? "48%" : "31%",
                        padding: 9,
                        gap: 7,
                      },
                    ]}
                  >
                    <Photo image={x.image} />
                    <Text style={styles.strong} numberOfLines={2}>
                      {x.name}
                    </Text>
                    <View
                      style={[styles.row, { justifyContent: "space-between" }]}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: "800",
                          color: C.wine,
                        }}
                      >
                        {formatMoney(x.price)}
                      </Text>
                      <Ionicons name="add-circle" size={25} color={C.wine} />
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <Text style={[styles.section, { marginTop: 20, marginBottom: 12 }]}>
              Dining tables
            </Text>
            <View style={styles.wrap}>
              {(data?.tables || []).map((t) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() =>
                    t.currentOrder
                      ? onOpenOrder(t.currentOrder.id)
                      : (set({ tableId: t.id, orderType: "DINE_IN" }),
                        setCartOpen(true))
                  }
                  style={[styles.card, { minWidth: 125 }]}
                >
                  <Text style={styles.strong}>{t.name}</Text>
                  <Status value={t.status} />
                  <Text style={styles.sub}>{t.capacity} seats</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          {width >= 900 && <View style={{ width: 345 }}>{basket}</View>}
        </View>
      </Page>
      {width < 900 && (
        <View
          style={{
            backgroundColor: C.white,
            borderTopWidth: 1,
            borderColor: C.line,
            padding: 12,
          }}
        >
          <Button
            label={
              "View ticket (" +
              cart.reduce((s, x) => s + x.quantity, 0) +
              ")  •  " +
              formatMoney(result.total)
            }
            icon="cart-outline"
            onPress={() => setCartOpen(true)}
          />
        </View>
      )}
      <ModalPage
        visible={cartOpen}
        title="Order ticket"
        onClose={() => setCartOpen(false)}
      >
        <Page>{basket}</Page>
      </ModalPage>
    </View>
  );
}
