import { fadeFrame, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const LINES = 9;
const SAMPLES = 90;

export const plasmaWaves: AnimationDefinition = {
  id: "plasma-waves",
  name: "Onde al plasma",
  category: "modern",
  description: "Linee sinusoidali luminose che si intrecciano in colori elettrici.",
  accent: "#ff3cac",
  create: ({ width, height }) => {
    let w = width;
    let h = height;
    let clock = 0;
    return {
      update(dt) {
        clock += dt;
      },
      render(g) {
        fadeFrame(g, w, h, 0.22);
        g.globalCompositeOperation = "lighter";
        g.lineWidth = 3;
        for (let line = 0; line < LINES; line++) {
          const t = line / LINES;
          g.strokeStyle = hsl(300 + t * 120 + clock * 25, 100, 60, 0.85);
          g.shadowColor = g.strokeStyle;
          g.shadowBlur = 14;
          g.beginPath();
          for (let i = 0; i <= SAMPLES; i++) {
            const x = (i / SAMPLES) * w;
            const phase = i / SAMPLES;
            const y =
              h / 2 +
              Math.sin(phase * 7 + clock * (0.8 + t) + t * 4) * h * 0.18 +
              Math.sin(phase * 17 - clock * 1.3 + t * 9) * h * 0.06 * (1 + t);
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();
        }
        g.shadowBlur = 0;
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
