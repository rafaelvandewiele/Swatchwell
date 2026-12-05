export function constantTimeHexEqual(left: string, right: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(left) || !/^[a-f0-9]{64}$/i.test(right)) return false;

  const a = left.toLowerCase();
  const b = right.toLowerCase();
  let difference = 0;
  for (let index = 0; index < 64; index++) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function verifyStripeSignature(
  payload: string,
  header: string,
  secret: string,
  nowMs = Date.now(),
): Promise<boolean> {
  if (!secret || !Number.isFinite(nowMs) || nowMs <= 0 || !header || header.length > 8192) return false;
  const fields = header.split(",").map((part) => {
    const separator = part.indexOf("=");
    return separator < 0
      ? ["", ""]
      : [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
  });
  const timestamps = fields.filter(([key]) => key === "t").map(([, value]) => value);
  if (timestamps.length !== 1) return false;
  const timestamp = timestamps[0];
  const signatures = fields.filter(([key]) => key === "v1").map(([, value]) => value);
  const timestampNumber = Number(timestamp);

  if (
    !/^[1-9][0-9]{0,14}$/.test(timestamp) ||
    !Number.isSafeInteger(timestampNumber) ||
    !signatures.length ||
    Math.abs(nowMs / 1000 - timestampNumber) > 300
  ) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = toHex(new Uint8Array(await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(timestamp + "." + payload),
  )));

  let valid = false;
  for (const signature of signatures) {
    valid = constantTimeHexEqual(expected, signature) || valid;
  }
  return valid;
}
