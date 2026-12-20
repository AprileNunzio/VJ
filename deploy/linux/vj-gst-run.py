#!/usr/bin/python3
import argparse
import json
import os
import threading
import warnings
import signal
import sys

import gi

gi.require_version("Gst", "1.0")
gi.require_version("GObject", "2.0")
from gi.repository import GLib, GObject, Gst

warnings.filterwarnings("ignore", category=DeprecationWarning)
MATRIX_SIZE = 9


def parse_matrix(text: str) -> list[float]:
    values = [float(part) for part in text.split(",")]
    if len(values) != MATRIX_SIZE or not all(abs(value) < 1e9 for value in values):
        raise ValueError("matrix")
    return values


def apply_matrix(pipeline: Gst.Element, name: str, values: list[float]) -> None:
    element = pipeline.get_by_name(name)
    if element is None:
        raise ValueError("pin element missing")
    array = GObject.ValueArray()
    for number in values:
        item = GObject.Value()
        item.init(GObject.TYPE_DOUBLE)
        item.set_double(number)
        array.append(item)
    element.set_property("matrix", array)


MAX_FADE_MS = 10000
FADE_STEP_MS = 30
INPUT_LIMIT = 8


class Mixer:
    def __init__(self, pipeline: Gst.Element, count: int, preview_path: str | None) -> None:
        self.count = count
        self.program = 0
        self.preview = 1 % count
        self.program_pads = self.pads(pipeline, "pgm")
        self.preview_pads = self.pads(pipeline, "pvw")
        self.fade_source = 0
        self.apply()
        if preview_path:
            self.attach_preview(pipeline, preview_path)

    def pads(self, pipeline: Gst.Element, name: str) -> list[Gst.Pad]:
        element = pipeline.get_by_name(name)
        if element is None:
            raise ValueError("mixer element missing")
        return [element.get_static_pad(f"sink_{index}") for index in range(self.count)]

    def attach_preview(self, pipeline: Gst.Element, path: str) -> None:
        sink = pipeline.get_by_name("pvsink")
        if sink is None:
            return

        def on_sample(appsink: Gst.Element) -> Gst.FlowReturn:
            sample = appsink.emit("pull-sample")
            buffer = sample.get_buffer()
            ok, info = buffer.map(Gst.MapFlags.READ)
            if ok:
                partial = f"{path}.part"
                with open(partial, "wb") as handle:
                    handle.write(info.data)
                os.replace(partial, path)
                buffer.unmap(info)
            return Gst.FlowReturn.OK

        sink.connect("new-sample", on_sample)

    def apply(self) -> None:
        for index, pad in enumerate(self.program_pads):
            pad.set_property("alpha", 1.0 if index == self.program else 0.0)
            pad.set_property("zorder", 1 if index == self.program else 0)
        for index, pad in enumerate(self.preview_pads):
            pad.set_property("alpha", 1.0 if index == self.preview else 0.0)
        self.report()

    def report(self) -> None:
        print(json.dumps({"program": self.program, "preview": self.preview}), flush=True)

    def fade(self, target: int, milliseconds: int) -> None:
        if target == self.program:
            return
        if milliseconds == 0:
            self.program = target
            self.apply()
            return
        incoming = self.program_pads[target]
        for pad in self.program_pads:
            pad.set_property("zorder", 0)
        incoming.set_property("zorder", 2)
        incoming.set_property("alpha", 0.0)
        steps = max(1, milliseconds // FADE_STEP_MS)
        state = {"step": 0}

        def advance() -> bool:
            state["step"] += 1
            progress = min(1.0, state["step"] / steps)
            incoming.set_property("alpha", progress)
            if progress >= 1.0:
                self.program = target
                self.apply()
                return False
            return True

        GLib.timeout_add(FADE_STEP_MS, advance)

    def handle(self, command: dict) -> bool:
        kind = command.get("cmd")
        milliseconds = command.get("ms", 0)
        valid_ms = isinstance(milliseconds, int) and 0 <= milliseconds <= MAX_FADE_MS
        target = command.get("input")
        valid_input = isinstance(target, int) and 0 <= target < self.count
        if kind == "program" and valid_input and valid_ms:
            self.fade(target, milliseconds)
        elif kind == "preview" and valid_input:
            self.preview = target
            self.apply()
        elif kind == "take" and valid_ms:
            outgoing = self.program
            self.fade(self.preview, milliseconds)
            self.preview = outgoing
            self.apply()
        return False


def read_commands(mixer: Mixer) -> None:
    for line in sys.stdin:
        try:
            command = json.loads(line)
        except ValueError:
            continue
        if isinstance(command, dict):
            GLib.idle_add(mixer.handle, command)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--matrix", action="append", default=[])
    parser.add_argument("--mixer", type=int, default=0)
    parser.add_argument("--preview")
    parser.add_argument("description", nargs=argparse.REMAINDER)
    options = parser.parse_args()
    description = " ".join(part for part in options.description if part not in {"--", "-e", "-q"})
    Gst.init(None)
    pipeline = Gst.parse_launch(description)
    for entry in options.matrix:
        name, _, text = entry.partition("=")
        if not name.replace("_", "").isalnum():
            raise ValueError("name")
        apply_matrix(pipeline, name, parse_matrix(text))
    if options.mixer:
        if not 1 <= options.mixer <= INPUT_LIMIT:
            raise ValueError("mixer inputs")
        mixer = Mixer(pipeline, options.mixer, options.preview)
        threading.Thread(target=read_commands, args=(mixer,), daemon=True).start()
    loop = GLib.MainLoop()
    failed = False

    def on_message(_bus: Gst.Bus, message: Gst.Message) -> None:
        nonlocal failed
        if message.type == Gst.MessageType.ERROR:
            failed = True
            error, _ = message.parse_error()
            print(error.message, file=sys.stderr)
            loop.quit()
        elif message.type == Gst.MessageType.EOS:
            loop.quit()

    bus = pipeline.get_bus()
    bus.add_signal_watch()
    bus.connect("message", on_message)
    for signum in (signal.SIGINT, signal.SIGTERM):
        GLib.unix_signal_add(GLib.PRIORITY_HIGH, signum, lambda: pipeline.send_event(Gst.Event.new_eos()) or True)
    pipeline.set_state(Gst.State.PLAYING)
    try:
        loop.run()
    finally:
        pipeline.set_state(Gst.State.NULL)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
