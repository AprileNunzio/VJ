import { css } from "lit";

export const sidebarStyles = css`
    :host {
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      gap: var(--vj-space-2);
      min-height: 0;
    }
    .search {
      --vj-icon-size: 0.9375rem;
      position: relative;
      display: grid;
      align-items: center;
      color: var(--md-sys-color-on-surface-variant);
    }
    .search vj-icon {
      position: absolute;
      inset-inline-start: var(--vj-space-3);
      pointer-events: none;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      min-height: var(--vj-field-height);
      padding-inline: 2.25rem var(--vj-space-3);
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-medium);
      background: var(--md-sys-color-surface-container-high);
      color: var(--md-sys-color-on-surface);
      font: var(--md-sys-typescale-body-medium);
    }
    input:focus-visible,
    a:focus-visible {
      outline: 3px solid var(--md-sys-color-primary);
      outline-offset: 1px;
    }
    .lists {
      display: grid;
      align-content: start;
      gap: var(--vj-space-3);
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    section {
      display: grid;
      gap: 2px;
    }
    .heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--vj-space-1) var(--vj-space-2);
    }
    h2 {
      --vj-icon-size: 0.875rem;
      display: inline-flex;
      align-items: center;
      gap: var(--vj-space-2);
      margin: 0;
      font: var(--md-sys-typescale-label-medium);
      color: var(--md-sys-color-on-surface-variant);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .add {
      --vj-icon-size: 0.875rem;
      display: inline-grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      border: 1px solid var(--md-sys-color-outline-variant);
      border-radius: var(--md-sys-shape-corner-small);
      color: var(--md-sys-color-primary);
      font: var(--md-sys-typescale-label-large);
      text-decoration: none;
    }
    .add:hover {
      background: var(--md-sys-color-surface-container-highest);
    }
    .item {
      position: relative;
      display: grid;
      grid-template-columns: 2rem minmax(0, 1fr);
      align-items: center;
      gap: var(--vj-space-2);
      padding: var(--vj-space-2);
      border: 1px solid transparent;
      border-radius: var(--md-sys-shape-corner-medium);
      color: var(--md-sys-color-on-surface);
      text-decoration: none;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    .item:hover {
      background: var(--md-sys-color-surface-container-high);
    }
    .item[aria-current="page"] {
      background: var(--md-sys-color-primary-container);
      border-color: color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent);
    }
    .tile {
      --vj-icon-size: 1rem;
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      border-radius: var(--md-sys-shape-corner-small);
      background: var(--md-sys-color-surface-container-highest);
      color: var(--md-sys-color-on-surface-variant);
    }
    .tile.projector {
      color: var(--md-sys-color-secondary);
    }
    .tile.group {
      color: var(--md-sys-color-primary);
    }
    .tile.light {
      position: relative;
      overflow: hidden;
    }
    .tile.light::after {
      content: "";
      position: absolute;
      inset: auto 0.25rem 0.1875rem;
      height: 0.1875rem;
      border-radius: 1px;
      background: var(--lamp);
      box-shadow: 0 0 0.5rem var(--lamp);
    }
    .text {
      display: grid;
      min-width: 0;
    }
    strong {
      font: var(--md-sys-typescale-label-large);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    small {
      font: var(--md-sys-typescale-mono);
      font-size: 0.75rem;
      color: var(--md-sys-color-on-surface-variant);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .item[aria-current="page"] small {
      color: inherit;
    }
    p {
      margin: 0;
      padding: var(--vj-space-1) var(--vj-space-2);
      font: var(--md-sys-typescale-body-medium);
      color: var(--md-sys-color-on-surface-variant);
    }
    p a {
      color: var(--md-sys-color-primary);
    }
  `;
