/* ============================================================
   Portfolio interactions
   - React Bits LightRays: the real WebGL2 shader, mounted natively
   - Orbit fan, Magic Bento proximity, lightbox, progress, reveals
   ============================================================ */

(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------
     Year
     ------------------------------------------------------------ */
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  /* ------------------------------------------------------------
     Light Rays
     Source: https://reactbits.dev/backgrounds/light-rays
     Shader and render loop are the React Bits implementation;
     only the React mount is replaced with a plain DOM mount.
     ------------------------------------------------------------ */
  var PIXEL_BUDGET = 2.4e6;
  var MAX_PULSES = 4;

  var ORIGINS = {
    "top-left": { anchor: [0, -0.2], dir: [0, 1] },
    "top-center": { anchor: [0.5, -0.2], dir: [0, 1] },
    "top-right": { anchor: [1, -0.2], dir: [0, 1] },
    left: { anchor: [-0.2, 0.5], dir: [1, 0] },
    right: { anchor: [1.2, 0.5], dir: [-1, 0] },
    "bottom-left": { anchor: [0, 1.2], dir: [0, -1] },
    "bottom-center": { anchor: [0.5, 1.2], dir: [0, -1] },
    "bottom-right": { anchor: [1, 1.2], dir: [0, -1] }
  };

  var VERTEX = `#version 300 es
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`;

  var FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uScale;
uniform float uTime;
uniform vec2 uSource;
uniform vec2 uAim;
uniform float uReach;
uniform vec3 uColor;
uniform float uSpread;
uniform float uLength;
uniform float uFade;
uniform float uSaturation;
uniform float uPulsating;
uniform float uNoise;
uniform float uDistortion;
uniform float uDensity;
uniform float uSharpness;
uniform float uGlow;
uniform float uHaze;
uniform float uAtmosphere;
uniform float uIntensity;
uniform vec4 uShadow;
uniform vec4 uPulses[${MAX_PULSES}];
uniform vec2 uIntro;
uniform float uLight;
uniform float uOpacity;
out vec4 fragColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  vec2 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), w.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), w.x), w.y);
}

float shape(float strength, float width) {
  float edge = max(mix(0.5, 0.08, uSharpness), width);
  return mix(strength, smoothstep(0.62 - edge, 0.62 + edge, strength), uSharpness);
}

void main() {
  vec2 coord = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) / uScale;
  vec2 delta = coord - uSource;
  float distance = length(delta);
  vec2 dir = delta / max(distance, 1e-4);
  float cosAngle = dot(dir, uAim);
  float angle = cosAngle + uDistortion * sin(uTime * 2.0 + distance * 0.02) * 0.2;
  float slope = fwidth(angle);
  float depth = distance / uReach;

  float source = exp(-depth * depth * 9.0) * 0.9 + exp(-depth * 3.2) * 0.25;
  float glowLight = uGlow * source * smoothstep(-0.2, 0.6, cosAngle);
  float spread = pow(max(angle, 0.0), 1.0 / uSpread);
  float lengthFalloff = clamp(1.0 - distance / (uReach * uLength), 0.0, 1.0);
  float fadeFalloff = clamp(1.0 - distance / (uReach * uFade), 0.5, 1.0);
  float envelope = spread * lengthFalloff * fadeFalloff;
  float reveal = uIntensity * uIntro.y * (1.0 - smoothstep(uIntro.x - 0.35, uIntro.x, depth));
  if ((envelope * 1.6 + glowLight) * reveal < 0.0015) {
    fragColor = vec4(0.0);
    return;
  }

  float phaseA = angle * 36.2214 * uDensity + uTime * 1.5;
  float phaseB = -angle * 21.11349 * uDensity + uTime * 1.5;
  float phaseC = angle * 22.3991 * uDensity + uTime * 1.1;
  float phaseD = -angle * 18.0234 * uDensity + uTime * 1.1;
  float strengthA = clamp(0.75 + 0.15 * sin(phaseA) + 0.2 * cos(phaseB), 0.0, 1.0);
  float strengthB = clamp(0.75 + 0.15 * sin(phaseC) + 0.2 * cos(phaseD), 0.0, 1.0);
  float widthA = abs(0.15 * 36.2214 * cos(phaseA) + 0.2 * 21.11349 * sin(phaseB)) * uDensity * slope;
  float widthB = abs(0.15 * 22.3991 * cos(phaseC) + 0.2 * 18.0234 * sin(phaseD)) * uDensity * slope;
  float pulseA = uPulsating > 0.5 ? 0.8 + 0.2 * sin(uTime * 4.5) : 1.0;
  float pulseB = uPulsating > 0.5 ? 0.8 + 0.2 * sin(uTime * 3.3) : 1.0;
  float rayLight = envelope * (0.5 * shape(strengthA, widthA) * pulseA + 0.4 * shape(strengthB, widthB) * pulseB);

  if (uHaze > 0.0) {
    float around = atan(uAim.x * dir.y - uAim.y * dir.x, cosAngle);
    vec2 drift = vec2(around * 2.2 + uTime * 0.035, depth * 2.6 - uTime * 0.11);
    float fog = 0.65 * valueNoise(drift * vec2(3.0, 1.0)) + 0.35 * valueNoise(drift * vec2(7.0, 2.3) + 4.1);
    rayLight *= mix(1.0, 0.25 + 1.2 * fog, uHaze);
  }

  if (uShadow.z > 0.0) {
    vec2 toCursor = uShadow.xy - uSource;
    float cursorDistance = length(toCursor);
    float along = dot(delta, toCursor) / max(cursorDistance * cursorDistance, 1e-4);
    float side = abs(delta.x * toCursor.y - delta.y * toCursor.x) / max(cursorDistance, 1e-4);
    float trail = max(along - 1.0, 0.0);
    float width = uShadow.w * along + 0.22 * trail * cursorDistance;
    float behind = smoothstep(0.97, 1.25, along) * exp(-trail * 1.1);
    float shade = (1.0 - smoothstep(width * 0.3, width * 1.6, side)) * behind;
    rayLight *= 1.0 - uShadow.z * 0.62 * shade;
  }

  float boost = 0.0;
  for (int i = 0; i < ${MAX_PULSES}; i++) {
    vec4 wave = uPulses[i];
    if (wave.z <= 0.0) continue;
    float x = (depth - wave.x) / wave.y;
    boost += wave.z * exp(-x * x);
  }
  float light = (rayLight * (1.0 + boost) + glowLight) * reveal;

  if (uNoise > 0.0) {
    float n = fract(sin(dot(coord * 0.02 + uTime * 0.1, vec2(12.9898, 78.233))) * 43758.5453123);
    light *= 1.0 - uNoise + uNoise * n;
  }

  float near = clamp(1.2 - distance / (uResolution.y / uScale), 0.0, 1.0);
  vec3 tint = mix(vec3(0.9), vec3(0.1, 0.3, 0.5) + near * vec3(0.8, 0.6, 0.5), uAtmosphere);
  float gray = dot(tint, vec3(0.299, 0.587, 0.114));
  vec3 hue = max(mix(vec3(gray), tint, uSaturation), 0.0) * uColor;

  float grain = (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  if (uLight > 0.5) {
    vec3 color = hue * light;
    float energy = max(color.r, max(color.g, color.b));
    vec3 tone = clamp(1.0 - (1.0 - hue / max(max(hue.r, max(hue.g, hue.b)), 1e-4)) * 1.8, 0.0, 1.0);
    float warm = clamp((min(tone.r, tone.g) - tone.b) * 2.0, 0.0, 1.0);
    vec3 ink = tone * (mix(0.66, 0.94, warm) - 0.1 * smoothstep(0.4, 1.2, energy));
    float density = clamp(0.82 * (1.0 - exp(-1.5 * energy * energy)) * uOpacity + grain, 0.0, 1.0);
    fragColor = vec4(ink * density, density);
    return;
  }
  float level = light < 0.75 ? light : 0.75 + 0.25 * (1.0 - exp(-(light - 0.75) / 0.25));
  float top = max(hue.r, max(hue.g, hue.b));
  hue = mix(hue, vec3(top), smoothstep(0.8, 1.0, level) * 0.45);
  vec3 shown = clamp(hue * level, 0.0, 1.0) * level;
  fragColor = vec4(clamp(shown + grain, 0.0, level) * uOpacity, level * uOpacity);
}`;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function parseColor(value) {
    var text = String(value || "").trim();
    var hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (hex) {
      var full = hex[1].length === 3
        ? hex[1].replace(/./g, function (digit) { return digit + digit; })
        : hex[1];
      return [0, 2, 4].map(function (index) {
        return parseInt(full.slice(index, index + 2), 16) / 255;
      });
    }
    var rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
    if (rgb) {
      return [rgb[1], rgb[2], rgb[3]].map(function (channel) {
        return clamp(parseFloat(channel) / 255, 0, 1);
      });
    }
    return null;
  }

  function compile(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  function link(gl) {
    var vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    var fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    var program = vertex && fragment ? gl.createProgram() : null;
    if (!vertex || !fragment || !program) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return null;
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    var uniforms = {};
    var count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (var index = 0; index < count; index++) {
      var info = gl.getActiveUniform(program, index);
      if (info) uniforms[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(program, info.name);
    }
    return { program: program, uniforms: uniforms };
  }

  function smoother(t) {
    var x = clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  function mountLightRays(container) {
    var canvas = container.querySelector("canvas");
    if (!canvas) return;

    var gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance"
    });
    var shader = gl ? link(gl) : null;
    if (!gl || !shader) {
      container.style.display = "none";
      return;
    }

    var settings = {
      origin: ORIGINS["top-center"],
      color: parseColor("#9df0a8") || [1, 1, 1],
      speed: 0.55,
      spread: 0.62,
      length: 2.6,
      density: 1,
      tilt: 0,
      sharpness: 0.4,
      glow: 0.75,
      haze: 0.3,
      atmosphere: 1,
      intensity: 0.95,
      pulsating: false,
      fade: 1,
      saturation: 0.9,
      follow: true,
      influence: 0.18,
      cursorShadow: true,
      clickPulse: true,
      noise: 0,
      distortion: 0.08,
      light: false,
      opacity: 0.85,
      maxRatio: 1.5
    };

    var vao = gl.createVertexArray();
    var size = { width: 1, height: 1, ratio: 1 };
    var pointer = { x: 0.5, y: 0.5, inside: false, seen: false };
    var aim = { x: 0.5, y: 0.5 };
    var shade = { x: 0.5, y: 0.5, presence: 0 };
    var pulses = [];
    var pulseData = new Float32Array(MAX_PULSES * 4);
    var time = 0;
    var opening = reduceMotion ? 1 : 0;
    var raf = 0;
    var last = 0;
    var visible = true;
    var pageVisible = document.visibilityState !== "hidden";
    var lost = false;
    var resizePending = false;

    function applyResize() {
      var rect = container.getBoundingClientRect();
      var cssWidth = Math.max(1, rect.width);
      var cssHeight = Math.max(1, rect.height);
      var detail = settings.density * (0.35 + 0.65 * settings.sharpness);
      var sampling = Math.max(clamp(0.35 + 0.3 * detail, 0.5, 2), settings.noise > 0 ? 1 : 0);
      var ratio = Math.min(
        window.devicePixelRatio || 1,
        settings.maxRatio,
        sampling,
        Math.sqrt(PIXEL_BUDGET / (cssWidth * cssHeight))
      );
      var width = Math.max(1, Math.round(cssWidth * ratio));
      var height = Math.max(1, Math.round(cssHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      size.width = cssWidth;
      size.height = cssHeight;
      size.ratio = width / cssWidth;
    }

    function wake() {
      if (raf || lost || !visible || !pageVisible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function resize() {
      resizePending = true;
      wake();
    }

    function frame(now) {
      raf = 0;
      if (resizePending) {
        resizePending = false;
        applyResize();
      }
      if (lost) return;

      var dt = clamp((now - last) / 1000 || 0, 0, 0.05);
      last = Math.max(last, now);
      time += dt * settings.speed * (reduceMotion ? 0.35 : 1);
      if (opening < 1) opening = Math.min(1, opening + dt / 1.8);

      var steer = 1 - Math.exp(-dt / 0.2);
      var aimX = settings.follow && pointer.seen ? pointer.x : 0.5;
      var aimY = settings.follow && pointer.seen ? pointer.y : 0.5;
      aim.x += (aimX - aim.x) * steer;
      aim.y += (aimY - aim.y) * steer;

      var glide = 1 - Math.exp(-dt / 0.08);
      shade.x += (pointer.x - shade.x) * glide;
      shade.y += (pointer.y - shade.y) * glide;
      var shading = pointer.inside && settings.cursorShadow && !reduceMotion;
      shade.presence += ((shading ? 1 : 0) - shade.presence) * (1 - Math.exp(-dt / (shading ? 0.25 : 0.5)));

      for (var p = pulses.length - 1; p >= 0; p--) {
        pulses[p].age += dt;
        if (pulses[p].age >= 2) pulses.splice(p, 1);
      }
      pulseData.fill(0);
      pulses.forEach(function (pulse, index) {
        var t = pulse.age;
        pulseData[index * 4] = 0.05 + t * 1.05;
        pulseData[index * 4 + 1] = 0.14 + t * 0.14;
        pulseData[index * 4 + 2] = 0.9 * smoother(t / 0.15) * (1 - smoother(t / 2));
      });

      var width = size.width;
      var height = size.height;
      var sourceX = settings.origin.anchor[0] * width;
      var sourceY = settings.origin.anchor[1] * height;
      var cos = Math.cos(settings.tilt);
      var sin = Math.sin(settings.tilt);
      var dirX = settings.origin.dir[0] * cos - settings.origin.dir[1] * sin;
      var dirY = settings.origin.dir[0] * sin + settings.origin.dir[1] * cos;
      if (settings.follow && settings.influence > 0) {
        var mx = aim.x * width - sourceX;
        var my = aim.y * height - sourceY;
        var ml = Math.hypot(mx, my) || 1;
        var bx = dirX + (mx / ml - dirX) * settings.influence;
        var by = dirY + (my / ml - dirY) * settings.influence;
        var bl = Math.hypot(bx, by) || 1;
        dirX = bx / bl;
        dirY = by / bl;
      }
      var eased = 1 - Math.pow(1 - opening, 3);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shader.program);
      gl.bindVertexArray(vao);
      var u = shader.uniforms;
      gl.uniform2f(u.uResolution, canvas.width, canvas.height);
      gl.uniform1f(u.uScale, size.ratio);
      gl.uniform1f(u.uTime, time);
      gl.uniform2f(u.uSource, sourceX, sourceY);
      gl.uniform2f(u.uAim, dirX, dirY);
      gl.uniform1f(u.uReach, Math.max(width, height));
      gl.uniform3f(u.uColor, settings.color[0], settings.color[1], settings.color[2]);
      gl.uniform1f(u.uSpread, settings.spread);
      gl.uniform1f(u.uLength, settings.length);
      gl.uniform1f(u.uFade, settings.fade);
      gl.uniform1f(u.uSaturation, settings.saturation);
      gl.uniform1f(u.uPulsating, settings.pulsating ? 1 : 0);
      gl.uniform1f(u.uNoise, settings.noise);
      gl.uniform1f(u.uDistortion, settings.distortion);
      gl.uniform1f(u.uDensity, settings.density);
      gl.uniform1f(u.uSharpness, settings.sharpness);
      gl.uniform1f(u.uGlow, settings.glow);
      gl.uniform1f(u.uHaze, settings.haze);
      gl.uniform1f(u.uAtmosphere, settings.atmosphere);
      gl.uniform1f(u.uIntensity, settings.intensity);
      gl.uniform4f(u.uShadow, shade.x * width, shade.y * height, shade.presence, 16);
      gl.uniform4fv(u.uPulses, pulseData);
      gl.uniform2f(u.uIntro, eased * 2.6, smoother(opening / 0.5));
      gl.uniform1f(u.uLight, settings.light ? 1 : 0);
      gl.uniform1f(u.uOpacity, settings.opacity);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      var settling =
        Math.abs(aim.x - aimX) > 1e-4 ||
        Math.abs(aim.y - aimY) > 1e-4 ||
        (shade.presence > 1e-3 && Math.abs(shade.x - pointer.x) + Math.abs(shade.y - pointer.y) > 1e-4) ||
        Math.abs((shading ? 1 : 0) - shade.presence) > 1e-3 ||
        pulses.length > 0;
      var busy = settings.speed > 0 || opening < 1 || settling;
      if (busy && visible && pageVisible) raf = requestAnimationFrame(frame);
    }

    function locate(event) {
      var rect = container.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) / Math.max(1, rect.width),
        y: (event.clientY - rect.top) / Math.max(1, rect.height),
        inside:
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom
      };
    }

    function onPointerMove(event) {
      var spot = locate(event);
      if (!pointer.inside && spot.inside) {
        shade.x = spot.x;
        shade.y = spot.y;
      }
      pointer.x = spot.x;
      pointer.y = spot.y;
      pointer.inside = spot.inside;
      pointer.seen = true;
      wake();
    }

    function onPointerDown(event) {
      var spot = locate(event);
      if (!spot.inside || !settings.clickPulse || reduceMotion) return;
      pulses.push({ age: 0 });
      if (pulses.length > MAX_PULSES) pulses.shift();
      wake();
    }

    function onLeave() {
      pointer.inside = false;
      wake();
    }

    function onPointerUp(event) {
      if (event.pointerType !== "mouse") onLeave();
    }

    function onLost(event) {
      event.preventDefault();
      lost = true;
      cancelAnimationFrame(raf);
      raf = 0;
    }

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerUp, { passive: true });
    root.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("webglcontextlost", onLost);

    if ("ResizeObserver" in window) {
      new ResizeObserver(function () {
        resize();
        wake();
      }).observe(container);
    } else {
      window.addEventListener("resize", resize);
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries.some(function (entry) { return entry.isIntersecting; });
        wake();
      }).observe(container);
    }

    document.addEventListener("visibilitychange", function () {
      pageVisible = document.visibilityState !== "hidden";
      wake();
    });

    resize();
    wake();
  }

  var raysHost = document.querySelector("[data-light-rays]");
  if (raysHost) mountLightRays(raysHost);

  /* ------------------------------------------------------------
     Scroll progress
     ------------------------------------------------------------ */
  var progressBar = document.querySelector(".scroll-progress i");

  function updateProgress() {
    if (!progressBar) return;
    var max = document.documentElement.scrollHeight - window.innerHeight;
    var progress = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    progressBar.style.transform = "scaleX(" + progress.toFixed(4) + ")";
  }

  /* ------------------------------------------------------------
     Header state
     ------------------------------------------------------------ */
  var header = document.querySelector(".site-header");

  function updateHeader() {
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 10);
  }

  /* ------------------------------------------------------------
     Scroll reveals
     ------------------------------------------------------------ */
  var reveals = Array.prototype.slice.call(document.querySelectorAll(".reveal"));

  function showReveal(el) {
    el.classList.add("is-visible");
  }

  if (reveals.length) {
    if ("IntersectionObserver" in window && !reduceMotion) {
      var revealObserver = new IntersectionObserver(function (entries) {
        var batch = entries.filter(function (entry) { return entry.isIntersecting; });
        batch.forEach(function (entry, index) {
          var el = entry.target;
          revealObserver.unobserve(el);
          var delay = Math.min(index * 70, 350);
          if (delay) {
            window.setTimeout(function () { showReveal(el); }, delay);
          } else {
            showReveal(el);
          }
        });
      }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
      root.classList.add("reveal-ready");
      reveals.forEach(function (el) { revealObserver.observe(el); });
    } else {
      reveals.forEach(showReveal);
    }
  }

  /* ------------------------------------------------------------
     Orbit fan (Spin Shutter / Vertical Reel style)
     ------------------------------------------------------------ */
  var orbit = document.querySelector("[data-orbit]");
  var orbitPlane = orbit ? orbit.querySelector(".orbit-plane") : null;
  var orbitCards = orbitPlane
    ? Array.prototype.slice.call(orbitPlane.querySelectorAll(".orbit-card"))
    : [];
  var orbitWide = window.matchMedia("(min-width: 1280px)");

  function layoutOrbit() {
    if (!orbit || !orbitPlane || !orbitCards.length) return;

    if (!orbitWide.matches) {
      orbit.classList.remove("is-laid-out");
      orbit.style.removeProperty("--stage-h");
      orbitPlane.style.removeProperty("--rx");
      orbitPlane.style.removeProperty("--ry");
      orbitCards.forEach(function (card) {
        card.style.removeProperty("--card-w");
        card.style.removeProperty("--x");
        card.style.removeProperty("--y");
        card.style.removeProperty("--rot");
        card.style.removeProperty("--z");
      });
      return;
    }

    var stageW = orbit.clientWidth;
    var cardW = Math.round(Math.max(158, Math.min(268, stageW * 0.225)));
    var spread = Math.min(stageW * 0.35, 400);
    var middle = (orbitCards.length - 1) / 2;
    var maxT = 0;

    orbitCards.forEach(function (card, index) {
      var t = index - middle;
      var norm = t / middle;
      var y = Math.abs(t) * 8 + t * t * 3;
      maxT = Math.max(maxT, Math.abs(t));

      card.style.setProperty("--card-w", cardW + "px");
      card.style.setProperty("--x", (norm * spread).toFixed(1) + "px");
      card.style.setProperty("--y", y.toFixed(1) + "px");
      card.style.setProperty("--rot", (norm * 22).toFixed(2) + "deg");
      card.style.setProperty("--z", String(20 + index));
    });

    var maxY = maxT * 8 + maxT * maxT * 3;
    var cardH = cardW * 0.625;
    orbit.style.setProperty("--stage-h", Math.round(cardH + maxY + 104) + "px");
    orbit.classList.add("is-laid-out");
  }

  if (orbit) {
    layoutOrbit();

    var orbitTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(orbitTimer);
      orbitTimer = setTimeout(layoutOrbit, 140);
    }, { passive: true });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layoutOrbit);
    }

    var onBreakpoint = function () { layoutOrbit(); };
    if (orbitWide.addEventListener) orbitWide.addEventListener("change", onBreakpoint);
    else if (orbitWide.addListener) orbitWide.addListener(onBreakpoint);

    if (orbitPlane && !reduceMotion) {
      var tiltFrame = 0;
      var tiltX = 0;
      var tiltY = 0;

      orbit.addEventListener("pointermove", function (event) {
        if (!orbit.classList.contains("is-laid-out") || event.pointerType === "touch") return;
        var rect = orbit.getBoundingClientRect();
        tiltY = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 7;
        tiltX = (0.5 - (event.clientY - rect.top) / Math.max(1, rect.height)) * 5;
        if (tiltFrame) return;
        tiltFrame = requestAnimationFrame(function () {
          orbitPlane.style.setProperty("--rx", tiltX.toFixed(2) + "deg");
          orbitPlane.style.setProperty("--ry", tiltY.toFixed(2) + "deg");
          tiltFrame = 0;
        });
      }, { passive: true });

      orbit.addEventListener("pointerleave", function () {
        orbitPlane.style.setProperty("--rx", "0deg");
        orbitPlane.style.setProperty("--ry", "0deg");
      });
    }
  }

  /* ------------------------------------------------------------
     Magic Bento — light that follows the cursor across tiles
     ------------------------------------------------------------ */
  var bento = document.querySelector("[data-bento]");
  var bentoCards = bento
    ? Array.prototype.slice.call(bento.querySelectorAll(".project"))
    : [];
  var bentoPointer = null;
  var bentoFrame = 0;

  function paintBento() {
    bentoFrame = 0;
    if (!bentoPointer) return;

    var x = bentoPointer.x;
    var y = bentoPointer.y;

    bentoCards.forEach(function (card) {
      var rect = card.getBoundingClientRect();
      if (rect.bottom < -240 || rect.top > window.innerHeight + 240) return;

      var dist = Math.hypot(
        x - (rect.left + rect.width / 2),
        y - (rect.top + rect.height / 2)
      );
      var near = Math.max(0, 1 - dist / 430);

      card.style.setProperty("--mx", (x - rect.left).toFixed(1) + "px");
      card.style.setProperty("--my", (y - rect.top).toFixed(1) + "px");
      card.style.setProperty("--near", near.toFixed(3));
    });
  }

  function onBentoMove(event) {
    if (event.pointerType === "touch") return;
    bentoPointer = { x: event.clientX, y: event.clientY };
    if (!bentoFrame) bentoFrame = requestAnimationFrame(paintBento);
  }

  function clearBento() {
    bentoPointer = null;
    bentoCards.forEach(function (card) {
      card.style.setProperty("--near", "0");
    });
  }

  if (bento) {
    bento.addEventListener("pointermove", onBentoMove, { passive: true });
    bento.addEventListener("pointerleave", clearBento);
  }

  /* ------------------------------------------------------------
     Click sparks
     ------------------------------------------------------------ */
  var sparkCanvas = null;
  var sparkCtx = null;
  var sparkRaf = 0;
  var sparks = [];
  var SPARK_COLORS = ["#b5f7c2", "#86efac", "#ffffff", "#4ade80"];

  function sizeSparkCanvas() {
    if (!sparkCanvas || !sparkCtx) return;
    var ratio = Math.min(2, window.devicePixelRatio || 1);
    sparkCanvas.width = Math.round(window.innerWidth * ratio);
    sparkCanvas.height = Math.round(window.innerHeight * ratio);
    sparkCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function ensureSparkCanvas() {
    if (sparkCanvas) return;
    sparkCanvas = document.createElement("canvas");
    sparkCanvas.className = "spark-canvas";
    sparkCanvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(sparkCanvas);
    sparkCtx = sparkCanvas.getContext("2d");
    sizeSparkCanvas();
    window.addEventListener("resize", sizeSparkCanvas, { passive: true });
  }

  function burstSparks(x, y) {
    ensureSparkCanvas();
    if (!sparkCtx) return;

    for (var i = 0; i < 14; i++) {
      var angle = Math.random() * Math.PI * 2;
      var speed = 1.5 + Math.random() * 5;
      sparks.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.1,
        life: 0,
        ttl: 34 + Math.random() * 26,
        size: 1.2 + Math.random() * 2.4,
        color: SPARK_COLORS[i % SPARK_COLORS.length]
      });
    }

    if (!sparkRaf) sparkRaf = requestAnimationFrame(drawSparks);
  }

  function drawSparks() {
    if (!sparkCtx) return;
    sparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    for (var i = sparks.length - 1; i >= 0; i--) {
      var spark = sparks[i];
      spark.life += 1;
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vx *= 0.985;
      spark.vy = spark.vy * 0.985 + 0.12;

      var fade = 1 - spark.life / spark.ttl;
      if (fade <= 0) {
        sparks.splice(i, 1);
        continue;
      }

      sparkCtx.globalAlpha = fade;
      sparkCtx.fillStyle = spark.color;
      sparkCtx.beginPath();
      sparkCtx.arc(spark.x, spark.y, Math.max(0.4, spark.size * fade), 0, Math.PI * 2);
      sparkCtx.fill();
    }

    sparkCtx.globalAlpha = 1;

    if (sparks.length) {
      sparkRaf = requestAnimationFrame(drawSparks);
    } else {
      sparkRaf = 0;
      sparkCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  if (bento && !reduceMotion) {
    bento.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      burstSparks(event.clientX, event.clientY);
    });
  }

  /* ------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------ */
  var lightbox = document.getElementById("lightbox");
  var lbImg = document.getElementById("lbImg");
  var lbTitle = document.getElementById("lbTitle");
  var lbMeta = document.getElementById("lbMeta");
  var lbClose = lightbox ? lightbox.querySelector(".lb-close") : null;
  var lbPrev = lightbox ? lightbox.querySelector(".lb-prev") : null;
  var lbNext = lightbox ? lightbox.querySelector(".lb-next") : null;

  var allTriggers = Array.prototype.slice.call(
    document.querySelectorAll("[data-lightbox]")
  );
  var triggers = [];
  var seenShots = Object.create(null);

  allTriggers.forEach(function (trigger) {
    var key = trigger.getAttribute("data-full");
    if (!key || seenShots[key]) return;
    seenShots[key] = true;
    triggers.push(trigger);
  });

  var current = 0;
  var lastFocused = null;

  function triggerIndex(trigger) {
    var key = trigger.getAttribute("data-full");
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getAttribute("data-full") === key) return i;
    }
    return 0;
  }

  function render(index) {
    if (!triggers.length || !lbImg) return;

    current = (index + triggers.length) % triggers.length;
    var trigger = triggers[current];
    var source = trigger.querySelector("img");
    var full = trigger.getAttribute("data-full");
    var title = trigger.getAttribute("data-title") || "";

    lbImg.src = full || (source ? source.getAttribute("src") : "");
    lbImg.alt = (source && source.getAttribute("alt")) || (title + " screenshot");
    // Caption markup is optional: the viewer works without it.
    if (lbTitle) lbTitle.textContent = title;
    if (lbMeta) lbMeta.textContent = trigger.getAttribute("data-meta") || "";

    if (lbPrev) lbPrev.disabled = false;
    if (lbNext) lbNext.disabled = false;
  }

  function openLightbox(index, opener) {
    if (!lightbox) return;

    lastFocused = opener || document.activeElement;
    render(index);

    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.classList.add("no-scroll");

    window.setTimeout(function () {
      if (lbClose) lbClose.focus();
    }, 40);
  }

  function closeLightbox() {
    if (!lightbox) return;

    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.classList.remove("no-scroll");
    if (lbImg) lbImg.removeAttribute("src");

    if (lastFocused && typeof lastFocused.focus === "function") {
      lastFocused.focus();
    }
  }

  if (allTriggers.length) {
    allTriggers.forEach(function (trigger) {
      trigger.addEventListener("click", function () {
        openLightbox(triggerIndex(trigger), trigger);
      });
    });
  }

  if (lightbox) {
    if (lbClose) lbClose.addEventListener("click", closeLightbox);
    if (lbPrev) {
      lbPrev.addEventListener("click", function () {
        render(current - 1);
      });
    }
    if (lbNext) {
      lbNext.addEventListener("click", function () {
        render(current + 1);
      });
    }

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox) closeLightbox();
    });

    document.addEventListener("keydown", function (event) {
      if (!lightbox.classList.contains("is-open")) return;

      if (event.key === "Escape") {
        event.preventDefault();
        closeLightbox();
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        render(current - 1);
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        render(current + 1);
        return;
      }

      if (event.key === "Tab") {
        var focusable = [lbClose, lbPrev, lbNext].filter(Boolean);
        if (!focusable.length) return;

        var first = focusable[0];
        var last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
  }

  /* ------------------------------------------------------------
     Mobile menu
     ------------------------------------------------------------ */
  var navToggle = document.querySelector(".nav-toggle");
  var navMenu = document.getElementById("site-menu");

  function closeMenu() {
    if (!navToggle || !navMenu) return;
    navMenu.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Open menu");
  }

  if (navToggle && navMenu) {
    navToggle.addEventListener("click", function () {
      var open = navMenu.classList.toggle("is-open");
      navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      navToggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });

    navMenu.addEventListener("click", function (event) {
      if (event.target.closest("a")) closeMenu();
    });

    document.addEventListener("click", function (event) {
      if (navMenu.contains(event.target) || navToggle.contains(event.target)) return;
      closeMenu();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") closeMenu();
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 720) closeMenu();
    }, { passive: true });
  }

  /* ------------------------------------------------------------
     Section nav
     ------------------------------------------------------------ */
  var navLinks = Array.prototype.slice.call(document.querySelectorAll(".nav-link"));
  var sections = navLinks
    .map(function (link) {
      var id = link.getAttribute("href");
      return id && id.charAt(0) === "#" ? document.querySelector(id) : null;
    })
    .filter(Boolean);

  function markActive() {
    if (!sections.length) return;

    var point = window.innerHeight * 0.42;
    var activeIndex = -1;

    sections.forEach(function (section, index) {
      if (section.getBoundingClientRect().top <= point) {
        activeIndex = index;
      }
    });

    navLinks.forEach(function (link, index) {
      link.classList.toggle("is-active", index === activeIndex);
    });
  }

  var scrollFrame = 0;

  function onScroll() {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(function () {
      scrollFrame = 0;
      updateProgress();
      updateHeader();
      markActive();
    });
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", function () {
    updateProgress();
  }, { passive: true });

  updateProgress();
  updateHeader();
  markActive();
})();
