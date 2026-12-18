"""Select: the mode (auto, interval, constant)."""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .device import MODES
from .entity import AddEntitiesCallback, FountainEntity

_VALUES: dict[str, int] = {name: int(value) for value, name in MODES.items()}


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the select."""
    async_add_entities([FountainMode(entry.runtime_data)])


class FountainMode(FountainEntity, SelectEntity):
    """When the pump runs: near a pet, every few minutes, or all the time."""

    _attr_translation_key = "mode"

    def __init__(self, coordinator: FountainCoordinator) -> None:
        """Initialize."""
        super().__init__(coordinator, "mode")
        self._attr_options = list(_VALUES)

    @property
    def current_option(self) -> str | None:
        """Current mode."""
        value = self.coordinator.data.mode
        return None if value is None else MODES.get(value)

    async def async_select_option(self, option: str) -> None:
        """Set the mode."""
        await self.coordinator.async_set("mode", _VALUES[option])
