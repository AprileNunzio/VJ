import { drawAnamorphicFlare, drawFilmGrain, drawVignette } from "../../../engine/cinema.ts";
import { fadeFrame, hsl } from "../../../engine/glow.ts";
import type { AnimationDefinition } from "../../../engine/types.ts";

const RINGS = 26;
const SIDES = 6;

interface WarpStar {
  angle: number;
  depth: number;
  speed: number;
}

export const neonTunnel: AnimationDefinition = {
  id: "neon-tunnel",
  name: "Tunnel al neon",
  category: "modern",
  description: "Tunnel 3D esagonale con binari energetici, warp e flare centrale.",
  accent: "#00e5ff",
  create: ({ width, height, random }) => {
    let w = width;
    let h = height;
    let clock = 0;
    const stars: WarpStar[] = Array.from({ length: 70 }, () => ({
      angle: random() * Math.PI * 2,
      depth: random(),
      speed: 0.35 + random() * 0.55,
    }));

    return {
      update(dt) {
        clock += dt;
        for (const s of stars) {
          s.depth += s.speed * dt;
          if (s.depth > 1) {
            s.depth -= 1;
            s.angle = random() * Math.PI * 2;
          }
        }
      },
      render(g) {
        fadeFrame(g, w, h, 0.28, "2,4,12");
        const cx = w / 2;
        const cy = h / 2;
        const reach = Math.hypot(w, h) * 0.68;

        g.globalCompositeOperation = "lighter";
        g.lineCap = "round";

        for (const s of stars) {
          const r0 = reach * Math.pow(Math.max(0, s.depth - 0.09), 2.2);
          const r1 = reach * Math.pow(s.depth, 2.2);
          g.globalAlpha = Math.min(0.85, s.depth * 1.4);
          g.strokeStyle = hsl(190 + s.depth * 90, 100, 80);
          g.lineWidth = 0.8 + s.depth * 2.2;
          g.beginPath();
          g.moveTo(cx + Math.cos(s.angle) * r0, cy + Math.sin(s.angle) * r0);
          g.lineTo(cx + Math.cos(s.angle) * r1, cy + Math.sin(s.angle) * r1);
          g.stroke();
        }

        const rings: Array<{ depth: number; hue: number; pts: Array<[number, number]> }> = [];
        for (let i = 0; i < RINGS; i++) {
          const depth = ((i / RINGS + clock * 0.2) % 1 + 1) % 1;
          const radius = reach * depth * depth * 1.05;
          const rotation = clock * 0.36 + depth * 1.5;
          const hue = clock * 42 + depth * 210;
          const pts: Array<[number, number]> = [];
          for (let s = 0; s < SIDES; s++) {
            const angle = rotation + (s / SIDES) * Math.PI * 2;
            pts.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
          }
          rings.push({ depth, hue, pts });
        }
        rings.sort((a, b) => a.depth - b.depth);

        for (let r = 1; r < rings.length; r++) {
          const prev = rings[r - 1]!;
          const curr = rings[r]!;
          const alpha = Math.min(0.55, curr.depth * 0.8);
          g.globalAlpha = alpha;
          g.strokeStyle = hsl(curr.hue, 100, 62);
          g.lineWidth = 1 + curr.depth * 2.2;
          for (let s = 0; s < SIDES; s++) {
            const a = prev.pts[s]!;
            const b = curr.pts[s]!;
            g.beginPath();
            g.moveTo(a[0], a[1]);
            g.lineTo(b[0], b[1]);
            g.stroke();
          }
        }

        for (const ring of rings) {
          const alpha = Math.min(1, ring.depth * 1.55);
          g.beginPath();
          for (let s = 0; s <= SIDES; s++) {
            const p = ring.pts[s % SIDES]!;
            if (s === 0) g.moveTo(p[0], p[1]);
            else g.lineTo(p[0], p[1]);
          }
          g.globalAlpha = alpha * 0.32;
          g.strokeStyle = hsl(ring.hue, 100, 58);
          g.lineWidth = 4 + ring.depth * 11;
          g.stroke();

          g.globalAlpha = alpha * 0.92;
          g.strokeStyle = hsl(ring.hue, 100, 74);
          g.lineWidth = 1.4 + ring.depth * 2.8;
          g.stroke();

          g.globalAlpha = alpha * 0.7;
          g.strokeStyle = "#ffffff";
          g.lineWidth = 0.7 + ring.depth * 1.1;
          g.stroke();
        }

        drawAnamorphicFlare(g, cx, cy, Math.min(w, h) * 0.16, hsl(clock * 42 + 190, 100, 68), 0.72);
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
        stars.length = 0;
      },
    };
  },
};
