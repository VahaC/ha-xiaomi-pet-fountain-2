"""Diagnostics (token, address and MAC redacted)."""

from __future__ import annotations

from dataclasses import asdict
from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.const import CONF_HOST, CONF_TOKEN
from homeassistant.core import HomeAssistant

from . import FountainConfigEntry
from .const import CONF_MAC

TO_REDACT = {CONF_HOST, CONF_TOKEN, CONF_MAC, "unique_id", "mac"}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: FountainConfigEntry
) -> dict[str, Any]:
    """Return diagnostics for a config entry."""
    coordinator = entry.runtime_data
    silent = coordinator.seconds_since_answer
    return {
        "entry": async_redact_data({"data": dict(entry.data), "unique_id": entry.unique_id}, TO_REDACT),
        "info": async_redact_data(asdict(coordinator.info), TO_REDACT),
        "state": asdict(coordinator.data) if coordinator.data is not None else None,
        "seconds_since_last_answer": None if silent is None else round(silent),
        "last_update_success": coordinator.last_update_success,
    }
