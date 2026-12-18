"""Number: minutes between two water runs in the interval mode."""

from __future__ import annotations

from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.const import EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .device import MAX_WATER_INTERVAL, MIN_WATER_INTERVAL, WATER_INTERVAL_STEP
from .entity import AddEntitiesCallback, FountainEntity


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the number."""
    async_add_entities([FountainWaterInterval(entry.runtime_data)])


class FountainWaterInterval(FountainEntity, NumberEntity):
    """How often the pump runs in the interval mode."""

    _attr_translation_key = "water_interval"
    _attr_entity_category = EntityCategory.CONFIG
    _attr_device_class = NumberDeviceClass.DURATION
    _attr_native_unit_of_measurement = UnitOfTime.MINUTES
    _attr_native_min_value = MIN_WATER_INTERVAL
    _attr_native_max_value = MAX_WATER_INTERVAL
    _attr_native_step = WATER_INTERVAL_STEP
    _attr_mode = NumberMode.SLIDER

    def __init__(self, coordinator: FountainCoordinator) -> None:
        """Initialize."""
        super().__init__(coordinator, "water_interval")

    @property
    def native_value(self) -> int | None:
        """Minutes between two runs."""
        return self.coordinator.data.water_interval

    async def async_set_native_value(self, value: float) -> None:
        """Set the interval; the device accepts multiples of 15 minutes only."""
        steps = round(value / WATER_INTERVAL_STEP)
        minutes = min(MAX_WATER_INTERVAL, max(MIN_WATER_INTERVAL, steps * WATER_INTERVAL_STEP))
        await self.coordinator.async_set("water_interval", minutes)
