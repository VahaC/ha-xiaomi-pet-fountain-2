"""Mijia Smart Pet Fountain 2 (``xiaomi.pet_waterer.70m2``) on top of the miIO client.

The property map follows the public MIoT specification
``urn:miot-spec-v2:device:pet-drinking-fountain:0000A067:xiaomi-70m2:1``. No Home Assistant imports.

The fountain runs on a battery and sleeps between its own wake-ups, so it loses a part of the
requests. Properties are therefore read in groups with different periods (see :data:`GROUPS`),
and a reading may carry only a part of the properties.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass, fields, replace
from enum import IntEnum
from typing import Any

from .miio import MiioClient, MiioDeviceError, MiioError, MiioProtocolError

MODEL = "xiaomi.pet_waterer.70m2"

MIN_WATER_INTERVAL = 15
MAX_WATER_INTERVAL = 120
WATER_INTERVAL_STEP = 15

SECONDS_PER_DAY = 86400

# Properties asked for in one ``get_properties`` call.
_CHUNK = 8


class Mode(IntEnum):
    """Native device modes."""

    AUTO = 0  # runs when a pet comes near
    INTERVAL = 1  # runs every ``water_interval`` minutes
    CONSTANT = 2  # runs all the time


MODES: dict[int, str] = {Mode.AUTO: "auto", Mode.INTERVAL: "interval", Mode.CONSTANT: "constant"}

# The specification calls value 1 "Waterless": no water is flowing right now.
STATUSES: dict[int, str] = {1: "idle", 2: "watering"}

CHARGING_STATES: dict[int, str] = {0: "not_charging", 1: "charging", 2: "full"}

# name -> (siid, piid)
PROPERTIES: dict[str, tuple[int, int]] = {
    "fault": (2, 1),
    "status": (2, 3),
    "mode": (2, 4),
    "water_interval": (2, 7),
    "water_shortage": (2, 10),
    "filter_life": (3, 1),
    "filter_days_left": (3, 2),
    "child_lock": (4, 1),
    "battery": (5, 1),
    "charging_state": (5, 2),
    "no_disturb": (6, 1),
    "low_battery": (9, 5),
    "usb_power": (9, 6),
    "no_disturb_start": (9, 10),
    "no_disturb_end": (9, 11),
    "pump_blocked": (9, 12),
}

WRITABLE = frozenset(
    {
        "mode",
        "water_interval",
        "child_lock",
        "no_disturb",
        "no_disturb_start",
        "no_disturb_end",
    }
)

# Polling groups: name -> (period in seconds, properties). What changes on its own and matters
# at once is read often; settings and the filter counters are read rarely.
GROUP_STATUS = "status"
GROUP_POWER = "power"
GROUP_SETTINGS = "settings"
GROUP_FILTER = "filter"

GROUPS: dict[str, tuple[int, tuple[str, ...]]] = {
    GROUP_STATUS: (15, ("status", "water_shortage", "pump_blocked", "fault")),
    GROUP_POWER: (30, ("battery", "charging_state", "low_battery", "usb_power")),
    GROUP_SETTINGS: (
        60,
        ("mode", "water_interval", "child_lock", "no_disturb", "no_disturb_start", "no_disturb_end"),
    ),
    GROUP_FILTER: (300, ("filter_life", "filter_days_left")),
}

# Last "pet drank" event as the device keeps it. Read by tools/probe.py only: the event itself
# is sent to the Xiaomi cloud and these properties are not part of the integration.
EVENT_PROPERTIES: dict[str, tuple[int, int]] = {
    "event_time": (9, 13),
    "event_mode": (9, 14),
    "event_water": (9, 15),
    "event_timezone": (9, 16),
}

# (siid, aiid)
ACTION_RESET_FILTER = (3, 1)


@dataclass(frozen=True, slots=True)
class FountainInfo:
    """Answer to ``miIO.info``."""

    model: str
    mac: str
    firmware: str | None
    hardware: str | None


@dataclass(frozen=True, slots=True)
class FountainState:
    """What is known about the device. A value the device has not returned yet is ``None``."""

    # The firmware answers with a boolean here, although the specification says a number.
    fault: bool | int | None = None
    status: int | None = None
    mode: int | None = None
    water_interval: int | None = None
    water_shortage: bool | None = None
    filter_life: int | None = None
    filter_days_left: int | None = None
    child_lock: bool | None = None
    battery: int | None = None
    charging_state: int | None = None
    no_disturb: bool | None = None
    low_battery: bool | None = None
    usb_power: bool | None = None
    no_disturb_start: int | None = None
    no_disturb_end: int | None = None
    pump_blocked: bool | None = None

    @property
    def watering(self) -> bool | None:
        """True while water is flowing."""
        return None if self.status is None else self.status == 2

    @property
    def has_fault(self) -> bool | None:
        """True when the device reports a fault.

        The specification describes a number where 0 means "no faults". Firmware 1.0.47_0030
        answers ``true`` while everything is fine, and hass-xiaomi-miot reverses the value for
        this model too. So a boolean is read as "healthy", and a number the way the
        specification says. A fountain with a real fault has not been seen yet.
        """
        if self.fault is None:
            return None
        if isinstance(self.fault, bool):
            return not self.fault
        return self.fault != 0

    def merged(self, values: dict[str, Any]) -> FountainState:
        """Copy with the given properties replaced; the others keep their last value."""
        return replace(self, **values) if values else self

    def with_value(self, name: str, value: Any) -> FountainState:
        """Copy with one property changed (optimistic update after a write)."""
        return replace(self, **{name: value})


STATE_FIELDS: frozenset[str] = frozenset(field.name for field in fields(FountainState))


class FountainDevice:
    """Typed access to one fountain."""

    def __init__(self, client: MiioClient) -> None:
        """Initialize."""
        self.client = client

    async def async_info(self) -> FountainInfo:
        """Model, MAC address and versions."""
        result = await self.client.async_send("miIO.info")
        if not isinstance(result, dict) or "model" not in result:
            raise MiioProtocolError(f"unexpected miIO.info answer: {result!r}")
        return FountainInfo(
            model=str(result["model"]),
            mac=str(result.get("mac", "")),
            firmware=str(result["fw_ver"]) if result.get("fw_ver") else None,
            hardware=str(result["hw_ver"]) if result.get("hw_ver") else None,
        )

    async def async_read_raw(self, properties: dict[str, tuple[int, int]]) -> dict[str, dict[str, Any]]:
        """Read the given ``name -> (siid, piid)`` map; returns the raw answer item per name.

        A name is missing from the result when the device did not mention it at all, or when
        it stopped answering after the first chunk of properties.
        """
        names = list(properties)
        out: dict[str, dict[str, Any]] = {}
        for start in range(0, len(names), _CHUNK):
            chunk = names[start : start + _CHUNK]
            params = [
                {"did": name, "siid": properties[name][0], "piid": properties[name][1]} for name in chunk
            ]
            try:
                result = await self.client.async_send("get_properties", params)
            except MiioError:
                if not out:
                    raise
                # The device fell asleep between two chunks: keep what it already gave.
                break
            if not isinstance(result, list):
                raise MiioProtocolError(f"unexpected get_properties answer: {result!r}")
            by_id = {(item.get("siid"), item.get("piid")): item for item in result if isinstance(item, dict)}
            for name in chunk:
                if (item := by_id.get(properties[name])) is not None:
                    out[name] = item
        return out

    async def async_read(self, names: Iterable[str] | None = None) -> dict[str, Any]:
        """Read properties by name (all of them by default); returns the values the device gave.

        A property the device refused is left out. Raises :class:`MiioProtocolError` when the
        device answered but gave no value at all.
        """
        wanted = list(PROPERTIES) if names is None else list(dict.fromkeys(names))
        if not wanted:
            return {}
        raw = await self.async_read_raw({name: PROPERTIES[name] for name in wanted})
        values = {
            name: item["value"] for name, item in raw.items() if item.get("code", 0) == 0 and "value" in item
        }
        if not values:
            raise MiioProtocolError(f"the device returned none of: {', '.join(wanted)}")
        return values

    async def async_get_state(self) -> FountainState:
        """Read every property at once."""
        return FountainState().merged(await self.async_read())

    async def async_set(self, name: str, value: Any) -> None:
        """Write one property; raises :class:`MiioDeviceError` when the device refuses it."""
        if name not in WRITABLE:
            raise ValueError(f"{name} is not writable")
        siid, piid = PROPERTIES[name]
        result = await self.client.async_send(
            "set_properties", [{"did": name, "siid": siid, "piid": piid, "value": value}]
        )
        code = result[0].get("code", 0) if isinstance(result, list) and result else 0
        if code != 0:
            raise MiioDeviceError(code, f"the device refused {name}={value!r}")

    async def async_reset_filter(self) -> None:
        """Reset the filter life counter."""
        siid, aiid = ACTION_RESET_FILTER
        result = await self.client.async_send(
            "action", {"did": "reset_filter", "siid": siid, "aiid": aiid, "in": []}
        )
        code = result.get("code", 0) if isinstance(result, dict) else 0
        if code != 0:
            raise MiioDeviceError(code, "the device refused the filter reset")

    async def async_close(self) -> None:
        """Close the connection."""
        await self.client.async_close()
