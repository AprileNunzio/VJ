import { css } from "lit";

export const mixerPageStyles = css`
  :host {
    display: block;
    height: 100%;
    min-height: 0;
  }
  .monitors {
    display: grid;
    gap: var(--vj-space-3);
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @media (max-width: 720px) {
    .monitors {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .monitor-wrap {
    display: grid;
    gap: var(--vj-space-2);
  }
  .monitor-label {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font: var(--md-sys-typescale-label-large);
    letter-spacing: 0.04em;
  }
  .badge {
    padding: 0.15rem 0.6rem;
    border-radius: var(--md-sys-shape-corner-full);
    font: var(--md-sys-typescale-label-small);
    font-weight: 700;
  }
  .badge[data-role="preview"] {
    background: #065f46;
    color: #d1fae5;
  }
  .badge[data-role="program"] {
    background: #991b1b;
    color: #fee2e2;
  }
  .screen {
    position: relative;
    width: 100%;
    max-height: 36vh;
    aspect-ratio: 16 / 9;
    border-radius: var(--md-sys-shape-corner-large);
    background: #000000;
    overflow: hidden;
    outline: 3px solid transparent;
  }
  .screen[data-role="preview"] {
    outline-color: #10b981;
  }
  .screen[data-role="program"] {
    outline-color: #ef4444;
  }
  .screen canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .screen-overlay {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: #ffffff;
    font: var(--md-sys-typescale-title-medium);
    pointer-events: none;
    background: #000000;
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: var(--vj-space-3);
    align-items: center;
  }
  select {
    min-height: var(--vj-touch-target);
    border-radius: var(--md-sys-shape-corner-full);
    border: 1px solid var(--md-sys-color-outline);
    background: var(--md-sys-color-surface-container-highest);
    color: var(--md-sys-color-on-surface);
    padding-inline: var(--vj-space-4);
    font: var(--md-sys-typescale-body-medium);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: var(--vj-space-2);
  }
  .tile {
    all: unset;
    box-sizing: border-box;
    min-height: 4.5rem;
    display: grid;
    place-items: center;
    gap: 0.25rem;
    text-align: center;
    cursor: pointer;
    padding: var(--vj-space-3);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
    font: var(--md-sys-typescale-label-large);
    outline: 3px solid transparent;
    transition: transform 140ms ease, background 140ms ease;
  }
  .tile:hover {
    transform: translateY(-2px);
    background: var(--md-sys-color-surface-container-highest);
  }
  .tile[data-role="preview"] {
    outline-color: #10b981;
  }
  .tile[data-role="program"] {
    background: var(--md-sys-color-error-container);
    color: var(--md-sys-color-on-error-container);
    outline-color: #ef4444;
  }
  .tile:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
  }
  .role-tag {
    font: var(--md-sys-typescale-label-small);
    opacity: 0.85;
  }
  .hint {
    margin: 0;
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-body-small);
  }
`;
