/** Pause-framed UDP covert channel.

Each open word is one datagram, intact. Only the hidden text becomes bits,
and those bits are the gaps between packets — never bytes inside the payload.

Neither length is announced:
- the open line is the words up to the first newline;
- later packets repeat those words in the same order and are not part of the line;
- extra gaps after the hidden bits are padding, not more bits;
- the hidden bit string ends when the sender goes quiet.
*/

export const BASE_GAP0 = 36;
export const BASE_GAP1 = 120;
/** Between a 1-bit and the closing silence. Not a bit: just the next word. */
export const BASE_PAD = 200;
/** Longer than a pad, so silence — not a length field — closes the frame. */
export const BASE_IDLE = 280;

export type FrameTiming = {
  speed: 1 | 2;
  gap0: number;
  gap1: number;
  pad: number;
  idle: number;
  threshold: number;
  padThreshold: number;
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
  const gap0 = BASE_GAP0 / safe;
  const gap1 = BASE_GAP1 / safe;
  const pad = BASE_PAD / safe;
  return {
    speed: safe,
    gap0,
    gap1,
    pad,
    idle: BASE_IDLE / safe,
    threshold: (gap0 + gap1) / 2,
    padThreshold: (gap1 + pad) / 2,
  };
}

export function normalizeOvert(overt: string): string {
  return overt.replace(/\r\n|\r|\n/g, " ").trim().replace(/\s+/g, " ");
}

/** Whole words only. The phrase is never sliced inside a word. */
export function overtWords(text: string): string[] {
  const normalized = normalizeOvert(text);
  return normalized ? normalized.split(" ") : [];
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

/** 0, 1, or null when the gap is only there to carry the next word. */
export function classifyGap(gapMs: number, timing: FrameTiming): 0 | 1 | null {
  if (gapMs < timing.threshold) return 0;
  if (gapMs < timing.padThreshold) return 1;
  return null;
}

export function planBurst(overt: string, covert: string, timing: FrameTiming): PlannedPacket[] {
  const words = overtWords(overt);
  if (words.length === 0) return [];
  const bits = toBits(covert);
  const count = Math.max(words.length, bits.length + 1);
  return Array.from({ length: count }, (_, index) => {
    const word = words[index % words.length] ?? "";
    const payload = index === words.length - 1 ? `${word}\n` : word;
    const kind: PacketKind =
      index > words.length - 1 ? "carrier" : index === words.length - 1 ? "end" : "text";
    if (index === 0) return { payload, bit: null, kind, gapMs: null };
    const bitIndex = index - 1;
    if (bitIndex < bits.length) {
      const bit: 0 | 1 = bits[bitIndex] === 1 ? 1 : 0;
      return { payload, bit, kind, gapMs: bit === 1 ? timing.gap1 : timing.gap0 };
    }
    return { payload, bit: null, kind, gapMs: timing.pad };
  });
}

/** Open text is the words before the first newline. Repeats after it are ignored. */
export function reassembleOvert(payloads: readonly string[]): string {
  const words: string[] = [];
  for (const payload of payloads) {
    const cut = payload.indexOf("\n");
    if (cut === -1) {
      if (payload) words.push(payload);
      continue;
    }
    const word = payload.slice(0, cut);
    if (word) words.push(word);
    break;
  }
  return words.join(" ").trim();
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