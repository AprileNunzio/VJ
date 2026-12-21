import { bokehSprite, drawFilmGrain, drawRidgeSilhouette, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Flake {
  x: number;
  y: number;
  depth: number;
  radius: number;
  fall: number;
  sway: number;
  phase: number;
  angle: number;
  spin: number;
}

const drawCrystal = (g: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number, alpha: number): void => {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.globalAlpha = alpha;
  g.strokeStyle = "#eaf6ff";
  g.lineWidth = Math.max(0.8, r * 0.11);
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    g.rotate(Math.PI / 3);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.moveTo(0, -r * 0.56);
    g.lineTo(-r * 0.24, -r * 0.78);
    g.moveTo(0, -r * 0.56);
    g.lineTo(r * 0.24, -r * 0.78);
    g.stroke();
  }
  g.restore();
};

export const snowfall: AnimationDefinition = {
  id: "snowfall",
  name: "Nevicata",
  category: "christmas",
  description: "Fiocchi cristallini e bokeh su tre piani di profondità al chiaro di luna.",
  accent: "#bfe3ff",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const dustSprite = glowSprite("#cde6ff", 64);
    const bokeh = bokehSprite("#bfe3ff", 128);
    const moonGlow = glowSprite("#dceeff", 128);
    const spawn = (anywhere: boolean): Flake => {
      const depth = random();
      const foreground = depth > 0.86;
      return {
        x: random() * w,
        y: anywhere ? random() * h : -24,
        depth,
        radius: foreground ? 10 + random() * 14 : 1.5 + depth * 5.2,
        fall: foreground ? 120 + random() * 90 : 22 + depth * 78,
        sway: 8 + depth * 28,
        phase: random() * Math.PI * 2,
        angle: random() * Math.PI * 2,
        spin: (random() - 0.5) * 1.4,
      };
    };
    let flakes = Array.from({ length: 340 }, () => spawn(true));
    return {
      update(dt) {
        clock += dt;
        const wind = Math.sin(clock * 0.28) * 26 + Math.sin(clock * 0.71) * 10;
        flakes = flakes.map((f) => {
          const y = f.y + f.fall * dt;
          if (y > h + 30) return spawn(false);
          const x = (f.x + (Math.sin(clock * 1.1 + f.phase) * f.sway + wind * (0.4 + f.depth)) * dt + w) % w;
          return { ...f, x, y, angle: f.angle + f.spin * dt };
        });
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, "#030b18");
        sky.addColorStop(0.55, "#0d2440");
        sky.addColorStop(1, "#18395e");
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);

        g.globalCompositeOperation = "lighter";
        drawGlow(g, moonGlow, w * 0.78, h * 0.22, Math.min(w, h) * 0.36, 0.34);

        for (const f of flakes) {
          if (f.depth <= 0.52) {
            drawGlow(g, dustSprite, f.x, f.y, f.radius * 2.1, 0.26 + f.depth * 0.5);
          } else if (f.depth <= 0.86) {
            drawGlow(g, dustSprite, f.x, f.y, f.radius * 2.4, 0.28);
            drawCrystal(g, f.x, f.y, f.radius * 1.4, f.angle, 0.72);
          } else {
            drawGlow(g, bokeh, f.x, f.y, f.radius * 1.6, 0.36);
          }
        }

        g.globalCompositeOperation = "source-over";
        drawRidgeSilhouette(g, w, h, h * 0.9, h * 0.11, "#08182b", 1.1);
        drawRidgeSilhouette(g, w, h, h * 0.95, h * 0.06, "#030a14", 3.4);

        drawVignette(g, w, h, 0.52);
        drawFilmGrain(g, w, h, clock, 0.024);
        g.globalAlpha = 1;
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
