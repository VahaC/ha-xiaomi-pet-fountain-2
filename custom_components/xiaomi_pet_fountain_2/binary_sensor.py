"""Binary sensors: water shortage, blocked pump, fault, low battery, USB power."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from homeassistant.components.binary_sensor import (
    BinarySensorDeviceClass,
    BinarySensorEntity,
    BinarySensorEntityDescription,
)
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .device import FountainState
from .entity import AddEntitiesCallback, FountainEntity


@dataclass(frozen=True, kw_only=True)
class FountainBinarySensorDescription(BinarySensorEntityDescription):
    """Binary sensor with a value getter."""

    value_fn: Callable[[FountainState], bool | None]


BINARY_SENSORS: tuple[FountainBinarySensorDescription, ...] = (
    FountainBinarySensorDescription(
        key="water_shortage",
        translation_key="water_shortage",
        device_class=BinarySensorDeviceClass.PROBLEM,
        value_fn=lambda state: state.water_shortage,
    ),
    FountainBinarySensorDescription(
        key="pump_blocked",
        translation_key="pump_blocked",
        device_class=BinarySensorDeviceClass.PROBLEM,
        value_fn=lambda state: state.pump_blocked,
    ),
    FountainBinarySensorDescription(
        key="fault",
        translation_key="fault",
        device_class=BinarySensorDeviceClass.PROBLEM,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.has_fault,
    ),
    FountainBinarySensorDescription(
        key="low_battery",
        translation_key="low_battery",
        device_class=BinarySensorDeviceClass.BATTERY,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.low_battery,
    ),
    FountainBinarySensorDescription(
        key="usb_power",
        translation_key="usb_power",
        device_class=BinarySensorDeviceClass.PLUG,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.usb_power,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the binary sensors."""
    async_add_entities(
        FountainBinarySensor(entry.runtime_data, description) for description in BINARY_SENSORS
    )


class FountainBinarySensor(FountainEntity, BinarySensorEntity):
    """One flag of the device."""

    entity_description: FountainBinarySensorDescription

    def __init__(
        self, coordinator: FountainCoordinator, description: FountainBinarySensorDescription
    ) -> None:
        """Initialize."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def is_on(self) -> bool | None:
        """Current value."""
        return self.entity_description.value_fn(self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict[str, Any] | None:
        """What the device answered for the fault, see ``FountainState.has_fault``."""
        if self.entity_description.key != "fault":
            return None
        return {"raw_value": self.coordinator.data.fault}
