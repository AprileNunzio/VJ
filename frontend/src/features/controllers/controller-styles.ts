import { css } from "lit";

export const controllerStyles = css`
  .chip,
  input,
  select {
    --vj-icon-size: 0.875rem;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-1);
    min-height: var(--vj-touch-target);
    padding-inline: var(--vj-space-3);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-small);
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    font: var(--md-sys-typescale-label-medium);
    white-space: nowrap;
  }
  button.chip {
    cursor: pointer;
  }
  button.chip:hover:not(:disabled) {
    background: var(--md-sys-color-surface-container-highest);
  }
  .chip[aria-pressed="true"],
  .chip.primary {
    border-color: var(--md-sys-color-primary);
    box-shadow: var(--vj-glow);
  }
  .chip:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
  .add {
    border-style: dashed;
    color: var(--md-sys-color-primary);
  }
  .chip:focus-visible,
  input:focus-visible,
  select:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
    outline-offset: 1px;
  }
`;
