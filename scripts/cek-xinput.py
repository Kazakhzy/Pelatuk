"""Pantau satu slot Xbox di Windows tanpa membuat perangkat atau mengirim input.

Contoh: python scripts/cek-xinput.py --slot 1 --seconds 20
Tekan tombol, putar stik, tarik kedua trigger, lalu lepaskan sebelum tes selesai.
"""
import argparse
import ctypes
import struct
import time

STATE = struct.Struct("<IHBBhhhh")
BUTTONS = {
    1: "Up", 2: "Down", 4: "Left", 8: "Right", 16: "Start", 32: "Back",
    64: "LS", 128: "RS", 256: "LB", 512: "RB",
    4096: "A", 8192: "B", 16384: "X", 32768: "Y",
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--slot", type=int, choices=range(1, 5), default=1)
    parser.add_argument("--seconds", type=int, default=20)
    args = parser.parse_args()
    if args.seconds < 1:
        parser.error("--seconds minimal 1")
    get_state = ctypes.WinDLL("xinput1_4").XInputGetState
    get_state.argtypes = (ctypes.c_uint32, ctypes.c_void_p)
    get_state.restype = ctypes.c_uint32
    data = ctypes.create_string_buffer(STATE.size)
    seen = 0
    end = time.monotonic() + args.seconds
    print(f"XInput slot {args.slot}, {args.seconds} detik. Lepas stik di akhir.", flush=True)
    first = True
    while True:
        error = get_state(args.slot - 1, data)
        if error:
            raise SystemExit(f"Slot {args.slot} tidak terbaca (Windows {error}).")
        _, buttons, *axes = STATE.unpack(data.raw)
        if first:
            low, high = axes.copy(), axes.copy()
            first = False
        seen |= buttons
        for i, value in enumerate(axes):
            low[i] = min(low[i], value)
            high[i] = max(high[i], value)
        if time.monotonic() >= end:
            break
        time.sleep(0.005)
    print("Tombol terbaca:", " ".join(name for bit, name in BUTTONS.items() if seen & bit) or "-")
    print(f"Tombol akhir: 0x{buttons:04X}")
    print("Axis     Min     Max   Akhir")
    for label, minimum, maximum, last in zip(("LT", "RT", "LX", "LY", "RX", "RY"), low, high, axes):
        print(f"{label:4} {minimum:7} {maximum:7} {last:7}")


if __name__ == "__main__":
    main()