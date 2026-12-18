export type Layout = 'fountain' | 'compact' | 'stats';

export type Mode = 'auto' | 'interval' | 'constant';

/** What the card shows as the status, highest priority first. */
export type CardState = 'unavailable' | 'fault' | 'blocked' | 'no_water' | 'watering' | 'idle';

export type Problem = 'fault' | 'blocked' | 'no_water';

export interface CardConfig {
  type: string;
  /** Mode select of the Xiaomi Pet Fountain 2 integration (required). */
  entity: string;
  name?: string;
  layout?: Layout;
  /** Filter life (%) below which the filter chip turns into a warning. */
  filter_warning?: number;
  /** Battery level (%) below which the battery chip turns into a warning. */
  battery_warning?: number;
}

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
}

/** Entry of the entity registry as the frontend exposes it in `hass.entities`. */
export interface RegistryEntry {
  entity_id: string;
  device_id?: string | null;
  platform?: string;
  translation_key?: string | null;
}

/** Entry of the device registry as the frontend exposes it in `hass.devices`. */
export interface DeviceEntry {
  name?: string | null;
  name_by_user?: string | null;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  entities?: Record<string, RegistryEntry | undefined>;
  devices?: Record<string, DeviceEntry | undefined>;
  locale?: { language: string };
  language?: string;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
}

/** Other entities of the same device, found through the entity registry. */
export interface Related {
  interval?: string;
  lock?: string;
  noDisturb?: string;
  noDisturbStart?: string;
  noDisturbEnd?: string;
  status?: string;
  battery?: string;
  charging?: string;
  filter?: string;
  filterDays?: string;
  shortage?: string;
  blocked?: string;
  fault?: string;
  lowBattery?: string;
  usb?: string;
}

export interface IntervalRange {
  min: number;
  max: number;
  step: number;
}

export interface BatteryInfo {
  /** 0..100, undefined when the sensor is missing or has no value. */
  level?: number;
  charge: 'charging' | 'full' | 'none';
  /** USB cable plugged in. */
  usb: boolean;
  /** The device itself reports a low battery. */
  low: boolean;
  warn: boolean;
}

export interface FilterInfo {
  /** 0..100, undefined when the sensor is missing or has no value. */
  life?: number;
  days?: number;
  warn: boolean;
}
