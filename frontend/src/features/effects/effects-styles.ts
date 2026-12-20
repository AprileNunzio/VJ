import { css } from "lit";

export const effectsStyles = css`
  :host {
    display: grid;
    gap: var(--vj-space-2);
    min-width: 0;
    padding: var(--vj-space-2) var(--vj-space-3);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-low);
  }
  .head,
  .quick,
  .tabs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--vj-space-2);
  }
  .title {
    --vj-icon-size: 0.9375rem;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-2);
    font: var(--md-sys-typescale-label-medium);
    color: var(--md-sys-color-on-surface-variant);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .spacer {
    flex: 1;
  }
  label {
    --vj-icon-size: 0.875rem;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-1);
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-label-medium);
  }
  select,
  input[type="search"],
  button {
    --vj-icon-size: 0.8125rem;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-1);
    min-height: 1.75rem;
    padding-inline: var(--vj-space-2);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-small);
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    font: var(--md-sys-typescale-label-medium);
  }
  select {
    max-width: 12rem;
  }
  button {
    cursor: pointer;
    white-space: nowrap;
  }
  button:hover {
    background: var(--md-sys-color-surface-container-highest);
  }
  button[aria-pressed="true"] {
    border-color: var(--md-sys-color-primary);
    box-shadow: var(--vj-glow);
    color: var(--md-sys-color-primary);
  }
  button.stop:not(:disabled) {
    border-color: var(--md-sys-color-error);
    color: var(--md-sys-color-error);
  }
  button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  input[type="range"] {
    width: 6rem;
    accent-color: var(--md-sys-color-primary);
  }
  select:focus-visible,
  input:focus-visible,
  button:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
    outline-offset: 1px;
  }
  .swatch {
    width: 0.625rem;
    height: 0.625rem;
    border-radius: 50%;
    border: 1px solid rgb(255 255 255 / 0.25);
  }
  .more {
    display: grid;
    gap: var(--vj-space-2);
  }
  .tabs {
    gap: var(--vj-space-1);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: var(--vj-space-1);
    max-height: 13rem;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-block: 2px;
  }
  .grid button {
    justify-content: flex-start;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .empty {
    margin: 0;
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-body-small);
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background 120ms ease, border-color 120ms ease;
    }
  }
`;
