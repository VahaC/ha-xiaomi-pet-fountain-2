"""Button: reset the filter life counter."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .entity import AddEntitiesCallback, FountainEntity


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the button."""
    async_add_entities([FountainResetFilter(entry.runtime_data)])


class FountainResetFilter(FountainEntity, ButtonEntity):
    """Press after replacing the filter."""

    _attr_translation_key = "reset_filter"
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, coordinator: FountainCoordinator) -> None:
        """Initialize."""
        super().__init__(coordinator, "reset_filter")

    async def async_press(self) -> None:
        """Reset the counter."""
        await self.coordinator.async_reset_filter()
