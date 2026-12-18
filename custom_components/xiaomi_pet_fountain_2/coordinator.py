"""Polls the fountain in groups and sends commands."""

from __future__ import annotations

import logging
import time
from typing import TYPE_CHECKING, Any

from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from .const import DOMAIN, TICK, UNAVAILABLE_AFTER
from .device import GROUP_FILTER, GROUP_SETTINGS, GROUPS, FountainDevice, FountainInfo, FountainState
from .miio import MiioError

if TYPE_CHECKING:
    from . import FountainConfigEntry

_LOGGER = logging.getLogger(__name__)

# A group counts as due this many seconds early, so that a tick that fires a moment before the
# period ends does not push the reading to the next tick.
_SLACK = TICK.total_seconds() / 2


class FountainCoordinator(DataUpdateCoordinator[FountainState]):
    """One fountain.

    Every tick reads the property groups whose period has passed, in one request when they fit.
    The fountain sleeps on its battery and loses requests: a failed tick keeps the last known
    values, and the entities become unavailable only after ``UNAVAILABLE_AFTER`` seconds
    without a single answer.
    """

    config_entry: FountainConfigEntry

    def __init__(
        self, hass: HomeAssistant, entry: FountainConfigEntry, device: FountainDevice, info: FountainInfo
    ) -> None:
        """Initialize."""
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name=f"{DOMAIN} {entry.title}",
            update_interval=TICK,
        )
        self.device = device
        self.info = info
        # Group -> monotonic time from which it is due; 0 means "read it now".
        self._due: dict[str, float] = dict.fromkeys(GROUPS, 0.0)
        self._last_answer: float | None = None

    @property
    def seconds_since_answer(self) -> float | None:
        """Seconds since the device last answered a reading; ``None`` before the first one."""
        return None if self._last_answer is None else time.monotonic() - self._last_answer

    async def async_stop(self) -> None:
        """Close the connection."""
        await self.device.async_close()

    # ---------------------------------------------------------------- polling

    def _due_groups(self, now: float) -> list[str]:
        return [group for group in GROUPS if now >= self._due[group]]

    async def _async_update_data(self) -> FountainState:
        now = time.monotonic()
        groups = self._due_groups(now)
        if not groups:
            # Cannot happen with the fastest period equal to the tick; kept for safety.
            return self.data
        names = [name for group in groups for name in GROUPS[group][1]]
        try:
            values = await self.device.async_read(names)
        except MiioError as err:
            silent = self.seconds_since_answer
            if self.data is not None and silent is not None and silent < UNAVAILABLE_AFTER:
                _LOGGER.debug("No reading for %.0f s (limit %s s): %s", silent, UNAVAILABLE_AFTER, err)
                return self.data
            raise UpdateFailed(str(err)) from err
        self._last_answer = time.monotonic()
        for group in groups:
            period, members = GROUPS[group]
            if any(name in values for name in members):
                self._due[group] = now + period - _SLACK
        return (self.data or FountainState()).merged(values)

    # --------------------------------------------------------------- commands

    async def async_set(self, name: str, value: Any) -> None:
        """Write one property, show the new value at once and confirm it with a reading."""
        try:
            await self.device.async_set(name, value)
        except MiioError as err:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="command_failed",
                translation_placeholders={"error": str(err)},
            ) from err
        if self.data is not None:
            self.async_set_updated_data(self.data.with_value(name, value))
        self._due[GROUP_SETTINGS] = 0.0
        await self.async_request_refresh()

    async def async_reset_filter(self) -> None:
        """Reset the filter life counter."""
        try:
            await self.device.async_reset_filter()
        except MiioError as err:
            raise HomeAssistantError(
                translation_domain=DOMAIN,
                translation_key="command_failed",
                translation_placeholders={"error": str(err)},
            ) from err
        self._due[GROUP_FILTER] = 0.0
        await self.async_request_refresh()
