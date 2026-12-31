import "server-only";
import { createHmac, randomBytes } from "node:crypto";

const ENDPOINT = "https://api.solapi.com/messages/v4/send-many/detail";
const STATUS = Object.freeze({
  paid_order: "신규 주문 · 결제 완료",
  deposit_pending: "신규 주문 · 입금 대기 (배송 보류)",
  deposit_confirmed: "입금 확인 · 배송 준비",
  cancellation_requested: "주문 취소 요청",
  refund_requested: "환불 요청",
  connection_test: "연결 테스트 (실제 주문 아님)"
});

function config() {
  return {
    apiKey: process.env.SOLAPI_API_KEY?.trim() || "",
    apiSecret: process.env.SOLAPI_API_SECRET?.trim() || "",
    pfId: process.env.SOLAPI_PF_ID?.trim() || "",
    templateId: process.env.SOLAPI_ORDER_TEMPLATE_ID?.trim() || "",
    to: (process.env.ORDER_ALERT_PHONE || "").replace(/[^0-9]/g, ""),
    testEnabled: process.env.ORDER_ALERTS_TEST_ENABLED === "true",
    liveEnabled: process.env.ORDER_ALERTS_ENABLED === "true"
  };
}

export function getOrderAlertStatus() {
  const c = config();
  const apiReady = !!(c.apiKey && c.apiSecret);
  const channelReady = /^(?:PF|KA01PF)[0-9A-Za-z]+$/.test(c.pfId);
  const templateReady = /^KA[0-9A-Za-z]+$/.test(c.templateId);
  const recipientReady = /^010[0-9]{8}$/.test(c.to);
  const configured = apiReady && channelReady && templateReady && recipientReady;
  return { apiReady, channelReady, templateReady, recipientReady, configured,
    testReady: configured && c.testEnabled, liveEnabled: configured && c.liveEnabled };
}

function clean(value, max) {
  return String(value ?? "").replace(/[\r\n\t\u0000-\u001f]/g, " ").trim().slice(0, max);
}

export function orderAlertVariables(event) {
  if (!Object.hasOwn(STATUS, event?.kind)) throw new Error("Unsupported alert event");
  const amount = Number(event.amount);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Invalid order amount");
  const orderNumber = clean(event.orderNumber, 80);
  const company = clean(event.company, 100);
  const paymentMethod = clean(event.paymentMethod, 40);
  if (!orderNumber || !company || !paymentMethod) throw new Error("Missing order alert details");
  return {
    "#{주문번호}": orderNumber,
    "#{거래처}": company,
    "#{결제금액}": amount.toLocaleString("ko-KR"),
    "#{결제수단}": paymentMethod,
    "#{처리상태}": STATUS[event.kind]
  };
}

async function send(event) {
  const c = config();
  const variables = orderAlertVariables(event);
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", c.apiSecret).update(date + salt).digest("hex");
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `HMAC-SHA256 apiKey=${c.apiKey}, date=${date}, salt=${salt}, signature=${signature}`
    },
    body: JSON.stringify({ messages: [{
      to: c.to,
      type: "ATA",
      country: "82",
      kakaoOptions: { pfId: c.pfId, templateId: c.templateId, variables, disableSms: true }
    }], strict: true, showMessageList: true }),
    cache: "no-store",
    signal: AbortSignal.timeout(12000)
  });
  const result = await response.json().catch(() => null);
  // Provider acceptance is not evidence of final delivery to the phone.
  if (!response.ok || !result || !Array.isArray(result.failedMessageList) ||
      result.failedMessageList.length !== 0 ||
      result.groupInfo?.count?.registeredSuccess !== 1) {
    return { accepted: false, reason: "provider_rejected" };
  }
  return { accepted: true, groupId: result.groupInfo.groupId };
}

// Only an authenticated administrator's explicit action may call this test.
export async function sendOrderAlertTest() {
  if (!getOrderAlertStatus().testReady) return { accepted: false, reason: "not_configured" };
  return send({ kind: "connection_test", orderNumber: "TEST-ALERT", company: "신농허브 테스트",
    amount: 0, paymentMethod: "결제 없음" });
}

// For the future production order outbox dispatcher only. The caller must have
// verified the payment/order event against trusted records and claimed a unique
// event ID in durable storage. Never call from a user-supplied checkout payload,
// test payment handler, historical backfill, or a manually entered order.
export async function sendVerifiedOrderAlert(event) {
  if (!getOrderAlertStatus().liveEnabled) return { accepted: false, reason: "disabled" };
  if (event?.mode !== "live" || event?.source !== "web" || event?.kind === "connection_test") {
    return { accepted: false, reason: "not_live_web_order" };
  }
  return send(event);
}
