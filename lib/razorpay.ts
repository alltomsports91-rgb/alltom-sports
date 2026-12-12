import crypto from "node:crypto";

export const MIN_TOPUP_RUPEES = 10;
export const MAX_TOPUP_RUPEES = 5000;
export const MAX_WALLET_BALANCE = 10000;
export const TOPUP_RATE_LIMIT_PER_HOUR = 10;

export function hasRazorpayKeys(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  return Boolean(
    keyId &&
      keySecret &&
      !keyId.includes("your-razorpay") &&
      !keySecret.includes("your-razorpay")
  );
}

export function getRazorpayPublicKeyId(): string | null {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
  if (!keyId || keyId.includes("your-razorpay")) return null;
  return keyId;
}

export function isMockFallbackAllowed(): boolean {
  if (hasRazorpayKeys()) return false;
  return process.env.NEXT_PUBLIC_ALLOW_MOCK_CHECKOUT !== "false";
}

function getAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  return "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
}

export function timingSafeCompareHex(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex.trim().toLowerCase(), "utf8");
  const b = Buffer.from(actualHex.trim().toLowerCase(), "utf8");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
}): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret || secret.includes("your-razorpay")) return false;
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${params.orderId}|${params.paymentId}`)
    .digest("hex");
  return timingSafeCompareHex(expected, params.signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret || webhookSecret.includes("your-razorpay")) return false;
  const expected = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  return timingSafeCompareHex(expected, signatureHeader);
}

export async function createRazorpayOrder(params: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{ id: string; amount: number; currency: string; receipt: string }> {
  const res = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: getAuthHeader(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: "INR",
      receipt: params.receipt,
      notes: params.notes || {},
    }),
  });

  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.id) {
    throw new Error(
      data?.error?.description || `Razorpay order creation failed (${res.status})`
    );
  }
  return data;
}

export async function fetchRazorpayPayment(paymentId: string): Promise<{
  id: string;
  order_id: string | null;
  amount: number;
  currency: string;
  status: string;
} | null> {
  if (!hasRazorpayKeys()) return null;
  const res = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      headers: { Authorization: getAuthHeader() },
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

export async function fetchRazorpayOrderPayments(orderId: string): Promise<
  Array<{
    id: string;
    order_id: string;
    amount: number;
    status: string;
  }>
> {
  if (!hasRazorpayKeys()) return [];
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
    {
      headers: { Authorization: getAuthHeader() },
      cache: "no-store",
    }
  );
  if (!res.ok) return [];
  const json = await res.json().catch(() => null);
  return Array.isArray(json?.items) ? json.items : [];
}
