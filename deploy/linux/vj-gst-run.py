#!/usr/bin/python3
import argparse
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--matrix", action="append", required=True)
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
