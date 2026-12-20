import type { MapPoint, ZoneMapping } from "../animations/show/model.ts";

const VERTEX = `attribute vec2 position;attribute vec2 uv;uniform vec2 size;varying vec2 v;void main(){v=uv;vec2 c=position/size*2.0-1.0;gl_Position=vec4(c.x,-c.y,0.0,1.0);}`;
const FRAGMENT = `precision mediump float;uniform sampler2D tex;varying vec2 v;void main(){gl_FragColor=texture2D(tex,v);}`;
const GRID = 12;
const CELL_SUBDIVISIONS = 4;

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

export const buildGeometry = (mapping: ZoneMapping, width: number, height: number, scaleX: number, scaleY: number): Float32Array => {
  const out: number[] = [];
  const vertex = (point: MapPoint, u: number, v: number): number[] => [point.x * scaleX, point.y * scaleY, u, v];
  if (mapping.kind === "rect") {
    const q = [vertex({ x: 0, y: 0 }, 0, 0), vertex({ x: width / scaleX, y: 0 }, 1, 0), vertex({ x: width / scaleX, y: height / scaleY }, 1, 1), vertex({ x: 0, y: height / scaleY }, 0, 1)];
    pushQuad(out, q[0] ?? [], q[1] ?? [], q[2] ?? [], q[3] ?? []);
  } else if (mapping.kind === "corners") {
    const map = homography(mapping.points);
    if (map) {
      for (let row = 0; row < GRID; row += 1) {
        for (let col = 0; col < GRID; col += 1) {
          const at = (i: number, j: number): number[] => {
            const u = i / GRID;
            const v = j / GRID;
            return vertex(map(u, v), u, v);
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

  draw(width: number, height: number, items: readonly { readonly source: HTMLCanvasElement; readonly geometry: Float32Array }[]): void {
    const gl = this.#gl;
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.#program);
    gl.uniform2f(gl.getUniformLocation(this.#program, "size"), width, height);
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
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, item.source);
      gl.bufferData(gl.ARRAY_BUFFER, item.geometry, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, item.geometry.length / 4);
    }
  }
}
