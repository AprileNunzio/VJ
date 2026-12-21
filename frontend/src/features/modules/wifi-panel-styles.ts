import { css } from "lit";

export const wifiPanelStyles = css`
  :host,
  section,
  form {
    display: grid;
    gap: var(--vj-space-3);
  }
  .grid {
    display: grid;
    gap: var(--vj-space-3);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--vj-space-2);
  }
  .between {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--vj-space-2);
  }
  .badge {
    --vj-icon-size: 1rem;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-1);
    padding: var(--vj-space-1) var(--vj-space-3);
    border-radius: var(--md-sys-shape-corner-full);
    background: var(--md-sys-color-surface-container-highest);
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-label-medium);
  }
  .badge.ok {
    background: var(--md-sys-color-tertiary-container);
    color: var(--md-sys-color-on-tertiary-container);
  }
  .badge.warn {
    background: var(--md-sys-color-error-container);
    color: var(--md-sys-color-on-error-container);
  }
  .list {
    display: grid;
    gap: var(--vj-space-2);
  }
  .item {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--vj-space-2);
    padding: var(--vj-space-3);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-highest);
  }
  .meta {
    display: grid;
    gap: 2px;
  }
  .meta strong {
    font: var(--md-sys-typescale-title-small);
  }
  .meta span,
  p {
    margin: 0;
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-body-medium);
  }
  label.field {
    display: grid;
    gap: var(--vj-space-1);
    font: var(--md-sys-typescale-label-medium);
    color: var(--md-sys-color-on-surface-variant);
  }
  select {
    min-height: 3rem;
    border-radius: var(--md-sys-shape-corner-medium);
    border: 1px solid var(--md-sys-color-outline);
    background: var(--md-sys-color-surface-container-highest);
    color: var(--md-sys-color-on-surface);
    padding: 0 var(--vj-space-3);
    font: var(--md-sys-typescale-body-large);
  }
  .toggles {
    display: grid;
    gap: var(--vj-space-2);
  }
`;
