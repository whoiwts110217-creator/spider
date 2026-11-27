"""The little window "Prove it on this PC" uses to test the mouse and keyboard.

Spider finds this window by its title, brings it to the front, moves the
mouse, clicks its button and types into its box. This window writes what it
received to a small file, so the result is checked by something other than
the code that did the clicking. It closes by itself after two minutes.
"""
import json
import os
import sys

nonce, path = sys.argv[1], sys.argv[2]
if os.name == "nt":
    import ctypes
    try:
        ctypes.WinDLL("shcore").SetProcessDpiAwareness(2)     # same screen pixels as the helper
    except Exception:
        try:
            ctypes.WinDLL("user32").SetProcessDPIAware()
        except Exception:
            pass

import tkinter as tk  # noqa: E402

state = {"nonce": nonce, "ready": False, "text": "", "clicks": 0, "enters": 0}
root = tk.Tk()
root.title("Spider desktop test " + nonce)
root.geometry("480x210+90+90")
root.attributes("-topmost", True)


def save():
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(state, f)
    os.replace(tmp, path)


def clicked():
    state["clicks"] += 1
    save()


def typed(_e=None):
    state["text"] = entry.get()
    save()


def entered(_e=None):
    state["enters"] += 1
    state["text"] = entry.get()
    save()


tk.Label(root, text="Spider is testing your mouse and keyboard in this window.\n"
                    "Please don't touch them for a few seconds. It closes by itself.").pack(pady=8)
entry = tk.Entry(root, width=36)
entry.pack(pady=6)
btn = tk.Button(root, text="Spider click target", command=clicked)
btn.pack(pady=6)
entry.bind("<KeyRelease>", typed)
entry.bind("<Return>", entered)


def where(w):
    return {"x": w.winfo_rootx(), "y": w.winfo_rooty(), "w": w.winfo_width(), "h": w.winfo_height()}


def ready():
    root.update_idletasks()
    state.update(ready=True, entry=where(entry), button=where(btn), window=where(root))
    save()


root.after(400, ready)
root.after(120000, root.destroy)
root.mainloop()
