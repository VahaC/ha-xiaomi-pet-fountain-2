import { LitElement, css, html, nothing } from 'lit';
import { property, state } from 'lit/decorators.js';
import { type Key, localize } from './localize';
import { PLATFORM, tidyConfig } from './logic';
import type { CardConfig, HomeAssistant } from './types';

export const EDITOR_TAG = 'xiaomi-pet-fountain-2-card-editor';

export class XiaomiPetFountain2CardEditor extends LitElement {
  static styles = css`
    ha-form {
      display: block;
    }
  `;

  @property({ attribute: false }) hass?: HomeAssistant;
  @state() private _config?: CardConfig;

  private _schema?: unknown[];
  private _schemaLanguage?: string;

  setConfig(config: CardConfig): void {
    this._config = config;
  }

  private get _language(): string {
    return this.hass?.locale?.language ?? this.hass?.language ?? 'en';
  }

  private _t(key: Key): string {
    return localize(key, this._language);
  }

  private _buildSchema(): unknown[] {
    if (this._schema && this._schemaLanguage === this._language) return this._schema;
    this._schemaLanguage = this._language;
    const percent = { number: { min: 0, max: 100, step: 1, mode: 'box' } };
    this._schema = [
      {
        name: 'entity',
        required: true,
        selector: { entity: { filter: { domain: 'select', integration: PLATFORM } } },
      },
      {
        name: '',
        type: 'grid',
        schema: [
          { name: 'name', selector: { text: {} } },
          {
            name: 'layout',
            selector: {
              select: {
                mode: 'dropdown',
                options: [
                  { value: 'fountain', label: this._t('ed_layout_fountain') },
                  { value: 'compact', label: this._t('ed_layout_compact') },
                  { value: 'stats', label: this._t('ed_layout_stats') },
                ],
              },
            },
          },
        ],
      },
      {
        name: '',
        type: 'grid',
        schema: [
          { name: 'filter_warning', selector: percent },
          { name: 'battery_warning', selector: percent },
        ],
      },
    ];
    return this._schema;
  }

  private _computeLabel = (field: { name: string }): string => (field.name ? this._t(`ed_${field.name}` as Key) : '');

  private _valueChanged(ev: CustomEvent): void {
    ev.stopPropagation();
    const config = tidyConfig(ev.detail.value ?? {});
    this._config = config;
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
  }

  protected render() {
    if (!this.hass || !this._config) return nothing;
    return html`
      <ha-form
        .hass=${this.hass}
        .data=${{ layout: 'fountain', ...this._config }}
        .schema=${this._buildSchema()}
        .computeLabel=${this._computeLabel}
        @value-changed=${this._valueChanged}
      ></ha-form>
    `;
  }
}

if (!customElements.get(EDITOR_TAG)) {
  customElements.define(EDITOR_TAG, XiaomiPetFountain2CardEditor);
}
