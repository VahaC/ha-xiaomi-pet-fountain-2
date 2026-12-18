"""Xiaomi Pet Fountain 2: local control without the Xiaomi cloud."""

from __future__ import annotations

import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import CONF_HOST, CONF_TOKEN, Platform
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ConfigEntryError, ConfigEntryNotReady
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import CONF_FIRMWARE, CONF_HARDWARE, DOMAIN
from .coordinator import FountainCoordinator
from .device import MODEL, FountainDevice
from .frontend_registration import async_register_frontend
from .miio import MiioClient, MiioCommandTimeout, MiioError

_LOGGER = logging.getLogger(__name__)

PLATFORMS: list[Platform] = [
    Platform.BINARY_SENSOR,
    Platform.BUTTON,
    Platform.NUMBER,
    Platform.SELECT,
    Platform.SENSOR,
    Platform.SWITCH,
    Platform.TIME,
]

CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

type FountainConfigEntry = ConfigEntry[FountainCoordinator]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the card and register it as a dashboard resource."""
    await async_register_frontend(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: FountainConfigEntry) -> bool:
    """Set up one fountain."""
    device = FountainDevice(MiioClient(entry.data[CONF_HOST], entry.data[CONF_TOKEN]))
    try:
        try:
            info = await device.async_info()
        except MiioCommandTimeout as err:
            raise ConfigEntryNotReady(
                translation_domain=DOMAIN,
                translation_key="no_answer_token",
                translation_placeholders={"host": entry.data[CONF_HOST]},
            ) from err
        except MiioError as err:
            raise ConfigEntryNotReady(
                translation_domain=DOMAIN,
                translation_key="no_answer",
                translation_placeholders={"host": entry.data[CONF_HOST]},
            ) from err
        if info.model != MODEL:
            raise ConfigEntryError(
                translation_domain=DOMAIN,
                translation_key="wrong_model",
                translation_placeholders={"model": info.model},
            )

        versions = {CONF_FIRMWARE: info.firmware, CONF_HARDWARE: info.hardware}
        if any(entry.data.get(key) != value for key, value in versions.items()):
            hass.config_entries.async_update_entry(entry, data={**entry.data, **versions})

        coordinator = FountainCoordinator(hass, entry, device, info)
        await coordinator.async_config_entry_first_refresh()
    except BaseException:
        await device.async_close()
        raise

    entry.runtime_data = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: FountainConfigEntry) -> bool:
    """Unload and close the socket."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        await entry.runtime_data.async_stop()
    return unload_ok
