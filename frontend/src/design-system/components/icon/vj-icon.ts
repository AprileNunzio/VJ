import { LitElement, css } from "lit";
import type { IconNode } from "lucide";

const SVG_NS = "http://www.w3.org/2000/svg";

const build = (node: IconNode): SVGSVGElement => {
  const root = document.createElementNS(SVG_NS, "svg");
  root.setAttribute("viewBox", "0 0 24 24");
  root.setAttribute("fill", "none");
  root.setAttribute("stroke", "currentColor");
  root.setAttribute("stroke-width", "2");
  root.setAttribute("stroke-linecap", "round");
  root.setAttribute("stroke-linejoin", "round");
  root.setAttribute("aria-hidden", "true");
  node.forEach(([tag, attributes]) => {
    const child = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => child.setAttribute(key, String(value)));
    root.append(child);
  });
  return root;
};

export class VjIcon extends LitElement {
  static override properties = {
    icon: { attribute: false },
  };

  static override styles = css`
    :host {
      display: inline-grid;
      place-items: center;
      width: var(--vj-icon-size, 1.125rem);
      height: var(--vj-icon-size, 1.125rem);
      flex: none;
    }
    svg {
      width: 100%;
      height: 100%;
    }
  `;

  declare icon: IconNode | undefined;

  constructor() {
    super();
    this.icon = undefined;
  }

  override render() {
    return this.icon ? build(this.icon) : null;
  }
}

customElements.define("vj-icon", VjIcon);

declare global {
  interface HTMLElementTagNameMap {
    "vj-icon": VjIcon;
  }
}
