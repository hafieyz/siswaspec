// Adapted from https://github.com/bilalgursen/liquid-glass (ce60ac1, engine.ts).
// MIT license and copyright in vendor/liquid-glass/LICENSE.txt.
// Use the rounded-box field, inner shading and directional rim lighting on
// a transparent layer. CSS supplies the backdrop so no DOM snapshots or
// continuous render loop are needed while the dock scrolls over content.
const vertex = `#version 300 es
void main() {
  vec2 uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 size;
uniform vec2 lightDir;
uniform float radius;
uniform float scale;
out vec4 color;
float roundRect(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = gl_FragCoord.xy - size * 0.5;
  p.y = -p.y;
  float dist = roundRect(p, size * 0.5, radius);
  vec2 dir = normalize(vec2(dFdx(dist), -dFdy(dist)) + 1e-6);
  float up = clamp(-dir.y, 0.0, 1.0);
  float right = clamp(dir.x, 0.0, 1.0);
  float left = clamp(-dir.x, 0.0, 1.0);
  float down = clamp(dir.y, 0.0, 1.0);
  float bevel = size.y * 0.23;
  float hx = (dist + bevel * 0.45) / (bevel * 0.26);
  float ring = exp(-hx * hx);
  float shade = ring * (right * 0.9 + up * 0.5 + left * 0.4 + down * 0.3) * 0.19;
  float rimW = max(1.1, scale);
  float rimLine = 1.0 - smoothstep(0.0, rimW * 1.6, abs(dist + rimW * 1.8));
  float ly = p.y / (30.0 * scale);
  float fall = exp(-ly * ly);
  float studio = right * right * fall * 0.9 + down * down * 0.2 + left * left * 0.55;
  float lightCos = dot(dir, lightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float aimed = facing * facing * 0.9 + away * away * 0.55;
  float shine = rimLine * mix(studio, aimed, 0.72)
              + 0.24 * facing * smoothstep(-bevel, 0.0, dist);
  float alpha = clamp(shine + shade, 0.0, 1.0) * (1.0 - smoothstep(-1.0, 0.0, dist));
  color = vec4(mix(vec3(0.16,0.09,0.04), vec3(1.0), shine / max(shine + shade, 0.001)), alpha);
}`;

export function addGlass(host: HTMLElement) {
  if (matchMedia('(forced-colors: active), (prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram();
  if (!program) return;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  canvas.className = 'liquid-glass';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);
  const light = gl.getUniformLocation(program, 'lightDir');
  let frame = 0;
  let angle = -2.2;
  const schedule = (event?: PointerEvent) => {
    if (event && event.type !== 'pointerleave') {
      const rect = host.getBoundingClientRect();
      angle = Math.atan2(event.clientY - rect.top - rect.height / 2, event.clientX - rect.left - rect.width / 2);
    } else angle = -2.2;
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      gl.uniform2f(light, Math.cos(angle), Math.sin(angle));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  const observer = new ResizeObserver(() => {
    const scale = Math.min(devicePixelRatio, 2);
    const w = Math.round(host.clientWidth * scale);
    const h = Math.round(host.clientHeight * scale);
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), w, h);
    gl.uniform1f(gl.getUniformLocation(program, 'scale'), scale);
    gl.uniform1f(gl.getUniformLocation(program, 'radius'), Math.min(h / 2, parseFloat(getComputedStyle(host).borderTopLeftRadius) * scale));
    schedule();
  });
  observer.observe(host);
  const events = ['pointermove', 'pointerdown', 'pointerleave'] as const;
  for (const name of events) host.addEventListener(name, schedule);
  const dispose = () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const name of events) host.removeEventListener(name, schedule);
    gl.deleteProgram(program);
    canvas.remove();
  };
  canvas.addEventListener('webglcontextlost', dispose, { once: true });
  return dispose;
}
