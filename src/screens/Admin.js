import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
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
  Status,
  Line,
  Photo,
  ModalPage,
} from "../components/ui";
import { list, routes, formWithImage } from "../api";
import { useLoad } from "../hooks";
import { formatMoney, typeLabel } from "../domain.mjs";
const labels = {
  groups: "Categories",
  items: "Products",
  deals: "Deals",
  tables: "Dining tables",
  inventory: "Inventory",
  users: "Staff",
  orders: "Orders",
  payments: "Payments",
  usage: "Stock usage",
  audit: "Audit logs",
};
const configs = {
  groups: {
    fields: [
      ["name", "Category name"],
      ["category", "Menu type", ["FOOD", "ROTI", "DRINKS"]],
      ["sortOrder", "Sort order", "number"],
    ],
    defaults: { name: "", category: "FOOD", sortOrder: "0" },
  },
  items: {
    fields: [
      ["name", "Product name"],
      ["groupId", "Category", "groups"],
      ["description", "Description"],
      ["price", "Price (PKR)", "number"],
      ["sortOrder", "Sort order", "number"],
    ],
    defaults: {
      name: "",
      groupId: "",
      description: "",
      price: "",
      sortOrder: "0",
    },
    image: true,
  },
  deals: {
    fields: [
      ["name", "Deal name"],
      ["description", "Description"],
      ["price", "Price (PKR)", "number"],
      ["sortOrder", "Sort order", "number"],
    ],
    defaults: { name: "", description: "", price: "", sortOrder: "0" },
    image: true,
  },
  tables: {
    fields: [
      ["name", "Table name"],
      ["capacity", "Seats", "number"],
    ],
    defaults: { name: "", capacity: "2" },
  },
  inventory: {
    fields: [
      ["name", "Stock item"],
      ["unit", "Unit", ["KG", "GRAM", "LITER", "MILLILITER", "PIECE"]],
      ["quantityOnHand", "Quantity on hand", "number"],
      ["reorderLevel", "Reorder level", "number"],
      ["costPerUnit", "Cost per unit", "number"],
    ],
    defaults: {
      name: "",
      unit: "KG",
      quantityOnHand: "0",
      reorderLevel: "0",
      costPerUnit: "0",
    },
  },
  users: {
    fields: [
      ["role", "Role", ["ADMIN", "CASHIER", "WORKER", "USER"]],
      ["active", "Account status", ["true", "false"]],
    ],
    defaults: { role: "USER", active: "true" },
  },
};
const icons = {
  groups: "grid-outline",
  items: "restaurant-outline",
  deals: "pricetag-outline",
  tables: "apps-outline",
  inventory: "cube-outline",
  users: "people-outline",
  orders: "receipt-outline",
  payments: "wallet-outline",
  usage: "list-outline",
  audit: "shield-checkmark-outline",
};
const heading = (k, x) =>
  k === "users"
    ? x.firstName + " " + x.lastName
    : k === "orders"
      ? x.orderNumber
      : k === "payments"
        ? x.method + " payment"
        : k === "usage"
          ? x.inventoryItem?.name || "Stock usage"
          : k === "audit"
            ? x.action
            : x.name;
const detail = (k, x) =>
  ({
    groups: x.category,
    items: formatMoney(x.price),
    deals: formatMoney(x.price),
    tables: x.capacity + " seats • " + x.status,
    inventory: x.quantityOnHand + " " + x.unit + " available",
    users: x.email + " • " + x.role,
    orders: typeLabel(x.orderType) + " • " + formatMoney(x.total),
    payments: formatMoney(x.amount),
    usage: x.quantityUsed + " used • " + String(x.usageDate || "").slice(0, 10),
    audit: x.entityType + " • " + String(x.createdAt || "").slice(0, 10),
  })[k];
export default function Admin({ api, user, onOpenOrder, onPOS }) {
  const [screen, setScreen] = useState("home"),
    [search, setSearch] = useState(""),
    [editor, setEditor] = useState(null),
    [form, setForm] = useState({}),
    [image, setImage] = useState(null),
    [dealItems, setDealItems] = useState([]),
    [usage, setUsage] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const {
    data,
    loading,
    error: loadError,
    refresh,
  } = useLoad(async () => {
    if (screen === "home") {
      const [orders, payments, inventory, tables] = await Promise.all(
        ["orders", "payments", "inventory", "tables"].map((x) =>
          list(api, x, user.businessId),
        ),
      );
      return { orders, payments, inventory, tables };
    }
    if (screen === "usage") {
      const r = await api("/inventery/usage/get/all", {
        query: { businessId: user.businessId },
      });
      return { records: r.inventoryUsages || [] };
    }
    if (screen === "audit") {
      const r = await api("/aduit/get/all", {
        query: { businessId: user.businessId },
      });
      return { records: r.auditLogs || r.logs || [] };
    }
    return {
      records: await list(api, screen, user.businessId),
      groups:
        screen === "items" ? await list(api, "groups", user.businessId) : [],
      products:
        screen === "deals" ? await list(api, "items", user.businessId) : [],
    };
  }, [api, user.businessId, screen]);
  const open = (k) => {
    setScreen(k);
    setSearch("");
    setError("");
  };
  const edit = (x) => {
    const cfg = configs[screen];
    if (!cfg) return;
    setImage(null);
    setDealItems(
      (x?.items || []).map((i) => ({
        menuItemId: i.menuItemId || i.menuItem?.id,
        quantity: String(i.quantity),
      })),
    );
    setForm(
      Object.fromEntries(
        Object.entries(cfg.defaults).map(([k, v]) => [k, String(x?.[k] ?? v)]),
      ),
    );
    setEditor({ kind: screen, record: x || null });
    setError("");
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { kind, record } = editor;
      const cfg = configs[kind];
      if (kind !== "users" && !form.name?.trim())
        throw Error("Name is required.");
      let body = { ...form, businessId: user.businessId };
      for (const [k, _, type] of cfg.fields)
        if (type === "number") {
          if (
            form[k] === "" ||
            !Number.isFinite(Number(form[k])) ||
            Number(form[k]) < 0
          )
            throw Error("Enter a valid non-negative " + k + ".");
          body[k] = Number(form[k]);
        }
      if (kind === "items" && !body.groupId) throw Error("Select a category.");
      if (kind === "deals") {
        if (
          !dealItems.length ||
          dealItems.some(
            (x) =>
              !x.menuItemId ||
              !Number.isFinite(Number(x.quantity)) ||
              Number(x.quantity) <= 0,
          )
        )
          throw Error("Select deal items and enter positive quantities.");
        body.items = dealItems.map((x) => ({
          ...x,
          quantity: Number(x.quantity),
        }));
      }
      if (kind === "users") {
        if (!record) throw Error("Create staff accounts using sign up.");
        body = { role: form.role, active: form.active === "true" };
        await api("/user/account/" + record.id, { method: "PATCH", body });
      } else
        await api(
          routes[kind].path + (record ? "/update/" + record.id : "/create"),
          {
            method: record ? "PATCH" : "POST",
            body: cfg.image ? formWithImage(body, image) : body,
          },
        );
      setEditor(null);
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = (x) =>
    Alert.alert(
      "Deactivate " + heading(screen, x) + "?",
      "This record may be hidden from active lists.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await api(routes[screen].path + "/delete/" + x.id, {
                method: "DELETE",
              });
              refresh();
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  const pick = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.8,
      });
      if (!r.canceled) setImage(r.assets[0]);
    } catch (e) {
      setError(e.message);
    }
  };
  const recordUsage = async () => {
    setBusy(true);
    setError("");
    try {
      if (!(Number(usage.quantity) > 0))
        throw Error("Enter positive quantity.");
      await api("/inventery/usage/entery", {
        method: "POST",
        body: {
          businessId: user.businessId,
          inventoryItemId: usage.item.id,
          quantityUsed: Number(usage.quantity),
          usageDate: usage.date,
          note: usage.note,
        },
      });
      setUsage(null);
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const stats = [
    ["Total orders", data?.orders?.length || 0],
    [
      "Completed sales",
      formatMoney(
        (data?.orders || [])
          .filter((o) => o.status === "COMPLETED")
          .reduce((s, o) => s + Number(o.total), 0),
      ),
    ],
    [
      "Open tickets",
      (data?.orders || []).filter((o) => o.status === "OPEN").length,
    ],
    [
      "Low stock",
      (data?.inventory || []).filter(
        (x) => Number(x.quantityOnHand) <= Number(x.reorderLevel),
      ).length,
    ],
  ];
  const cfg = editor && configs[editor.kind];
  return (
    <Page
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={refresh} />
      }
    >
      <Title
        title={screen === "home" ? "Admin dashboard" : labels[screen]}
        subtitle={
          screen === "home"
            ? "Manage your restaurant operations."
            : "Manage and review records from the shared backend."
        }
      />
      <Err error={loadError || (!editor && !usage ? error : "")} />
      {screen === "home" ? (
        <>
          <View style={styles.wrap}>
            {stats.map(([k, v]) => (
              <View
                key={k}
                style={[styles.card, { width: "48%", minHeight: 95 }]}
              >
                <Text style={styles.sub}>{k}</Text>
                <Text
                  style={{ fontSize: 20, color: C.wine, fontWeight: "900" }}
                >
                  {v}
                </Text>
              </View>
            ))}
          </View>
          <Button
            label="Open Point of Sale"
            icon="restaurant-outline"
            onPress={onPOS}
          />
          <Text style={styles.section}>Management modules</Text>
          <View style={styles.wrap}>
            {Object.keys(labels).map((k) => (
              <TouchableOpacity
                key={k}
                style={[
                  styles.card,
                  { width: "48%", alignItems: "flex-start" },
                ]}
                onPress={() => open(k)}
              >
                <Ionicons name={icons[k]} size={27} color={C.gold} />
                <Text style={styles.strong}>{labels[k]}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : (
        <>
          <Button
            secondary
            label="Back to dashboard"
            icon="arrow-back-outline"
            onPress={() => open("home")}
          />
          <Field label="Search" value={search} onChangeText={setSearch} />
          {configs[screen] && screen !== "users" && (
            <Button
              label={
                "Add " +
                {
                  groups: "category",
                  items: "product",
                  deals: "deal",
                  tables: "table",
                  inventory: "stock item",
                }[screen]
              }
              onPress={() => edit(null)}
              icon="add"
            />
          )}
          {loading && !data ? (
            <Busy />
          ) : (data?.records || []).filter((x) =>
              String(heading(screen, x) || "")
                .toLowerCase()
                .includes(search.toLowerCase()),
            ).length === 0 ? (
            <Empty />
          ) : (
            (data?.records || [])
              .filter((x) =>
                String(heading(screen, x) || "")
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((x) => (
                <View key={x.id} style={styles.card}>
                  <View style={styles.row}>
                    {["items", "deals"].includes(screen) && (
                      <Photo
                        image={x.image}
                        style={{ width: 62, height: 62 }}
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.strong}>{heading(screen, x)}</Text>
                      <Text style={styles.sub}>{detail(screen, x)}</Text>
                    </View>
                    {x.status && <Status value={x.status} />}
                  </View>
                  {screen === "inventory" &&
                    Number(x.quantityOnHand) <= Number(x.reorderLevel) && (
                      <Status value="LOW STOCK" />
                    )}
                  {configs[screen] && (
                    <View style={[styles.row, { flexWrap: "wrap" }]}>
                      <Button secondary label="Edit" onPress={() => edit(x)} />
                      {screen !== "users" && (
                        <Button
                          danger
                          label="Deactivate"
                          onPress={() => remove(x)}
                        />
                      )}
                    </View>
                  )}
                  {screen === "inventory" && (
                    <Button
                      secondary
                      label="Record usage"
                      onPress={() => {
                        setUsage({
                          item: x,
                          quantity: "",
                          date: new Date().toISOString().slice(0, 10),
                          note: "",
                        });
                        setError("");
                      }}
                    />
                  )}
                  {screen === "orders" && (
                    <Button
                      secondary
                      label="View ticket"
                      onPress={() => onOpenOrder(x.id)}
                    />
                  )}
                </View>
              ))
          )}
        </>
      )}
      <ModalPage
        visible={!!editor}
        title={
          editor?.record
            ? "Edit " + labels[editor?.kind]
            : "Create " + labels[editor?.kind]
        }
        onClose={() => {
          if (!busy) setEditor(null);
        }}
      >
        <Page>
          {cfg && (
            <View style={styles.card}>
              <Err error={error} />
              {cfg.fields.map(([k, label, t]) =>
                Array.isArray(t) || t === "groups" ? (
                  <View key={k}>
                    <Text style={styles.label}>{label}</Text>
                    <Chips
                      value={form[k]}
                      onChange={(v) => setForm((f) => ({ ...f, [k]: v }))}
                      options={
                        t === "groups"
                          ? (data?.groups || []).map((g) => ({
                              label: g.name,
                              value: g.id,
                            }))
                          : t.map((v) => ({
                              label:
                                v === "true"
                                  ? "Active"
                                  : v === "false"
                                    ? "Inactive"
                                    : v,
                              value: v,
                            }))
                      }
                    />
                  </View>
                ) : (
                  <Field
                    key={k}
                    label={label}
                    value={form[k]}
                    keyboardType={t === "number" ? "decimal-pad" : "default"}
                    onChangeText={(v) => setForm((f) => ({ ...f, [k]: v }))}
                  />
                ),
              )}
              {cfg.image && (
                <>
                  <Photo image={image?.uri || editor.record?.image} />
                  <Button
                    secondary
                    label="Select photo"
                    icon="image-outline"
                    onPress={pick}
                  />
                </>
              )}
              {editor.kind === "deals" && (
                <>
                  <Text style={styles.section}>Deal items</Text>
                  {(data?.products || []).map((p) => {
                    const selected = dealItems.find(
                      (x) => x.menuItemId === p.id,
                    );
                    return (
                      <View key={p.id} style={{ gap: 7 }}>
                        <TouchableOpacity
                          style={[
                            styles.tag,
                            selected && { backgroundColor: C.cream },
                          ]}
                          onPress={() =>
                            setDealItems((a) =>
                              selected
                                ? a.filter((i) => i.menuItemId !== p.id)
                                : [...a, { menuItemId: p.id, quantity: "1" }],
                            )
                          }
                        >
                          <Text style={styles.strong}>
                            {selected ? "✓ " : ""}
                            {p.name}
                          </Text>
                        </TouchableOpacity>
                        {selected && (
                          <Field
                            label="Quantity"
                            keyboardType="decimal-pad"
                            value={selected.quantity}
                            onChangeText={(v) =>
                              setDealItems((a) =>
                                a.map((i) =>
                                  i.menuItemId === p.id
                                    ? { ...i, quantity: v }
                                    : i,
                                ),
                              )
                            }
                          />
                        )}
                      </View>
                    );
                  })}
                </>
              )}
              <Button
                label={busy ? "Saving…" : "Save changes"}
                onPress={save}
                disabled={busy}
              />
            </View>
          )}
        </Page>
      </ModalPage>
      <ModalPage
        visible={!!usage}
        title="Record inventory usage"
        onClose={() => {
          if (!busy) setUsage(null);
        }}
      >
        <Page>
          {usage && (
            <View style={styles.card}>
              <Text style={styles.section}>{usage.item.name}</Text>
              <Err error={error} />
              {[
                ["quantity", "Quantity used"],
                ["date", "Date (YYYY-MM-DD)"],
                ["note", "Notes"],
              ].map(([k, l]) => (
                <Field
                  key={k}
                  label={l}
                  value={usage[k]}
                  keyboardType={k === "quantity" ? "decimal-pad" : "default"}
                  onChangeText={(v) => setUsage((s) => ({ ...s, [k]: v }))}
                />
              ))}
              <Button
                label={busy ? "Saving…" : "Record usage"}
                onPress={recordUsage}
                disabled={busy}
              />
            </View>
          )}
        </Page>
      </ModalPage>
    </Page>
  );
}
