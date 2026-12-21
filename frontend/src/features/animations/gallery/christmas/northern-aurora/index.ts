import { drawFilmGrain, drawRidgeSilhouette, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Curtain {
  readonly baseHue: number;
  readonly topHue: number;
  readonly offset: number;
  readonly speed: number;
  readonly amp: number;
  readonly freq: number;
  readonly opacity: number;
  readonly heightScale: number;
}

const CURTAINS: readonly Curtain[] = [
  { baseHue: 148, topHue: 278, offset: 0.24, speed: 0.21, amp: 0.085, freq: 5.2, opacity: 0.48, heightScale: 0.34 },
  { baseHue: 168, topHue: 296, offset: 0.31, speed: 0.16, amp: 0.072, freq: 6.4, opacity: 0.42, heightScale: 0.3 },
  { baseHue: 136, topHue: 252, offset: 0.19, speed: 0.13, amp: 0.06, freq: 4.1, opacity: 0.34, heightScale: 0.38 },
];

export const northernAurora: AnimationDefinition = {
  id: "northern-aurora",
  name: "Aurora boreale",
  category: "christmas",
  description: "Cortine di luce volumetriche su cielo stellato e creste alpine.",
  accent: "#5dffb0",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const starWarm = glowSprite("#ffe8c8", 48);
    const starCool = glowSprite("#c9e4ff", 48);
    const stars = Array.from({ length: 240 }, () => ({
      x: random(),
      y: Math.pow(random(), 1.25) * 0.72,
      size: 1.5 + Math.pow(random(), 3) * 6.5,
      phase: random() * Math.PI * 2,
      rate: 0.9 + random() * 2.1,
      warm: random() < 0.28,
      hero: random() < 0.055,
    }));
    return {
      update(dt) {
        clock += dt;
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#01040c");
        sky.addColorStop(0.45, "#041224");
        sky.addColorStop(0.78, "#082336");
        sky.addColorStop(1, "#020810");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);

        const horizonGlow = g.createRadialGradient(w * 0.5, h * 0.78, 0, w * 0.5, h * 0.78, Math.max(w, h) * 0.65);
        horizonGlow.addColorStop(0, "rgba(42, 196, 152, 0.14)");
        horizonGlow.addColorStop(0.45, "rgba(118, 72, 198, 0.08)");
        horizonGlow.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = horizonGlow;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        for (const s of stars) {
          const sx = s.x * w;
          const sy = s.y * h;
          const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(clock * s.rate + s.phase), 2);
          drawGlow(g, s.warm ? starWarm : starCool, sx, sy, s.size, twinkle * 0.85);
          if (s.hero && twinkle > 0.72) {
            drawStarburst(g, sx, sy, s.size * 2.1, s.warm ? "#ffe4b5" : "#cfe9ff", twinkle * 0.65, 4);
          }
        }

        const step = Math.max(2, Math.round(w / 260));
        for (const band of CURTAINS) {
          for (let x = 0; x < w; x += step) {
            const t = x / w;
            const wave1 = Math.sin(t * band.freq + clock * band.speed * 3.1);
            const wave2 = Math.sin(t * band.freq * 2.35 - clock * band.speed * 4.4) * 0.45;
            const wave3 = Math.sin(t * 17.0 + clock * band.speed * 5.8) * 0.18;
            const envelope = Math.sin(t * Math.PI);
            const curtainTop = h * (band.offset + (wave1 + wave2 + wave3) * band.amp);
            const curtainH = h * band.heightScale * (0.65 + 0.35 * Math.sin(t * 7.5 + clock * band.speed * 2.7));
            const ray = 0.38 + 0.62 * Math.pow(0.5 + 0.5 * Math.sin(t * 72 + clock * 1.4 + wave1 * 3), 2);
            const alpha = band.opacity * envelope * ray;
            if (alpha < 0.01) continue;
            const grad = g.createLinearGradient(x, curtainTop, x, curtainTop + curtainH);
            grad.addColorStop(0, `hsla(${band.topHue},95%,62%,0)`);
            grad.addColorStop(0.28, `hsla(${band.topHue},90%,58%,${(alpha * 0.32).toFixed(3)})`);
            grad.addColorStop(0.72, `hsla(${band.baseHue},100%,62%,${(alpha * 0.85).toFixed(3)})`);
            grad.addColorStop(0.88, `hsla(${band.baseHue - 8},100%,76%,${alpha.toFixed(3)})`);
            grad.addColorStop(1, `hsla(${band.baseHue},100%,55%,0)`);
            g.fillStyle = grad;
            g.fillRect(x, curtainTop, step + 0.8, curtainH);
          }
        }

        g.globalCompositeOperation = "source-over";
        drawRidgeSilhouette(g, w, h, h * 0.84, h * 0.14, "#061521", 0.4);
        drawRidgeSilhouette(g, w, h, h * 0.91, h * 0.1, "#02070d", 2.1);

        const reflection = g.createLinearGradient(0, h * 0.82, 0, h);
        reflection.addColorStop(0, "rgba(70, 255, 190, 0.05)");
        reflection.addColorStop(1, "rgba(0,0,0,0.45)");
        g.fillStyle = reflection;
        g.fillRect(0, h * 0.82, w, h * 0.18);

        drawVignette(g, w, h, 0.56);
        drawFilmGrain(g, w, h, clock, 0.028);
        g.globalAlpha = 1;
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {},
    };
  },
};
