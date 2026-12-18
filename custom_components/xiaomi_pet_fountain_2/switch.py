"""Switches: child lock and do not disturb."""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity, SwitchEntityDescription
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .coordinator import FountainCoordinator
from .entity import AddEntitiesCallback, FountainEntity

# The key is both the property name of the device and the translation key.
SWITCHES: tuple[SwitchEntityDescription, ...] = (
    SwitchEntityDescription(key="child_lock", translation_key="child_lock"),
    SwitchEntityDescription(key="no_disturb", translation_key="no_disturb"),
)


async def async_setup_entry(
    hass: HomeAssistant, entry: FountainConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    """Add the switches."""
    async_add_entities(FountainSwitch(entry.runtime_data, description) for description in SWITCHES)


class FountainSwitch(FountainEntity, SwitchEntity):
    """One boolean setting of the device."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, coordinator: FountainCoordinator, description: SwitchEntityDescription) -> None:
        """Initialize."""
        super().__init__(coordinator, description.key)
        self.entity_description = description

    @property
    def is_on(self) -> bool | None:
        """Current value."""
        return getattr(self.coordinator.data, self.entity_description.key)

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Switch the setting on."""
        await self.coordinator.async_set(self.entity_description.key, True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Switch the setting off."""
        await self.coordinator.async_set(self.entity_description.key, False)
