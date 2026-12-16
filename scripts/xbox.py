"""Bridge lokal. Satu baris JSON per perubahan input, tanpa port jaringan."""
import json
import sys
import threading
import time

import vgamepad as vg


def main():
    ds4 = "--ds4" in sys.argv
    pad = vg.VDS4Gamepad() if ds4 else vg.VX360Gamepad()
    lock = threading.Lock()
    deadline = 0.0
    done = threading.Event()

    def rumble(client, target, large, small, led, user):
        print("rumble", large, small, flush=True)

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
        print("ready", flush=True)
        for line in sys.stdin:
            values = json.loads(line)
            if len(values) != (8 if ds4 else 7):
                raise ValueError("Format laporan tidak cocok dengan controller virtual")
            buttons, lt, rt, lx, ly, rx, ry = values[:7]
            with lock:
                pad.report.wButtons = buttons
                if ds4:
                    pad.report.bSpecial = values[7]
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
