"""Setup, entities, polling groups and commands inside Home Assistant."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any
from unittest.mock import MagicMock, patch

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr, entity_registry as er
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.xiaomi_pet_fountain_2.const import DOMAIN, UNAVAILABLE_AFTER
from custom_components.xiaomi_pet_fountain_2.device import GROUPS
from custom_components.xiaomi_pet_fountain_2.diagnostics import async_get_config_entry_diagnostics

from .fakes import FIRMWARE, HARDWARE, HOST, TOKEN, UNIQUE_ID, FakeFountain

ENTRY_DATA = {
    "host": HOST,
    "token": TOKEN,
    "mac": UNIQUE_ID,
    "firmware": FIRMWARE,
    "hardware": HARDWARE,
}
TITLE = "Xiaomi Pet Fountain 2"

# Entity key (the part of the unique id after the MAC, also the translation key) -> domain.
ENTITIES: dict[str, str] = {
    "mode": "select",
    "water_interval": "number",
    "child_lock": "switch",
    "no_disturb": "switch",
    "no_disturb_start": "time",
    "no_disturb_end": "time",
    "status": "sensor",
    "battery": "sensor",
    "charging_state": "sensor",
    "filter_life": "sensor",
    "filter_days_left": "sensor",
    "water_shortage": "binary_sensor",
    "pump_blocked": "binary_sensor",
    "fault": "binary_sensor",
    "low_battery": "binary_sensor",
    "usb_power": "binary_sensor",
    "reset_filter": "button",
}

STATUS = set(GROUPS["status"][1])
POWER = set(GROUPS["power"][1])
SETTINGS = set(GROUPS["settings"][1])
FILTER = set(GROUPS["filter"][1])


class Clock:
    """The coordinator's monotonic clock, moved by hand."""

    def __init__(self) -> None:
        self.now = 1000.0

    def monotonic(self) -> float:
        return self.now


@pytest.fixture
def fake() -> Generator[FakeFountain]:
    device = FakeFountain()
    with patch("custom_components.xiaomi_pet_fountain_2.MiioClient", side_effect=device.client):
        yield device


@pytest.fixture
def clock() -> Generator[Clock]:
    clock = Clock()
    module = MagicMock()
    module.monotonic.side_effect = clock.monotonic
    with patch("custom_components.xiaomi_pet_fountain_2.coordinator.time", module):
        yield clock


def _eid(hass: HomeAssistant, key: str) -> str:
    """Entity id of an entity of the fountain. Never spelled out: Home Assistant may prefix it."""
    entity_id = er.async_get(hass).async_get_entity_id(ENTITIES[key], DOMAIN, f"{UNIQUE_ID}_{key}")
    assert entity_id is not None, key
    return entity_id


def _state(hass: HomeAssistant, key: str) -> str:
    state = hass.states.get(_eid(hass, key))
    assert state is not None, key
    return state.state


async def _setup(hass: HomeAssistant, entry: MockConfigEntry | None = None) -> MockConfigEntry:
    if entry is None:
        entry = MockConfigEntry(domain=DOMAIN, title=TITLE, unique_id=UNIQUE_ID, data=ENTRY_DATA)
        entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def _unload(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    assert await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.NOT_LOADED


async def _refresh(hass: HomeAssistant, entry: MockConfigEntry) -> None:
    await entry.runtime_data.async_refresh()
    await hass.async_block_till_done()


async def _call(hass: HomeAssistant, domain: str, service: str, key: str, **data: Any) -> None:
    await hass.services.async_call(domain, service, {"entity_id": _eid(hass, key), **data}, blocking=True)
    await hass.async_block_till_done()


def _take_writes(fake: FakeFountain) -> list[tuple[str, Any]]:
    writes, fake.writes = fake.writes, []
    return writes


def _take_asked(fake: FakeFountain) -> list[set[str]]:
    asked = fake.asked()
    fake.calls = []
    return asked


# ------------------------------------------------------------------- setup


async def test_setup_creates_the_device_and_entities(hass: HomeAssistant, fake: FakeFountain) -> None:
    fake.values.update(filter_life=4, filter_days_left=1)
    entry = await _setup(hass)

    assert _state(hass, "mode") == "auto"
    assert hass.states.get(_eid(hass, "mode")).attributes["options"] == ["auto", "interval", "constant"]
    assert _state(hass, "water_interval") == "90"
    interval = hass.states.get(_eid(hass, "water_interval")).attributes
    assert (interval["min"], interval["max"], interval["step"]) == (15, 120, 15)
    assert _state(hass, "child_lock") == "off"
    assert _state(hass, "no_disturb") == "off"
    assert _state(hass, "no_disturb_start") == "22:00:00"
    assert _state(hass, "no_disturb_end") == "07:00:00"
    assert _state(hass, "status") == "idle"
    assert _state(hass, "battery") == "82"
    assert _state(hass, "charging_state") == "not_charging"
    assert _state(hass, "filter_life") == "4"
    assert _state(hass, "filter_days_left") == "1"
    assert hass.states.get(_eid(hass, "filter_days_left")).attributes["unit_of_measurement"] == "d"
    for key in ("water_shortage", "pump_blocked", "fault", "low_battery", "usb_power"):
        assert _state(hass, key) == "off", key
    assert hass.states.get(_eid(hass, "fault")).attributes["raw_value"] is True
    assert hass.states.get(_eid(hass, "reset_filter")) is not None

    (device,) = dr.async_entries_for_config_entry(dr.async_get(hass), entry.entry_id)
    assert device.name == TITLE
    assert device.manufacturer == "Xiaomi"
    assert device.model == "Mijia Smart Pet Fountain 2"
    assert device.model_id == "xiaomi.pet_waterer.70m2"
    assert device.sw_version == FIRMWARE
    assert (dr.CONNECTION_NETWORK_MAC, UNIQUE_ID) in device.connections

    # The card finds the entities of the device by their translation keys.
    entities = er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id)
    assert {(entity.domain, entity.translation_key) for entity in entities} == {
        (domain, key) for key, domain in ENTITIES.items()
    }
    assert {entity.platform for entity in entities} == {DOMAIN}
    await _unload(hass, entry)
    assert fake.closed == 1


async def test_states_follow_the_device(hass: HomeAssistant, fake: FakeFountain, clock: Clock) -> None:
    entry = await _setup(hass)
    fake.values.update(
        status=2,
        mode=2,
        water_shortage=True,
        pump_blocked=True,
        fault=False,
        charging_state=1,
        usb_power=True,
        low_battery=True,
        no_disturb=True,
        no_disturb_end=86400,
    )
    clock.now += 600
    await _refresh(hass, entry)
    assert _state(hass, "status") == "watering"
    assert _state(hass, "mode") == "constant"
    for key in ("water_shortage", "pump_blocked", "fault", "low_battery", "usb_power", "no_disturb"):
        assert _state(hass, key) == "on", key
    assert hass.states.get(_eid(hass, "fault")).attributes["raw_value"] is False
    assert _state(hass, "charging_state") == "charging"
    assert _state(hass, "no_disturb_end") == "00:00:00"

    # A value outside the specification is "unknown", not a crash.
    fake.values.update(status=9, charging_state=9, mode=9)
    clock.now += 600
    await _refresh(hass, entry)
    for key in ("status", "charging_state", "mode"):
        assert _state(hass, key) == "unknown", key
    await _unload(hass, entry)


@pytest.mark.parametrize(
    ("setup", "expected"),
    [
        ({"offline": True}, ConfigEntryState.SETUP_RETRY),
        ({"wrong_token": True}, ConfigEntryState.SETUP_RETRY),
        ({"model": "mmgg.pet_waterer.wi11"}, ConfigEntryState.SETUP_ERROR),
    ],
)
async def test_setup_failures_close_the_connection(
    hass: HomeAssistant, fake: FakeFountain, setup: dict, expected: ConfigEntryState
) -> None:
    for name, value in setup.items():
        setattr(fake, name, value)
    entry = MockConfigEntry(domain=DOMAIN, title=TITLE, unique_id=UNIQUE_ID, data=ENTRY_DATA)
    entry.add_to_hass(hass)
    assert not await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is expected
    assert fake.closed == 1
    assert er.async_entries_for_config_entry(er.async_get(hass), entry.entry_id) == []
    if "wrong_token" in setup:
        assert "token" in (entry.reason or "")
    # Stop the retry timer.
    await hass.config_entries.async_unload(entry.entry_id)
    await hass.async_block_till_done()


async def test_firmware_change_is_stored(hass: HomeAssistant, fake: FakeFountain) -> None:
    entry = MockConfigEntry(
        domain=DOMAIN, title=TITLE, unique_id=UNIQUE_ID, data={**ENTRY_DATA, "firmware": "1.0.46_0029"}
    )
    entry.add_to_hass(hass)
    await _setup(hass, entry)
    assert entry.data["firmware"] == FIRMWARE
    await _unload(hass, entry)


# ---------------------------------------------------------------- polling


async def test_groups_are_read_at_their_own_pace(
    hass: HomeAssistant, fake: FakeFountain, clock: Clock
) -> None:
    entry = await _setup(hass)
    # The first reading takes everything, eight properties per request.
    first = _take_asked(fake)
    assert len(first) == 2
    assert set().union(*first) == STATUS | POWER | SETTINGS | FILTER

    seen: list[set[str]] = []
    for _ in range(20):  # five minutes of 15-second ticks
        clock.now += 15
        await _refresh(hass, entry)
        seen.append(set().union(*_take_asked(fake)))

    assert seen[0] == STATUS  # 15 s
    assert seen[1] == STATUS | POWER  # 30 s
    assert seen[2] == STATUS  # 45 s
    assert seen[3] == STATUS | POWER | SETTINGS  # 60 s
    assert seen[19] == STATUS | POWER | SETTINGS | FILTER  # 300 s
    assert sum(asked >= STATUS for asked in seen) == 20
    assert sum(asked >= POWER for asked in seen) == 10
    assert sum(asked >= SETTINGS for asked in seen) == 5
    assert sum(asked >= FILTER for asked in seen) == 1
    await _unload(hass, entry)


async def test_a_tick_that_fires_a_little_early_still_reads_the_group(
    hass: HomeAssistant, fake: FakeFountain, clock: Clock
) -> None:
    entry = await _setup(hass)
    _take_asked(fake)
    clock.now += 14.7
    await _refresh(hass, entry)
    assert _take_asked(fake) == [STATUS]
    clock.now += 14.7
    await _refresh(hass, entry)
    assert _take_asked(fake) == [STATUS | POWER]
    await _unload(hass, entry)


async def test_a_missed_group_is_read_on_the_next_tick(
    hass: HomeAssistant, fake: FakeFountain, clock: Clock
) -> None:
    entry = await _setup(hass)
    _take_asked(fake)
    fake.values["battery"] = 81
    fake.fail_reads = {fake.reads + 1}
    clock.now += 30
    await _refresh(hass, entry)
    assert _take_asked(fake) == [STATUS | POWER]
    assert _state(hass, "battery") == "82"  # the last known value stays

    clock.now += 15
    await _refresh(hass, entry)
    assert _take_asked(fake) == [STATUS | POWER]  # the power group is still due
    assert _state(hass, "battery") == "81"
    await _unload(hass, entry)


async def test_five_silent_minutes_are_tolerated(
    hass: HomeAssistant, fake: FakeFountain, clock: Clock
) -> None:
    entry = await _setup(hass)
    fake.offline = True
    for _ in range(19):  # 285 seconds without an answer
        clock.now += 15
        await _refresh(hass, entry)
        assert _state(hass, "battery") == "82"
        assert _state(hass, "status") == "idle"
    assert UNAVAILABLE_AFTER == 300

    clock.now += 15
    await _refresh(hass, entry)
    for key in ENTITIES:
        assert _state(hass, key) == "unavailable", key

    fake.offline = False
    fake.values.update(battery=80, status=2)
    clock.now += 15
    await _refresh(hass, entry)
    assert _state(hass, "battery") == "80"
    assert _state(hass, "status") == "watering"
    assert _state(hass, "mode") == "auto"
    await _unload(hass, entry)


# --------------------------------------------------------------- commands


async def test_mode(hass: HomeAssistant, fake: FakeFountain) -> None:
    entry = await _setup(hass)
    await _call(hass, "select", "select_option", "mode", option="interval")
    assert _take_writes(fake) == [("mode", 1)]
    assert _state(hass, "mode") == "interval"
    await _call(hass, "select", "select_option", "mode", option="constant")
    await _call(hass, "select", "select_option", "mode", option="auto")
    assert _take_writes(fake) == [("mode", 2), ("mode", 0)]
    await _unload(hass, entry)


@pytest.mark.parametrize(("asked", "written"), [(45, 45), (50, 45), (55, 60), (120, 120)])
async def test_water_interval_is_a_multiple_of_15(
    hass: HomeAssistant, fake: FakeFountain, asked: int, written: int
) -> None:
    entry = await _setup(hass)
    await _call(hass, "number", "set_value", "water_interval", value=asked)
    assert _take_writes(fake) == [("water_interval", written)]
    assert _state(hass, "water_interval") == str(written)
    await _unload(hass, entry)


@pytest.mark.parametrize("key", ["child_lock", "no_disturb"])
async def test_switches(hass: HomeAssistant, fake: FakeFountain, key: str) -> None:
    entry = await _setup(hass)
    await _call(hass, "switch", "turn_on", key)
    assert _state(hass, key) == "on"
    await _call(hass, "switch", "turn_off", key)
    assert _take_writes(fake) == [(key, True), (key, False)]
    assert _state(hass, key) == "off"
    await _unload(hass, entry)


async def test_do_not_disturb_times(hass: HomeAssistant, fake: FakeFountain) -> None:
    entry = await _setup(hass)
    await _call(hass, "time", "set_value", "no_disturb_start", time="23:30:45")
    await _call(hass, "time", "set_value", "no_disturb_end", time="06:15:00")
    # Seconds since midnight, to the minute.
    assert _take_writes(fake) == [("no_disturb_start", 84600), ("no_disturb_end", 22500)]
    assert _state(hass, "no_disturb_start") == "23:30:00"
    assert _state(hass, "no_disturb_end") == "06:15:00"
    await _unload(hass, entry)


async def test_a_write_is_confirmed_by_reading_the_settings(
    hass: HomeAssistant, fake: FakeFountain, clock: Clock
) -> None:
    entry = await _setup(hass)
    clock.now += 15
    await _refresh(hass, entry)
    _take_asked(fake)
    clock.now += 1
    await _call(hass, "switch", "turn_on", "child_lock")
    asked = _take_asked(fake)
    assert asked and set().union(*asked) >= SETTINGS
    await _unload(hass, entry)


async def test_reset_filter(hass: HomeAssistant, fake: FakeFountain) -> None:
    fake.values.update(filter_life=4, filter_days_left=1)
    entry = await _setup(hass)
    await _call(hass, "button", "press", "reset_filter")
    assert fake.filter_resets == 1
    assert _state(hass, "filter_life") == "100"
    assert _state(hass, "filter_days_left") == "30"
    await _unload(hass, entry)


async def test_failed_command_is_reported(hass: HomeAssistant, fake: FakeFountain) -> None:
    entry = await _setup(hass)
    fake.fail_writes = {"mode"}
    with pytest.raises(HomeAssistantError) as raised:
        await _call(hass, "select", "select_option", "mode", option="constant")
    assert raised.value.translation_key == "command_failed"
    assert _state(hass, "mode") == "auto"

    fake.fail_writes = set()
    fake.refuse = {"child_lock"}
    with pytest.raises(HomeAssistantError):
        await _call(hass, "switch", "turn_on", "child_lock")
    await _unload(hass, entry)


# ------------------------------------------------------------ diagnostics


async def test_diagnostics_hide_the_token(hass: HomeAssistant, fake: FakeFountain) -> None:
    entry = await _setup(hass)
    data = await async_get_config_entry_diagnostics(hass, entry)
    text = str(data)
    assert TOKEN not in text
    assert HOST not in text
    assert UNIQUE_ID not in text.lower()
    assert data["state"]["battery"] == 82
    assert data["seconds_since_last_answer"] is not None
    assert data["last_update_success"] is True
    await _unload(hass, entry)
