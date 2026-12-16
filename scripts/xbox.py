"""Bridge lokal. Satu baris JSON per perubahan input, tanpa port jaringan."""
import json
import sys
import threading
import time

import vgamepad as vg


def main():
    ds4 = sys.argv[1:] in (['ds4'], ['--ds4'])
    pad = vg.VDS4Gamepad() if ds4 else vg.VX360Gamepad()
    lock = threading.Lock()
    deadline = 0.0
    done = threading.Event()

    # ViGEm bisa mengirim notifikasi saat thread utama menulis "ready".
    output_lock = threading.Lock()

    def emit(message):
        with output_lock:
            print(message, flush=True)

    def rumble(client, target, large, small, led, user):
        color = f" {led.Red} {led.Green} {led.Blue}" if ds4 else ""
        emit(f"rumble {large} {small}{color}")

    def guard():
        nonlocal deadline
        while not done.wait(0.1):
            with lock:
                if deadline and time.monotonic() > deadline:
                    pad.reset()
                    pad.update()
                    deadline = 0.0

    pad.register_notification(callback_function=rumble)
    threading.Thread(target=guard, daemon=True).start()
    try:
        emit("ready")
        for line in sys.stdin:
            buttons, lt, rt, lx, ly, rx, ry, *special = json.loads(line)
            if len(special) != int(ds4):
                raise ValueError("Format laporan tidak cocok dengan controller virtual")
            with lock:
                if ds4:
                    pad.report.bSpecial = special[0]
                pad.report.wButtons = buttons
                pad.left_trigger(value=lt)
                pad.right_trigger(value=rt)
                pad.left_joystick(x_value=lx, y_value=ly)
                pad.right_joystick(x_value=rx, y_value=ry)
                pad.update()
                deadline = time.monotonic() + 0.6
    finally:
        done.set()
        with lock:
            pad.reset()
            pad.update()
        pad.unregister_notification()


if __name__ == "__main__":
    main()
