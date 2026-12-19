import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Flake {
  x: number;
  y: number;
  radius: number;
  fall: number;
  sway: number;
  phase: number;
}

export const snowfall: AnimationDefinition = {
  id: "snowfall",
  name: "Nevicata",
  category: "christmas",
  description: "Fiocchi su tre livelli di profondità con vento morbido.",
  accent: "#bfe3ff",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const sprite = glowSprite("#cfe8ff");
    const spawn = (anywhere: boolean): Flake => {
      const depth = random();
      return {
        x: random() * w,
        y: anywhere ? random() * h : -10,
        radius: 1.5 + depth * 5,
        fall: 25 + depth * 90,
        sway: 6 + depth * 22,
        phase: random() * Math.PI * 2,
      };
    };
    let flakes = Array.from({ length: 260 }, () => spawn(true));
    return {
      update(dt) {
        clock += dt;
        const wind = Math.sin(clock * 0.3) * 18;
        flakes = flakes.map((flake) => {
          const next = {
            ...flake,
            y: flake.y + flake.fall * dt,
            x: flake.x + (Math.sin(clock + flake.phase) * flake.sway + wind) * dt,
          };
          return next.y > h + 10 ? spawn(false) : { ...next, x: (next.x + w) % w };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#04101f");
        sky.addColorStop(1, "#14304f");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        for (const flake of flakes) drawGlow(g, sprite, flake.x, flake.y, flake.radius * 2.4, 0.35 + flake.radius / 10);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        flakes = [];
      },
    };
  },
};

