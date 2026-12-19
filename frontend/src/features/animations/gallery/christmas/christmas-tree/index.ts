import { drawGlow, glowSprite } from "../../../engine/glow.ts";
import { pick } from "../../../engine/random.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

interface Point {
  u: number;
  angle: number;
  size: number;
}

interface Bulb {
  u: number;
  angle: number;
  color: string;
  phase: number;
}

const COLORS = ["#ff3b3b", "#ffd84a", "#4aa8ff", "#ff7bd5", "#ffffff"] as const;
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880] as const;

export const christmasTree: AnimationDefinition = {
  id: "christmas-tree",
  name: "Albero di luce",
  category: "christmas",
  description: "Albero fatto di particelle con luci intermittenti e stella luminosa.",
  accent: "#3ddc84",
  create: ({ width, height, random, audio }) => {
    let w = width;
    let h = height;
    let clock = 0;
    let chime = 1.5;
    const green = glowSprite("#1fbf5f");
    const sprites = new Map<string, HTMLCanvasElement>(COLORS.map((color) => [color, glowSprite(color)]));
    const star = glowSprite("#ffe38a");
    const points: Point[] = Array.from({ length: 1100 }, () => ({
      u: Math.sqrt(random()),
      angle: random() * Math.PI * 2,
      size: 2 + random() * 3,
    }));
    const bulbs: Bulb[] = Array.from({ length: 46 }, () => ({
      u: 0.1 + random() * 0.9,
      angle: random() * Math.PI * 2,
      color: pick(random, COLORS),
      phase: random() * 6,
    }));
    const position = (u: number, angle: number, spin: number): [number, number, number] => {
      const treeHeight = h * 0.78;
      const baseRadius = Math.min(w * 0.3, treeHeight * 0.36);
      const radius = baseRadius * u;
      return [w / 2 + Math.cos(angle + spin) * radius, h * 0.9 - treeHeight * (1 - u), Math.sin(angle + spin)];
    };
    return {
      update(dt) {
        clock += dt;
        chime -= dt;
        if (chime <= 0) {
          chime = 2 + random() * 3;
          audio.bell(pick(random, PENTATONIC));
        }
      },
      render(g) {
        g.globalCompositeOperation = "source-over";
        g.globalAlpha = 1;
        g.fillStyle = "#050b14";
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = "lighter";
        const spin = clock * 0.35;
        for (const point of points) {
          const [x, y, depth] = position(point.u, point.angle, spin);
          drawGlow(g, green, x, y, point.size * 3, 0.18 + (depth + 1) * 0.12);
        }
        for (const bulb of bulbs) {
          const [x, y, depth] = position(bulb.u, bulb.angle, spin);
          const sprite = sprites.get(bulb.color) ?? green;
          const blink = 0.35 + 0.65 * Math.abs(Math.sin(clock * 2 + bulb.phase));
          drawGlow(g, sprite, x, y, 12 + (depth + 1) * 4, blink);
        }
        const pulse = 1 + Math.sin(clock * 3) * 0.15;
        drawGlow(g, star, w / 2, h * 0.12, h * 0.09 * pulse, 0.95);
        g.globalAlpha = 1;
        g.globalCompositeOperation = "source-over";
      },
      resize(nw, nh) {
        w = nw;
        h = nh;
      },
      dispose() {
        points.length = 0;
      },
    };
  },
};
