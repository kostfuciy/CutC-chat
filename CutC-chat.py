#!/usr/bin/env python3
"""
Terminal chat. Open text is ordinary UDP. The hidden line is the pause between packets.

Same shape as icmpchat: both sides name the other host with --peer.

    python3 CutC-chat.py --peer 192.168.0.12 --name alice
    python3 CutC-chat.py --peer 192.168.0.11 --name bob

A typed line is the open text. Add " | " and a second phrase to hide that phrase
in the pauses. No length field: the open line ends at a newline in the payload,
and the hidden bits end when the sender goes quiet.
"""

from __future__ import annotations

import argparse
import socket
import sys
import threading
import time

GAP0 = 0.036
GAP1 = 0.120
IDLE = 0.280
THRESHOLD = (GAP0 + GAP1) / 2

print_lock = threading.Lock()


def normalize_overt(text: str) -> str:
    return " ".join(text.replace("\r", " ").replace("\n", " ").split())


def to_bits(text: str) -> list[int]:
    bits: list[int] = []
    for byte in text.encode("utf-8"):
        for shift in range(7, -1, -1):
            bits.append((byte >> shift) & 1)
    return bits


def from_bits(bits: list[int]) -> str:
    usable = len(bits) - (len(bits) % 8)
    if usable == 0:
        return ""
    raw = bytearray()
    for index in range(0, usable, 8):
        value = 0
        for bit in bits[index : index + 8]:
            value = (value << 1) | bit
        raw.append(value)
    return raw.decode("utf-8", errors="replace")


def even_split(chars: list[str], count: int) -> list[str]:
    base, extra = divmod(len(chars), count)
    packets: list[str] = []
    cursor = 0
    for _ in range(count):
        take = base + (1 if extra > 0 else 0)
        if extra > 0:
            extra -= 1
        packets.append("".join(chars[cursor : cursor + take]))
        cursor += take
    return packets


def plan_burst(overt: str, covert: str) -> list[tuple[bytes, float | None]]:
    text = normalize_overt(overt)
    if not text:
        raise ValueError("открытое сообщение пустое")
    bits = to_bits(covert)
    count = len(bits) + 1
    chars = list(text)
    if len(chars) + 1 <= count:
        payloads = chars + ["\n"]
        payloads.extend([text] * (count - len(payloads)))
    else:
        payloads = even_split(chars + ["\n"], count)
    planned: list[tuple[bytes, float | None]] = [(payloads[0].encode("utf-8"), None)]
    for index, bit in enumerate(bits, start=1):
        planned.append((payloads[index].encode("utf-8"), GAP1 if bit else GAP0))
    return planned


def reassemble(payloads: list[bytes]) -> str:
    joined = b"".join(payloads)
    end = joined.find(b"\n")
    overt_raw = joined if end < 0 else joined[:end]
    overt = overt_raw.decode("utf-8", errors="replace").strip()
    return overt


def sleep_for(seconds: float) -> None:
    end = time.perf_counter() + seconds
    while True:
        left = end - time.perf_counter()
        if left <= 0:
            return
        time.sleep(left)


def write_out(text: str) -> None:
    with print_lock:
        sys.stdout.write(text)
        sys.stdout.flush()


class Receiver:
    def __init__(self, sock: socket.socket, accept_ip: str | None) -> None:
        self.sock = sock
        self.accept_ip = accept_ip
        self.frames: dict[tuple[str, int], dict] = {}
        self.lock = threading.Lock()
        self.running = True

    def start(self) -> None:
        thread = threading.Thread(target=self._loop, name="CutC-chat-recv", daemon=True)
        thread.start()

    def stop(self) -> None:
        self.running = False
        try:
            self.sock.close()
        except OSError:
            pass

    def _loop(self) -> None:
        while self.running:
            try:
                data, addr = self.sock.recvfrom(2048)
            except OSError:
                return
            if self.accept_ip and addr[0] != self.accept_ip:
                continue
            self._push(addr, data, time.perf_counter())

    def _push(self, addr: tuple[str, int], data: bytes, now: float) -> None:
        with self.lock:
            frame = self.frames.get(addr)
            if frame is None:
                frame = {"payloads": [], "bits": [], "timer": None}
                self.frames[addr] = frame
            else:
                gap = now - frame["last"]
                frame["bits"].append(1 if gap > THRESHOLD else 0)
            frame["last"] = now
            frame["payloads"].append(data)
            timer = frame["timer"]
            if timer is not None:
                timer.cancel()
            timer = threading.Timer(IDLE, self._flush, args=(addr,))
            timer.daemon = True
            frame["timer"] = timer
            timer.start()

    def _flush(self, addr: tuple[str, int]) -> None:
        with self.lock:
            frame = self.frames.pop(addr, None)
        if not frame:
            return
        overt = reassemble(frame["payloads"])
        covert = from_bits(frame["bits"])
        clock = time.strftime("%H:%M:%S")
        lines = [f"\n{clock} {addr[0]}:{addr[1]}  {overt}"]
        if covert:
            lines.append(f"         скрыто: {covert}")
        lines.append("> ")
        write_out("\n".join(lines))


def send_line(sock: socket.socket, peer: tuple[str, int], overt: str, covert: str) -> None:
    planned = plan_burst(overt, covert)
    for payload, gap in planned:
        if gap is not None:
            sleep_for(gap)
        sock.sendto(payload, peer)
    # Silence closes the frame. Without it the next line sticks to this one.
    sleep_for(IDLE)


def split_line(line: str) -> tuple[str, str]:
    overt, separator, covert = line.partition(" | ")
    if separator:
        return overt, covert
    return line, ""


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="CutC-chat",
        description="Чат в терминале. Открытый текст — обычный UDP, скрытый — в паузах.",
    )
    parser.add_argument("--peer", required=True, help="IP собеседника: куда слать и от кого принимать")
    parser.add_argument("--name", default="", help="имя в начале открытой строки")
    parser.add_argument("--bind", default="0.0.0.0", help="локальный адрес, по умолчанию 0.0.0.0")
    parser.add_argument("--port", type=int, default=12000, help="локальный UDP-порт, по умолчанию 12000")
    parser.add_argument(
        "--peer-port",
        type=int,
        default=None,
        help="порт собеседника, по умолчанию тот же, что --port",
    )
    args = parser.parse_args()
    for label, value in (("port", args.port), ("peer-port", args.peer_port or args.port)):
        if not 1 <= value <= 65535:
            parser.error(f"{label} должен быть от 1 до 65535")
    return args


def main() -> int:
    args = parse_args()
    peer_port = args.peer_port or args.port
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind((args.bind, args.port))
    except OSError as error:
        print(f"не удалось занять {args.bind}:{args.port}: {error}", file=sys.stderr)
        return 1

    receiver = Receiver(sock, args.peer)
    receiver.start()
    write_out(
        f"CutC-chat — собеседник {args.peer}:{peer_port}, слушаю {args.bind}:{args.port}\n"
        "принимаю только пакеты от этого IP.\n"
        "строка — открытый текст. «открытый | скрытый» прячет вторую часть в паузах.\n"
        "выход: Ctrl-D или Ctrl-C.\n"
    )
    try:
        while True:
            line = input("> ")
            if not line.strip():
                continue
            overt, covert = split_line(line)
            if args.name:
                overt = f"{args.name}: {overt}"
            try:
                send_line(sock, (args.peer, peer_port), overt, covert)
            except ValueError as error:
                write_out(f"{error}\n> ")
    except (EOFError, KeyboardInterrupt):
        write_out("\n")
        return 0
    finally:
        receiver.stop()


if __name__ == "__main__":
    sys.exit(main())
