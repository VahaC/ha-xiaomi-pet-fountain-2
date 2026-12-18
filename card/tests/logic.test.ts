import { describe, expect, it } from 'vitest';
import { en, localize, uk } from '../src/localize';
import {
  DEFAULT_BATTERY_WARNING,
  DEFAULT_FILTER_WARNING,
  PLATFORM,
  activeProblems,
  batteryInfo,
  computeState,
  currentMode,
  defaultName,
  filterInfo,
  findRelated,
  formatTime,
  intervalRange,
  intervalValue,
  isKnown,
  modeOptions,
  noDisturbHours,
  normalizeLayout,
  numericState,
  pickEntity,
  snapInterval,
  stepInterval,
  threshold,
  tidyConfig,
} from '../src/logic';
import type { HassEntity, HomeAssistant, RegistryEntry, Related } from '../src/types';

const MODE = 'select.kitchen_pet_fountain_mode';
const OPTIONS = ['auto', 'interval', 'constant'];

const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id,
  state,
  attributes,
});

const mode = (state: string, attributes: Record<string, unknown> = { options: OPTIONS }): HassEntity =>
  entity(MODE, state, attributes);

const reg = (entity_id: string, translation_key: string | null, device_id = 'dev1', platform = PLATFORM): RegistryEntry => ({
  entity_id,
  device_id,
  platform,
  translation_key,
});

const registry = (...entries: RegistryEntry[]): Record<string, RegistryEntry> =>
  Object.fromEntries(entries.map((entry) => [entry.entity_id, entry]));

const hassWith = (entities: Record<string, RegistryEntry>, states: HassEntity[] = []): HomeAssistant => ({
  states: Object.fromEntries(states.map((s) => [s.entity_id, s])),
  entities,
  callService: async () => undefined,
});

/** Entity ids as Home Assistant makes them: with the area in front, not predictable. */
const RELATED: Required<Related> = {
  interval: 'number.kitchen_pet_fountain_water_interval',
  lock: 'switch.kitchen_pet_fountain_child_lock',
  noDisturb: 'switch.kitchen_pet_fountain_no_disturb',
  noDisturbStart: 'time.kitchen_pet_fountain_no_disturb_start',
  noDisturbEnd: 'time.kitchen_pet_fountain_no_disturb_end',
  status: 'sensor.kitchen_pet_fountain_status',
  battery: 'sensor.kitchen_pet_fountain_battery',
  charging: 'sensor.kitchen_pet_fountain_charging_state',
  filter: 'sensor.kitchen_pet_fountain_filter_life',
  filterDays: 'sensor.kitchen_pet_fountain_filter_days_left',
  shortage: 'binary_sensor.kitchen_pet_fountain_water_shortage',
  blocked: 'binary_sensor.kitchen_pet_fountain_pump_blocked',
  fault: 'binary_sensor.kitchen_pet_fountain_fault',
  lowBattery: 'binary_sensor.kitchen_pet_fountain_low_battery',
  usb: 'binary_sensor.kitchen_pet_fountain_usb_power',
};

const KEYS: Record<keyof Related, string> = {
  interval: 'water_interval',
  lock: 'child_lock',
  noDisturb: 'no_disturb',
  noDisturbStart: 'no_disturb_start',
  noDisturbEnd: 'no_disturb_end',
  status: 'status',
  battery: 'battery',
  charging: 'charging_state',
  filter: 'filter_life',
  filterDays: 'filter_days_left',
  shortage: 'water_shortage',
  blocked: 'pump_blocked',
  fault: 'fault',
  lowBattery: 'low_battery',
  usb: 'usb_power',
};

const FOUNTAIN_REGISTRY = registry(
  reg(MODE, 'mode'),
  ...(Object.keys(RELATED) as Array<keyof Related>).map((role) => reg(RELATED[role], KEYS[role])),
  reg('button.kitchen_pet_fountain_reset_filter', 'reset_filter'),
  reg('sensor.kitchen_pet_fountain_signal', null),
);

/** A fountain with the given states of its related entities (by role). */
const fountain = (states: Partial<Record<keyof Related, string>>, modeState = 'auto'): HomeAssistant =>
  hassWith(FOUNTAIN_REGISTRY, [
    mode(modeState),
    ...(Object.keys(states) as Array<keyof Related>).map((role) => entity(RELATED[role], states[role]!)),
  ]);

describe('findRelated', () => {
  it('finds the entities of the same device by translation key', () => {
    expect(findRelated(hassWith(FOUNTAIN_REGISTRY), MODE)).toEqual(RELATED);
  });

  it('does not depend on the entity ids', () => {
    const entities = registry(
      reg('select.poyilka_rezhym', 'mode'),
      reg('sensor.anything_at_all', 'battery'),
      reg('switch.renamed_by_the_user', 'child_lock'),
    );
    expect(findRelated(hassWith(entities), 'select.poyilka_rezhym')).toEqual({
      battery: 'sensor.anything_at_all',
      lock: 'switch.renamed_by_the_user',
    });
  });

  it('tells entities with the same key in different domains apart', () => {
    const entities = registry(
      reg(MODE, 'mode'),
      reg('sensor.kitchen_pet_fountain_fault', 'fault'),
      reg('binary_sensor.kitchen_pet_fountain_fault', 'fault'),
      reg('sensor.kitchen_pet_fountain_child_lock', 'child_lock'),
    );
    expect(findRelated(hassWith(entities), MODE)).toEqual({ fault: 'binary_sensor.kitchen_pet_fountain_fault' });
  });

  it('ignores other devices and other integrations', () => {
    const entities = registry(
      reg(MODE, 'mode'),
      reg('sensor.other_fountain_battery', 'battery', 'dev2'),
      reg('sensor.foreign_battery', 'battery', 'dev1', 'xiaomi_miot'),
    );
    expect(findRelated(hassWith(entities), MODE)).toEqual({});
  });

  it('returns nothing for an entity of another integration or without a registry', () => {
    const foreign = registry(reg(MODE, 'mode', 'dev1', 'xiaomi_miot'), reg(RELATED.battery, 'battery'));
    expect(findRelated(hassWith(foreign), MODE)).toEqual({});
    expect(findRelated({ states: {}, callService: async () => undefined }, MODE)).toEqual({});
    expect(findRelated(undefined, MODE)).toEqual({});
    expect(findRelated(hassWith(FOUNTAIN_REGISTRY), 'select.missing')).toEqual({});
  });
});

describe('computeState', () => {
  const stateOf = (states: Partial<Record<keyof Related, string>>, modeState = 'auto') =>
    computeState(fountain(states, modeState), mode(modeState), RELATED);

  it('is idle or watering when nothing is wrong', () => {
    expect(stateOf({ status: 'idle' })).toBe('idle');
    expect(stateOf({ status: 'watering' })).toBe('watering');
    expect(stateOf({})).toBe('idle');
    expect(stateOf({ status: 'unavailable' })).toBe('idle');
  });

  it('puts a water shortage above watering', () => {
    expect(stateOf({ status: 'watering', shortage: 'on' })).toBe('no_water');
  });

  it('puts a blocked pump above a water shortage', () => {
    expect(stateOf({ status: 'watering', shortage: 'on', blocked: 'on' })).toBe('blocked');
  });

  it('puts a fault above everything the device reports', () => {
    expect(stateOf({ status: 'watering', shortage: 'on', blocked: 'on', fault: 'on' })).toBe('fault');
  });

  it('is unavailable when the mode entity has no state, whatever else is on', () => {
    const hass = fountain({ fault: 'on', status: 'watering' });
    expect(computeState(hass, mode('unavailable'), RELATED)).toBe('unavailable');
    expect(computeState(hass, mode('unknown'), RELATED)).toBe('unavailable');
    expect(computeState(hass, undefined, RELATED)).toBe('unavailable');
  });

  it('ignores problem sensors that are off, unavailable or missing', () => {
    expect(stateOf({ fault: 'off', blocked: 'unavailable', shortage: 'unknown', status: 'watering' })).toBe('watering');
    expect(computeState(fountain({ fault: 'on' }), mode('auto'), {})).toBe('idle');
  });
});

describe('activeProblems', () => {
  it('lists the problems, most important first', () => {
    expect(activeProblems(fountain({ shortage: 'on', fault: 'on', blocked: 'on' }), RELATED)).toEqual([
      'fault',
      'blocked',
      'no_water',
    ]);
    expect(activeProblems(fountain({ shortage: 'on' }), RELATED)).toEqual(['no_water']);
    expect(activeProblems(fountain({}), RELATED)).toEqual([]);
    expect(activeProblems(undefined, RELATED)).toEqual([]);
  });
});

describe('modes', () => {
  it('reads the current mode', () => {
    expect(currentMode(mode('auto'))).toBe('auto');
    expect(currentMode(mode('interval'))).toBe('interval');
    expect(currentMode(mode('constant'))).toBe('constant');
    expect(currentMode(mode('turbo'))).toBeUndefined();
    expect(currentMode(mode('unavailable'))).toBeUndefined();
    expect(currentMode(undefined)).toBeUndefined();
  });

  it('offers the known modes the select lists, in the card order', () => {
    expect(modeOptions(mode('auto'))).toEqual(['auto', 'interval', 'constant']);
    expect(modeOptions(mode('auto', { options: ['constant', 'auto', 'turbo'] }))).toEqual(['auto', 'constant']);
  });

  it('offers all three when the select lists nothing usable', () => {
    expect(modeOptions(mode('auto', {}))).toEqual(['auto', 'interval', 'constant']);
    expect(modeOptions(mode('auto', { options: ['turbo'] }))).toEqual(['auto', 'interval', 'constant']);
    expect(modeOptions(undefined)).toEqual(['auto', 'interval', 'constant']);
  });
});

describe('interval', () => {
  const range = { min: 15, max: 120, step: 15 };
  const number = (state: string, attributes: Record<string, unknown> = { min: 15, max: 120, step: 15 }) =>
    entity(RELATED.interval, state, attributes);

  it('reads the limits from the entity and falls back to 15..120 step 15', () => {
    expect(intervalRange(number('30', { min: 10, max: 60, step: 5 }))).toEqual({ min: 10, max: 60, step: 5 });
    expect(intervalRange(number('30', {}))).toEqual(range);
    expect(intervalRange(number('30', { min: 'x', max: null, step: 0 }))).toEqual(range);
    expect(intervalRange(undefined)).toEqual(range);
  });

  it('never gives a maximum below the minimum', () => {
    expect(intervalRange(number('30', { min: 200 }))).toEqual({ min: 200, max: 200, step: 15 });
  });

  it('snaps to the nearest step inside the limits', () => {
    expect(snapInterval(30, range)).toBe(30);
    expect(snapInterval(37, range)).toBe(30);
    expect(snapInterval(38, range)).toBe(45);
    expect(snapInterval(1, range)).toBe(15);
    expect(snapInterval(500, range)).toBe(120);
    expect(snapInterval(118, { min: 15, max: 110, step: 15 })).toBe(105);
  });

  it('steps up and down and stops at the limits', () => {
    expect(stepInterval(30, 1, range)).toBe(45);
    expect(stepInterval(30, -1, range)).toBe(15);
    expect(stepInterval(15, -1, range)).toBe(15);
    expect(stepInterval(120, 1, range)).toBe(120);
    expect(stepInterval(105, 1, range)).toBe(120);
  });

  it('steps from the nearest valid value when the current one is off the grid', () => {
    expect(stepInterval(37, 1, range)).toBe(45);
    expect(stepInterval(37, -1, range)).toBe(15);
  });

  it('reads the current value', () => {
    expect(intervalValue(number('30'))).toBe(30);
    expect(intervalValue(number('30.0'))).toBe(30);
    expect(intervalValue(number('200'))).toBe(120);
    expect(intervalValue(number('unavailable'))).toBeUndefined();
    expect(intervalValue(number('unknown'))).toBeUndefined();
    expect(intervalValue(undefined)).toBeUndefined();
  });
});

describe('batteryInfo', () => {
  const info = (states: Partial<Record<keyof Related, string>>, warnBelow?: unknown) =>
    batteryInfo(fountain(states), RELATED, warnBelow);

  it('reads the level and the power state', () => {
    expect(info({ battery: '85', charging: 'not_charging', usb: 'off', lowBattery: 'off' })).toEqual({
      level: 85,
      charge: 'none',
      usb: false,
      low: false,
      warn: false,
    });
    expect(info({ battery: '46.4', charging: 'charging', usb: 'on' })).toMatchObject({
      level: 46,
      charge: 'charging',
      usb: true,
    });
    expect(info({ battery: '100', charging: 'full', usb: 'on' })).toMatchObject({ level: 100, charge: 'full' });
    expect(info({ battery: '150' }).level).toBe(100);
  });

  it('warns below the threshold, not at it', () => {
    expect(info({ battery: '19' }).warn).toBe(true);
    expect(info({ battery: '20' }).warn).toBe(false);
    expect(info({ battery: '20' }, 30).warn).toBe(true);
    expect(info({ battery: '5' }, 0).warn).toBe(false);
    expect(DEFAULT_BATTERY_WARNING).toBe(20);
  });

  it('warns when the device says the battery is low, whatever the level', () => {
    expect(info({ battery: '40', lowBattery: 'on' })).toMatchObject({ low: true, warn: true });
    expect(info({ lowBattery: 'on' })).toMatchObject({ level: undefined, low: true, warn: true });
  });

  it('does not warn while charging', () => {
    expect(info({ battery: '5', lowBattery: 'on', charging: 'charging' }).warn).toBe(false);
  });

  it('has no level when the sensor is missing or has no value', () => {
    expect(info({})).toEqual({ level: undefined, charge: 'none', usb: false, low: false, warn: false });
    expect(info({ battery: 'unavailable', charging: 'unknown' })).toMatchObject({ level: undefined, charge: 'none' });
    expect(batteryInfo(undefined, RELATED, 20).level).toBeUndefined();
    expect(batteryInfo(fountain({ battery: '10' }), {}, 20)).toMatchObject({ level: undefined, warn: false });
  });
});

describe('filterInfo', () => {
  const info = (states: Partial<Record<keyof Related, string>>, warnBelow?: unknown) =>
    filterInfo(fountain(states), RELATED, warnBelow);

  it('reads the life and the days left', () => {
    expect(info({ filter: '62', filterDays: '19' })).toEqual({ life: 62, days: 19, warn: false });
    expect(info({ filter: '61.6', filterDays: '18.5' })).toEqual({ life: 62, days: 19, warn: false });
    expect(info({ filter: '62', filterDays: '-3' }).days).toBe(0);
  });

  it('warns below the threshold, not at it', () => {
    expect(info({ filter: '14' }).warn).toBe(true);
    expect(info({ filter: '15' }).warn).toBe(false);
    expect(info({ filter: '0' }).warn).toBe(true);
    expect(info({ filter: '40' }, 50).warn).toBe(true);
    expect(DEFAULT_FILTER_WARNING).toBe(15);
  });

  it('has no values when the sensors are missing or have no value', () => {
    expect(info({})).toEqual({ life: undefined, days: undefined, warn: false });
    expect(info({ filter: 'unknown', filterDays: 'unavailable' })).toEqual({
      life: undefined,
      days: undefined,
      warn: false,
    });
    expect(info({ filterDays: '7' })).toEqual({ life: undefined, days: 7, warn: false });
  });
});

describe('small helpers', () => {
  it('knows a real state from a placeholder', () => {
    expect(isKnown(mode('auto'))).toBe(true);
    expect(isKnown(mode('unavailable'))).toBe(false);
    expect(isKnown(mode('unknown'))).toBe(false);
    expect(isKnown(undefined)).toBe(false);
  });

  it('reads numeric states', () => {
    expect(numericState(entity('sensor.x', '12.5'))).toBe(12.5);
    expect(numericState(entity('sensor.x', '0'))).toBe(0);
    expect(numericState(entity('sensor.x', ''))).toBeUndefined();
    expect(numericState(entity('sensor.x', 'abc'))).toBeUndefined();
    expect(numericState(entity('sensor.x', 'unavailable'))).toBeUndefined();
    expect(numericState(undefined)).toBeUndefined();
  });

  it('reads a threshold from the card config', () => {
    expect(threshold(25, 15)).toBe(25);
    expect(threshold('25', 15)).toBe(25);
    expect(threshold(0, 15)).toBe(0);
    expect(threshold(undefined, 15)).toBe(15);
    expect(threshold(null, 15)).toBe(15);
    expect(threshold('', 15)).toBe(15);
    expect(threshold('abc', 15)).toBe(15);
    expect(threshold(250, 15)).toBe(100);
    expect(threshold(-5, 15)).toBe(0);
  });

  it('normalizes the layout', () => {
    expect(normalizeLayout('fountain')).toBe('fountain');
    expect(normalizeLayout('compact')).toBe('compact');
    expect(normalizeLayout('stats')).toBe('stats');
    expect(normalizeLayout('ring')).toBe('fountain');
    expect(normalizeLayout(undefined)).toBe('fountain');
    expect(normalizeLayout(3)).toBe('fountain');
  });
});

describe('no-disturb hours', () => {
  it('shortens a time to hours and minutes', () => {
    expect(formatTime('22:00:00')).toBe('22:00');
    expect(formatTime('07:05')).toBe('07:05');
    expect(formatTime('7:05:00')).toBe('07:05');
    expect(formatTime('23:59:59.123')).toBe('23:59');
  });

  it('rejects what is not a time', () => {
    expect(formatTime('unavailable')).toBeUndefined();
    expect(formatTime('unknown')).toBeUndefined();
    expect(formatTime('')).toBeUndefined();
    expect(formatTime('25:00:00')).toBeUndefined();
    expect(formatTime('12:60')).toBeUndefined();
    expect(formatTime(undefined)).toBeUndefined();
    expect(formatTime(2200)).toBeUndefined();
  });

  it('joins both ends with an en dash', () => {
    expect(noDisturbHours('22:00:00', '07:00:00')).toBe('22:00\u201307:00');
    expect(noDisturbHours('00:30:00', '06:15:00')).toBe('00:30\u201306:15');
  });

  it('gives nothing unless both ends are known', () => {
    expect(noDisturbHours('22:00:00', 'unavailable')).toBeUndefined();
    expect(noDisturbHours(undefined, '07:00:00')).toBeUndefined();
    expect(noDisturbHours(undefined, undefined)).toBeUndefined();
  });
});

describe('defaultName', () => {
  const states = [mode('auto', { friendly_name: 'Pet Fountain Mode' })];

  it('prefers the device name, the one the user gave first', () => {
    const hass = hassWith(FOUNTAIN_REGISTRY, states);
    expect(defaultName({ ...hass, devices: { dev1: { name: 'Mijia Smart Pet Fountain 2' } } }, MODE)).toBe(
      'Mijia Smart Pet Fountain 2',
    );
    expect(defaultName({ ...hass, devices: { dev1: { name: 'Mijia', name_by_user: 'Cat water' } } }, MODE)).toBe(
      'Cat water',
    );
  });

  it('falls back to the friendly name without the name of the mode entity', () => {
    expect(defaultName(hassWith(FOUNTAIN_REGISTRY, states), MODE)).toBe('Pet Fountain');
    expect(defaultName(hassWith({}, [mode('auto', { friendly_name: 'Поїлка Режим' })]), MODE)).toBe('Поїлка');
    expect(defaultName(hassWith({}, [mode('auto', { friendly_name: 'Cat water' })]), MODE)).toBe('Cat water');
    expect(defaultName(hassWith({}, [mode('auto', { friendly_name: 'Mode' })]), MODE)).toBe('Mode');
  });

  it('falls back to the entity id', () => {
    expect(defaultName(hassWith({}, [mode('auto', {})]), MODE)).toBe(MODE);
    expect(defaultName(undefined, MODE)).toBe(MODE);
  });
});

describe('pickEntity', () => {
  it('picks the mode select of the integration', () => {
    const entities = registry(
      reg('select.other_mode', 'mode', 'dev9', 'xiaomi_miot'),
      reg('sensor.kitchen_pet_fountain_mode', 'mode'),
      reg('select.kitchen_pet_fountain_brightness', 'brightness'),
      reg(MODE, 'mode'),
    );
    expect(pickEntity(hassWith(entities))).toBe(MODE);
  });

  it('picks the first one when there are several fountains', () => {
    const entities = registry(reg('select.cat_fountain_mode', 'mode', 'dev1'), reg('select.dog_fountain_mode', 'mode', 'dev2'));
    expect(pickEntity(hassWith(entities))).toBe('select.cat_fountain_mode');
  });

  it('gives nothing when the integration has no fountain', () => {
    expect(pickEntity(hassWith(registry(reg('select.other_mode', 'mode', 'dev9', 'xiaomi_miot'))))).toBe('');
    expect(pickEntity(hassWith({}))).toBe('');
    expect(pickEntity(undefined)).toBe('');
  });
});

describe('tidyConfig', () => {
  it('drops empty values', () => {
    expect(
      tidyConfig({
        type: 'custom:x',
        entity: MODE,
        name: '',
        layout: 'stats',
        filter_warning: null,
        battery_warning: undefined,
      }),
    ).toEqual({ type: 'custom:x', entity: MODE, layout: 'stats' });
  });

  it('keeps zero', () => {
    expect(tidyConfig({ entity: MODE, battery_warning: 0 })).toEqual({ entity: MODE, battery_warning: 0 });
  });
});

describe('localize', () => {
  it('has every key in Ukrainian', () => {
    expect(Object.keys(uk).sort()).toEqual(Object.keys(en).sort());
  });

  it('falls back to English for an unknown language', () => {
    expect(localize('idle', 'de')).toBe('Idle');
    expect(localize('idle', 'uk')).toBe('Очікування');
    expect(localize('idle', 'uk-UA')).toBe('Очікування');
    expect(localize('idle')).toBe('Idle');
  });

  it('puts the number into the text', () => {
    expect(localize('idle_interval', 'en', 30)).toBe('Every 30 min');
    expect(localize('idle_interval', 'uk', 45)).toBe('Кожні 45 хв');
    expect(localize('days_left', 'uk', 19)).toBe('ще 19 дн.');
    expect(localize('minutes', undefined, 15)).toBe('15 min');
  });

  it('keeps the placeholder in every text that has one, in both languages', () => {
    for (const key of Object.keys(en) as Array<keyof typeof en>) {
      expect(uk[key].includes('{n}')).toBe(en[key].includes('{n}'));
    }
  });
});
