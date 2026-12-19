import { fadeFrame, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const RINGS = 22;
const SIDES = 6;

export const neonTunnel: AnimationDefinition = {
  id: "neon-tunnel",
  name: "Tunnel al neon",
  category: "modern",
  description: "Esagoni al neon in prospettiva che ruotano e cambiano colore.",
  accent: "#00e5ff",
  create: ({ width, height }) => {
    let w = width;
    let h = height;
    let clock = 0;
    return {
      update(dt) {
        clock += dt;
      },
      render(g) {
        fadeFrame(g, w, h, 0.35);
        g.globalCompositeOperation = "lighter";
        g.lineWidth = 3;
        const reach = Math.hypot(w, h) * 0.65;
        for (let i = 0; i < RINGS; i++) {
          const depth = ((i / RINGS + clock * 0.18) % 1 + 1) % 1;
          const radius = reach * depth * depth;
          const rotation = clock * 0.4 + depth * 1.6;
          g.strokeStyle = hsl(clock * 40 + depth * 220, 100, 60, Math.min(1, depth * 1.6));
          g.beginPath();
          for (let s = 0; s <= SIDES; s++) {
            const angle = rotation + (s / SIDES) * Math.PI * 2;
            const x = w / 2 + Math.cos(angle) * radius;
            const y = h / 2 + Math.sin(angle) * radius;
            if (s === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {},
    };
  },
};
