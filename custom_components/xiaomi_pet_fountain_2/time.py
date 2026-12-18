"""Time: start and end of the do-not-disturb period."""

from __future__ import annotations

from datetime import time as dt_time

from homeassistant.components.time import TimeEntity, TimeEntityDescription
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .device import SECONDS_PER_DAY
from .entity import AddEntitiesCallback, FountainEntity

# The key is both the property name of the device and the translation key.
TIMES: tuple[TimeEntityDescription, ...] = (
    TimeEntityDescription(key="no_disturb_start", translation_key="no_disturb_start"),
    TimeEntityDescription(key="no_disturb_end", translation_key="no_disturb_end"),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the time entities."""
    async_add_entities(FountainTime(entry.runtime_data, description) for description in TIMES)


class FountainTime(FountainEntity, TimeEntity):
    """A time of day that the device keeps as seconds since midnight, in its own time zone."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, coordinator: FountainCoordinator, description: TimeEntityDescription) -> None:
        """Initialize."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def native_value(self) -> dt_time | None:
        """Current value; the device's 86400 (end of the day) is shown as 00:00."""
        seconds = getattr(self.coordinator.data, self.entity_description.key)
        if seconds is None:
            return None
        seconds = int(seconds) % SECONDS_PER_DAY
        return dt_time(seconds // 3600, seconds % 3600 // 60, seconds % 60)

    async def async_set_value(self, value: dt_time) -> None:
        """Set the time, to the minute as the Mi Home app does."""
        await self.coordinator.async_set(self.entity_description.key, value.hour * 3600 + value.minute * 60)
