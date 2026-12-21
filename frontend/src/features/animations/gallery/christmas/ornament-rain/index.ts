import { drawFilmGrain, drawStarburst, drawVignette } from "../../../engine/cinema.ts";
import { drawGlow, glowSprite, hsl } from "../../../engine/glow.ts";
import { pick, range } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Ornament {
  x: number;
  y: number;
  vy: number;
  radius: number;
  hue: number;
  bounces: number;
}

interface Spark {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  hue: number;
}

interface Flash {
  x: number;
  life: number;
  hue: number;
}

const HUES = [0, 44, 200, 322, 148] as const;
const NOTES = [659.25, 783.99, 880, 987.77, 1174.66] as const;

const drawBauble = (g: CanvasRenderingContext2D, x: number, y: number, r: number, hue: number, alpha: number): void => {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = "#c9a45c";
  g.fillRect(x - r * 0.22, y - r * 1.18, r * 0.44, r * 0.3);
  const sphere = g.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r);
  sphere.addColorStop(0, hsl(hue, 90, 88));
  sphere.addColorStop(0.32, hsl(hue, 100, 58));
  sphere.addColorStop(0.78, hsl(hue, 95, 28));
  sphere.addColorStop(1, hsl(hue, 90, 12));
  g.fillStyle = sphere;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.72)";
  g.beginPath();
  g.ellipse(x - r * 0.3, y - r * 0.34, r * 0.22, r * 0.14, -0.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
};

export const ornamentRain: AnimationDefinition = {
  id: "ornament-rain",
  name: "Pioggia di palline",
  category: "christmas",
  description: "Palline di vetro 3D che rimbalzano su un pavimento a specchio.",
  accent: "#ff6b81",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let spawnTimer = 0;
    let ornaments: Ornament[] = [];
    let sparks: Spark[] = [];
    let flashes: Flash[] = [];
    const sprites = new Map<number, HTMLCanvasElement>(HUES.map((hue) => [hue, glowSprite(hsl(hue, 100, 62), 128)]));

    return {
      update(dt) {
        clock += dt;
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = range(random, 0.2, 0.55);
          ornaments.push({
            x: range(random, w * 0.08, w * 0.92),
            y: -40,
            vy: range(random, 50, 140),
            radius: range(random, 15, 32),
            hue: pick(random, HUES),
            bounces: 0,
          });
        }
        const floor = h * 0.84;
        const survivors: Ornament[] = [];
        for (const o of ornaments) {
          const vy = o.vy + 940 * dt;
          const y = o.y + vy * dt;
          if (y + o.radius >= floor) {
            audio.bell(pick(random, NOTES));
            flashes.push({ x: o.x, life: 1, hue: o.hue });
            for (let i = 0; i < 24; i++) {
              sparks.push({
                x: o.x,
                y: floor,
                px: o.x,
                py: floor,
                vx: range(random, -280, 280),
                vy: range(random, -420, -80),
                life: 1,
                hue: o.hue,
              });
            }
            if (o.bounces < 2) survivors.push({ ...o, y: floor - o.radius, vy: -vy * 0.58, bounces: o.bounces + 1 });
          } else {
            survivors.push({ ...o, y, vy });
          }
        }
        ornaments = survivors;
        sparks = sparks
          .map((s) => ({
            ...s,
            px: s.x,
            py: s.y,
            x: s.x + s.vx * dt,
            y: s.y + s.vy * dt,
            vx: s.vx * 0.985,
            vy: s.vy + 680 * dt,
            life: s.life - dt * 1.15,
          }))
          .filter((s) => s.life > 0);
        flashes = flashes.map((f) => ({ ...f, life: f.life - dt * 2.4 })).filter((f) => f.life > 0);
      },
      render(g) {
        const floor = h * 0.84;
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        const bg = g.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, "#05040d");
        bg.addColorStop(0.84, "#120c22");
        bg.addColorStop(0.841, "#07050e");
        bg.addColorStop(1, "#020206");
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);

        g.strokeStyle = "rgba(255,255,255,0.08)";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, floor);
        g.lineTo(w, floor);
        g.stroke();

        for (const o of ornaments) {
          const dist = Math.max(0, floor - (o.y + o.radius));
          const reflectAlpha = Math.max(0, 0.28 * (1 - dist / (h * 0.5)));
          if (reflectAlpha > 0.01) {
            drawBauble(g, o.x, floor + (floor - o.y), o.radius, o.hue, reflectAlpha);
          }
          g.globalCompositeOperation = "lighter";
          const sprite = sprites.get(o.hue) ?? sprites.get(0)!;
          drawGlow(g, sprite, o.x, o.y, o.radius * 2.6, 0.36);
          g.globalCompositeOperation = "source-over";
          drawBauble(g, o.x, o.y, o.radius, o.hue, 1);
        }

        g.globalCompositeOperation = "lighter";
        for (const f of flashes) {
          const sprite = sprites.get(f.hue) ?? sprites.get(0)!;
          drawGlow(g, sprite, f.x, floor, 90 * (1.2 - f.life * 0.4), f.life * 0.65);
          drawStarburst(g, f.x, floor, 44 * f.life, hsl(f.hue, 100, 82), f.life * 0.8, 4);
        }
        for (const s of sparks) {
          g.globalAlpha = s.life;
          g.strokeStyle = hsl(s.hue, 100, 74);
          g.lineWidth = 2.4 * s.life + 0.6;
          g.lineCap = "round";
          g.beginPath();
          g.moveTo(s.px, s.py);
          g.lineTo(s.x, s.y);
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
      dispose() {
        ornaments = [];
        sparks = [];
        flashes = [];
      },
    };
  },
};
