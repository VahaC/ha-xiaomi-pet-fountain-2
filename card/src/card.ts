import {
  mdiAirFilter,
  mdiAlertCircle,
  mdiAllInclusive,
  mdiBatteryCharging,
  mdiBatteryOutline,
  mdiCloudOffOutline,
  mdiFountain,
  mdiLock,
  mdiLockOpenVariant,
  mdiMinus,
  mdiPaw,
  mdiPlus,
  mdiPowerPlug,
  mdiTimerOutline,
  mdiWater,
  mdiWaterAlert,
  mdiWaterPumpOff,
  mdiWeatherNight,
} from '@mdi/js';
import { LitElement, type PropertyValues, type TemplateResult, html, nothing, svg } from 'lit';
import { property, state } from 'lit/decorators.js';
import { type Key, localize } from './localize';
import {
  activeProblems,
  batteryInfo,
  computeState,
  currentMode,
  defaultName,
  filterInfo,
  findRelated,
  intervalRange,
  intervalValue,
  isKnown,
  modeOptions,
  noDisturbHours,
  normalizeLayout,
  stepInterval,
} from './logic';
import { cardStyles } from './styles';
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

const GAUGE_R = 42;
const GAUGE_C = 2 * Math.PI * GAUGE_R;

/** Presses of the interval stepper are collected for this long before one command is sent. */
const COMMIT_DELAY = 600;
/** How long a value chosen in the UI is shown while the device has not confirmed it. */
const PENDING_TIMEOUT = 8000;

const MODE_ICONS: Record<Mode, string> = {
  auto: mdiPaw,
  interval: mdiTimerOutline,
  constant: mdiAllInclusive,
};

const STATE_ICONS: Record<CardState, string> = {
  unavailable: mdiCloudOffOutline,
  fault: mdiAlertCircle,
  blocked: mdiWaterPumpOff,
  no_water: mdiWaterAlert,
  watering: mdiWater,
  idle: mdiFountain,
};

const icon = (path: string): TemplateResult =>
  html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d=${path}></path>
  </svg>`;

/** Battery outline filled up to the level. */
const batteryIcon = (level: number): TemplateResult => {
  const height = (12.5 * level) / 100;
  return html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d=${mdiBatteryOutline}></path>
    <rect x="9.25" y=${19.25 - height} width="5.5" height=${height}></rect>
  </svg>`;
};

/** Everything one render needs, read from `hass` once. */
interface View {
  entity: HassEntity;
  related: Related;
  state: CardState;
  problems: Problem[];
  mode?: Mode;
  /** Minutes between runs (the value chosen in the UI while it is not confirmed yet). */
  interval?: number;
  range: IntervalRange;
  battery: BatteryInfo;
  filter: FilterInfo;
  status: string;
  name: string;
}

export class XiaomiPetFountain2Card extends LitElement {
  static styles = cardStyles;

  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private _config?: CardConfig;
  /** Interval chosen in the UI that the device has not confirmed yet. */
  @state() private _pendingInterval?: number;

  private _commitTimer?: number;
  private _pendingTimer?: number;
  /** Runs the delayed interval command now (set while one is waiting). */
  private _flush?: () => void;

  setConfig(config: CardConfig): void {
    if (!config?.entity) {
      throw new Error('Select the mode entity of the fountain');
    }
    this._config = config;
  }

  getCardSize(): number {
    return this._layout === 'compact' ? 3 : 6;
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 };
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    // Do not lose a press that is still waiting to be sent.
    this._flush?.();
    window.clearTimeout(this._pendingTimer);
    this._pendingInterval = undefined;
  }

  protected shouldUpdate(changed: PropertyValues): boolean {
    if (changed.size > 1 || !changed.has('hass')) return true;
    const old = changed.get('hass') as HomeAssistant | undefined;
    if (!old || !this.hass || !this._config) return true;
    if (old.locale?.language !== this.hass.locale?.language) return true;
    if (old.entities !== this.hass.entities || old.devices !== this.hass.devices) return true;
    const ids = [this._config.entity, ...Object.values(this._related)];
    return ids.some((id) => old.states[id] !== this.hass!.states[id]);
  }

  protected willUpdate(changed: PropertyValues): void {
    if (changed.has('hass') && this._pendingInterval !== undefined && !this._flush) {
      const old = changed.get('hass') as HomeAssistant | undefined;
      const id = this._related.interval ?? '';
      if (old?.states[id]?.state !== this.hass?.states[id]?.state) this._pendingInterval = undefined;
    }
  }

  // ---------------------------------------------------------------- state

  private get _layout(): Layout {
    return normalizeLayout(this._config?.layout);
  }

  /** Entities of the same device, found through the entity registry. */
  private get _related(): Related {
    return findRelated(this.hass, this._config?.entity ?? '');
  }

  private _t(key: Key, n?: number | string): string {
    return localize(key, this.hass?.locale?.language ?? this.hass?.language, n);
  }

  private _entity(id?: string): HassEntity | undefined {
    return id ? this.hass?.states[id] : undefined;
  }

  private _view(entity: HassEntity): View {
    const cfg = this._config!;
    const related = this._related;
    const cardState = computeState(this.hass, entity, related);
    const mode = currentMode(entity);
    const intervalEntity = this._entity(related.interval);
    const interval = this._pendingInterval ?? intervalValue(intervalEntity);

    let status = this._t(cardState);
    if (cardState === 'idle' && mode === 'auto') status = this._t('idle_auto');
    if (cardState === 'idle' && mode === 'interval' && interval !== undefined) {
      status = this._t('idle_interval', interval);
    }

    return {
      entity,
      related,
      state: cardState,
      problems: activeProblems(this.hass, related),
      mode,
      interval,
      range: intervalRange(intervalEntity),
      battery: batteryInfo(this.hass, related, cfg.battery_warning),
      filter: filterInfo(this.hass, related, cfg.filter_warning),
      status,
      name: cfg.name || defaultName(this.hass, cfg.entity),
    };
  }

  // -------------------------------------------------------------- actions

  private _haptic(): void {
    this.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
  }

  private _moreInfo(): void {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', {
        detail: { entityId: this._config!.entity },
        bubbles: true,
        composed: true,
      }),
    );
  }

  private _headerKey(ev: KeyboardEvent): void {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    this._moreInfo();
  }

  /** Home Assistant shows a failed call as a toast itself, so the rejection is dropped here. */
  private _call(domain: string, service: string, data: Record<string, unknown>): void {
    this.hass!.callService(domain, service, data).catch(() => undefined);
  }

  private _setMode(mode: Mode, current?: Mode): void {
    if (mode === current) return;
    this._haptic();
    this._call('select', 'select_option', { entity_id: this._config!.entity, option: mode });
  }

  private _toggle(entityId: string): void {
    this._haptic();
    this._call('switch', 'toggle', { entity_id: entityId });
  }

  /** Several quick presses become one command: the fountain runs on a battery. */
  private _step(direction: 1 | -1, view: View): void {
    const entityId = view.related.interval;
    if (!entityId || view.interval === undefined) return;
    const next = stepInterval(view.interval, direction, view.range);
    if (next === view.interval) return;
    this._haptic();
    this._pendingInterval = next;
    window.clearTimeout(this._commitTimer);
    window.clearTimeout(this._pendingTimer);
    this._flush = () => {
      window.clearTimeout(this._commitTimer);
      this._flush = undefined;
      this._call('number', 'set_value', { entity_id: entityId, value: next });
      // Fall back to the device value if it never confirms the change.
      this._pendingTimer = window.setTimeout(() => {
        this._pendingInterval = undefined;
      }, PENDING_TIMEOUT);
    };
    this._commitTimer = window.setTimeout(() => this._flush?.(), COMMIT_DELAY);
  }

  // --------------------------------------------------------------- render

  protected render() {
    const cfg = this._config;
    if (!cfg || !this.hass) return nothing;
    const entity = this._entity(cfg.entity);
    if (!entity) {
      return html`<ha-card>
        <div class="missing">${this._t('missing_entity')}: ${cfg.entity}</div>
      </ha-card>`;
    }

    const view = this._view(entity);
    const layout = this._layout;
    const classes = [`s-${view.state}`, `l-${layout}`, view.problems.length ? 'problem' : ''].join(' ');

    let body: TemplateResult;
    switch (layout) {
      case 'compact':
        body = html`
          <div class="top">${this._renderHeader(view, 'badge')} ${this._renderModes(view, true)}</div>
          ${this._renderChips(view, true, true, this._renderInterval(view, true))}
        `;
        break;
      case 'stats':
        body = html`
          ${this._renderHeader(view, 'pill')} ${this._renderGauges(view)} ${this._renderModes(view, false)}
          ${this._renderInterval(view, false)} ${this._renderChips(view, false, false)}
        `;
        break;
      default:
        body = html`
          ${this._renderHeader(view, 'badge')} ${this._renderScene(view)} ${this._renderModes(view, false)}
          ${this._renderInterval(view, false)} ${this._renderChips(view, true, false)}
        `;
    }
    return html`<ha-card class=${classes}>${body}</ha-card>`;
  }

  /** Title and status; the status is a line under the title (`badge`) or a pill on the right (`pill`). */
  private _renderHeader(view: View, kind: 'badge' | 'pill') {
    const pill = kind === 'pill';
    return html`
      <div class="header" role="button" tabindex="0" @click=${this._moreInfo} @keydown=${this._headerKey}>
        ${pill ? nothing : html`<div class="badge">${icon(STATE_ICONS[view.state])}</div>`}
        <div class="titles">
          <div class="title">${view.name}</div>
          ${pill ? nothing : html`<div class="status">${view.status}</div>`}
        </div>
        ${pill ? html`<div class="pill">${icon(STATE_ICONS[view.state])}<span>${view.status}</span></div>` : nothing}
      </div>
    `;
  }

  /** The fountain itself: water runs while it is watering, the tray is nearly empty on a water shortage. */
  private _renderScene(view: View) {
    const watering = view.state === 'watering';
    const empty = view.problems.includes('no_water');
    const alarm = view.state === 'fault' || view.state === 'blocked' || view.state === 'no_water';
    return html`
      <div class="scene" @click=${this._moreInfo}>
        <svg class="fountain ${empty ? 'empty' : ''}" viewBox="0 0 240 172" role="img" aria-label=${view.status}>
          <ellipse class="shadow" cx="120" cy="160" rx="80" ry="7"></ellipse>
          ${view.battery.usb ? svg`<path class="cable" d="M190 140c18 0 14 15 32 15h14"></path>` : nothing}
          <path class="body" d="M50 74v60a24 24 0 0 0 24 24h92a24 24 0 0 0 24-24V74z"></path>
          <path class="seam" d="M50 112h140"></path>
          <circle class="led" cx="120" cy="136" r="4"></circle>
          <path class="bowl" d="M40 66c0 32 160 32 160 0z"></path>
          <ellipse class="rim" cx="120" cy="66" rx="80" ry="18"></ellipse>
          <ellipse class="basin" cx="120" cy="67" rx="70" ry="13.5"></ellipse>
          <ellipse class="water" cx="120" cy="68.5" rx=${empty ? 26 : 65} ry=${empty ? 4 : 11.5}></ellipse>
          ${watering
            ? svg`
                <ellipse class="ripple r1" cx="120" cy="68.5" rx="60" ry="10"></ellipse>
                <ellipse class="ripple r2" cx="120" cy="68.5" rx="60" ry="10"></ellipse>
                <ellipse class="ripple r3" cx="120" cy="68.5" rx="60" ry="10"></ellipse>`
            : nothing}
          <ellipse class="nozzle" cx="120" cy="65" rx="11" ry="4"></ellipse>
          ${watering
            ? svg`
                <path class="arc" d="M120 42c-14-6-24 6-26 22"></path>
                <path class="arc" d="M120 42c14-6 24 6 26 22"></path>
                <path class="jet" d="M113 64c0-18 2-24 7-24s7 6 7 24z"></path>`
            : nothing}
          ${alarm
            ? svg`
                <g class="alarm">
                  <circle cx="120" cy="30" r="14"></circle>
                  <path d="M118.2 21.5h3.6v10.5h-3.6zM118.2 34.9h3.6v3.6h-3.6z"></path>
                </g>`
            : nothing}
        </svg>
      </div>
    `;
  }

  private _renderGauge(value: number, label: string, note: TemplateResult | string, warn: boolean, kind: string) {
    const filled = (GAUGE_C * value) / 100;
    return html`
      <div class="stat ${kind} ${warn ? 'warn' : ''}">
        <div class="gauge">
          <svg viewBox="0 0 100 100" role="img" aria-label="${label} ${value}%">
            <circle class="track" cx="50" cy="50" r=${GAUGE_R}></circle>
            <circle
              class="value"
              cx="50"
              cy="50"
              r=${GAUGE_R}
              stroke-dasharray="${filled} ${GAUGE_C}"
              transform="rotate(-90 50 50)"
            ></circle>
          </svg>
          <div class="gauge-center">
            <div class="gauge-value">${value}<small>%</small></div>
            <div class="gauge-label">${label}</div>
          </div>
        </div>
        <div class="note">${note}</div>
      </div>
    `;
  }

  /** Text and icon that say how the fountain is powered. */
  private _powerNote(battery: BatteryInfo): TemplateResult {
    if (battery.charge === 'charging') return html`${icon(mdiBatteryCharging)}${this._t('charging')}`;
    if (battery.charge === 'full') return html`${icon(mdiPowerPlug)}${this._t('charged')}`;
    if (battery.usb) return html`${icon(mdiPowerPlug)}${this._t('usb')}`;
    if (battery.warn) return html`${icon(mdiAlertCircle)}${this._t('low_battery')}`;
    return html`${this._t('on_battery')}`;
  }

  private _renderGauges(view: View) {
    const { battery, filter } = view;
    const gauges: TemplateResult[] = [];
    if (battery.level !== undefined) {
      gauges.push(
        this._renderGauge(battery.level, this._t('battery'), this._powerNote(battery), battery.warn, 'battery'),
      );
    }
    if (filter.life !== undefined) {
      const note = filter.days !== undefined ? this._t('days_left', filter.days) : '';
      gauges.push(this._renderGauge(filter.life, this._t('filter'), note, filter.warn, 'filter'));
    }
    return gauges.length ? html`<div class="stats">${gauges}</div>` : nothing;
  }

  /** Mode buttons; `segmented` is the narrow control of the compact layout (label on the active one only). */
  private _renderModes(view: View, segmented: boolean) {
    const disabled = view.state === 'unavailable';
    return html`
      <div class=${segmented ? 'segments' : 'modes'} role="group" aria-label=${this._t('mode')}>
        ${modeOptions(view.entity).map((mode) => {
          const active = view.mode === mode;
          const label = this._t(`mode_${mode}` as Key);
          return html`
            <button
              class="mode ${active ? 'active' : ''}"
              aria-pressed=${active ? 'true' : 'false'}
              aria-label=${label}
              title=${label}
              ?disabled=${disabled}
              @click=${() => this._setMode(mode, view.mode)}
            >
              ${icon(MODE_ICONS[mode])}${!segmented || active ? html`<span>${label}</span>` : nothing}
            </button>
          `;
        })}
      </div>
    `;
  }

  /** Stepper for the minutes between runs; only in the interval mode. */
  private _renderInterval(view: View, small: boolean) {
    if (view.mode !== 'interval' || view.interval === undefined || view.state === 'unavailable') return nothing;
    const { interval, range } = view;
    const stepper = html`
      <div class="stepper" role="group" aria-label=${this._t('interval')}>
        <button
          class="step"
          aria-label=${this._t('decrease')}
          title=${this._t('decrease')}
          ?disabled=${interval <= range.min}
          @click=${() => this._step(-1, view)}
        >
          ${icon(mdiMinus)}
        </button>
        <output aria-live="polite">${this._t('minutes', interval)}</output>
        <button
          class="step"
          aria-label=${this._t('increase')}
          title=${this._t('increase')}
          ?disabled=${interval >= range.max}
          @click=${() => this._step(1, view)}
        >
          ${icon(mdiPlus)}
        </button>
      </div>
    `;
    if (small) return stepper;
    return html`<div class="interval"><span>${this._t('interval')}</span>${stepper}</div>`;
  }

  private _renderChips(view: View, withLevels: boolean, small: boolean, lead: TemplateResult | typeof nothing = nothing) {
    const { related, battery, filter } = view;
    const levels: TemplateResult[] = [];
    const toggles: TemplateResult[] = [];

    // Problems that the status line does not already show.
    const shown: Problem | undefined = view.state === 'unavailable' ? undefined : view.problems[0];
    for (const problem of view.problems) {
      if (problem === shown) continue;
      const kind = problem === 'no_water' ? 'warn' : 'alert';
      levels.push(html`<span class="chip ${kind}">${icon(STATE_ICONS[problem])}${this._t(problem)}</span>`);
    }

    if (withLevels && (battery.level !== undefined || battery.low)) {
      const text = battery.level !== undefined ? `${battery.level}%` : this._t('low_battery');
      const power = battery.charge === 'charging' ? 'charging' : battery.charge === 'full' ? 'charged' : 'usb';
      const plugged = battery.charge !== 'none' || battery.usb;
      const label = [`${this._t('battery')} ${text}`, plugged ? this._t(power) : battery.warn ? this._t('low_battery') : '']
        .filter(Boolean)
        .join(', ');
      levels.push(html`
        <span class="chip ${battery.warn ? 'warn' : ''}" role="img" aria-label=${label} title=${label}>
          ${battery.charge === 'charging' ? icon(mdiBatteryCharging) : batteryIcon(battery.level ?? 0)}${text}
          ${battery.charge !== 'charging' && plugged ? icon(mdiPowerPlug) : nothing}
        </span>
      `);
    }

    if (withLevels && (filter.life !== undefined || filter.days !== undefined)) {
      const parts = [
        filter.life !== undefined ? `${filter.life}%` : '',
        filter.days !== undefined ? this._t('days', filter.days) : '',
      ].filter(Boolean);
      const label = `${this._t('filter')} ${parts.join(' \u00b7 ')}`;
      levels.push(html`
        <span class="chip ${filter.warn ? 'warn' : ''}" title=${label}>
          ${icon(mdiAirFilter)}${small ? parts.join(' \u00b7 ') : label}
        </span>
      `);
    }

    const lock = this._entity(related.lock);
    if (isKnown(lock)) {
      const on = lock.state === 'on';
      toggles.push(html`
        <button
          class="chip ${on ? 'on' : ''}"
          aria-pressed=${on ? 'true' : 'false'}
          aria-label=${this._t('child_lock')}
          title=${this._t('child_lock')}
          @click=${() => this._toggle(lock.entity_id)}
        >
          ${icon(on ? mdiLock : mdiLockOpenVariant)}${small ? nothing : this._t('lock')}
        </button>
      `);
    }

    const quiet = this._entity(related.noDisturb);
    if (isKnown(quiet)) {
      const on = quiet.state === 'on';
      const hours = on
        ? noDisturbHours(this._entity(related.noDisturbStart)?.state, this._entity(related.noDisturbEnd)?.state)
        : undefined;
      const label = hours ? `${this._t('no_disturb')} ${hours}` : this._t('no_disturb');
      toggles.push(html`
        <button
          class="chip ${on ? 'on' : ''}"
          aria-pressed=${on ? 'true' : 'false'}
          aria-label=${label}
          title=${label}
          @click=${() => this._toggle(quiet.entity_id)}
        >
          ${icon(mdiWeatherNight)}${hours ?? (small ? nothing : this._t('no_disturb'))}
        </button>
      `);
    }

    // With room for it (the fountain layout) the levels and the switches get a row each, so the
    // rows look the same in every language instead of wrapping wherever the text happens to end.
    if (!small && levels.length && toggles.length) {
      return html`<div class="chips">${levels}</div>
        <div class="chips more">${toggles}</div>`;
    }
    const chips = [...levels, ...toggles];
    return chips.length || lead !== nothing ? html`<div class="chips">${lead}${chips}</div>` : nothing;
  }
}
