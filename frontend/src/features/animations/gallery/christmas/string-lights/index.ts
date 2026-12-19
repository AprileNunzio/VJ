import { drawGlow, glowSprite, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const HUES = [0, 45, 130, 205, 300] as const;
const ROWS = 4;
const BULBS_PER_ROW = 18;

export const stringLights: AnimationDefinition = {
  id: "string-lights",
  name: "Ghirlande di luci",
  category: "christmas",
  description: "Festoni di lampadine che si rincorrono con effetto chase.",
  accent: "#ffd84a",
  create: ({ width, height, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let lastStep = -1;
    const sprites = HUES.map((hue) => glowSprite(hsl(hue, 100, 60)));
    return {
      update(dt) {
        clock += dt;
        const step = Math.floor(clock * 4);
        if (step !== lastStep && step % 16 === 0) audio.bell(659.25);
        lastStep = step;
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#0a0710";
        g.fillRect(0, 0, w, h);
        for (let row = 0; row < ROWS; row++) {
          const baseY = (h / (ROWS + 1)) * (row + 1) - h * 0.05;
          const sag = h * 0.07;
          g.strokeStyle = "#2a2a2a";
          g.lineWidth = 2;
          g.beginPath();
          for (let i = 0; i <= 60; i++) {
            const t = i / 60;
            const x = t * w;
            const y = baseY + Math.sin(t * Math.PI * 3) * sag;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
          g.globalCompositeOperation = "lighter";
          for (let i = 0; i < BULBS_PER_ROW; i++) {
            const t = (i + 0.5) / BULBS_PER_ROW;
            const x = t * w;
            const y = baseY + Math.sin(t * Math.PI * 3) * sag + 10;
            const index = (i + row) % HUES.length;
            const active = (Math.floor(clock * 4) + i + row * 3) % HUES.length === index ? 1 : 0.28;
            drawGlow(g, sprites[index] ?? glowSprite("#fff"), x, y, h * 0.045, active);
          }
          g.globalAlpha = 1;
          g.globalCompositeOperation = "source-over";
        }
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {},
    };
  },
};
