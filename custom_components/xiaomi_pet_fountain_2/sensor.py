"""Sensors: status, battery, charging state, filter life and filter days left."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .device import CHARGING_STATES, STATUSES, FountainState
from .entity import AddEntitiesCallback, FountainEntity


@dataclass(frozen=True, kw_only=True)
class FountainSensorDescription(SensorEntityDescription):
    """Sensor with a value getter."""

    value_fn: Callable[[FountainState], int | str | None]


def _named(names: dict[int, str], value: int | None) -> str | None:
    return None if value is None else names.get(value)


SENSORS: tuple[FountainSensorDescription, ...] = (
    FountainSensorDescription(
        key="status",
        translation_key="status",
        device_class=SensorDeviceClass.ENUM,
        options=list(STATUSES.values()),
        value_fn=lambda state: _named(STATUSES, state.status),
    ),
    FountainSensorDescription(
        key="battery",
        translation_key="battery",
        device_class=SensorDeviceClass.BATTERY,
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.battery,
    ),
    FountainSensorDescription(
        key="charging_state",
        translation_key="charging_state",
        device_class=SensorDeviceClass.ENUM,
        options=list(CHARGING_STATES.values()),
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: _named(CHARGING_STATES, state.charging_state),
    ),
    FountainSensorDescription(
        key="filter_life",
        translation_key="filter_life",
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.filter_life,
    ),
    FountainSensorDescription(
        key="filter_days_left",
        translation_key="filter_days_left",
        device_class=SensorDeviceClass.DURATION,
        # The specification says hours, but a new filter reports 30: the device counts days.
        native_unit_of_measurement=UnitOfTime.DAYS,
        state_class=SensorStateClass.MEASUREMENT,
        entity_category=EntityCategory.DIAGNOSTIC,
        value_fn=lambda state: state.filter_days_left,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the sensors."""
    async_add_entities(FountainSensor(entry.runtime_data, description) for description in SENSORS)


class FountainSensor(FountainEntity, SensorEntity):
    """One value of the device."""

    entity_description: FountainSensorDescription

    def __init__(self, coordinator: FountainCoordinator, description: FountainSensorDescription) -> None:
        """Initialize."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def native_value(self) -> int | str | None:
        """Current value."""
        return self.entity_description.value_fn(self.coordinator.data)
