/* Landing background: slow ribbons of light drawn live on the GPU. No video, no network.
   Runs in its own worker when possible, so loading the PDF engine never makes it stutter. */
(function () {
  "use strict";

  // Self-contained on purpose: its source is also what the worker executes.
  function scene(canvas, still) {
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return null;
    const frag = `
      precision highp float;
      uniform vec2 r; uniform float t;
      void main() {
        vec2 uv = (gl_FragCoord.xy - .5 * r) / r.y;
        vec3 col = vec3(0.);
        float s = t * .11;
        for (int i = 0; i < 4; i++) {
          float f = float(i);
          float y = .25 - f * .065
            + .12 * sin(uv.x * (1.3 + .35 * f) + s * (1. + .3 * f) + f * 1.7)
            + .065 * sin(uv.x * (2.7 - .3 * f) - s * (1.4 - .2 * f) + f * 4.1);
          float d = uv.y - y;
          float glow = exp(-d * d * (d > 0. ? 420. : 22.));
          float shade = .6 + .4 * sin(uv.x * 1.9 + f * 2.4 - s * 1.8);
          col += mix(vec3(.20, .28, .50), vec3(.72, .77, .88), f / 3.) * glow * shade * .46;
        }
        col *= smoothstep(1.5, .25, length(uv * vec2(.7, 1.)));
        // a pinch of noise hides the colour steps of dark gradients
        col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
        gl_FragColor = vec4(col, 1.);
      }`;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }"],
      [gl.FRAGMENT_SHADER, frag]
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const size = gl.getUniformLocation(program, "r");
    const time = gl.getUniformLocation(program, "t");

    let running = false;
    let clock = 8; // start on an already developed wave
    let last = 0;
    const draw = () => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(time, clock);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const frame = (now) => {
      if (!running) return;
      clock += last ? Math.min(now - last, 50) / 1000 : 0; // never jumps after a pause
      last = now;
      draw();
      requestAnimationFrame(frame);
    };
    return {
      resize(w, h) { canvas.width = w; canvas.height = h; draw(); },
      run(on) {
        if (still || on === running) return;
        running = on;
        last = 0;
        if (on) requestAnimationFrame(frame);
      }
    };
  }

  const canvas = document.getElementById("bgCanvas");
  if (!canvas) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixels = () => {
    const k = Math.min(window.devicePixelRatio || 1, 1.5);
    return [Math.round(window.innerWidth * k), Math.round(window.innerHeight * k)];
  };

  let control = null;
  if (canvas.transferControlToOffscreen) {
    try {
      const code = `${scene.toString()}
        let s = null;
        onmessage = ({ data: m }) => {
          if (m.canvas) s = scene(m.canvas, m.still);
          else if (s) s[m.call](...m.args);
        };`;
      const worker = new Worker(URL.createObjectURL(new Blob([code], { type: "text/javascript" })));
      const offscreen = canvas.transferControlToOffscreen();
      worker.postMessage({ canvas: offscreen, still }, [offscreen]);
      control = {
        resize: (w, h) => worker.postMessage({ call: "resize", args: [w, h] }),
        run: (on) => worker.postMessage({ call: "run", args: [on] })
      };
    } catch (err) {
      console.warn("Background worker unavailable:", err);
    }
  }
  if (!control) {
    try { control = scene(canvas, still); } catch (err) { console.warn(err); }
  }
  if (!control) return; // the CSS gradient stays

  // hidden behind the workspace: stop drawing and save the battery
  const sync = () => control.run(!document.hidden && !document.body.classList.contains("is-workspace"));
  control.resize(...pixels());
  sync();
  window.addEventListener("resize", () => control.resize(...pixels()));
  document.addEventListener("visibilitychange", sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ["class"] });
})();
