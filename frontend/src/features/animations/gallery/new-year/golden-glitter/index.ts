import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Glint {
  x: number;
  y: number;
  size: number;
  fall: number;
  phase: number;
  rate: number;
}

export const goldenGlitter: AnimationDefinition = {
  id: "golden-glitter",
  name: "Pioggia d'oro",
  category: "newYear",
  description: "Scintillii dorati a quattro punte che cadono con riflessi intermittenti.",
  accent: "#ffcf56",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const halo = glowSprite("#ffb703", 48);
    const spawn = (anywhere: boolean): Glint => ({
      x: random() * w,
      y: anywhere ? random() * h : -10,
      size: range(random, 4, 16),
      fall: range(random, 30, 140),
      phase: random() * 6,
      rate: range(random, 2, 7),
    });
    let glints = Array.from({ length: 240 }, () => spawn(true));
    return {
      update(dt) {
        clock += dt;
        glints = glints.map((glint) => {
          const y = glint.y + glint.fall * dt;
          return y > h + 20 ? spawn(false) : { ...glint, y };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#0b0804";
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const s of glints) {
          const flash = Math.max(0, Math.sin(clock * s.rate + s.phase));
          drawGlow(g, halo, s.x, s.y, s.size * 2, 0.12 + flash * 0.4);
          g.globalAlpha = flash;
          g.fillStyle = "#fff1b8";
          g.beginPath();
          g.moveTo(s.x, s.y - s.size);
          g.quadraticCurveTo(s.x, s.y, s.x + s.size, s.y);
          g.quadraticCurveTo(s.x, s.y, s.x, s.y + s.size);
          g.quadraticCurveTo(s.x, s.y, s.x - s.size, s.y);
          g.quadraticCurveTo(s.x, s.y, s.x, s.y - s.size);
          g.fill();
        }
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        glints = [];
      },
    };
  },
};
