import { css } from "lit";

export const areaStyles = css`
  :host {
    display: grid;
    gap: var(--vj-space-3);
    min-height: 100%;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto minmax(0, 1fr);
    align-content: start;
  }
  header,
  vj-scene-bar {
    grid-column: 1 / -1;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--vj-space-3);
  }
  header h1 {
    --vj-icon-size: 1.125rem;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-2);
    margin: 0;
    font: var(--md-sys-typescale-headline-small);
  }
  header a {
    --vj-icon-size: 0.875rem;
    display: inline-flex;
    align-items: center;
    gap: var(--vj-space-1);
    min-height: var(--vj-control-height);
    padding-inline: var(--vj-space-3);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-medium);
    color: var(--md-sys-color-on-surface-variant);
    font: var(--md-sys-typescale-label-large);
    text-decoration: none;
  }
  header a:hover {
    background: var(--md-sys-color-surface-container-high);
    color: var(--md-sys-color-on-surface);
  }
  header a:focus-visible,
  .back:focus-visible {
    outline: 3px solid var(--md-sys-color-primary);
    outline-offset: 2px;
  }
  aside,
  .inspector {
    min-height: 0;
    padding: var(--vj-space-3);
    border: 1px solid var(--md-sys-color-outline-variant);
    border-radius: var(--md-sys-shape-corner-large);
    background: var(--md-sys-color-surface-container-low);
  }
  aside {
    display: grid;
  }
  .inspector {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: var(--vj-space-2);
  }
  .back {
    justify-self: start;
    color: var(--md-sys-color-primary);
    font: var(--md-sys-typescale-label-large);
    text-decoration: none;
  }
  .welcome {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: var(--vj-space-2);
    text-align: center;
    color: var(--md-sys-color-on-surface-variant);
  }
  .welcome h2 {
    margin: 0;
    font: var(--md-sys-typescale-title-large);
    color: var(--md-sys-color-on-surface);
  }
  .welcome p {
    margin: 0;
    max-width: 42ch;
  }
  .new {
    display: grid;
    align-content: start;
    gap: var(--vj-space-3);
    max-width: 48rem;
  }
  .new h2 {
    margin: 0;
    font: var(--md-sys-typescale-title-large);
  }
  .new p {
    margin: 0;
    color: var(--md-sys-color-on-surface-variant);
  }
  :host([detail]) aside,
  :host(:not([detail])) .inspector {
    display: none;
  }
  @media (min-width: 840px) {
    :host {
      height: 100%;
      min-height: 0;
      grid-template-columns: var(--vj-nav-width) minmax(0, 1fr);
    }
    :host([detail]) aside,
    :host(:not([detail])) .inspector {
      display: grid;
    }
    .inspector {
      overflow: auto;
      overscroll-behavior: contain;
      grid-template-rows: minmax(0, 1fr);
    }
    .back {
      display: none;
    }
  }
`;
