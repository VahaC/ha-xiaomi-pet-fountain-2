import { css } from 'lit';

export const cardStyles = css`
  :host {
    display: block;
  }

  ha-card {
    --water: var(--pf2-accent-color, var(--blue-color, #2196f3));
    --warn: var(--pf2-warning-color, var(--warning-color, #ffa600));
    --accent: var(--water);
    --accent-text: color-mix(in srgb, var(--accent) 72%, var(--primary-text-color));
    --warn-text: color-mix(in srgb, var(--warn) 62%, var(--primary-text-color));
    --tint: color-mix(in srgb, var(--accent) 15%, transparent);
    --soft: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
    /* The fountain is a white appliance in every theme, so its outlines are always dark. */
    --line: rgba(0, 0, 0, 0.24);
    --body: var(--pf2-body-color, color-mix(in srgb, var(--card-background-color, #fff) 22%, #fff));
    box-sizing: border-box;
    height: 100%;
    padding: 16px;
    overflow: hidden;
  }
  ha-card.s-no_water {
    --accent: var(--warn);
    --accent-text: var(--warn-text);
    --tint: color-mix(in srgb, var(--accent) 22%, transparent);
  }
  ha-card.s-blocked,
  ha-card.s-fault {
    --accent: var(--pf2-error-color, var(--error-color, #db4437));
  }
  ha-card.s-unavailable {
    --accent: var(--pf2-unavailable-color, var(--state-unavailable-color, #9e9e9e));
  }

  .icon {
    width: 24px;
    height: 24px;
    fill: currentColor;
    flex: none;
  }

  /* Header */
  .header {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    border-radius: 8px;
    cursor: pointer;
  }
  .badge {
    display: grid;
    place-items: center;
    flex: none;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    background: var(--tint);
    color: var(--accent);
    transition: background-color 0.4s, color 0.4s;
  }
  .s-watering .badge,
  .problem .badge {
    animation: pulse 2.4s ease-in-out infinite;
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  .title {
    overflow: hidden;
    color: var(--primary-text-color);
    font-size: 16px;
    font-weight: 500;
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .status {
    overflow: hidden;
    color: var(--accent-text);
    font-size: 13px;
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
    transition: color 0.4s;
  }
  .problem .status {
    font-weight: 500;
  }
  .s-idle .status,
  .s-unavailable .status {
    color: var(--secondary-text-color);
  }
  .pill {
    display: inline-flex;
    align-items: center;
    flex: none;
    gap: 6px;
    max-width: 62%;
    padding: 5px 12px 5px 8px;
    border-radius: 999px;
    background: var(--tint);
    color: var(--accent-text);
    font-size: 13px;
    font-weight: 500;
    line-height: 1.4;
    transition: background-color 0.4s, color 0.4s;
  }
  .pill .icon {
    width: 18px;
    height: 18px;
    color: var(--accent);
  }
  .pill span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .s-unavailable .pill {
    background: var(--soft);
    color: var(--secondary-text-color);
  }

  /* Fountain layout */
  .scene {
    width: 232px;
    max-width: 100%;
    margin: 6px auto 0;
    cursor: pointer;
  }
  .s-unavailable .scene {
    opacity: 0.45;
  }
  .fountain {
    display: block;
    width: 100%;
    overflow: visible;
  }
  .fountain .shadow {
    fill: rgba(0, 0, 0, 0.1);
  }
  .fountain .body,
  .fountain .rim,
  .fountain .nozzle {
    fill: var(--body);
    stroke: var(--line);
    stroke-width: 1.5;
  }
  .fountain .bowl {
    fill: color-mix(in srgb, #000 11%, var(--body));
    stroke: var(--line);
    stroke-width: 1.5;
  }
  .fountain .basin {
    fill: color-mix(in srgb, #000 9%, var(--body));
    stroke: var(--line);
    stroke-width: 1;
  }
  .fountain .seam,
  .fountain .cable {
    fill: none;
    stroke: var(--line);
    stroke-linecap: round;
  }
  .fountain .seam {
    stroke-width: 1.5;
  }
  .fountain .cable {
    stroke: color-mix(in srgb, var(--primary-text-color) 45%, transparent);
    stroke-width: 3;
  }
  .fountain .led {
    fill: var(--accent);
    transition: fill 0.4s;
  }
  .fountain .water {
    fill: color-mix(in srgb, var(--water) 50%, var(--body));
    transition: rx 0.8s cubic-bezier(0.4, 0, 0.2, 1), ry 0.8s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .fountain.empty .water {
    fill: color-mix(in srgb, var(--water) 32%, var(--body));
  }
  .fountain.empty .basin {
    stroke: var(--warn);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .fountain .ripple {
    fill: none;
    stroke: color-mix(in srgb, #fff 70%, var(--water));
    stroke-width: 1.5;
    vector-effect: non-scaling-stroke;
    transform-origin: 120px 68.5px;
    opacity: 0.75;
  }
  .fountain .r1 {
    transform: scale(0.4);
  }
  .fountain .r2 {
    transform: scale(0.68);
  }
  .fountain .r3 {
    transform: scale(0.95);
  }
  .fountain .jet {
    fill: color-mix(in srgb, var(--water) 78%, #fff);
    transform-origin: 120px 64px;
  }
  .fountain .arc {
    fill: none;
    stroke: color-mix(in srgb, var(--water) 78%, #fff);
    stroke-width: 3;
    stroke-linecap: round;
    stroke-dasharray: 5 7;
  }
  .fountain .alarm circle {
    fill: var(--accent);
  }
  .fountain .alarm path {
    fill: #fff;
  }
  .fountain .alarm {
    transform-origin: 120px 30px;
    animation: pulse 2.4s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: no-preference) {
    .fountain .ripple {
      animation: ripple 2.4s linear infinite;
    }
    .fountain .r2 {
      animation-delay: -0.8s;
    }
    .fountain .r3 {
      animation-delay: -1.6s;
    }
    .fountain .jet {
      animation: jet 1.2s ease-in-out infinite;
    }
    .fountain .arc {
      animation: flow 0.7s linear infinite;
    }
  }

  /* Stats layout */
  .stats {
    display: flex;
    justify-content: space-evenly;
    gap: 12px;
    margin-top: 14px;
  }
  .stat {
    --gauge: var(--water);
    display: flex;
    flex: 0 1 132px;
    flex-direction: column;
    align-items: center;
    min-width: 0;
  }
  .stat.battery {
    --gauge: var(--success-color, #43a047);
  }
  .stat.warn {
    --gauge: var(--warn);
  }
  .gauge {
    position: relative;
    width: 100%;
    max-width: 124px;
  }
  .gauge svg {
    display: block;
    width: 100%;
  }
  .gauge circle {
    fill: none;
    stroke-width: 9;
  }
  .gauge .track {
    stroke: var(--soft);
  }
  .gauge .value {
    stroke: var(--gauge);
    stroke-linecap: round;
    transition: stroke-dasharray 0.8s cubic-bezier(0.4, 0, 0.2, 1), stroke 0.4s;
  }
  .gauge-center {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    pointer-events: none;
  }
  .gauge-value {
    color: var(--primary-text-color);
    font-size: 30px;
    font-weight: 500;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .gauge-value small {
    margin-left: 1px;
    color: var(--secondary-text-color);
    font-size: 0.5em;
    font-weight: 400;
  }
  .gauge-label {
    margin-top: 4px;
    color: var(--secondary-text-color);
    font-size: 12px;
  }
  .note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    max-width: 100%;
    min-height: 18px;
    margin-top: 6px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.5;
    white-space: nowrap;
  }
  .note .icon {
    width: 14px;
    height: 14px;
  }
  .stat.warn .note {
    color: var(--warn-text);
    font-weight: 500;
  }
  .s-unavailable .stats {
    opacity: 0.45;
  }

  /* Mode buttons */
  .modes {
    display: flex;
    gap: 8px;
    margin-top: 14px;
  }
  .mode {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
    padding: 10px 4px;
    border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3));
    border-radius: 12px;
    background: transparent;
    color: var(--secondary-text-color);
    font: inherit;
    font-size: 12px;
    line-height: 1.2;
    cursor: pointer;
    transition: background-color 0.25s, border-color 0.25s, color 0.25s, transform 0.1s;
    -webkit-tap-highlight-color: transparent;
  }
  .mode span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mode:hover:enabled,
  .step:hover:enabled {
    background: var(--soft);
  }
  .mode:active:enabled,
  .step:active:enabled {
    transform: scale(0.96);
  }
  .mode:disabled,
  .step:disabled {
    cursor: default;
    opacity: 0.45;
  }
  .header:focus-visible,
  .mode:focus-visible,
  .step:focus-visible,
  .chip:focus-visible {
    outline: 2px solid var(--water);
    outline-offset: 2px;
  }
  .mode.active {
    border-color: var(--water);
    background: color-mix(in srgb, var(--water) 15%, transparent);
    color: color-mix(in srgb, var(--water) 72%, var(--primary-text-color));
  }
  .mode.active:hover:enabled {
    background: color-mix(in srgb, var(--water) 22%, transparent);
  }

  /* Compact layout */
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  /* In a narrow card the mode control moves under the title instead of squeezing it out. */
  .top .header {
    flex: 1 1 130px;
  }
  /* Next to the mode control the status may need a second line instead of being cut. */
  .l-compact .status {
    display: -webkit-box;
    white-space: normal;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }
  .segments {
    display: flex;
    flex: none;
    gap: 2px;
    padding: 3px;
    border-radius: 999px;
    background: var(--soft);
  }
  .segments .mode {
    flex: none;
    flex-direction: row;
    justify-content: center;
    gap: 6px;
    min-width: 36px;
    height: 36px;
    padding: 0 8px;
    border: 0;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 500;
  }
  .segments .mode .icon {
    width: 20px;
    height: 20px;
  }
  .segments .mode.active {
    padding: 0 12px 0 10px;
    background: color-mix(in srgb, var(--water) 14%, var(--card-background-color, var(--ha-card-background, #fff)));
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
  }
  .l-compact .chips {
    justify-content: flex-start;
    margin-top: 12px;
  }
  .l-compact .step {
    width: 26px;
    height: 26px;
  }
  .l-compact .stepper output {
    min-width: 52px;
    font-size: 12px;
  }

  /* Interval stepper */
  .interval {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 12px;
    color: var(--secondary-text-color);
    font-size: 13px;
  }
  .stepper {
    display: inline-flex;
    align-items: center;
    flex: none;
    border-radius: 999px;
    background: var(--soft);
  }
  .step {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--primary-text-color);
    cursor: pointer;
    transition: background-color 0.25s, transform 0.1s;
    -webkit-tap-highlight-color: transparent;
  }
  .step .icon {
    width: 18px;
    height: 18px;
  }
  .stepper output {
    min-width: 64px;
    color: var(--primary-text-color);
    font-size: 13px;
    font-weight: 500;
    text-align: center;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  /* Chips */
  .chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px;
    margin-top: 14px;
  }
  .chips.more {
    margin-top: 6px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    min-height: 26px;
    box-sizing: border-box;
    padding: 4px 10px;
    border: 0;
    border-radius: 999px;
    background: var(--soft);
    color: var(--secondary-text-color);
    font: inherit;
    font-size: 12px;
    line-height: 1.4;
    white-space: nowrap;
  }
  .chip .icon {
    width: 14px;
    height: 14px;
  }
  button.chip {
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  .chip.on {
    background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    color: color-mix(in srgb, var(--primary-color) 78%, var(--primary-text-color));
  }
  .chip.warn {
    background: color-mix(in srgb, var(--warn) 22%, transparent);
    color: var(--warn-text);
  }
  .chip.alert {
    background: color-mix(in srgb, var(--pf2-error-color, var(--error-color, #db4437)) 16%, transparent);
    color: color-mix(in srgb, var(--pf2-error-color, var(--error-color, #db4437)) 78%, var(--primary-text-color));
    font-weight: 500;
  }

  .missing {
    padding: 8px 0;
    color: var(--error-color, #db4437);
  }

  @keyframes pulse {
    50% {
      transform: scale(1.1);
    }
  }
  @keyframes ripple {
    from {
      transform: scale(0.12);
      opacity: 0.95;
    }
    to {
      transform: scale(1);
      opacity: 0;
    }
  }
  @keyframes jet {
    50% {
      transform: scaleY(0.8);
    }
  }
  @keyframes flow {
    to {
      stroke-dashoffset: -12;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    * {
      animation: none !important;
      transition: none !important;
    }
  }
`;
