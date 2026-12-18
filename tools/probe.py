"""Read-only check of a Mijia Smart Pet Fountain 2 with the integration's own miIO client.

Usage:  python tools/probe.py [IP address] [--rounds N]

It asks for the token (the input is hidden and never printed), then only reads:
``miIO.info``, every property the integration uses, the "last event" properties, and N more
short readings to count how many requests the sleeping device loses. Nothing on the fountain
is changed. Needs Python 3.12+ and the ``cryptography`` package; Home Assistant is not needed.
"""

from __future__ import annotations

import argparse
import asyncio
import getpass
import importlib
from pathlib import Path
import sys
import time
import types

PACKAGE_DIR = Path(__file__).resolve().parents[1] / "custom_components" / "xiaomi_pet_fountain_2"

# Seconds between the readings of the loss test: the fastest polling period of the integration
# would make the test take minutes, and a sleeping device shows its losses at any pace.
ROUND_PAUSE = 3.0


def _load() -> tuple[types.ModuleType, types.ModuleType]:
    """Import miio.py and device.py without the package's __init__ (it needs Home Assistant)."""
    package = types.ModuleType("fountain_probe")
    package.__path__ = [str(PACKAGE_DIR)]
    sys.modules["fountain_probe"] = package
    try:
        return (
            importlib.import_module("fountain_probe.miio"),
            importlib.import_module("fountain_probe.device"),
        )
    except ModuleNotFoundError as err:
        if err.name and err.name.startswith("cryptography"):
            sys.exit("The 'cryptography' package is missing. Install it:  python -m pip install cryptography")
        raise


def _describe(name: str, value: object, device_module: types.ModuleType) -> str:
    """Human meaning of a raw value, when there is one."""
    names: dict[str, dict[int, str]] = {
        "mode": device_module.MODES,
        "status": device_module.STATUSES,
        "charging_state": device_module.CHARGING_STATES,
    }
    if name in names and isinstance(value, int) and not isinstance(value, bool):
        return f"  ({names[name].get(value, 'unknown value')})"
    if name in ("no_disturb_start", "no_disturb_end") and isinstance(value, int):
        return f"  ({value // 3600:02d}:{value % 3600 // 60:02d})"
    if name == "fault":
        state = device_module.FountainState(fault=value).has_fault
        return f"  ({'fault' if state else 'no fault'}; a healthy fountain answers True)"
    if name == "filter_days_left":
        return "  (the specification says hours; a new filter showing about 30 means days)"
    return ""


def _print_raw(
    raw: dict[str, dict], properties: dict[str, tuple[int, int]], device_module: types.ModuleType
) -> int:
    """Print one line per property; returns how many carried a value."""
    good = 0
    for name, (siid, piid) in properties.items():
        item = raw.get(name)
        label = f"  {siid}.{piid:<3} {name:<18}"
        if item is None:
            print(f"{label} no answer for this property")
        elif item.get("code", 0) != 0 or "value" not in item:
            print(f"{label} refused, code {item.get('code')}")
        else:
            good += 1
            print(f"{label} {item['value']!r}{_describe(name, item['value'], device_module)}")
    return good


async def _probe(host: str, token: str, rounds: int) -> int:
    miio, device_module = _load()
    try:
        # A sleeping device loses hellos: give the first contact more attempts than the default 3.
        client = miio.MiioClient(host, token, attempts=6)
    except ValueError:
        print("FAILED: the token must be exactly 32 hexadecimal characters (0-9, a-f).")
        return 2

    device = device_module.FountainDevice(client)
    try:
        info = await device.async_info()
        print("miIO.info: OK")
        print(f"  model     {info.model}")
        print(f"  firmware  {info.firmware}")
        print(f"  hardware  {info.hardware}")
        print(f"  mac       {info.mac}")
        if info.model != device_module.MODEL:
            print(f"NOTE: the integration supports only {device_module.MODEL}.")

        raw = await device.async_read_raw(device_module.PROPERTIES)
        print("get_properties (what the integration reads): OK")
        good = _print_raw(raw, device_module.PROPERTIES, device_module)
        print(f"  -> {good} of {len(device_module.PROPERTIES)} properties have a value")

        print("get_properties (last event, not used by the integration):")
        try:
            _print_raw(
                await device.async_read_raw(device_module.EVENT_PROPERTIES),
                device_module.EVENT_PROPERTIES,
                device_module,
            )
        except miio.MiioError as err:
            print(f"  not readable: {type(err).__name__}: {err}")
    except miio.MiioHandshakeError as err:
        print(f"FAILED: no answer from {host} ({err}).")
        print("Check the IP address and that this computer is in the same network as the fountain.")
        print("The fountain sleeps on battery: run the script once more before giving up.")
        await device.async_close()
        return 1
    except miio.MiioCommandTimeout as err:
        print(f"FAILED: the device answers the hello, but not the command ({err}).")
        print("This means the token is wrong.")
        await device.async_close()
        return 1
    except miio.MiioError as err:
        print(f"FAILED: {type(err).__name__}: {err}")
        await device.async_close()
        return 1
    await device.async_close()

    if rounds > 0:
        await _loss_test(miio, device_module, host, token, rounds)

    print("RESULT: the local client reads this fountain.")
    return 0


async def _loss_test(
    miio: types.ModuleType, device_module: types.ModuleType, host: str, token: str, rounds: int
) -> None:
    """Read the fast group ``rounds`` times with ONE attempt each and count the lost ones."""
    _period, names = device_module.GROUPS[device_module.GROUP_STATUS]
    device = device_module.FountainDevice(miio.MiioClient(host, token, attempts=1))
    print(f"Loss test: {rounds} single-attempt readings, one every {ROUND_PAUSE:g} s ...")
    answered = 0
    times: list[float] = []
    try:
        for number in range(1, rounds + 1):
            started = time.monotonic()
            try:
                await device.async_read(names)
            except miio.MiioError as err:
                print(f"  {number:>2}: lost ({type(err).__name__})")
            else:
                answered += 1
                times.append(time.monotonic() - started)
                print(f"  {number:>2}: ok, {times[-1] * 1000:.0f} ms")
            if number < rounds:
                await asyncio.sleep(ROUND_PAUSE)
    finally:
        await device.async_close()
    print(f"  -> answered {answered} of {rounds}")
    if times:
        print(f"  -> answer time: fastest {min(times) * 1000:.0f} ms, slowest {max(times) * 1000:.0f} ms")
    print("  (the integration makes 3 attempts per reading, so single losses are covered)")


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only check of a Mijia Smart Pet Fountain 2.")
    parser.add_argument("host", nargs="?", help="IP address of the fountain")
    parser.add_argument("--rounds", type=int, default=10, help="readings in the loss test (0 skips it)")
    args = parser.parse_args()

    host = args.host or input("IP address of the fountain: ").strip()
    token = getpass.getpass("Token (32 hex characters, the input is hidden): ").strip()
    if not host or not token:
        print("The IP address and the token are both required.")
        return 2
    print(f"Asking {host} ...")
    return asyncio.run(_probe(host, token, max(0, args.rounds)))


if __name__ == "__main__":
    sys.exit(main())
