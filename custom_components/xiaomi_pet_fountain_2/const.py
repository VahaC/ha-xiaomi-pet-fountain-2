"""Constants."""

from __future__ import annotations

from datetime import timedelta

DOMAIN = "xiaomi_pet_fountain_2"

CONF_MAC = "mac"
CONF_FIRMWARE = "firmware"
CONF_HARDWARE = "hardware"

DEFAULT_NAME = "Xiaomi Pet Fountain 2"
MANUFACTURER = "Xiaomi"
MODEL_NAME = "Mijia Smart Pet Fountain 2"

# The coordinator wakes up this often and reads the property groups whose period has passed
# (see ``GROUPS`` in device.py: 15, 30, 60 and 300 seconds).
TICK = timedelta(seconds=15)
# Seconds without a single answer after which the entities become unavailable. The fountain
# sleeps on its battery and loses requests, so shorter gaps keep the last known values.
UNAVAILABLE_AFTER = 300

# miIO attempts while the user waits in the config flow (the client's default is 3).
SETUP_ATTEMPTS = 5

# Card served by the integration.
STATIC_URL_PATH = f"/{DOMAIN}_static"
CARD_FILENAME = "xiaomi-pet-fountain-2-card.js"
