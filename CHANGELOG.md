# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-18

First version.

### Added

- Integration `xiaomi_pet_fountain_2` for the Mijia Smart Pet Fountain 2
  (`xiaomi.pet_waterer.70m2`): local control over miIO (UDP 54321) with its own client, no
  Xiaomi cloud and no extra Python packages.
- Setup from the UI with the IP address and the token; other models are refused. The messages
  tell a wrong address, a wrong token and a wrong model apart. DHCP discovery follows a changed
  address; **Reconfigure** changes the address or the token.
- Select: mode (auto, interval, constant); number: water interval (15–120 minutes).
- Sensors: status (idle, water running), battery, charging state, filter life, filter days left.
- Binary sensors: water shortage, pump blocked, fault (with the device's raw answer), low
  battery, USB power.
- Switches: child lock, do not disturb; time: start and end of do not disturb; button: reset
  filter life.
- Polling in four groups (15 s, 30 s, 60 s, 5 min) made for a device that sleeps on its
  battery: a missed reading keeps the last values, and the entities become unavailable only
  after 5 minutes without an answer.
- Diagnostics with the address, the token and the MAC address redacted.
- English and Ukrainian translations.
- Dashboard card `custom:xiaomi-pet-fountain-2-card`, shipped with the integration and
  registered automatically: three layouts (fountain, compact, stats), mode buttons, the water
  interval, chips for battery, filter, child lock and do not disturb. It needs only the mode
  entity.
- `tools/probe.py`: a read-only check of the connection without Home Assistant, with a count of
  the requests a sleeping fountain loses.
- Integration icon, and screenshots of the card in the README.

[0.1.0]: https://github.com/VahaC/ha-xiaomi-pet-fountain-2/releases/tag/v0.1.0
