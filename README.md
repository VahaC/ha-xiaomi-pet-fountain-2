# Xiaomi Pet Fountain 2

[![Version 0.1.0](https://img.shields.io/badge/version-0.1.0-blue)](CHANGELOG.md)
[![Validate](https://github.com/VahaC/ha-xiaomi-pet-fountain-2/actions/workflows/validate.yml/badge.svg)](https://github.com/VahaC/ha-xiaomi-pet-fountain-2/actions/workflows/validate.yml)
[![Tests](https://github.com/VahaC/ha-xiaomi-pet-fountain-2/actions/workflows/tests.yml/badge.svg)](https://github.com/VahaC/ha-xiaomi-pet-fountain-2/actions/workflows/tests.yml)

A Home Assistant custom integration for the **Mijia Smart Pet Fountain 2**
(`xiaomi.pet_waterer.70m2`). It controls the fountain **over your local network**, with no
Xiaomi cloud in the path, and ships with its own dashboard card.

What you get:

- the **mode** (Auto, Interval, Constant) and the **water interval** for the interval mode;
- the **status** (idle or water running), water shortage, a blocked pump and faults;
- the battery level, the charging state, low battery and USB power;
- the filter life in percent and in days, and a button that resets the filter counter;
- the child lock, do not disturb and its start and end time;
- a dashboard card with three layouts that needs nothing but the mode entity.

The integration talks miIO (UDP port 54321) with its own small client. It needs no extra Python
packages and no other integration.

![The card in its three layouts: fountain, compact and stats](docs/images/card-layouts.png)

More in [Screenshots](#screenshots).

## Requirements

- Home Assistant 2025.1 or newer (tested with 2026.10). The integration icon is shown from
  Home Assistant 2026.3.
- A Mijia Smart Pet Fountain 2, model `xiaomi.pet_waterer.70m2`. Other Xiaomi fountains are
  refused during setup.
- The fountain and Home Assistant in the same network, and a **fixed IP address** for the
  fountain in your router.
- The fountain's **token**: see [Getting the token](#getting-the-token).

## Installation

### Marketplace (Home Assistant 2026.11 and newer)

Since Home Assistant 2026.11 the community store is built in as the **Marketplace**
(Settings → Marketplace). Until this integration is in the Marketplace catalog, add it from its
link:

[![Open your Home Assistant instance and open a repository inside the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=VahaC&repository=ha-xiaomi-pet-fountain-2&category=integration)

1. Click the button above, or go to **Settings** → **Marketplace**, select **Add from link** in
   the upper-right corner, enter `VahaC/ha-xiaomi-pet-fountain-2` (or the full GitHub URL) under
   **GitHub link** and select **Add**. If you are asked for the type, choose *Integration*.
   Adding a repository by link needs GitHub to be connected to the Marketplace (Settings →
   Devices & services → Marketplace → ⋮ → Reconfigure).
2. On the repository page select **Install**, check the version and select **Install** again.
3. If Home Assistant needs a restart, a repair under **Settings** → **System** → **Repairs**
   asks for it and can restart for you. Then start the setup:

   [![Open your Home Assistant instance and start setting up a new integration.](https://my.home-assistant.io/badges/config_flow_start.svg)](https://my.home-assistant.io/redirect/config_flow_start/?domain=xiaomi_pet_fountain_2)

   or Settings → Devices & services → *Add integration* → **Xiaomi Pet Fountain 2**.

The dashboard card is part of the integration and registers itself; there is nothing to install
for it separately.

> **Home Assistant 2026.10 or older:** use HACS → ⋮ → *Custom repositories*, add
> `https://github.com/VahaC/ha-xiaomi-pet-fountain-2` with the type *Integration*, download
> **Xiaomi Pet Fountain 2** and restart Home Assistant
> ([open in HACS](https://my.home-assistant.io/redirect/hacs_repository/?owner=VahaC&repository=ha-xiaomi-pet-fountain-2&category=integration)).

### Manual

1. Download the source code of the latest
   [release](https://github.com/VahaC/ha-xiaomi-pet-fountain-2/releases) (or of the `main`
   branch).
2. Copy the folder `custom_components/xiaomi_pet_fountain_2` into `<config>/custom_components/`,
   so that `<config>/custom_components/xiaomi_pet_fountain_2/manifest.json` exists. The
   dashboard card is already inside it (`frontend/xiaomi-pet-fountain-2-card.js`).
3. Restart Home Assistant and add the integration as above.

## Setup

Add the integration and enter two values:

| Field      | What to enter                                                      |
|------------|--------------------------------------------------------------------|
| IP address | The fountain's address in your network, for example `192.168.1.50` |
| Token      | 32 hexadecimal characters, see below                               |

Home Assistant asks the fountain for its model before it saves anything. The messages tell the
three usual problems apart: no answer at all (wrong address or another network), an answer but
not to this token (wrong token), or a device that is not a Pet Fountain 2.

The fountain runs on a battery and sleeps most of the time, so it does not answer every request.
The check tries several times and can take up to 40 seconds. If it says there is no answer and
the address is right, try once more.

When the fountain gets a new address from the router, Home Assistant follows it on its own
(DHCP discovery). To change the address or the token by hand, open the integration →
⋮ → **Reconfigure**.

### Getting the token

The token is a secret that the fountain shares with the Mi Home app. It is created when the
fountain is paired, and **it changes every time you pair it with Mi Home again**. You need it
once.

- **With [Xiaomi Miot Auto](https://github.com/al-one/hass-xiaomi-miot) (hass-xiaomi-miot)
  installed and signed in to your Xiaomi account:** Developer tools → Actions →
  `xiaomi_miot.get_token`, put the fountain's IP address or a part of its name into *name* and
  run it. The answer contains the token.
- **Without it:**
  [Xiaomi Cloud Tokens Extractor](https://github.com/PiotrMachowski/Xiaomi-cloud-tokens-extractor)
  signs in to your Xiaomi account and lists the token and the IP address of every device.

Both ways ask the Xiaomi cloud once, because that is where the token is stored. After that the
integration does not use the cloud.

## Entities

Home Assistant builds the entity ids from the device name and, when the device is in an area,
from the area name too, so they differ from one home to another. The table lists the entities by
their names on the device page.

| Entity                                        | Type          | What it is                                                         |
|-----------------------------------------------|---------------|--------------------------------------------------------------------|
| Mode                                          | select        | `auto`, `interval` or `constant`, see [Modes](#modes)              |
| Water interval                                | number        | Minutes between two runs in the interval mode, 15–120 in steps of 15 |
| Status                                        | sensor        | `idle` or `watering` (water is running right now)                  |
| Water shortage                                | binary sensor | On when the tank needs a refill                                    |
| Pump blocked                                  | binary sensor | On when the pump is blocked and needs cleaning                     |
| Fault                                         | binary sensor | On when the fountain reports a fault; the attribute `raw_value` has its answer |
| Battery                                       | sensor        | Battery level, %                                                   |
| Charging                                      | sensor        | `not_charging`, `charging` or `full`                               |
| Low battery                                   | binary sensor | On when the fountain itself says the battery is low                |
| USB power                                     | binary sensor | On when the USB cable is plugged in                                |
| Filter life                                   | sensor        | Filter life left, %                                                |
| Filter days left                              | sensor        | Days until the filter should be replaced                           |
| Reset filter life                             | button        | Sets the filter counter back to 100 % after you changed the filter |
| Child lock                                    | switch        | Locks the button on the fountain                                   |
| Do not disturb                                | switch        | Turns the quiet period on and off                                  |
| Do not disturb start, Do not disturb end      | time          | The quiet period, in the fountain's own time zone                  |

### Modes

| Mode       | What the fountain does                                          |
|------------|-----------------------------------------------------------------|
| `auto`     | Runs the water when a pet comes near                            |
| `interval` | Runs the water every *Water interval* minutes                   |
| `constant` | Runs the water all the time (drains the battery fastest)        |

```yaml
action: select.select_option
target:
  entity_id: select.YOUR_FOUNTAIN_mode   # copy the real id from the device page
data:
  option: interval
```

### How the fountain is polled

The values are read in four groups, each at its own pace:

| Group    | Every | Values                                                               |
|----------|-------|----------------------------------------------------------------------|
| Status   | 15 s  | Status, water shortage, pump blocked, fault                          |
| Power    | 30 s  | Battery, charging, low battery, USB power                            |
| Settings | 60 s  | Mode, water interval, child lock, do not disturb and its two times   |
| Filter   | 5 min | Filter life, filter days left                                        |

A change you make from Home Assistant is shown at once and confirmed by the next reading.

The fountain sleeps on its battery and loses a part of the requests. Every reading is tried three
times; when a reading still fails, the entities keep their last values. They become
**unavailable** only after **5 minutes** without a single answer, and come back with the first
answer.

Water that runs for less than 15 seconds can fall between two readings and never show up as
`watering`.

### What is not available locally

The fountain sends its "a pet drank" log and its low-battery notification to the Xiaomi cloud
only. They cannot be read over the local network, so this integration does not have them. The
*Low battery* binary sensor is read locally and works.

## Card

The card finds everything it needs from the mode entity: status, problems, battery, filter,
child lock and do not disturb belong to the same device and are looked up automatically.

Add it from the dashboard editor (**Add card** → *Xiaomi Pet Fountain 2*) or in YAML:

```yaml
type: custom:xiaomi-pet-fountain-2-card
entity: select.YOUR_FOUNTAIN_mode   # the Mode entity of this integration
```

| Option            | Default     | What it does                                                         |
|-------------------|-------------|----------------------------------------------------------------------|
| `entity`          | required    | The Mode entity of this integration                                  |
| `name`            | device name | Title of the card                                                    |
| `layout`          | `fountain`  | `fountain` (a drawing of the fountain), `compact` (one dense tile) or `stats` (battery and filter rings) |
| `filter_warning`  | `15`        | Filter life (%) below which the filter turns into a warning          |
| `battery_warning` | `20`        | Battery (%) below which the battery turns into a warning; also when the fountain reports a low battery, never while it charges |

What the card does:

- The line under the title shows the most important thing: unavailable, a fault, a blocked
  pump, a refill request, running water, or what the fountain is waiting for.
- The three buttons select the mode. In the interval mode a stepper sets the water interval;
  quick presses are collected and sent as one command, to spare the battery.
- The chips show the battery, the filter, the child lock and do not disturb. A tap on the lock
  or on do not disturb toggles it.
- An entity that is disabled or unavailable simply leaves its place on the card.

The colours follow your theme. To override them, set these CSS variables in a theme or with
card-mod:

| Variable                  | Used for                                             |
|---------------------------|------------------------------------------------------|
| `--pf2-accent-color`      | Water, the status, the active mode, the filter ring  |
| `--pf2-warning-color`     | Water shortage, low battery, low filter              |
| `--pf2-error-color`       | Fault, blocked pump                                  |
| `--pf2-unavailable-color` | The unavailable state                                |
| `--pf2-body-color`        | The body of the fountain in the drawing              |

The card is in English and Ukrainian and follows the language of your Home Assistant profile.
The reset of the filter counter is deliberately not on the card: use the button on the device
page. The start and end of do not disturb are shown on the card and changed on the device page.

### Screenshots

Every picture shows the three layouts side by side: `fountain`, `compact` and `stats`.

**Auto mode, waiting for a pet**

![The three layouts in the auto mode](docs/images/card-layouts.png)

**Water running**

![Water running in the three layouts](docs/images/card-watering.png)

**Interval mode**, with the stepper for the water interval

![Interval mode with a 30 minute interval](docs/images/card-interval.png)

**Water shortage**: the card asks for a refill

![The card asks for a water refill](docs/images/card-low-water.png)

**Dark theme**

![Water running in the dark theme](docs/images/card-dark.png)

**Dark theme, Ukrainian, interval mode**

![Interval mode in the dark theme with the Ukrainian translation](docs/images/card-dark-uk.png)

## Coming from hass-xiaomi-miot

This integration can run next to
[Xiaomi Miot Auto](https://github.com/al-one/hass-xiaomi-miot) for the same fountain: the token
is the same, and the entities do not collide. While both are set up the fountain is asked twice
as often, which costs battery, so remove the fountain from one of them once you have compared
the values and moved your automations and dashboards.

## Without the Xiaomi cloud

The integration never contacts the cloud: every command and every reading goes directly to the
fountain. The fountain itself still talks to Xiaomi's servers while it has internet access, and
Mi Home keeps working next to Home Assistant.

You can block the fountain's internet access in your router. Two things to know first:

- Reject the connections instead of silently dropping them. Some Xiaomi devices stop answering
  local commands while they wait for a cloud connection that never times out.
- This has not been tested on the fountain by the author. Try it and watch whether the entities
  stay available for a day before you rely on it.

## Battery

Every request wakes the fountain's Wi-Fi, so polling costs battery. With the periods above the
author's fountain, polled the same way by hass-xiaomi-miot, went from 100 % to 82 % in two weeks
in the auto mode. How much of that is the polling has not been measured.

## Troubleshooting

**"No answer from this address."** The address is wrong, the fountain is off the network, or it
is in another network or VLAN than Home Assistant. miIO needs UDP port 54321 from Home Assistant
to the fountain. A sleeping fountain can also miss the whole check: try once more.

**"The device answers, but not to this token."** The token is wrong. It changes whenever the
fountain is paired with Mi Home again; get the new one and enter it with **Reconfigure**.

**The entities are unavailable after the fountain was re-paired.** Same cause; the integration
keeps retrying and says in its entry that the stored token is not accepted.

**The entities are unavailable from time to time.** The fountain did not answer for 5 minutes:
the battery is empty, the Wi-Fi signal is weak, or the fountain is switched off. Download the
diagnostics from the device page; `seconds_since_last_answer` shows how long it has been silent.

**The card is missing from the card picker.** Reload the page (Ctrl+F5). On a dashboard in YAML
mode the card is loaded as an extra module on the next page load; in the default storage mode it
is added to Settings → Dashboards → ⋮ → Resources.

**Checking the connection without Home Assistant.** `tools/probe.py` reads the model and the
state with the same client the integration uses, and counts how many of ten quick requests the
sleeping fountain loses. It asks for the token with hidden input and changes nothing on the
device:

```
python tools/probe.py 192.168.1.50
```

It needs Python 3.12 or newer and the `cryptography` package.

## Development

```
# Integration: lint and tests (Linux or macOS; Python 3.14)
pip install -r requirements_test.txt
ruff check custom_components tests tools
python -m pytest tests -q

# Card
cd card
npm ci
npm run typecheck && npm test && npm run build   # writes the bundle into the integration
npm run demo                                     # the card with simulated entities, port 5180
```

The screenshots in `docs/images` are taken from that demo: with `npm run demo` running, run
`python tools/screenshots.py` (needs Chrome or Edge and the `pillow` package).

The Home Assistant test harness does not run on Windows. Use Docker there:

```
docker run --rm -v "${PWD}:/src" -w /src python:3.14-slim sh -c "pip install -q -r requirements_test.txt && python -m pytest tests -q"
```

The version lives in several places that a test keeps equal: `manifest.json`,
`card/package.json`, `CARD_VERSION` in the card source, the built bundle, the version badge at
the top of this file and the heading in `CHANGELOG.md`.

## License

[MIT](LICENSE)
