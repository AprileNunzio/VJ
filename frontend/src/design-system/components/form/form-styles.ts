import { css } from "lit";

export const formStyles = css`
  select,
  input[type="text"],
  input[type="password"],
  input[type="number"] {
    box-sizing: border-box;
    min-height: var(--vj-field-height);
    padding-inline: var(--vj-space-3);
    border: 1px solid var(--md-sys-color-outline);
    border-radius: var(--md-sys-shape-corner-small);
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    font: var(--md-sys-typescale-body-medium);
  }
  input[type="file"] {
    font: var(--md-sys-typescale-body-medium);
    color: var(--md-sys-color-on-surface-variant);
  }
  input[type="file"]::file-selector-button {
    min-height: var(--vj-control-height);
    margin-inline-end: var(--vj-space-3);
    padding-inline: var(--vj-space-5);
    border: none;
    border-radius: var(--md-sys-shape-corner-full);
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
    font: var(--md-sys-typescale-label-large);
    cursor: pointer;
  }
  select:focus-visible,
  input:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
    outline-offset: 1px;
  }
  .segmented {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--vj-space-2);
  }
  .segmented button {
    all: unset;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    min-height: var(--vj-control-height);
    padding-inline: var(--vj-space-4);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-small);
    font: var(--md-sys-typescale-label-large);
    cursor: pointer;
    color: var(--md-sys-color-on-surface-variant);
    transition:
      border-radius var(--md-sys-motion-spring-fast-spatial-duration) var(--md-sys-motion-spring-fast-spatial),
      background-color var(--md-sys-motion-spring-default-effects-duration) var(--md-sys-motion-spring-default-effects);
  }
  .segmented button[aria-pressed="true"] {
    border-radius: var(--md-sys-shape-corner-full);
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
    border-color: transparent;
  }
  .segmented button:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
    outline-offset: 2px;
  }
`;
