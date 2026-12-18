// Pure helpers: no DOM, no Lit. Covered by tests/logic.test.ts.
import type {
  BatteryInfo,
  CardConfig,
  CardState,
  FilterInfo,
  HassEntity,
  HomeAssistant,
  IntervalRange,
  Layout,
  Mode,
  Problem,
  Related,
} from './types';

/** Domain of the integration that owns the entities this card understands. */
export const PLATFORM = 'xiaomi_pet_fountain_2';

export const MODES = ['auto', 'interval', 'constant'] as const;

export const DEFAULT_FILTER_WARNING = 15;
export const DEFAULT_BATTERY_WARNING = 20;

const DEFAULT_INTERVAL: IntervalRange = { min: 15, max: 120, step: 15 };

/** `<entity domain>.<translation key>` of an entity of the integration -> role on the card. */
const ROLES: Record<string, keyof Related> = {
  'number.water_interval': 'interval',
  'switch.child_lock': 'lock',
  'switch.no_disturb': 'noDisturb',
  'time.no_disturb_start': 'noDisturbStart',
  'time.no_disturb_end': 'noDisturbEnd',
  'sensor.status': 'status',
  'sensor.battery': 'battery',
  'sensor.charging_state': 'charging',
  'sensor.filter_life': 'filter',
  'sensor.filter_days_left': 'filterDays',
  'binary_sensor.water_shortage': 'shortage',
  'binary_sensor.pump_blocked': 'blocked',
  'binary_sensor.fault': 'fault',
  'binary_sensor.low_battery': 'lowBattery',
  'binary_sensor.usb_power': 'usb',
};

export const clamp = (value: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, value));

const domainOf = (entityId: string): string => entityId.split('.', 1)[0];

export function normalizeLayout(layout: unknown): Layout {
  return layout === 'compact' || layout === 'stats' ? layout : 'fountain';
}

/** True when the entity exists and has a real state. */
export function isKnown(entity: HassEntity | undefined): entity is HassEntity {
  return !!entity && entity.state !== 'unavailable' && entity.state !== 'unknown';
}

const stateOf = (hass: HomeAssistant | undefined, id: string | undefined): HassEntity | undefined =>
  id ? hass?.states[id] : undefined;

const isOn = (hass: HomeAssistant | undefined, id: string | undefined): boolean => stateOf(hass, id)?.state === 'on';

/** Numeric state of an entity; undefined when it is missing, unavailable or not a number. */
export function numericState(entity: HassEntity | undefined): number | undefined {
  if (!isKnown(entity) || entity.state.trim() === '') return undefined;
  const value = Number(entity.state);
  return Number.isFinite(value) ? value : undefined;
}

/** A percentage threshold from the card config; anything that is not a number gives the default. */
export function threshold(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, 0, 100) : fallback;
}

/** Finds the entities that belong to the same device as the mode select. */
export function findRelated(hass: HomeAssistant | undefined, entityId: string): Related {
  const entities = hass?.entities;
  const self = entities?.[entityId];
  if (!entities || !self?.device_id || self.platform !== PLATFORM) return {};
  const related: Related = {};
  for (const entry of Object.values(entities)) {
    if (!entry || entry.device_id !== self.device_id || entry.platform !== PLATFORM) continue;
    const role = entry.translation_key ? ROLES[`${domainOf(entry.entity_id)}.${entry.translation_key}`] : undefined;
    if (role && !related[role]) related[role] = entry.entity_id;
  }
  return related;
}

/** Problems the device reports right now, most important first. */
export function activeProblems(hass: HomeAssistant | undefined, related: Related): Problem[] {
  const problems: Problem[] = [];
  if (isOn(hass, related.fault)) problems.push('fault');
  if (isOn(hass, related.blocked)) problems.push('blocked');
  if (isOn(hass, related.shortage)) problems.push('no_water');
  return problems;
}

/** Status of the card: unavailable > fault > pump blocked > water shortage > watering > idle. */
export function computeState(hass: HomeAssistant | undefined, entity: HassEntity | undefined, related: Related): CardState {
  if (!isKnown(entity)) return 'unavailable';
  const [problem] = activeProblems(hass, related);
  if (problem) return problem;
  return stateOf(hass, related.status)?.state === 'watering' ? 'watering' : 'idle';
}

/** Mode the select is in; undefined for a state the card does not know. */
export function currentMode(entity: HassEntity | undefined): Mode | undefined {
  return (MODES as readonly string[]).includes(entity?.state ?? '') ? (entity!.state as Mode) : undefined;
}

/** Modes to offer: the known ones the select lists, all three when it lists none. */
export function modeOptions(entity: HassEntity | undefined): Mode[] {
  const options: unknown = entity?.attributes.options;
  if (!Array.isArray(options)) return [...MODES];
  const offered = MODES.filter((mode) => options.includes(mode));
  return offered.length ? offered : [...MODES];
}

/** Limits of the interval number entity (minutes); 15..120 step 15 when it does not say. */
export function intervalRange(entity: HassEntity | undefined): IntervalRange {
  const read = (key: string, fallback: number): number => {
    const value = Number(entity?.attributes[key]);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  const min = read('min', DEFAULT_INTERVAL.min);
  const max = Math.max(min, read('max', DEFAULT_INTERVAL.max));
  return { min, max, step: read('step', DEFAULT_INTERVAL.step) };
}

/** Nearest value the device accepts. */
export function snapInterval(value: number, range: IntervalRange): number {
  const steps = Math.round((clamp(value, range.min, range.max) - range.min) / range.step);
  return clamp(range.min + steps * range.step, range.min, range.max);
}

/** One press of + (direction 1) or - (direction -1). */
export function stepInterval(value: number, direction: 1 | -1, range: IntervalRange): number {
  return snapInterval(snapInterval(value, range) + direction * range.step, range);
}

/** Current interval in minutes; undefined when the entity is missing or has no value. */
export function intervalValue(entity: HassEntity | undefined): number | undefined {
  const value = numericState(entity);
  return value === undefined ? undefined : snapInterval(value, intervalRange(entity));
}

const percent = (entity: HassEntity | undefined): number | undefined => {
  const value = numericState(entity);
  return value === undefined ? undefined : clamp(Math.round(value), 0, 100);
};

/** Battery level, charging and whether to warn (below the threshold or reported low by the device). */
export function batteryInfo(hass: HomeAssistant | undefined, related: Related, warnBelow: unknown): BatteryInfo {
  const level = percent(stateOf(hass, related.battery));
  const state = stateOf(hass, related.charging)?.state;
  const charge = state === 'charging' || state === 'full' ? state : 'none';
  const low = isOn(hass, related.lowBattery);
  const limit = threshold(warnBelow, DEFAULT_BATTERY_WARNING);
  // A battery that is charging is being taken care of: no warning.
  const warn = charge !== 'charging' && (low || (level !== undefined && level < limit));
  return { level, charge, usb: isOn(hass, related.usb), low, warn };
}

/** Filter life, days left and whether to warn (below the threshold). */
export function filterInfo(hass: HomeAssistant | undefined, related: Related, warnBelow: unknown): FilterInfo {
  const life = percent(stateOf(hass, related.filter));
  const rawDays = numericState(stateOf(hass, related.filterDays));
  const days = rawDays === undefined ? undefined : Math.max(0, Math.round(rawDays));
  const limit = threshold(warnBelow, DEFAULT_FILTER_WARNING);
  return { life, days, warn: life !== undefined && life < limit };
}

/** `22:00:00` -> `22:00`; undefined for anything that is not a time. */
export function formatTime(value: unknown): string | undefined {
  const match = typeof value === 'string' ? /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(value.trim()) : null;
  if (!match) return undefined;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return undefined;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
}

/** `22:00–07:00`; undefined unless both ends are known. */
export function noDisturbHours(start: unknown, end: unknown): string | undefined {
  const from = formatTime(start);
  const to = formatTime(end);
  return from && to ? `${from}\u2013${to}` : undefined;
}

/**
 * Title of the card: the device name, else the entity's friendly name without the
 * name of the mode entity at its end ("Pet Fountain Mode" -> "Pet Fountain").
 */
export function defaultName(hass: HomeAssistant | undefined, entityId: string): string {
  const deviceId = hass?.entities?.[entityId]?.device_id;
  const device = deviceId ? hass?.devices?.[deviceId] : undefined;
  const deviceName = device?.name_by_user || device?.name;
  if (deviceName) return deviceName;
  const friendly: unknown = hass?.states[entityId]?.attributes.friendly_name;
  if (typeof friendly !== 'string' || !friendly.trim()) return entityId;
  return friendly.replace(/\s+(mode|режим)$/i, '').trim() || friendly;
}

/** Picks the entity for a new card: the first mode select of the integration. */
export function pickEntity(hass: HomeAssistant | undefined): string {
  const own = Object.values(hass?.entities ?? {}).find(
    (entry) => entry?.platform === PLATFORM && entry.translation_key === 'mode' && entry.entity_id.startsWith('select.'),
  );
  return own?.entity_id ?? '';
}

/** Drops empty values so the saved YAML stays short. */
export function tidyConfig(values: Record<string, unknown>): CardConfig {
  const config: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== '') config[key] = value;
  }
  return config as unknown as CardConfig;
}
