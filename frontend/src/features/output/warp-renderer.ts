import type { ContentFit, MapPoint, ZoneMapping } from "../animations/show/model.ts";
import { DEFAULT_OUTPUT_PREFS, type OutputColorPrefs } from "./output-prefs.service.ts";

const VERTEX = `attribute vec2 position;attribute vec2 uv;uniform vec2 size;varying vec2 v;void main(){v=uv;vec2 c=position/size*2.0-1.0;gl_Position=vec4(c.x,-c.y,0.0,1.0);}`;
const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nuniform sampler2D tex;uniform float alpha;uniform float brightness;uniform float contrast;uniform float gammaVal;uniform vec3 gain;uniform vec4 edge;uniform float edgeGamma;uniform vec4 sliceRect;varying vec2 v;void main(){vec2 suv=sliceRect.xy+v*sliceRect.zw;vec4 c=texture2D(tex,suv);vec3 rgb=(c.rgb-0.5)*contrast+0.5+brightness;rgb=max(rgb,vec3(0.0))*gain;rgb=pow(rgb,vec3(1.0/max(gammaVal,0.1)));float m=1.0;if(edge.x>0.0){m*=pow(clamp(v.x/edge.x,0.0,1.0),edgeGamma);}if(edge.y>0.0){m*=pow(clamp((1.0-v.x)/edge.y,0.0,1.0),edgeGamma);}if(edge.z>0.0){m*=pow(clamp(v.y/edge.z,0.0,1.0),edgeGamma);}if(edge.w>0.0){m*=pow(clamp((1.0-v.y)/edge.w,0.0,1.0),edgeGamma);}gl_FragColor=vec4(rgb*m,c.a*alpha);}`;
const GRID = 24;
const CELL_SUBDIVISIONS = 6;

export interface WarpItem {
  readonly source: HTMLCanvasElement;
  readonly mapping: ZoneMapping;
}

const homography = (quad: readonly MapPoint[]): ((u: number, v: number) => MapPoint) | undefined => {
  const [p0, p1, p2, p3] = quad;
  if (!p0 || !p1 || !p2 || !p3) return undefined;
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-9) return undefined;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w };
  };
};

const pushQuad = (out: number[], a: number[], b: number[], c: number[], d: number[]): void => {
  out.push(...a, ...b, ...c, ...a, ...c, ...d);
};

const distance = (a: MapPoint, b: MapPoint): number => Math.hypot(b.x - a.x, b.y - a.y);

const estimateAspect = (mapping: ZoneMapping, width: number, height: number): number => {
  if (mapping.kind === "rect") return width / Math.max(1, height);
  if (mapping.kind === "corners") {
    const [p0, p1, p2, p3] = mapping.points;
    if (!p0 || !p1 || !p2 || !p3) return width / Math.max(1, height);
    const w = (distance(p0, p1) + distance(p3, p2)) * 0.5;
    const h = (distance(p0, p3) + distance(p1, p2)) * 0.5;
    return Math.max(1e-3, w) / Math.max(1e-3, h);
  }
  const { columns, rows, points } = mapping;
  const tl = points[0];
  const tr = points[columns];
  const bl = points[rows * (columns + 1)];
  const br = points[rows * (columns + 1) + columns];
  if (!tl || !tr || !bl || !br) return width / Math.max(1, height);
  const w = (distance(tl, tr) + distance(bl, br)) * 0.5;
  const h = (distance(tl, bl) + distance(tr, br)) * 0.5;
  return Math.max(1e-3, w) / Math.max(1e-3, h);
};

const uvWindow = (fit: ContentFit, sourceAspect: number, targetAspect: number): { u0: number; v0: number; u1: number; v1: number } => {
  if (fit === "stretch" || Math.abs(sourceAspect - targetAspect) < 1e-3) {
    return { u0: 0, v0: 0, u1: 1, v1: 1 };
  }
  if (fit === "cover") {
    if (sourceAspect > targetAspect) {
      const span = targetAspect / sourceAspect;
      const pad = (1 - span) * 0.5;
      return { u0: pad, v0: 0, u1: 1 - pad, v1: 1 };
    }
    const span = sourceAspect / targetAspect;
    const pad = (1 - span) * 0.5;
    return { u0: 0, v0: pad, u1: 1, v1: 1 - pad };
  }
  return { u0: 0, v0: 0, u1: 1, v1: 1 };
};

const containBox = (sourceAspect: number, targetAspect: number): { x0: number; y0: number; x1: number; y1: number } => {
  if (sourceAspect > targetAspect) {
    const span = targetAspect / sourceAspect;
    const pad = (1 - span) * 0.5;
    return { x0: 0, y0: pad, x1: 1, y1: 1 - pad };
  }
  const span = sourceAspect / targetAspect;
  const pad = (1 - span) * 0.5;
  return { x0: pad, y0: 0, x1: 1 - pad, y1: 1 };
};

export const buildGeometry = (
  mapping: ZoneMapping,
  width: number,
  height: number,
  scaleX: number,
  scaleY: number,
  fit: ContentFit = "stretch",
  sourceAspect = 16 / 9,
): Float32Array => {
  const out: number[] = [];
  const targetAspect = estimateAspect(mapping, width, height);
  const uv = uvWindow(fit, sourceAspect, targetAspect);
  const mapU = (u: number): number => uv.u0 + (uv.u1 - uv.u0) * u;
  const mapV = (v: number): number => uv.v0 + (uv.v1 - uv.v0) * v;
  const vertex = (point: MapPoint, u: number, v: number): number[] => [point.x * scaleX, point.y * scaleY, mapU(u), mapV(v)];
  if (mapping.kind === "rect") {
    const box = fit === "contain" ? containBox(sourceAspect, targetAspect) : { x0: 0, y0: 0, x1: 1, y1: 1 };
    const w = width / scaleX;
    const h = height / scaleY;
    const q = [
      vertex({ x: box.x0 * w, y: box.y0 * h }, 0, 0),
      vertex({ x: box.x1 * w, y: box.y0 * h }, 1, 0),
      vertex({ x: box.x1 * w, y: box.y1 * h }, 1, 1),
      vertex({ x: box.x0 * w, y: box.y1 * h }, 0, 1),
    ];
    pushQuad(out, q[0] ?? [], q[1] ?? [], q[2] ?? [], q[3] ?? []);
  } else if (mapping.kind === "corners") {
    const map = homography(mapping.points);
    if (map) {
      const box = fit === "contain" ? containBox(sourceAspect, targetAspect) : { x0: 0, y0: 0, x1: 1, y1: 1 };
      for (let row = 0; row < GRID; row += 1) {
        for (let col = 0; col < GRID; col += 1) {
          const at = (i: number, j: number): number[] => {
            const u = i / GRID;
            const v = j / GRID;
            const px = box.x0 + (box.x1 - box.x0) * u;
            const py = box.y0 + (box.y1 - box.y0) * v;
            return vertex(map(px, py), u, v);
          };
          pushQuad(out, at(col, row), at(col + 1, row), at(col + 1, row + 1), at(col, row + 1));
        }
      }
    }
  } else {
    const { columns, rows, points } = mapping;
    const node = (c: number, r: number): MapPoint => points[r * (columns + 1) + c] ?? { x: 0, y: 0 };
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < columns; c += 1) {
        const tl = node(c, r);
        const tr = node(c + 1, r);
        const br = node(c + 1, r + 1);
        const bl = node(c, r + 1);
        const at = (i: number, j: number): number[] => {
          const s = i / CELL_SUBDIVISIONS;
          const t = j / CELL_SUBDIVISIONS;
          const x = (1 - t) * ((1 - s) * tl.x + s * tr.x) + t * ((1 - s) * bl.x + s * br.x);
          const y = (1 - t) * ((1 - s) * tl.y + s * tr.y) + t * ((1 - s) * bl.y + s * br.y);
          return vertex({ x, y }, (c + s) / columns, (r + t) / rows);
        };
        for (let j = 0; j < CELL_SUBDIVISIONS; j += 1) {
          for (let i = 0; i < CELL_SUBDIVISIONS; i += 1) pushQuad(out, at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        }
      }
    }
  }
  return new Float32Array(out);
};

export class WarpRenderer {
  readonly #gl: WebGLRenderingContext;
  readonly #program: WebGLProgram;
  readonly #buffer: WebGLBuffer;
  readonly #texture: WebGLTexture;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("webgl unavailable");
    this.#gl = gl;
    this.#program = this.#link(VERTEX, FRAGMENT);
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    if (!buffer || !texture) throw new Error("webgl resources unavailable");
    this.#buffer = buffer;
    this.#texture = texture;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const aniso = gl.getExtension("EXT_texture_filter_anisotropic") as
      | { readonly TEXTURE_MAX_ANISOTROPY_EXT: number; readonly MAX_TEXTURE_MAX_ANISOTROPY_EXT: number }
      | null;
    if (aniso) {
      const maxAniso = Number(gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 1;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, Math.max(1, maxAniso)));
    }
  }

  #compile(type: number, source: string): WebGLShader {
    const shader = this.#gl.createShader(type);
    if (!shader) throw new Error("shader unavailable");
    this.#gl.shaderSource(shader, source);
    this.#gl.compileShader(shader);
    if (!this.#gl.getShaderParameter(shader, this.#gl.COMPILE_STATUS)) throw new Error("shader compile failed");
    return shader;
  }

  #link(vertex: string, fragment: string): WebGLProgram {
    const program = this.#gl.createProgram();
    if (!program) throw new Error("program unavailable");
    this.#gl.attachShader(program, this.#compile(this.#gl.VERTEX_SHADER, vertex));
    this.#gl.attachShader(program, this.#compile(this.#gl.FRAGMENT_SHADER, fragment));
    this.#gl.linkProgram(program);
    if (!this.#gl.getProgramParameter(program, this.#gl.LINK_STATUS)) throw new Error("program link failed");
    return program;
  }

  draw(
    width: number,
    height: number,
    items: readonly { readonly source: HTMLCanvasElement; readonly geometry: Float32Array; readonly alpha?: number }[],
    prefs: OutputColorPrefs = DEFAULT_OUTPUT_PREFS,
  ): void {
    const gl = this.#gl;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.#program);
    gl.uniform2f(gl.getUniformLocation(this.#program, "size"), width, height);
    gl.uniform1f(gl.getUniformLocation(this.#program, "brightness"), prefs.brightness);
    gl.uniform1f(gl.getUniformLocation(this.#program, "contrast"), prefs.contrast);
    gl.uniform1f(gl.getUniformLocation(this.#program, "gammaVal"), prefs.gamma);
    gl.uniform3f(gl.getUniformLocation(this.#program, "gain"), prefs.red, prefs.green, prefs.blue);
    gl.uniform4f(gl.getUniformLocation(this.#program, "edge"), prefs.edge.left, prefs.edge.right, prefs.edge.top, prefs.edge.bottom);
    gl.uniform1f(gl.getUniformLocation(this.#program, "edgeGamma"), prefs.edge.gamma);
    const cols = Math.max(1, prefs.slice.cols);
    const rows = Math.max(1, prefs.slice.rows);
    gl.uniform4f(
      gl.getUniformLocation(this.#program, "sliceRect"),
      prefs.slice.col / cols,
      prefs.slice.row / rows,
      1 / cols,
      1 / rows,
    );
    const alphaLoc = gl.getUniformLocation(this.#program, "alpha");
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    const position = gl.getAttribLocation(this.#program, "position");
    const uv = gl.getAttribLocation(this.#program, "uv");
    gl.enableVertexAttribArray(position);
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 16, 0);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 16, 8);
    gl.bindTexture(gl.TEXTURE_2D, this.#texture);
    for (const item of items) {
      if (!item.geometry.length || !item.source.width || !item.source.height) continue;
      gl.uniform1f(alphaLoc, Math.min(1, Math.max(0, item.alpha ?? 1)));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, item.source);
      gl.bufferData(gl.ARRAY_BUFFER, item.geometry, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, item.geometry.length / 4);
    }
  }
}
