import { bokehSprite, drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const HUES = [38, 0, 145, 205, 305] as const;
const ROWS = 4;
const BULBS_PER_ROW = 16;

export const stringLights: AnimationDefinition = {
  id: "string-lights",
  name: "Ghirlande di luci",
  category: "christmas",
  description: "Festoni di lampadine in vetro con filamento, bokeh e chase caldo.",
  accent: "#ffd84a",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let lastStep = -1;
    const sprites = HUES.map((hue) => glowSprite(hsl(hue, 100, 62), 128));
    const bokehSprites = HUES.map((hue) => bokehSprite(hsl(hue, 95, 65), 128));
    const bgBokeh = Array.from({ length: 24 }, (_, i) => ({
      x: random(),
      y: random(),
      r: 0.04 + random() * 0.09,
      idx: i % HUES.length,
      phase: random() * Math.PI * 2,
    }));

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
        const bg = g.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        bg.addColorStop(0, "#1a1118");
        bg.addColorStop(0.6, "#0b0710");
        bg.addColorStop(1, "#040207");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        for (const b of bgBokeh) {
          const pulse = 0.08 + 0.07 * Math.sin(clock * 0.9 + b.phase);
          drawGlow(g, bokehSprites[b.idx] ?? bokehSprites[0]!, b.x * w, b.y * h, Math.min(w, h) * b.r, pulse);
        }

        for (let row = 0; row < ROWS; row++) {
          const baseY = (h / (ROWS + 1)) * (row + 1) - h * 0.03;
          const sag = h * 0.068;
          g.globalCompositeOperation = "source-over";
          g.strokeStyle = "#1d1b22";
          g.lineWidth = Math.max(2, h * 0.004);
          g.beginPath();
          for (let i = 0; i <= 80; i++) {
            const t = i / 80;
            const x = t * w;
            const y = baseY + Math.sin(t * Math.PI * 3) * sag;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.stroke();

          g.strokeStyle = "rgba(255,232,190,0.14)";
          g.lineWidth = 1;
          g.stroke();

          for (let i = 0; i < BULBS_PER_ROW; i++) {
            const t = (i + 0.5) / BULBS_PER_ROW;
            const x = t * w;
            const wireY = baseY + Math.sin(t * Math.PI * 3) * sag;
            const bulbY = wireY + h * 0.022;
            const bulbR = Math.max(6, Math.min(w, h) * 0.015);
            const idx = (i + row) % HUES.length;
            const hue = HUES[idx] ?? 38;
            const wave = 0.5 + 0.5 * Math.sin(clock * 3.4 - i * 0.55 - row * 1.1);
            const chase = (Math.floor(clock * 4) + i + row * 3) % HUES.length === idx ? 1 : 0;
            const intensity = Math.min(1, 0.28 + wave * 0.48 + chase * 0.45);

            g.globalCompositeOperation = "source-over";
            g.fillStyle = "#3b3532";
            g.fillRect(x - bulbR * 0.36, wireY + 1, bulbR * 0.72, bulbR * 0.9);

            g.globalCompositeOperation = "lighter";
            const sprite = sprites[idx] ?? sprites[0]!;
            drawGlow(g, sprite, x, bulbY, bulbR * (3.8 + intensity * 2.2), intensity * 0.85);

            g.globalCompositeOperation = "source-over";
            const glass = g.createRadialGradient(x - bulbR * 0.25, bulbY - bulbR * 0.25, bulbR * 0.1, x, bulbY, bulbR);
            glass.addColorStop(0, `hsla(${hue},100%,${72 + intensity * 24}%,1)`);
            glass.addColorStop(0.65, `hsla(${hue},100%,${36 + intensity * 26}%,0.92)`);
            glass.addColorStop(1, `hsla(${hue},90%,18%,0.9)`);
            g.fillStyle = glass;
            g.beginPath();
            g.arc(x, bulbY, bulbR, 0, Math.PI * 2);
            g.fill();

            g.fillStyle = "rgba(255,255,255,0.68)";
            g.beginPath();
            g.arc(x - bulbR * 0.32, bulbY - bulbR * 0.32, bulbR * 0.24, 0, Math.PI * 2);
            g.fill();

            if (intensity > 0.88) {
              drawStarburst(g, x, bulbY, bulbR * 2.4, hsl(hue, 100, 82), (intensity - 0.7) * 1.4, 4);
            }
          }
        }

        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.025);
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
