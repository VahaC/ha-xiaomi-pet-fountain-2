// Review harness: the card against a small simulation of the integration's entities.
import '../src/xiaomi-pet-fountain-2-card';

const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  document.documentElement.classList.add('shot');
}

// Stand-in for Home Assistant's own <ha-card>. It lives in the card's shadow root, where the
// page's CSS does not reach, so it carries the card surface itself.
customElements.define(
  'ha-card',
  class extends HTMLElement {
    connectedCallback(): void {
      Object.assign(this.style, {
        display: 'block',
        border: '1px solid var(--divider-color)',
        borderRadius: '12px',
        background: 'var(--card-background-color)',
      });
    }
  },
);

type State = { entity_id: string; state: string; attributes: Record<string, unknown> };

const PLATFORM = 'xiaomi_pet_fountain_2';
const DEVICE = 'fountain1';
const DEVICE_NAME = 'Pet Fountain';

// Home Assistant puts the area in front of the entity ids; the card must not rely on them.
const id = (domain: string, key: string): string => `${domain}.kitchen_pet_fountain_${key}`;

const MODE = id('select', 'mode');
const INTERVAL = id('number', 'water_interval');
const LOCK = id('switch', 'child_lock');
const QUIET = id('switch', 'no_disturb');
const QUIET_START = id('time', 'no_disturb_start');
const QUIET_END = id('time', 'no_disturb_end');
const STATUS = id('sensor', 'status');
const BATTERY = id('sensor', 'battery');
const CHARGING = id('sensor', 'charging_state');
const FILTER = id('sensor', 'filter_life');
const FILTER_DAYS = id('sensor', 'filter_days_left');
const SHORTAGE = id('binary_sensor', 'water_shortage');
const BLOCKED = id('binary_sensor', 'pump_blocked');
const FAULT = id('binary_sensor', 'fault');
const LOW_BATTERY = id('binary_sensor', 'low_battery');
const USB = id('binary_sensor', 'usb_power');
const RESET = id('button', 'reset_filter');

const ent = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): State => ({
  entity_id,
  state,
  attributes,
});

/** The fountain as it stands most of the day: auto mode, nothing wrong. */
const initial = (): Record<string, State> =>
  Object.fromEntries(
    [
      ent(MODE, 'auto', { friendly_name: `${DEVICE_NAME} Mode`, options: ['auto', 'interval', 'constant'] }),
      ent(INTERVAL, '30', { min: 15, max: 120, step: 15, unit_of_measurement: 'min' }),
      ent(LOCK, 'off'),
      ent(QUIET, 'on'),
      ent(QUIET_START, '22:00:00'),
      ent(QUIET_END, '07:00:00'),
      ent(STATUS, 'idle'),
      ent(BATTERY, '85', { unit_of_measurement: '%' }),
      ent(CHARGING, 'not_charging'),
      ent(FILTER, '62', { unit_of_measurement: '%' }),
      ent(FILTER_DAYS, '19', { unit_of_measurement: 'd' }),
      ent(SHORTAGE, 'off'),
      ent(BLOCKED, 'off'),
      ent(FAULT, 'off'),
      ent(LOW_BATTERY, 'off'),
      ent(USB, 'off'),
      ent(RESET, 'unknown'),
    ].map((state) => [state.entity_id, state]),
  );

let states = initial();

const entities = Object.fromEntries(
  Object.keys(states).map((entity_id) => [
    entity_id,
    {
      entity_id,
      device_id: DEVICE,
      platform: PLATFORM,
      translation_key: entity_id.split('.')[1].replace('kitchen_pet_fountain_', ''),
    },
  ]),
);
const devices = { [DEVICE]: { id: DEVICE, name: DEVICE_NAME, name_by_user: null } };

const set = (entityId: string, state: string): void => {
  states = { ...states, [entityId]: { ...states[entityId], state } };
};

/** Named situations for the toolbar and for `?state=` (tools/screenshots.py). */
const PRESETS: Record<string, () => void> = {
  idle: () => undefined,
  watering: () => set(STATUS, 'watering'),
  interval: () => set(MODE, 'interval'),
  constant: () => {
    set(MODE, 'constant');
    set(STATUS, 'watering');
  },
  low_water: () => set(SHORTAGE, 'on'),
  blocked: () => set(BLOCKED, 'on'),
  fault: () => set(FAULT, 'on'),
  low_battery: () => {
    set(BATTERY, '12');
    set(LOW_BATTERY, 'on');
  },
  charging: () => {
    set(BATTERY, '46');
    set(CHARGING, 'charging');
    set(USB, 'on');
  },
  unavailable: () => {
    for (const entityId of Object.keys(states)) set(entityId, 'unavailable');
  },
};

function preset(name: string): void {
  states = initial();
  (PRESETS[name] ?? PRESETS.idle)();
  for (const button of document.querySelectorAll<HTMLElement>('[data-state]')) {
    button.classList.toggle('current', button.dataset.state === name);
  }
}

/** What the integration does for each service the card calls. */
function handle(domain: string, service: string, data: Record<string, any>): void {
  const entityId = data.entity_id as string;
  if (!states[entityId] || states[entityId].state === 'unavailable') return;
  if (domain === 'select' && service === 'select_option') {
    set(entityId, data.option);
    // The pump runs all the time in the constant mode, unless there is nothing to pump.
    const runs = data.option === 'constant' && states[SHORTAGE].state !== 'on' && states[BLOCKED].state !== 'on';
    set(STATUS, runs ? 'watering' : 'idle');
  } else if (domain === 'number' && service === 'set_value') {
    set(entityId, String(data.value));
  } else if (domain === 'switch' && service === 'toggle') {
    set(entityId, states[entityId].state === 'on' ? 'off' : 'on');
  }
}

let language = 'en';
const log = document.getElementById('log')!;
const cards = [...document.querySelectorAll<any>('xiaomi-pet-fountain-2-card')];

const push = (): void => {
  const hass = {
    states,
    entities,
    devices,
    locale: { language },
    callService: async (domain: string, service: string, data: Record<string, any>) => {
      log.textContent = `${domain}.${service} ${JSON.stringify(data)}\n${log.textContent}`;
      handle(domain, service, data);
      setTimeout(push, 150);
    },
  };
  for (const card of cards) card.hass = hass;
};

const Card = customElements.get('xiaomi-pet-fountain-2-card') as any;
const stub = Card.getStubConfig({ states, entities });
for (const card of cards) {
  card.setConfig({ type: 'custom:xiaomi-pet-fountain-2-card', ...stub, layout: card.dataset.layout });
}

// README screenshots: ?shot&state=watering|interval|low_water|...&theme=dark&lang=uk
// (tools/screenshots.py opens these pages).
preset(params.get('state') ?? 'idle');
if (params.get('theme') === 'dark') document.documentElement.classList.add('dark');
if (params.get('lang') === 'uk') language = 'uk';
push();

document.querySelector('.toolbar')!.addEventListener('click', (ev) => {
  const { state, sim } = (ev.target as HTMLElement).dataset ?? {};
  if (state) {
    preset(state);
  } else if (sim === 'theme') {
    document.documentElement.classList.toggle('dark');
    return;
  } else if (sim === 'lang') {
    language = language === 'en' ? 'uk' : 'en';
  } else {
    return;
  }
  push();
});
