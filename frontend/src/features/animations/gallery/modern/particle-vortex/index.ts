import { drawAnamorphicFlare, drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Particle {
  angle: number;
  prevAngle: number;
  radius: number;
  speed: number;
  hue: number;
  arm: number;
  size: number;
}

export const particleVortex: AnimationDefinition = {
  id: "particle-vortex",
  name: "Vortice di particelle",
  category: "modern",
  description: "Galassia a spirale con scie orbitali, nebulosa e nucleo luminoso.",
  accent: "#b388ff",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const sprites = Array.from({ length: 24 }, (_, i) => glowSprite(hsl(i * 15, 100, 64), 48));
    const nebula = glowSprite("#6a3dff", 128);
    const particles: Particle[] = Array.from({ length: 1900 }, (_, i) => {
      const radius = Math.pow(random(), 0.62);
      const arm = i % 3;
      const angle = (arm * Math.PI * 2) / 3 + (random() - 0.5) * 0.9;
      return {
        angle,
        prevAngle: angle,
        radius,
        speed: 0.36 + (1 - radius) * 1.9,
        hue: radius * 240 + arm * 24,
        arm,
        size: 1.4 + (1 - radius * 0.4) * 3.2,
      };
    });

    return {
      update(dt) {
        clock += dt;
        for (const p of particles) {
          p.prevAngle = p.angle;
          p.angle += p.speed * dt;
        }
      },
      render(g) {
        fadeFrame(g, w, h, 0.16, "2,3,10");
        const cx = w / 2;
        const cy = h / 2;
        const reach = Math.min(w, h) * 0.49;

        g.globalCompositeOperation = "lighter";
        drawGlow(g, nebula, cx, cy, reach * 0.95, 0.12);

        g.lineCap = "round";
        for (const p of particles) {
          const warp = 1 + Math.sin(clock * 0.8 + p.radius * 6.5) * 0.06;
          const r = p.radius * reach * warp;
          const a = p.angle + p.radius * 5.2;
          const pa = p.prevAngle + p.radius * 5.2;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r * 0.6;
          const px = cx + Math.cos(pa) * r;
          const py = cy + Math.sin(pa) * r * 0.6;
          const hue = (((p.hue + clock * 26) % 360) + 360) % 360;
          const bucket = Math.floor(hue / 15);
          const alpha = 0.28 + (1 - p.radius) * 0.62;

          g.globalAlpha = alpha * 0.78;
          g.strokeStyle = hsl(hue, 100, 74);
          g.lineWidth = Math.max(0.8, p.size * 0.52);
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(x, y);
          g.stroke();

          const sprite = sprites[bucket];
          if (sprite) drawGlow(g, sprite, x, y, p.size * 1.9, alpha * 0.68);
        }

        drawAnamorphicFlare(g, cx, cy, Math.min(w, h) * 0.15, "#c49bff", 0.78);
        drawVignette(g, w, h, 0.58);
        drawFilmGrain(g, w, h, clock, 0.024);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        particles.length = 0;
      },
    };
  },
};
