/** Pause-framed UDP covert channel.

Open text rides in datagram payloads as plain characters. Only the hidden
text is turned into bits, and those bits are the gaps between packets —
never bytes inside the payload.

Neither length is announced:
- the open line ends at the first newline inside the payload stream;
- the hidden bit string ends when the sender goes quiet longer than a "1" gap.
*/

export const BASE_GAP0 = 36;
export const BASE_GAP1 = 120;
/** Longer than a 1-bit, so silence — not a length field — closes the frame. */
export const BASE_IDLE = 280;

export type FrameTiming = {
  speed: 1 | 2;
  gap0: number;
  gap1: number;
  idle: number;
  threshold: number;
};

export type PacketKind = "text" | "end" | "carrier";

export type PlannedPacket = {
  payload: string;
  /** Wait before this packet. Null on the first packet of a frame. */
  gapMs: number | null;
  bit: 0 | 1 | null;
  kind: PacketKind;
};

export function frameTiming(speed: number): FrameTiming {
  const safe: 1 | 2 = speed === 2 ? 2 : 1;
  return {
    speed: safe,
    gap0: BASE_GAP0 / safe,
    gap1: BASE_GAP1 / safe,
    idle: BASE_IDLE / safe,
    threshold: (BASE_GAP0 + BASE_GAP1) / 2 / safe,
  };
}

export function normalizeOvert(overt: string): string {
  return overt.replace(/\r\n|\r|\n/g, " ").trim();
}

export function toBits(text: string): number[] {
  const bytes = new TextEncoder().encode(text);
  const bits: number[] = [];
  for (const byte of bytes) {
    for (let shift = 7; shift >= 0; shift--) bits.push((byte >> shift) & 1);
  }
  return bits;
}

export function fromBits(bits: readonly number[]): string {
  const usable = bits.length - (bits.length % 8);
  if (usable === 0) return "";
  const bytes = new Uint8Array(usable / 8);
  for (let i = 0; i < usable; i += 8) {
    let value = 0;
    for (let bit = 0; bit < 8; bit++) value = (value << 1) | (bits[i + bit] ? 1 : 0);
    bytes[i / 8] = value;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export function bitFromGap(gapMs: number, threshold: number): 0 | 1 {
  return gapMs > threshold ? 1 : 0;
}

export function planBurst(overt: string, covert: string, timing: FrameTiming): PlannedPacket[] {
  const text = normalizeOvert(overt);
  const bits = toBits(covert);
  const count = bits.length + 1;
  const payloads = payloadsFor(text, count);
  let closed = false;
  return payloads.map((payload, index) => {
    let kind: PacketKind;
    if (closed) kind = "carrier";
    else if (payload === "\n") {
      kind = "end";
      closed = true;
    } else if (payload.includes("\n")) {
      kind = "text";
      closed = true;
    } else kind = "text";
    const raw = index === 0 ? null : bits[index - 1];
    const bit: 0 | 1 | null = raw === 1 ? 1 : raw === 0 ? 0 : null;
    return {
      payload,
      bit,
      kind,
      gapMs: bit === null ? null : bit === 1 ? timing.gap1 : timing.gap0,
    };
  });
}

/** Open text is everything before the first newline. Carriers after it are ignored. */
export function reassembleOvert(payloads: readonly string[]): string {
  const joined = payloads.join("");
  const end = joined.indexOf("\n");
  return (end === -1 ? joined : joined.slice(0, end)).trim();
}

function payloadsFor(text: string, count: number): string[] {
  const chars = Array.from(text);
  if (chars.length + 1 <= count) {
    const packets = chars.map((ch) => ch);
    packets.push("\n");
    while (packets.length < count) packets.push(text);
    return packets;
  }
  return evenSplit([...chars, "\n"], count);
}

function evenSplit(chars: string[], count: number): string[] {
  const base = Math.floor(chars.length / count);
  let extra = chars.length % count;
  const packets: string[] = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const take = base + (extra > 0 ? 1 : 0);
    if (extra > 0) extra -= 1;
    packets.push(chars.slice(cursor, cursor + take).join(""));
    cursor += take;
  }
  return packets;
}

const IPV4 =
  /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

export function isIpv4(value: string): boolean {
  return IPV4.test(value);
}

export function parsePort(value: string): number | null {
  if (!/^\d{1,5}$/.test(value)) return null;
  const port = Number(value);
  if (port < 1 || port > 65535) return null;
  return port;
}
