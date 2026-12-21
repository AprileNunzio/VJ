import { drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const LINES = 11;
const SAMPLES = 160;

export const plasmaWaves: AnimationDefinition = {
  id: "plasma-waves",
  name: "Onde al plasma",
  category: "modern",
  description: "Nastri di luce al plasma multi-passaggio con alone e nucleo bianco.",
  accent: "#ff3cac",
  create: ({ width, height }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const auraA = glowSprite("#ff2e97", 128);
    const auraB = glowSprite("#2e9bff", 128);

    return {
      update(dt) {
        clock += dt;
      },
      render(g) {
        fadeFrame(g, w, h, 0.2, "4,2,12");
        g.globalCompositeOperation = "lighter";

        drawGlow(g, auraA, w * (0.3 + Math.sin(clock * 0.25) * 0.1), h * 0.5, Math.min(w, h) * 0.65, 0.12);
        drawGlow(g, auraB, w * (0.7 + Math.cos(clock * 0.22) * 0.1), h * 0.5, Math.min(w, h) * 0.65, 0.12);

        g.lineCap = "round";
        g.lineJoin = "round";

        for (let line = 0; line < LINES; line++) {
          const t = line / LINES;
          const hue = 290 + t * 135 + clock * 26;
          const phaseOffset = t * 4.2;
          const speed = 0.72 + t * 0.62;
          const amp1 = h * (0.14 + Math.sin(clock * 0.5 + t * 3) * 0.04);
          const amp2 = h * 0.065 * (0.8 + t * 0.7);
          const pts: Array<[number, number]> = [];

          for (let i = 0; i <= SAMPLES; i++) {
            const p = i / SAMPLES;
            const envelope = Math.sin(p * Math.PI);
            const x = p * w;
            const y =
              h / 2 +
              (Math.sin(p * 6.4 + clock * speed + phaseOffset) * amp1 +
                Math.sin(p * 15.2 - clock * 1.25 + t * 8.5) * amp2) *
                (0.25 + envelope * 0.75);
            pts.push([x, y]);
          }

          g.beginPath();
          for (let i = 0; i < pts.length; i++) {
            const pt = pts[i]!;
            if (i === 0) g.moveTo(pt[0], pt[1]);
            else g.lineTo(pt[0], pt[1]);
          }

          g.globalAlpha = 0.16;
          g.strokeStyle = hsl(hue, 100, 56);
          g.lineWidth = Math.max(10, h * 0.022);
          g.stroke();

          g.globalAlpha = 0.34;
          g.strokeStyle = hsl(hue, 100, 62);
          g.lineWidth = Math.max(4.5, h * 0.0085);
          g.stroke();

          g.globalAlpha = 0.92;
          g.strokeStyle = hsl(hue, 100, 74);
          g.lineWidth = Math.max(1.8, h * 0.003);
          g.stroke();

          g.globalAlpha = 0.78;
          g.strokeStyle = "#ffffff";
          g.lineWidth = Math.max(0.8, h * 0.0012);
          g.stroke();
        }

        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.024);
        g.globalAlpha = 1;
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
