"""Property map and typed access on top of a fake client."""

from __future__ import annotations

import pytest

from custom_components.xiaomi_pet_fountain_2.device import (
    EVENT_PROPERTIES,
    GROUPS,
    MODEL,
    PROPERTIES,
    STATE_FIELDS,
    WRITABLE,
    FountainDevice,
    FountainState,
)
from custom_components.xiaomi_pet_fountain_2.miio import (
    MiioDeviceError,
    MiioHandshakeError,
    MiioProtocolError,
)

from .fakes import FIRMWARE, HARDWARE, MAC, FakeFountain


def test_property_map_follows_the_miot_spec() -> None:
    """Ids of urn:miot-spec-v2:device:pet-drinking-fountain:0000A067:xiaomi-70m2:1."""
    assert PROPERTIES == {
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
    # Writable in the spec: mode, interval, the lock, do not disturb and its two times.
    assert {
        "mode",
        "water_interval",
        "child_lock",
        "no_disturb",
        "no_disturb_start",
        "no_disturb_end",
    } == WRITABLE
    assert EVENT_PROPERTIES == {
        "event_time": (9, 13),
        "event_mode": (9, 14),
        "event_water": (9, 15),
        "event_timezone": (9, 16),
    }


def test_state_and_groups_cover_every_property_once() -> None:
    assert set(PROPERTIES) == STATE_FIELDS
    grouped = [name for _period, names in GROUPS.values() for name in names]
    assert sorted(grouped) == sorted(PROPERTIES)
    assert [period for period, _names in GROUPS.values()] == [15, 30, 60, 300]


async def test_info() -> None:
    info = await FountainDevice(FakeFountain()).async_info()
    assert (info.model, info.mac, info.firmware, info.hardware) == (MODEL, MAC, FIRMWARE, HARDWARE)


async def test_state_is_read_in_chunks() -> None:
    fake = FakeFountain()
    fake.values.update(status=2, mode=1, battery=41, water_shortage=True, fault=3)
    state = await FountainDevice(fake).async_get_state()
    assert state.watering is True
    assert state.mode == 1
    assert state.battery == 41
    assert state.water_shortage is True
    assert state.has_fault is True
    assert state.fault == 3

    requests = [params for method, params in fake.calls if method == "get_properties"]
    assert len(requests) == 2
    assert all(len(params) <= 8 for params in requests)
    asked = {(item["siid"], item["piid"]) for params in requests for item in params}
    assert asked == set(PROPERTIES.values())


async def test_only_the_named_properties_are_asked_for() -> None:
    fake = FakeFountain()
    values = await FountainDevice(fake).async_read(["status", "battery", "status"])
    assert values == {"status": 1, "battery": 82}
    assert fake.asked() == [{"status", "battery"}]


async def test_a_property_the_device_refuses_is_left_out() -> None:
    fake = FakeFountain()
    fake.refuse = {"filter_life"}
    state = await FountainDevice(fake).async_get_state()
    assert state.filter_life is None
    assert state.battery == 82


async def test_no_value_at_all_is_an_error() -> None:
    fake = FakeFountain()
    fake.refuse = {"status", "fault"}
    with pytest.raises(MiioProtocolError):
        await FountainDevice(fake).async_read(["status", "fault"])


async def test_a_device_that_falls_asleep_between_chunks_gives_the_first_one() -> None:
    fake = FakeFountain()
    fake.fail_reads = {2}
    values = await FountainDevice(fake).async_read()
    assert set(values) == set(list(PROPERTIES)[:8])


async def test_no_answer_to_the_first_chunk_is_an_error() -> None:
    fake = FakeFountain()
    fake.fail_reads = {1}
    with pytest.raises(MiioHandshakeError):
        await FountainDevice(fake).async_read()


def test_unknown_values_stay_unknown() -> None:
    state = FountainState()
    assert state.watering is None
    assert state.has_fault is None
    assert state.merged({}) is state
    assert state.merged({"status": 1, "fault": 0}).watering is False
    assert state.with_value("mode", 2).mode == 2


@pytest.mark.parametrize(
    ("raw", "fault"),
    [
        (True, False),  # what firmware 1.0.47_0030 answers while everything is fine
        (False, True),
        (0, False),  # the specification: 0 is "no faults"
        (1, True),
        (7, True),
    ],
)
def test_fault_is_a_reversed_boolean_or_a_code(raw: bool | int, fault: bool) -> None:
    assert FountainState(fault=raw).has_fault is fault


def test_merged_keeps_the_other_values() -> None:
    state = FountainState(battery=82)
    assert state.merged({"fault": True}).battery == 82


async def test_write() -> None:
    fake = FakeFountain()
    device = FountainDevice(fake)
    await device.async_set("water_interval", 45)
    assert fake.values["water_interval"] == 45
    method, params = fake.calls[-1]
    assert method == "set_properties"
    assert params == [{"did": "water_interval", "siid": 2, "piid": 7, "value": 45}]


async def test_refused_write_raises() -> None:
    fake = FakeFountain()
    fake.refuse = {"mode"}
    with pytest.raises(MiioDeviceError):
        await FountainDevice(fake).async_set("mode", 1)


async def test_read_only_property_is_not_written() -> None:
    fake = FakeFountain()
    with pytest.raises(ValueError):
        await FountainDevice(fake).async_set("battery", 50)
    assert fake.calls == []


async def test_reset_filter() -> None:
    fake = FakeFountain()
    await FountainDevice(fake).async_reset_filter()
    assert fake.filter_resets == 1
    assert fake.calls[-1] == ("action", {"did": "reset_filter", "siid": 3, "aiid": 1, "in": []})
