import { useEffect, useRef, useState } from "react";
import { Radio, Send, Timer } from "lucide-react";
import {
  classifyGap,
  frameTiming,
  fromBits,
  isIpv4,
  normalizeOvert,
  overtWords,
  parsePort,
  planBurst,
  reassembleOvert,
  toBits,
  type FrameTiming,
  type PacketKind,
} from "@/lib/pause/protocol";

type StationId = "a" | "b";

type Station = {
  id: StationId;
  title: string;
  ip: string;
  port: string;
  peerIp: string;
  peerPort: string;
  overt: string;
  covert: string;
  inbox: InboxMessage[];
  status: string;
};

type InboxMessage = {
  id: number;
  fromIp: string;
  fromPort: number;
  overt: string;
  covert: string;
  bitCount: number;
};

type TapePacket = {
  id: number;
  burstId: number;
  srcIp: string;
  srcPort: number;
  dstIp: string;
  dstPort: number;
  payload: string;
  kind: PacketKind;
  measuredMs: number | null;
  intendedBit: 0 | 1 | null;
  decodedBit: 0 | 1 | null;
  dropped: boolean;
  gap1: number;
};

type LiveRx = {
  fromIp: string;
  fromPort: number;
  payloads: string[];
  bits: number[];
};

type RxBuf = LiveRx;

const inputClass =
  "w-full min-w-0 rounded-lg border border-line bg-bg px-3 py-3 font-mono text-base text-fg outline-none placeholder:text-muted/70 focus-visible:border-accent";

const initialStations: Station[] = [
  {
    id: "a",
    title: "Компьютер А",
    ip: "192.168.0.11",
    port: "12000",
    peerIp: "192.168.0.12",
    peerPort: "12000",
    overt: "На связи",
    covert: "42",
    inbox: [],
    status: "",
  },
  {
    id: "b",
    title: "Компьютер Б",
    ip: "192.168.0.12",
    port: "12000",
    peerIp: "192.168.0.11",
    peerPort: "12000",
    overt: "Слышу тебя",
    covert: "ок",
    inbox: [],
    status: "",
  },
];

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = () => {
      const left = ms - (performance.now() - start);
      if (left <= 1) resolve();
      else setTimeout(step, left > 20 ? left - 10 : left);
    };
    setTimeout(step, Math.max(0, ms - 10));
  });
}

function formatPayload(payload: string): string {
  if (payload === "\n") return "↵";
  if (payload.endsWith("\n")) return `${payload.slice(0, -1)}↵`;
  return payload;
}

function kindLabel(kind: PacketKind): string {
  if (kind === "end") return "конец строки";
  if (kind === "carrier") return "повтор, в чат не входит";
  return "текст";
}

function groupBits(bits: readonly number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < bits.length; i += 8) parts.push(bits.slice(i, i + 8).join(""));
  return parts.join(" ");
}

export function PauseApp() {
  const [stations, setStations] = useState<Station[]>(initialStations);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [busyId, setBusyId] = useState<StationId | null>(null);
  const [tape, setTape] = useState<TapePacket[]>([]);
  const [live, setLive] = useState<Record<StationId, LiveRx | null>>({ a: null, b: null });
  const [etherOpen, setEtherOpen] = useState(true);
  const lockRef = useRef(false);
  const rxRef = useRef<Record<StationId, RxBuf | null>>({ a: null, b: null });
  const idleRef = useRef<Record<StationId, ReturnType<typeof setTimeout> | null>>({
    a: null,
    b: null,
  });
  const idRef = useRef(1);
  const stationsRef = useRef(stations);
  stationsRef.current = stations;

  useEffect(() => {
    const timers = idleRef.current;
    return () => {
      if (timers.a) clearTimeout(timers.a);
      if (timers.b) clearTimeout(timers.b);
    };
  }, []);

  function patch(id: StationId, partial: Partial<Station>) {
    setStations((current) => current.map((station) => (station.id === id ? { ...station, ...partial } : station)));
  }

  function setStatus(id: StationId, status: string) {
    patch(id, { status });
  }

  async function onSend(id: StationId) {
    if (lockRef.current) return;
    const all = stationsRef.current;
    const station = all.find((item) => item.id === id);
    if (!station) return;

    const overt = normalizeOvert(station.overt);
    const covert = station.covert;
    const myPort = parsePort(station.port);
    const peerPort = parsePort(station.peerPort);

    if (!isIpv4(station.ip) || myPort === null) {
      setStatus(id, "Свой адрес: нужен IPv4 и порт от 1 до 65535.");
      return;
    }
    if (!isIpv4(station.peerIp) || peerPort === null) {
      setStatus(id, "Перед отправкой укажите IPv4 и порт получателя.");
      return;
    }
    if (!overt) {
      setStatus(id, "Открытое сообщение пустое — в UDP нечего класть.");
      return;
    }
    const listeners = all.filter((item) => item.ip === station.ip && parsePort(item.port) === myPort);
    if (listeners.length > 1) {
      setStatus(id, "Оба компьютера заняли один адрес. Так в сети не бывает.");
      return;
    }

    const timing = frameTiming(speed);
    const plan = planBurst(overt, covert, timing);
    if (reassembleOvert(plan.map((packet) => packet.payload)) !== overt) {
      setStatus(id, "Фраза собралась неверно. Отправка остановлена.");
      return;
    }

    const target = all.find((item) => item.ip === station.peerIp && parsePort(item.port) === peerPort);
    const burstId = idRef.current++;
    if (!target) {
      const rows: TapePacket[] = plan.map((packet) => ({
        id: idRef.current++,
        burstId,
        srcIp: station.ip,
        srcPort: myPort,
        dstIp: station.peerIp,
        dstPort: peerPort,
        payload: packet.payload,
        kind: packet.kind,
        measuredMs: packet.gapMs,
        intendedBit: packet.bit,
        decodedBit: null,
        dropped: true,
        gap1: timing.gap1,
      }));
      setTape((current) => [...current, ...rows].slice(-220));
      setStatus(id, `Получатель ${station.peerIp}:${peerPort} не найден.`);
      return;
    }

    lockRef.current = true;
    setBusyId(id);
    setStatus(id, "Эфир занят. Паузы отмеряются по часам, не по метке в пакете.");

    let previous = performance.now();
    for (const packet of plan) {
      if (packet.gapMs !== null) await delay(packet.gapMs);
      const now = performance.now();
      const measured = packet.gapMs === null ? null : now - previous;
      previous = now;
      const decoded = measured === null ? null : classifyGap(measured, timing);
      const row: TapePacket = {
        id: idRef.current++,
        burstId,
        srcIp: station.ip,
        srcPort: myPort,
        dstIp: station.peerIp,
        dstPort: peerPort,
        payload: packet.payload,
        kind: packet.kind,
        measuredMs: measured,
        intendedBit: packet.bit,
        decodedBit: decoded,
        dropped: false,
        gap1: timing.gap1,
      };
      setTape((current) => [...current, row].slice(-220));
      pushPacket(target.id, row, timing);
    }

    await delay(timing.idle + 40);
    lockRef.current = false;
    setBusyId(null);
    setStatus(id, `Передача закрыта тишиной. Получатель — ${station.peerIp}:${peerPort}.`);
  }

  function pushPacket(destId: StationId, row: TapePacket, timing: FrameTiming) {
    const current = rxRef.current[destId];
    const sameFlow =
      current !== null && current.fromIp === row.srcIp && current.fromPort === row.srcPort;
    const next: RxBuf = sameFlow
      ? current
      : { fromIp: row.srcIp, fromPort: row.srcPort, payloads: [], bits: [] };
    next.payloads.push(row.payload);
    if (row.decodedBit !== null) next.bits.push(row.decodedBit);
    rxRef.current[destId] = next;
    setLive((previous) => ({
      ...previous,
      [destId]: {
        fromIp: next.fromIp,
        fromPort: next.fromPort,
        payloads: [...next.payloads],
        bits: [...next.bits],
      },
    }));
    const pending = idleRef.current[destId];
    if (pending) clearTimeout(pending);
    idleRef.current[destId] = setTimeout(() => flush(destId), timing.idle);
  }

  function flush(destId: StationId) {
    const buf = rxRef.current[destId];
    idleRef.current[destId] = null;
    if (!buf || buf.payloads.length === 0) return;
    const message: InboxMessage = {
      id: idRef.current++,
      fromIp: buf.fromIp,
      fromPort: buf.fromPort,
      overt: reassembleOvert(buf.payloads),
      covert: fromBits(buf.bits),
      bitCount: buf.bits.length,
    };
    rxRef.current[destId] = null;
    setLive((previous) => ({ ...previous, [destId]: null }));
    setStations((current) =>
      current.map((station) =>
        station.id === destId ? { ...station, inbox: [...station.inbox, message] } : station,
      ),
    );
  }

  const timing = frameTiming(speed);
  const lastBurst = tape.length > 0 ? tape[tape.length - 1].burstId : null;
  const burst = lastBurst === null ? [] : tape.filter((packet) => packet.burstId === lastBurst);
  const addressClash = hasAddressClash(stations);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-5 border-b border-line pb-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="font-mono text-xs tracking-widest text-accent uppercase">локальная сеть · udp</p>
            <h1 className="mt-2 text-5xl leading-none font-medium text-balance">CutC-chat</h1>
            <p className="mt-3 max-w-xl text-lg leading-snug text-pretty text-muted">
              Открытая фраза лежит в датаграмме обычным текстом. Скрытая — только в том, сколько тишины между
              пакетами. Длину не указываете ни вы, ни пакет.
            </p>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label="Скорость пауз">
            <Timer className="size-4 text-muted" aria-hidden="true" />
            <SpeedButton current={speed} value={1} onPick={setSpeed} disabled={busyId !== null} />
            <SpeedButton current={speed} value={2} onPick={setSpeed} disabled={busyId !== null} />
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 font-mono text-xs text-muted sm:max-w-md">
          <TimingFact label="бит 0" value={`${Math.round(timing.gap0)} мс`} />
          <TimingFact label="бит 1" value={`${Math.round(timing.gap1)} мс`} />
          <TimingFact label="тишина" value={`${Math.round(timing.idle)} мс`} />
        </dl>
      </header>

      {addressClash ? (
        <p className="rounded-lg border border-line bg-raised px-4 py-3 text-sm" role="status">
          Оба компьютера слушают один и тот же IP и порт. Разведите адреса, иначе непонятно, кому отдавать
          датаграмму.
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {stations.map((station) => (
          <StationCard
            key={station.id}
            station={station}
            live={live[station.id]}
            busy={busyId !== null}
            timing={timing}
            onChange={(partial) => patch(station.id, partial)}
            onSend={() => void onSend(station.id)}
            onClear={() => patch(station.id, { inbox: [] })}
          />
        ))}
      </div>

      <section className="rounded-xl border border-line bg-surface" aria-label="Эфир">
        <div className="flex flex-wrap items-end justify-between gap-3 px-4 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-medium">
              <Radio className="size-4 text-accent" aria-hidden="true" />
              Эфир
            </h2>
            <p className="mt-1 text-sm text-muted">
              Бит читается по измеренной паузе, не по тому, что задумал отправитель.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="font-mono text-xs text-muted underline-offset-4 hover:text-fg hover:underline"
              aria-expanded={etherOpen}
              onClick={() => setEtherOpen((open) => !open)}
            >
              {etherOpen ? "Свернуть" : "Развернуть"}
            </button>
            <button
              type="button"
              className="font-mono text-xs text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-40"
              onClick={() => setTape([])}
              disabled={tape.length === 0 || busyId !== null}
            >
              Очистить ленту
            </button>
          </div>
        </div>
        {etherOpen ? (
        <div className="flex flex-col gap-4 border-t border-line px-4 py-4">
          {burst.length === 0 ? (
            <p className="py-6 text-center text-muted">Линия свободна. Отправьте фразу с любого компьютера.</p>
          ) : (
            <>
              <BurstSummary packets={burst} />
              <div className="flex h-20 items-end gap-1 overflow-x-auto" aria-hidden="true">
                {burst.map((packet) => (
                  <GapBar key={packet.id} packet={packet} />
                ))}
              </div>
              {burst.some((packet) => packet.kind === "carrier") ? (
                <p className="text-sm text-pretty text-muted">
                  Слов меньше, чем пауз для скрытых бит. Слова повторяются по кругу, в том же порядке. В чат
                  повтор не попадает.
                </p>
              ) : null}
              <ol className="flex max-h-80 flex-col gap-2 overflow-auto">
                {tape.map((packet, index) => {
                  const previous = tape[index - 1];
                  const head = !previous || previous.burstId !== packet.burstId;
                  return (
                    <li key={packet.id} className="rounded-lg border border-line bg-bg px-3 py-2">
                      {head ? (
                        <p className="mb-1 font-mono text-xs text-accent">
                          {packet.srcIp}:{packet.srcPort} → {packet.dstIp}:{packet.dstPort}
                        </p>
                      ) : null}
                      <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs text-muted">
                        <span>«{formatPayload(packet.payload)}»</span>
                        <span>{packet.dropped ? "нет получателя" : kindLabel(packet.kind)}</span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-muted tabular-nums">
                        {packet.measuredMs === null
                          ? "первый пакет, бита ещё нет"
                          : packet.intendedBit === null
                            ? `${packet.measuredMs.toFixed(0)} мс · следующее слово, не бит`
                            : `${packet.measuredMs.toFixed(0)} мс · бит ${packet.decodedBit ?? "—"}`}
                        {packet.decodedBit !== null &&
                        packet.intendedBit !== null &&
                        packet.decodedBit !== packet.intendedBit
                          ? " · сдвиг"
                          : ""}
                      </p>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
        ) : null}
      </section>

      <details className="rounded-xl border border-line bg-surface px-4 py-3">
        <summary className="text-base font-medium">Как устроено</summary>
        <div className="mt-3 flex max-w-3xl flex-col gap-3 text-sm leading-relaxed text-pretty text-muted">
          <p>
            Открытая фраза не режется. Каждое её слово — отдельная датаграмма целиком. Если скрытым битам нужно
            больше пауз, чем слов, слова повторяются с начала и в том же порядке, не вразнобой. Конец первой
            фразы — перевод строки в последнем её слове. Повтор виден в эфире и в переписку не попадает.
          </p>
          <p>
            На куски переводится только скрытый текст: байты UTF-8, затем биты, старшим вперёд. Короткая пауза —
            0, длинная — 1. Пауза ещё длиннее, между лишними словами, битом не считается. Получатель заканчивает
            приём, когда тишина длиннее этой паузы: заранее знать число символов не нужно. Во входящих виден IP и
            порт источника из датаграммы.
          </p>
          <p>
            Это модель двух машин в одной сети: интервалы настоящие, бит решается по замеру. Страница браузера не
            выпускает UDP на чужой компьютер, поэтому соседний адрес должен совпасть со вторым узлом здесь.
          </p>
        </div>
      </details>
    </main>
  );
}

function hasAddressClash(stations: Station[]): boolean {
  const a = stations[0];
  const b = stations[1];
  if (!a || !b) return false;
  return a.ip === b.ip && a.port === b.port && isIpv4(a.ip) && parsePort(a.port) !== null;
}

function TimingFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2">
      <dt className="tracking-wide uppercase">{label}</dt>
      <dd className="mt-1 text-sm text-fg tabular-nums">{value}</dd>
    </div>
  );
}

function SpeedButton({
  current,
  value,
  onPick,
  disabled,
}: {
  current: 1 | 2;
  value: 1 | 2;
  onPick: (value: 1 | 2) => void;
  disabled: boolean;
}) {
  const active = current === value;
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={() => onPick(value)}
      className={
        active
          ? "h-11 rounded-lg bg-accent px-4 font-mono text-sm text-ink"
          : "h-11 rounded-lg border border-line bg-surface px-4 font-mono text-sm text-fg disabled:opacity-40"
      }
    >
      {value}×
    </button>
  );
}

function StationCard({
  station,
  live,
  busy,
  timing,
  onChange,
  onSend,
  onClear,
}: {
  station: Station;
  live: LiveRx | null;
  busy: boolean;
  timing: FrameTiming;
  onChange: (partial: Partial<Station>) => void;
  onSend: () => void;
  onClear: () => void;
}) {
  const overt = normalizeOvert(station.overt);
  const words = overtWords(overt);
  const bits = overt ? toBits(station.covert) : [];
  const packets = words.length === 0 ? 0 : Math.max(words.length, bits.length + 1);
  const bitGaps = bits.reduce((sum, bit) => sum + (bit ? timing.gap1 : timing.gap0), 0);
  const padGaps = Math.max(0, packets - 1 - bits.length) * timing.pad;
  const avgMs = packets === 0 ? 0 : bitGaps + padGaps + timing.idle;

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4" aria-label={station.title}>
      <header className="flex items-baseline justify-between gap-3">
        <h2 className="text-2xl font-medium">{station.title}</h2>
        <p className="font-mono text-xs text-muted tabular-nums">
          слушает {station.ip || "—"}:{station.port || "—"}
        </p>
      </header>

      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs text-muted">Мой IP</span>
            <input
              className={inputClass}
              value={station.ip}
              spellCheck={false}
              autoComplete="off"
              inputMode="decimal"
              disabled={busy}
              onChange={(event) => onChange({ ip: event.target.value.trim() })}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs text-muted">Мой порт</span>
            <input
              className={inputClass}
              value={station.port}
              inputMode="numeric"
              disabled={busy}
              onChange={(event) => onChange({ port: event.target.value.replace(/\D/g, "").slice(0, 5) })}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs text-muted">IP получателя</span>
            <input
              className={inputClass}
              value={station.peerIp}
              spellCheck={false}
              autoComplete="off"
              inputMode="decimal"
              disabled={busy}
              onChange={(event) => onChange({ peerIp: event.target.value.trim() })}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="font-mono text-xs text-muted">Порт получателя</span>
            <input
              className={inputClass}
              value={station.peerPort}
              inputMode="numeric"
              disabled={busy}
              onChange={(event) => onChange({ peerPort: event.target.value.replace(/\D/g, "").slice(0, 5) })}
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-xs text-muted">Открытое сообщение</span>
          <textarea
            className={`${inputClass} resize-none leading-snug`}
            rows={2}
            value={station.overt}
            disabled={busy}
            onChange={(event) => onChange({ overt: event.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="font-mono text-xs text-muted">Скрытое сообщение</span>
          <input
            className={inputClass}
            value={station.covert}
            disabled={busy}
            placeholder="можно оставить пустым"
            onChange={(event) => onChange({ covert: event.target.value })}
          />
        </label>

        <p className="font-mono text-xs text-pretty text-muted tabular-nums">
          {packets === 0
            ? "Нужна открытая фраза — это и есть обычный UDP-трафик."
            : bits.length === 0
              ? packets === 1
                ? "Одна датаграмма со словом целиком. Скрытого канала нет."
                : `${packets} датаграмм, по одному слову. Скрытого канала нет.`
              : `${packets} датаграмм · ${bits.length} бит · около ${(avgMs / 1000).toFixed(1)} с. Слова не режутся.`}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-4 font-medium text-ink disabled:opacity-40"
          >
            <Send className="size-4" aria-hidden="true" />
            Отправить
          </button>
          <button
            type="button"
            disabled={busy}
            className="h-12 rounded-lg border border-line px-3 font-mono text-xs text-muted disabled:opacity-40"
            onClick={() => onChange({ overt: "-I love you!", covert: "-I hack you!" })}
          >
            Пример из работы
          </button>
        </div>
        {station.status ? (
          <p className="text-sm text-pretty text-fg" role="status">
            {station.status}
          </p>
        ) : null}
      </form>

      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-mono text-xs tracking-widest text-muted uppercase">Приём</h3>
          <button
            type="button"
            className="font-mono text-xs text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-40"
            disabled={busy || station.inbox.length === 0}
            onClick={onClear}
          >
            Очистить
          </button>
        </div>
        {live ? <LivePane live={live} /> : null}
        <div className="flex flex-col gap-2" aria-live="polite">
          {station.inbox.length === 0 && !live ? (
            <p className="text-sm text-muted">Пока тихо. Входящие покажут IP отправителя из датаграммы.</p>
          ) : null}
          {station.inbox.map((message) => (
            <article key={message.id} className="rounded-lg border border-line bg-bg px-3 py-3">
              <p className="font-mono text-xs text-muted tabular-nums">
                от {message.fromIp}:{message.fromPort}
              </p>
              <p className="mt-1 text-lg leading-snug text-pretty">{message.overt}</p>
              {message.covert.length > 0 ? (
                <p className="mt-2 font-mono text-sm break-all text-accent">
                  <span className="text-muted">скрыто </span>
                  {message.covert}
                </p>
              ) : (
                <p className="mt-2 font-mono text-xs text-muted">
                  скрытого нет
                  {message.bitCount > 0 ? ` · хвост ${message.bitCount} бит отброшен` : ""}
                </p>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function LivePane({ live }: { live: LiveRx }) {
  const partial = fromBits(live.bits);
  return (
    <div className="rounded-lg border border-dashed border-line px-3 py-3">
      <p className="font-mono text-xs text-accent tabular-nums">
        приём с {live.fromIp}:{live.fromPort} · ждём тишину
      </p>
      <p className="mt-1 text-base">{reassembleOvert(live.payloads) || "…"}</p>
      <p className="mt-2 font-mono text-xs break-all text-muted">
        {live.bits.length === 0 ? "пауз ещё нет" : groupBits(live.bits)}
        {partial ? ` · «${partial}»` : ""}
      </p>
    </div>
  );
}

function BurstSummary({ packets }: { packets: TapePacket[] }) {
  const head = packets[0];
  if (!head) return null;
  const dropped = packets.every((packet) => packet.dropped);
  return (
    <p className="font-mono text-xs text-muted tabular-nums">
      {head.srcIp}:{head.srcPort} → {head.dstIp}:{head.dstPort}
      {dropped ? " · адресат не слушает" : ` · ${packets.length} датаграмм`}
    </p>
  );
}

function GapBar({ packet }: { packet: TapePacket }) {
  if (packet.measuredMs === null || packet.gap1 <= 0) {
    return <div className="h-2 w-1.5 shrink-0 self-end bg-line" />;
  }
  const pct = Math.max(12, Math.min(100, (packet.measuredMs / (packet.gap1 * 1.15)) * 100));
  const shifted =
    packet.decodedBit !== null && packet.intendedBit !== null && packet.decodedBit !== packet.intendedBit;
  const tone = packet.dropped
    ? "bg-line"
    : packet.intendedBit === null
      ? "bg-line"
      : packet.decodedBit === 1
        ? "bg-accent"
        : "bg-fg/45";
  return (
    <div
      className={`w-1.5 shrink-0 rounded-sm ${tone} ${shifted ? "outline outline-1 outline-fg" : ""}`}
      style={{ height: `${pct}%` }}
    />
  );
}
