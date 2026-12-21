import { css } from "lit";

export const rundownStyles = css`
  :host {
    display: block;
  }
  .body {
    display: grid;
    gap: var(--vj-space-3);
  }
  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--vj-space-3);
  }
  .clock-panel {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--vj-space-3);
  }
  .master-clock {
    padding: 0.35rem 0.9rem;
    border-radius: var(--md-sys-shape-corner-large);
    background: #0a0f1c;
    color: #38bdf8;
    font: 700 1.35rem / 1 ui-monospace, SFMono-Regular, Menlo, monospace;
    letter-spacing: 0.06em;
    font-variant-numeric: tabular-nums;
    border: 1px solid rgba(56, 189, 248, 0.35);
  }
  .next-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.35rem 0.85rem;
    border-radius: var(--md-sys-shape-corner-full);
    background: var(--md-sys-color-secondary-container);
    color: var(--md-sys-color-on-secondary-container);
    font: var(--md-sys-typescale-label-large);
    font-variant-numeric: tabular-nums;
  }
  .next-pill[data-urgent="true"] {
    background: #7f1d1d;
    color: #fee2e2;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--vj-space-2);
  }
  .transport {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--vj-space-2);
    padding: var(--vj-space-2) var(--vj-space-3);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-low);
  }
  .go-btn {
    min-width: 6.5rem;
    min-height: 2.6rem;
    border: 0;
    border-radius: var(--md-sys-shape-corner-full);
    background: linear-gradient(135deg, #10b981, #059669);
    color: #ffffff;
    font: 800 0.95rem / 1 system-ui, sans-serif;
    letter-spacing: 0.06em;
    cursor: pointer;
    box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
  }
  .go-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }
  .editor-grid {
    display: grid;
    gap: var(--vj-space-2);
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    padding: var(--vj-space-3);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-highest);
  }
  label.field {
    display: grid;
    gap: 0.25rem;
    font: var(--md-sys-typescale-label-small);
    color: var(--md-sys-color-on-surface-variant);
  }
  select,
  input {
    min-height: 2.3rem;
    border-radius: var(--md-sys-shape-corner-medium);
    border: 1px solid var(--md-sys-color-outline);
    background: var(--md-sys-color-surface-container);
    color: var(--md-sys-color-on-surface);
    padding-inline: 0.65rem;
    font: var(--md-sys-typescale-body-medium);
  }
  .list {
    display: grid;
    gap: 0.4rem;
  }
  .cue-row {
    display: grid;
    gap: 0.35rem;
    padding: 0.65rem 0.85rem;
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-highest);
    border-left: 4px solid transparent;
  }
  .cue-row[data-state="live"] {
    border-left-color: #ef4444;
    background: color-mix(in srgb, #ef4444 16%, var(--md-sys-color-surface-container-highest));
  }
  .cue-row[data-state="armed"] {
    border-left-color: #10b981;
    background: color-mix(in srgb, #10b981 12%, var(--md-sys-color-surface-container-highest));
  }
  .cue-row[data-state="done"] {
    opacity: 0.6;
  }
  .cue-row[data-state="disabled"] {
    opacity: 0.42;
  }
  .cue-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--vj-space-2);
  }
  .cue-info {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem;
    font: var(--md-sys-typescale-body-medium);
  }
  .time-chip {
    padding: 0.15rem 0.55rem;
    border-radius: var(--md-sys-shape-corner-small);
    background: #0f172a;
    color: #93c5fd;
    font: 700 0.8rem / 1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  .state-chip {
    padding: 0.15rem 0.5rem;
    border-radius: var(--md-sys-shape-corner-full);
    font: 700 0.7rem / 1.2 system-ui, sans-serif;
    letter-spacing: 0.04em;
    background: var(--md-sys-color-surface-container);
    color: var(--md-sys-color-on-surface-variant);
  }
  .state-chip[data-state="live"] {
    background: #dc2626;
    color: #ffffff;
  }
  .state-chip[data-state="armed"] {
    background: #059669;
    color: #ffffff;
  }
  .meta {
    margin: 0;
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-body-small);
  }
  input[type="file"] {
    display: none;
  }
`;
