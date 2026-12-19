import { drawGlow, fadeFrame, glowSprite, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Particle {
  angle: number;
  radius: number;
  speed: number;
  hue: number;
}

export const particleVortex: AnimationDefinition = {
  id: "particle-vortex",
  name: "Vortice di particelle",
  category: "modern",
  description: "Migliaia di particelle che orbitano in una spirale colorata.",
  accent: "#b388ff",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const sprites = Array.from({ length: 24 }, (_, i) => glowSprite(hsl(i * 15, 100, 62), 32));
    const particles: Particle[] = Array.from({ length: 1400 }, () => {
      const radius = Math.sqrt(random());
      return { angle: random() * Math.PI * 2, radius, speed: 0.4 + (1 - radius) * 1.6, hue: radius * 260 };
    });
    return {
      update(dt) {
        clock += dt;
        for (const p of particles) p.angle += p.speed * dt;
      },
      render(g) {
        fadeFrame(g, w, h, 0.18);
        g.globalCompositeOperation = "lighter";
        const reach = Math.min(w, h) * 0.48;
        for (const p of particles) {
          const warp = 1 + Math.sin(clock * 0.8 + p.radius * 7) * 0.08;
          const x = w / 2 + Math.cos(p.angle + p.radius * 5) * p.radius * reach * warp;
          const y = h / 2 + Math.sin(p.angle + p.radius * 5) * p.radius * reach * 0.62 * warp;
          const bucket = Math.floor((((p.hue + clock * 30) % 360) + 360) % 360 / 15);
          const sprite = sprites[bucket];
          if (sprite) drawGlow(g, sprite, x, y, 6, 0.6);
        }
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
