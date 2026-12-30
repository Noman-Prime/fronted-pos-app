import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  RefreshControl,
  Alert,
  TouchableOpacity,
} from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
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
  ModalPage,
} from "../components/ui";
import { list } from "../api";
import { useLoad } from "../hooks";
import { formatMoney, typeLabel, remaining, settlement } from "../domain.mjs";
const dateStr = (d) => (d ? new Date(d).toLocaleString() : "");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
function receiptHTML(order, change = 0) {
  return (
    '<html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px Arial;padding:24px;color:#221;text-align:center}table{width:100%;border-collapse:collapse;text-align:left}td,th{border-bottom:1px solid #ccc;padding:8px 0}td:last-child{text-align:right}p{text-align:left}</style></head><body><h2>USAMA LAHORI POS</h2><div>Official receipt</div><p>Ticket: ' +
    esc(order.orderNumber) +
    "<br>" +
    esc(typeLabel(order.orderType)) +
    " " +
    esc(order.diningTable?.name || "") +
    "<br>" +
    esc(dateStr(order.createdAt)) +
    "</p><table><tr><th>Item</th><th>Qty</th><th>Total</th></tr>" +
    (order.items || [])
      .map(
        (i) =>
          "<tr><td>" +
          esc(i.nameSnapshot) +
          "</td><td>" +
          esc(i.quantity) +
          "</td><td>" +
          esc(formatMoney(i.lineTotal)) +
          "</td></tr>",
      )
      .join("") +
    "</table><p>Subtotal: " +
    esc(formatMoney(order.subtotal)) +
    "<br>Discount: " +
    esc(formatMoney(order.discount)) +
    "</p><h2>" +
    esc(formatMoney(order.total)) +
    "</h2><p>Payment: " +
    esc((order.payments || []).map((p) => p.method).join(", ")) +
    (change ? "<br>Change: " + esc(formatMoney(change)) : "") +
    "</p><hr>Thank you for visiting!</body></html>"
  );
}
export function Receipt({ order, change = 0 }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  if (!order) return null;
  const print = async (share) => {
    setBusy(true);
    setError("");
    try {
      const html = receiptHTML(order, change);
      if (share) {
        const f = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync())
          await Sharing.shareAsync(f.uri, {
            mimeType: "application/pdf",
            dialogTitle: "Share receipt",
          });
        else throw Error("Sharing is unavailable on this device.");
      } else await Print.printAsync({ html });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.card}>
      <Text style={[styles.heading, { textAlign: "center" }]}>
        Usama Lahori POS
      </Text>
      <Text style={[styles.sub, { textAlign: "center" }]}>
        Official customer receipt
      </Text>
      <View style={styles.rule} />
      <Line label="Ticket" value={order.orderNumber} />
      <Line label="Type" value={typeLabel(order.orderType)} />
      <Line label="Date" value={dateStr(order.createdAt)} />
      {order.diningTable && (
        <Line label="Table" value={order.diningTable.name} />
      )}
      <View style={styles.rule} />
      {(order.items || []).map((i) => (
        <Line
          key={i.id}
          label={i.nameSnapshot + " × " + i.quantity}
          value={formatMoney(i.lineTotal)}
        />
      ))}
      <View style={styles.rule} />
      <Line label="Subtotal" value={formatMoney(order.subtotal)} />
      <Line label="Discount" value={formatMoney(order.discount)} />
      <Line strong label="Total" value={formatMoney(order.total)} />
      {(order.payments || []).map((p) => (
        <Line
          key={p.id}
          label={p.method.replaceAll("_", " ")}
          value={formatMoney(p.amount)}
        />
      ))}
      {change > 0 && <Line label="Cash change" value={formatMoney(change)} />}
      <Err error={error} />
      <Button
        label="Print receipt"
        icon="print-outline"
        disabled={busy}
        onPress={() => print(false)}
      />
      <Button
        secondary
        label="Share receipt PDF"
        disabled={busy}
        icon="share-social-outline"
        onPress={() => print(true)}
      />
    </View>
  );
}
export function PaymentModal({ api, order, onClose, onComplete }) {
  const [current, setCurrent] = useState(order),
    [method, setMethod] = useState("CASH"),
    [cash, setCash] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setCurrent(order);
    setCash("");
    setError("");
    setMethod("CASH");
  }, [order?.id]);
  if (!current) return null;
  const due = remaining(current);
  async function settle() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      // Always inspect current server state before writing: no retry can intentionally double-charge.
      const latest = (await api("/order/get/" + current.id)).order;
      setCurrent(latest);
      if (latest.status === "COMPLETED") {
        onComplete(latest, 0);
        return;
      }
      if (latest.status !== "OPEN")
        throw Error("Only an open order can be settled.");
      const s = settlement(latest, method, cash);
      let r;
      // Completion endpoint records the full payment atomically for an unpaid ticket.
      // Existing partial payments use the payment endpoint for only the balance.
      if (s.due > 0 && (latest.payments || []).length) {
        await api("/payment/create", {
          method: "POST",
          body: { orderId: latest.id, method, amount: s.due },
        });
        const updated = (await api("/order/get/" + latest.id)).order;
        setCurrent(updated);
        r = await api("/order/complete/" + latest.id, {
          method: "POST",
          body: {},
        });
      } else
        r = await api("/order/complete/" + latest.id, {
          method: "POST",
          body: s.body,
        });
      if (r.order?.status !== "COMPLETED")
        throw Error(
          "Server did not confirm completion. Refresh before retrying.",
        );
      onComplete(r.order, s.change);
    } catch (e) {
      setError(e.message);
      try {
        const latest = (await api("/order/get/" + current.id)).order;
        setCurrent(latest);
        if (latest.status === "COMPLETED") onComplete(latest, 0);
      } catch {}
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalPage
      visible={!!order}
      title="Settle payment"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <Page>
        <View style={styles.card}>
          <Title
            title={formatMoney(due)}
            subtitle={"Amount due • " + current.orderNumber}
          />
          <Line label="Original total" value={formatMoney(current.total)} />
          <Line
            label="Recorded payments"
            value={formatMoney(Number(current.total) - due)}
          />
          <Text style={styles.label}>Payment method</Text>
          <Chips
            options={[
              { value: "CASH", label: "Cash" },
              { value: "CARD", label: "Card" },
              { value: "BANK_TRANSFER", label: "Bank transfer" },
              { value: "OTHER", label: "Wallet / Other" },
            ]}
            value={method}
            onChange={setMethod}
          />
          {method === "CASH" && due > 0 && (
            <>
              <Field
                label="Cash received (PKR)"
                value={cash}
                onChangeText={setCash}
                keyboardType="decimal-pad"
              />
              <Chips
                options={[due, 500, 1000, 5000]
                  .filter((v, i, a) => a.indexOf(v) === i)
                  .map((v) => ({ label: formatMoney(v), value: String(v) }))}
                value={cash}
                onChange={setCash}
              />
              <Line
                strong
                label="Change due"
                value={formatMoney(Math.max(0, Number(cash) - due))}
              />
            </>
          )}
          {method !== "CASH" && (
            <Text style={styles.sub}>
              Record payment only after confirming the external transaction.
              This app does not process card or wallet charges.
            </Text>
          )}
          <Err error={error} />
          <Button
            label={busy ? "Confirming…" : "Confirm payment & complete"}
            disabled={busy}
            onPress={settle}
          />
        </View>
      </Page>
    </ModalPage>
  );
}
export default function Orders({
  api,
  user,
  receiptOnly = false,
  onEdit,
  onPayment,
  selectedId,
  onSelectedHandled,
}) {
  const [filter, setFilter] = useState(receiptOnly ? "COMPLETED" : "ALL"),
    [search, setSearch] = useState(""),
    [order, setOrder] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const {
    data,
    loading,
    error: loadError,
    refresh,
  } = useLoad(
    () => list(api, "orders", user.businessId),
    [api, user.businessId],
  );
  const load = async (id) => {
    setError("");
    setBusy(true);
    try {
      const r = await api("/order/get/" + id);
      setOrder(r.order);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (selectedId) {
      load(selectedId);
      onSelectedHandled?.();
    }
  }, [selectedId]);
  const items = (data || []).filter(
    (o) =>
      (filter === "ALL" || o.status === filter) &&
      String(o.orderNumber || "")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const cancel = () =>
    Alert.alert("Cancel order?", "The ticket will be marked cancelled.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel order",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try {
            await api("/order/cancel/" + order.id, {
              method: "PATCH",
              body: {},
            });
            setOrder(null);
            refresh();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  return (
    <Page
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={refresh} />
      }
    >
      <Title
        title={receiptOnly ? "Receipts" : "Orders"}
        subtitle={
          receiptOnly
            ? "Completed transactions and printable receipts."
            : "Find and manage restaurant tickets."
        }
      />
      <Err error={loadError || error} />
      <Field label="Search ticket" value={search} onChangeText={setSearch} />
      {!receiptOnly && (
        <Chips
          options={["ALL", "OPEN", "COMPLETED", "CANCELLED"]}
          value={filter}
          onChange={setFilter}
        />
      )}
      {loading && !data ? (
        <Busy />
      ) : items.length === 0 ? (
        <Empty />
      ) : (
        items.map((o) => (
          <TouchableOpacity
            key={o.id}
            style={styles.card}
            onPress={() => load(o.id)}
          >
            <View style={[styles.row, { justifyContent: "space-between" }]}>
              <Text style={styles.strong}>{o.orderNumber || "Ticket"}</Text>
              <Status value={o.status} />
            </View>
            <Line
              label={
                typeLabel(o.orderType) +
                (o.diningTable ? " • " + o.diningTable.name : "")
              }
              value={formatMoney(o.total)}
            />
            <Text style={styles.sub}>{dateStr(o.createdAt)}</Text>
          </TouchableOpacity>
        ))
      )}
      <ModalPage
        visible={!!order}
        title={order?.status === "COMPLETED" ? "Receipt" : "Ticket details"}
        onClose={() => setOrder(null)}
      >
        <Page>
          {busy ? (
            <Busy />
          ) : order?.status === "COMPLETED" ? (
            <Receipt order={order} />
          ) : (
            order && (
              <View style={styles.card}>
                <Title
                  title={order.orderNumber}
                  subtitle={typeLabel(order.orderType)}
                />
                <Status value={order.status} />
                {(order.items || []).map((i) => (
                  <Line
                    key={i.id}
                    label={i.nameSnapshot + " × " + i.quantity}
                    value={formatMoney(i.lineTotal)}
                  />
                ))}
                <Line label="Subtotal" value={formatMoney(order.subtotal)} />
                <Line label="Discount" value={formatMoney(order.discount)} />
                <Line strong label="Total" value={formatMoney(order.total)} />
                <Err error={error} />
                {order.status === "OPEN" && (
                  <>
                    <Button
                      label="Settle payment"
                      onPress={() => {
                        setOrder(null);
                        onPayment(order);
                      }}
                    />
                    <Button
                      secondary
                      label="Edit ticket"
                      disabled={(order.payments || []).length > 0}
                      onPress={() => {
                        setOrder(null);
                        onEdit(order);
                      }}
                    />
                    <Button danger label="Cancel ticket" onPress={cancel} />
                  </>
                )}
              </View>
            )
          )}
        </Page>
      </ModalPage>
    </Page>
  );
}
