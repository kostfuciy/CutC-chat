import { i as __toESM } from "../_runtime.mjs";
import { K as require_react, b as require_jsx_runtime } from "../_libs/@tanstack/react-router+[...].mjs";
import { i as Radio, n as Timer, r as Send } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-BEYy5wu8.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function frameTiming(speed) {
	const safe = speed === 2 ? 2 : 1;
	return {
		speed: safe,
		gap0: 36 / safe,
		gap1: 120 / safe,
		idle: 280 / safe,
		threshold: 78 / safe
	};
}
function normalizeOvert(overt) {
	return overt.replace(/\r\n|\r|\n/g, " ").trim();
}
function toBits(text) {
	const bytes = new TextEncoder().encode(text);
	const bits = [];
	for (const byte of bytes) for (let shift = 7; shift >= 0; shift--) bits.push(byte >> shift & 1);
	return bits;
}
function fromBits(bits) {
	const usable = bits.length - bits.length % 8;
	if (usable === 0) return "";
	const bytes = new Uint8Array(usable / 8);
	for (let i = 0; i < usable; i += 8) {
		let value = 0;
		for (let bit = 0; bit < 8; bit++) value = value << 1 | (bits[i + bit] ? 1 : 0);
		bytes[i / 8] = value;
	}
	return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}
function bitFromGap(gapMs, threshold) {
	return gapMs > threshold ? 1 : 0;
}
function planBurst(overt, covert, timing) {
	const text = normalizeOvert(overt);
	const bits = toBits(covert);
	const payloads = payloadsFor(text, bits.length + 1);
	let closed = false;
	return payloads.map((payload, index) => {
		let kind;
		if (closed) kind = "carrier";
		else if (payload === "\n") {
			kind = "end";
			closed = true;
		} else if (payload.includes("\n")) {
			kind = "text";
			closed = true;
		} else kind = "text";
		const raw = index === 0 ? null : bits[index - 1];
		const bit = raw === 1 ? 1 : raw === 0 ? 0 : null;
		return {
			payload,
			bit,
			kind,
			gapMs: bit === null ? null : bit === 1 ? timing.gap1 : timing.gap0
		};
	});
}
/** Open text is everything before the first newline. Carriers after it are ignored. */
function reassembleOvert(payloads) {
	const joined = payloads.join("");
	const end = joined.indexOf("\n");
	return (end === -1 ? joined : joined.slice(0, end)).trim();
}
function payloadsFor(text, count) {
	const chars = Array.from(text);
	if (chars.length + 1 <= count) {
		const packets = chars.map((ch) => ch);
		packets.push("\n");
		while (packets.length < count) packets.push(text);
		return packets;
	}
	return evenSplit([...chars, "\n"], count);
}
function evenSplit(chars, count) {
	const base = Math.floor(chars.length / count);
	let extra = chars.length % count;
	const packets = [];
	let cursor = 0;
	for (let i = 0; i < count; i++) {
		const take = base + (extra > 0 ? 1 : 0);
		if (extra > 0) extra -= 1;
		packets.push(chars.slice(cursor, cursor + take).join(""));
		cursor += take;
	}
	return packets;
}
var IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
function isIpv4(value) {
	return IPV4.test(value);
}
function parsePort(value) {
	if (!/^\d{1,5}$/.test(value)) return null;
	const port = Number(value);
	if (port < 1 || port > 65535) return null;
	return port;
}
var inputClass = "w-full min-w-0 rounded-lg border border-line bg-bg px-3 py-3 font-mono text-base text-fg outline-none placeholder:text-muted/70 focus-visible:border-accent";
var initialStations = [{
	id: "a",
	title: "Компьютер А",
	ip: "192.168.0.11",
	port: "12000",
	peerIp: "192.168.0.12",
	peerPort: "12000",
	overt: "На связи",
	covert: "42",
	inbox: [],
	status: ""
}, {
	id: "b",
	title: "Компьютер Б",
	ip: "192.168.0.12",
	port: "12000",
	peerIp: "192.168.0.11",
	peerPort: "12000",
	overt: "Слышу тебя",
	covert: "ок",
	inbox: [],
	status: ""
}];
function delay(ms) {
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
function formatPayload(payload) {
	if (payload === "\n") return "↵";
	if (payload.endsWith("\n")) return `${payload.slice(0, -1)}↵`;
	return payload;
}
function kindLabel(kind) {
	if (kind === "end") return "конец строки";
	if (kind === "carrier") return "повтор, в чат не входит";
	return "текст";
}
function groupBits(bits) {
	const parts = [];
	for (let i = 0; i < bits.length; i += 8) parts.push(bits.slice(i, i + 8).join(""));
	return parts.join(" ");
}
function PauseApp() {
	const [stations, setStations] = (0, import_react.useState)(initialStations);
	const [speed, setSpeed] = (0, import_react.useState)(1);
	const [busyId, setBusyId] = (0, import_react.useState)(null);
	const [tape, setTape] = (0, import_react.useState)([]);
	const [live, setLive] = (0, import_react.useState)({
		a: null,
		b: null
	});
	const lockRef = (0, import_react.useRef)(false);
	const rxRef = (0, import_react.useRef)({
		a: null,
		b: null
	});
	const idleRef = (0, import_react.useRef)({
		a: null,
		b: null
	});
	const idRef = (0, import_react.useRef)(1);
	const tapeEndRef = (0, import_react.useRef)(null);
	const stationsRef = (0, import_react.useRef)(stations);
	stationsRef.current = stations;
	(0, import_react.useEffect)(() => {
		tapeEndRef.current?.scrollIntoView({ block: "nearest" });
	}, [tape.length]);
	(0, import_react.useEffect)(() => {
		const timers = idleRef.current;
		return () => {
			if (timers.a) clearTimeout(timers.a);
			if (timers.b) clearTimeout(timers.b);
		};
	}, []);
	function patch(id, partial) {
		setStations((current) => current.map((station) => station.id === id ? {
			...station,
			...partial
		} : station));
	}
	function setStatus(id, status) {
		patch(id, { status });
	}
	async function onSend(id) {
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
		if (all.filter((item) => item.ip === station.ip && parsePort(item.port) === myPort).length > 1) {
			setStatus(id, "Оба компьютера заняли один адрес. Так в сети не бывает.");
			return;
		}
		const timing = frameTiming(speed);
		const plan = planBurst(overt, covert, timing);
		if (reassembleOvert(plan.map((packet) => packet.payload)) !== overt) {
			setStatus(id, "Кадр собрался неверно. Отправка остановлена.");
			return;
		}
		const target = all.find((item) => item.ip === station.peerIp && parsePort(item.port) === peerPort);
		const burstId = idRef.current++;
		if (!target) {
			const rows = plan.map((packet) => ({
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
				gap1: timing.gap1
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
			const decoded = measured === null ? null : bitFromGap(measured, timing.threshold);
			const row = {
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
				gap1: timing.gap1
			};
			setTape((current) => [...current, row].slice(-220));
			pushPacket(target.id, row, timing);
		}
		await delay(timing.idle + 40);
		lockRef.current = false;
		setBusyId(null);
		setStatus(id, `Кадр закрыт тишиной. Получатель — ${station.peerIp}:${peerPort}.`);
	}
	function pushPacket(destId, row, timing) {
		const current = rxRef.current[destId];
		const next = current !== null && current.fromIp === row.srcIp && current.fromPort === row.srcPort ? current : {
			fromIp: row.srcIp,
			fromPort: row.srcPort,
			payloads: [],
			bits: []
		};
		next.payloads.push(row.payload);
		if (row.decodedBit !== null) next.bits.push(row.decodedBit);
		rxRef.current[destId] = next;
		setLive((previous) => ({
			...previous,
			[destId]: {
				fromIp: next.fromIp,
				fromPort: next.fromPort,
				payloads: [...next.payloads],
				bits: [...next.bits]
			}
		}));
		const pending = idleRef.current[destId];
		if (pending) clearTimeout(pending);
		idleRef.current[destId] = setTimeout(() => flush(destId), timing.idle);
	}
	function flush(destId) {
		const buf = rxRef.current[destId];
		idleRef.current[destId] = null;
		if (!buf || buf.payloads.length === 0) return;
		const message = {
			id: idRef.current++,
			fromIp: buf.fromIp,
			fromPort: buf.fromPort,
			overt: reassembleOvert(buf.payloads),
			covert: fromBits(buf.bits),
			bitCount: buf.bits.length
		};
		rxRef.current[destId] = null;
		setLive((previous) => ({
			...previous,
			[destId]: null
		}));
		setStations((current) => current.map((station) => station.id === destId ? {
			...station,
			inbox: [...station.inbox, message]
		} : station));
	}
	const timing = frameTiming(speed);
	const lastBurst = tape.length > 0 ? tape[tape.length - 1].burstId : null;
	const burst = lastBurst === null ? [] : tape.filter((packet) => packet.burstId === lastBurst);
	const addressClash = hasAddressClash(stations);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
		className: "mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex flex-col gap-5 border-b border-line pb-6",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "max-w-2xl",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "font-mono text-xs tracking-widest text-accent uppercase",
								children: "локальная сеть · udp"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
								className: "mt-2 text-5xl leading-none font-medium text-balance",
								children: "Пауза"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
								className: "mt-3 max-w-xl text-lg leading-snug text-pretty text-muted",
								children: "Открытая фраза лежит в датаграмме обычным текстом. Скрытая — только в том, сколько тишины между пакетами. Длину не указываете ни вы, ни пакет."
							})
						]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-2",
						role: "group",
						"aria-label": "Скорость пауз",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Timer, {
								className: "size-4 text-muted",
								"aria-hidden": "true"
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SpeedButton, {
								current: speed,
								value: 1,
								onPick: setSpeed,
								disabled: busyId !== null
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsx)(SpeedButton, {
								current: speed,
								value: 2,
								onPick: setSpeed,
								disabled: busyId !== null
							})
						]
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
					className: "grid grid-cols-3 gap-2 font-mono text-xs text-muted sm:max-w-md",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TimingFact, {
							label: "бит 0",
							value: `${Math.round(timing.gap0)} мс`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TimingFact, {
							label: "бит 1",
							value: `${Math.round(timing.gap1)} мс`
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(TimingFact, {
							label: "тишина",
							value: `${Math.round(timing.idle)} мс`
						})
					]
				})]
			}),
			addressClash ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "rounded-lg border border-line bg-raised px-4 py-3 text-sm",
				role: "status",
				children: "Оба компьютера слушают один и тот же IP и порт. Разведите адреса, иначе непонятно, кому отдавать датаграмму."
			}) : null,
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
				className: "grid gap-4 lg:grid-cols-2",
				children: stations.map((station) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(StationCard, {
					station,
					live: live[station.id],
					busy: busyId !== null,
					timing,
					onChange: (partial) => patch(station.id, partial),
					onSend: () => void onSend(station.id),
					onClear: () => patch(station.id, { inbox: [] })
				}, station.id))
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
				className: "rounded-xl border border-line bg-surface",
				"aria-label": "Эфир",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-wrap items-end justify-between gap-3 border-b border-line px-4 py-3",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h2", {
						className: "flex items-center gap-2 text-xl font-medium",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Radio, {
							className: "size-4 text-accent",
							"aria-hidden": "true"
						}), "Эфир"]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "mt-1 text-sm text-muted",
						children: "Бит читается по измеренной паузе, не по тому, что задумал отправитель."
					})] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
						type: "button",
						className: "font-mono text-xs text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-40",
						onClick: () => setTape([]),
						disabled: tape.length === 0 || busyId !== null,
						children: "Очистить ленту"
					})]
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "flex flex-col gap-4 px-4 py-4",
					children: [burst.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "py-6 text-center text-muted",
						children: "Линия свободна. Отправьте фразу с любого компьютера."
					}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(import_jsx_runtime.Fragment, { children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(BurstSummary, { packets: burst }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
							className: "flex h-20 items-end gap-1 overflow-x-auto",
							"aria-hidden": "true",
							children: burst.map((packet) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(GapBar, { packet }, packet.id))
						}),
						burst.some((packet) => packet.kind === "carrier") ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-pretty text-muted",
							children: "После перевода строки та же фраза повторяется целиком: несущей паузе нужен ещё один пакет, а в чат повтор не попадает."
						}) : null,
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("ol", {
							className: "flex max-h-80 flex-col gap-2 overflow-auto",
							children: tape.map((packet, index) => {
								const previous = tape[index - 1];
								const head = !previous || previous.burstId !== packet.burstId;
								return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", {
									className: "rounded-lg border border-line bg-bg px-3 py-2",
									children: [
										head ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "mb-1 font-mono text-xs text-accent",
											children: [
												"кадр ",
												packet.srcIp,
												":",
												packet.srcPort,
												" → ",
												packet.dstIp,
												":",
												packet.dstPort
											]
										}) : null,
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex flex-wrap items-baseline justify-between gap-2 font-mono text-xs text-muted",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { children: [
												"«",
												formatPayload(packet.payload),
												"»"
											] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { children: packet.dropped ? "нет получателя" : kindLabel(packet.kind) })]
										}),
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
											className: "mt-1 font-mono text-xs text-muted tabular-nums",
											children: [packet.measuredMs === null ? "старт кадра, бита ещё нет" : `${packet.measuredMs.toFixed(0)} мс · бит ${packet.decodedBit ?? "—"}`, packet.decodedBit !== null && packet.intendedBit !== null && packet.decodedBit !== packet.intendedBit ? " · сдвиг" : ""]
										})
									]
								}, packet.id);
							})
						})
					] }), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { ref: tapeEndRef })]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", {
				className: "rounded-xl border border-line bg-surface px-4 py-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", {
					className: "text-base font-medium",
					children: "Как устроен кадр"
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
					className: "mt-3 flex max-w-3xl flex-col gap-3 text-sm leading-relaxed text-pretty text-muted",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Открытый текст режется на куски обычных символов. Конец строки — перевод строки в одной из датаграмм, не число «длина = N». Если скрытым битам нужно больше пакетов, чем букв во фразе, та же фраза повторяется после конца строки. Повтор виден в эфире и игнорируется при сборке чата." }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Скрытый текст переводится в байты UTF-8 и дальше в биты, старшим вперёд. Короткая пауза — 0, длинная — 1. Получатель закрывает кадр, когда тишина длиннее паузы «1»: заранее знать число символов не нужно. Во входящих виден IP и порт источника из датаграммы." }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { children: "Это модель двух машин в одной сети: интервалы настоящие, бит решается по замеру. Страница браузера не выпускает UDP на чужой компьютер, поэтому соседний адрес должен совпасть со вторым узлом здесь." })
					]
				})]
			})
		]
	});
}
function hasAddressClash(stations) {
	const a = stations[0];
	const b = stations[1];
	if (!a || !b) return false;
	return a.ip === b.ip && a.port === b.port && isIpv4(a.ip) && parsePort(a.port) !== null;
}
function TimingFact({ label, value }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-lg border border-line bg-surface px-3 py-2",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
			className: "tracking-wide uppercase",
			children: label
		}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
			className: "mt-1 text-sm text-fg tabular-nums",
			children: value
		})]
	});
}
function SpeedButton({ current, value, onPick, disabled }) {
	const active = current === value;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
		type: "button",
		disabled,
		"aria-pressed": active,
		onClick: () => onPick(value),
		className: active ? "h-11 rounded-lg bg-accent px-4 font-mono text-sm text-ink" : "h-11 rounded-lg border border-line bg-surface px-4 font-mono text-sm text-fg disabled:opacity-40",
		children: [value, "×"]
	});
}
function StationCard({ station, live, busy, timing, onChange, onSend, onClear }) {
	const overt = normalizeOvert(station.overt);
	const bits = overt ? toBits(station.covert) : [];
	const packets = overt ? bits.length + 1 : 0;
	const avgMs = bits.reduce((sum, bit) => sum + (bit ? timing.gap1 : timing.gap0), 0) + (bits.length > 0 ? timing.idle : 0);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
		className: "flex flex-col gap-4 rounded-xl border border-line bg-surface p-4",
		"aria-label": station.title,
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
				className: "flex items-baseline justify-between gap-3",
				children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
					className: "text-2xl font-medium",
					children: station.title
				}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
					className: "font-mono text-xs text-muted tabular-nums",
					children: [
						"слушает ",
						station.ip || "—",
						":",
						station.port || "—"
					]
				})]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
				className: "flex flex-col gap-3",
				onSubmit: (event) => {
					event.preventDefault();
					onSend();
				},
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "grid grid-cols-2 gap-3",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex min-w-0 flex-col gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono text-xs text-muted",
									children: "Мой IP"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: inputClass,
									value: station.ip,
									spellCheck: false,
									autoComplete: "off",
									inputMode: "decimal",
									disabled: busy,
									onChange: (event) => onChange({ ip: event.target.value.trim() })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex min-w-0 flex-col gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono text-xs text-muted",
									children: "Мой порт"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: inputClass,
									value: station.port,
									inputMode: "numeric",
									disabled: busy,
									onChange: (event) => onChange({ port: event.target.value.replace(/\D/g, "").slice(0, 5) })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex min-w-0 flex-col gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono text-xs text-muted",
									children: "IP получателя"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: inputClass,
									value: station.peerIp,
									spellCheck: false,
									autoComplete: "off",
									inputMode: "decimal",
									disabled: busy,
									onChange: (event) => onChange({ peerIp: event.target.value.trim() })
								})]
							}),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
								className: "flex min-w-0 flex-col gap-1.5",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "font-mono text-xs text-muted",
									children: "Порт получателя"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
									className: inputClass,
									value: station.peerPort,
									inputMode: "numeric",
									disabled: busy,
									onChange: (event) => onChange({ peerPort: event.target.value.replace(/\D/g, "").slice(0, 5) })
								})]
							})
						]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-mono text-xs text-muted",
							children: "Открытое сообщение"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("textarea", {
							className: `${inputClass} resize-none leading-snug`,
							rows: 2,
							value: station.overt,
							disabled: busy,
							onChange: (event) => onChange({ overt: event.target.value })
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
						className: "flex flex-col gap-1.5",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "font-mono text-xs text-muted",
							children: "Скрытое сообщение"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
							className: inputClass,
							value: station.covert,
							disabled: busy,
							placeholder: "можно оставить пустым",
							onChange: (event) => onChange({ covert: event.target.value })
						})]
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "font-mono text-xs text-pretty text-muted tabular-nums",
						children: packets === 0 ? "Нужна открытая фраза — это и есть обычный UDP-трафик." : bits.length === 0 ? "Одна датаграмма с текстом. Скрытого канала нет." : `${packets} датаграмм · ${bits.length} бит · около ${(avgMs / 1e3).toFixed(1)} с. Длина в пакет не пишется.`
					}),
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-wrap items-center gap-2",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
							type: "submit",
							disabled: busy,
							className: "inline-flex h-12 items-center gap-2 rounded-lg bg-accent px-4 font-medium text-ink disabled:opacity-40",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Send, {
								className: "size-4",
								"aria-hidden": "true"
							}), "Отправить"]
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							disabled: busy,
							className: "h-12 rounded-lg border border-line px-3 font-mono text-xs text-muted disabled:opacity-40",
							onClick: () => onChange({
								overt: "-I love you!",
								covert: "-I hack you!"
							}),
							children: "Пример из работы"
						})]
					}),
					station.status ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
						className: "text-sm text-pretty text-fg",
						role: "status",
						children: station.status
					}) : null
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
				className: "flex flex-col gap-2 border-t border-line pt-3",
				children: [
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center justify-between gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
							className: "font-mono text-xs tracking-widest text-muted uppercase",
							children: "Приём"
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
							type: "button",
							className: "font-mono text-xs text-muted underline-offset-4 hover:text-fg hover:underline disabled:opacity-40",
							disabled: busy || station.inbox.length === 0,
							onClick: onClear,
							children: "Очистить"
						})]
					}),
					live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(LivePane, { live }) : null,
					/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-2",
						"aria-live": "polite",
						children: [station.inbox.length === 0 && !live ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "text-sm text-muted",
							children: "Пока тихо. Входящие покажут IP отправителя из датаграммы."
						}) : null, station.inbox.map((message) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("article", {
							className: "rounded-lg border border-line bg-bg px-3 py-3",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "font-mono text-xs text-muted tabular-nums",
									children: [
										"от ",
										message.fromIp,
										":",
										message.fromPort
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-1 text-lg leading-snug text-pretty",
									children: message.overt
								}),
								message.covert.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2 font-mono text-sm break-all text-accent",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
										className: "text-muted",
										children: "скрыто "
									}), message.covert]
								}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2 font-mono text-xs text-muted",
									children: ["скрытого нет", message.bitCount > 0 ? ` · хвост ${message.bitCount} бит отброшен` : ""]
								})
							]
						}, message.id))]
					})
				]
			})
		]
	});
}
function LivePane({ live }) {
	const partial = fromBits(live.bits);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "rounded-lg border border-dashed border-line px-3 py-3",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "font-mono text-xs text-accent tabular-nums",
				children: [
					"приём с ",
					live.fromIp,
					":",
					live.fromPort,
					" · ждём тишину"
				]
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
				className: "mt-1 text-base",
				children: reassembleOvert(live.payloads) || "…"
			}),
			/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
				className: "mt-2 font-mono text-xs break-all text-muted",
				children: [live.bits.length === 0 ? "пауз ещё нет" : groupBits(live.bits), partial ? ` · «${partial}»` : ""]
			})
		]
	});
}
function BurstSummary({ packets }) {
	const head = packets[0];
	if (!head) return null;
	const dropped = packets.every((packet) => packet.dropped);
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
		className: "font-mono text-xs text-muted tabular-nums",
		children: [
			head.srcIp,
			":",
			head.srcPort,
			" → ",
			head.dstIp,
			":",
			head.dstPort,
			dropped ? " · адресат не слушает" : ` · ${packets.length} датаграмм`
		]
	});
}
function GapBar({ packet }) {
	if (packet.measuredMs === null || packet.gap1 <= 0) return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-2 w-1.5 shrink-0 self-end bg-line" });
	const pct = Math.max(12, Math.min(100, packet.measuredMs / (packet.gap1 * 1.15) * 100));
	const shifted = packet.decodedBit !== null && packet.intendedBit !== null && packet.decodedBit !== packet.intendedBit;
	const tone = packet.dropped ? "bg-line" : packet.decodedBit === 1 ? "bg-accent" : "bg-fg/45";
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
		className: `w-1.5 shrink-0 rounded-sm ${tone} ${shifted ? "outline outline-1 outline-fg" : ""}`,
		style: { height: `${pct}%` }
	});
}
function Home() {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(PauseApp, {});
}
//#endregion
export { Home as component };
