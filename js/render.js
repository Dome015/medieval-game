// ------------------------------------------------------------------
// Rendering: the world material, and the pass that turns the frame
// into chunky, dithered pixels.
//
// Everything works directly in display colours (no linear/sRGB
// conversion), like the old hardware: what a texture says is what you
// see, times the light.
//
//   Game.uniforms        lighting and fog shared by every material;
//                        js/time.js writes them, nobody else should
//   Game.makeMaterial    the one world material (opaque/cutout/glow),
//                        which can also fade things out with distance
//   Game.createScreen    low-res target + whole-number upscale + dither
// ------------------------------------------------------------------
(function () {
  "use strict";

  const MAX_LIGHTS = 8;
  Game.MAX_LIGHTS = MAX_LIGHTS;

  Game.uniforms = {
    uTime: { value: 0 },
    uSnap: { value: new THREE.Vector2(0, 0) }, // 0 = off (the editor)
    uAmbientSky: { value: new THREE.Color(0.7, 0.69, 0.64) },
    uAmbientGround: { value: new THREE.Color(0.4, 0.38, 0.33) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color(0.4, 0.38, 0.33) },
    uFogColor: { value: new THREE.Color(0.6, 0.58, 0.5) },
    uFogNear: { value: 90 },
    uFogFar: { value: 260 },
    uFogSoft: { value: 0 },   // how evenly it thickens; js/weather.js
    uFogMost: { value: 0.9 }, // how much the fog hides at most; js/weather.js
    uFogGone: { value: 4000 }, // past uFogFar it closes in, until all is gone here
    uGlow: { value: 0.4 }, // how much lit windows outshine daylight
    uLamp: { value: 0 },   // lamps that are only lit at night (glow: "night"): 0 out, 1 lit
    // The inside of solid things (people, animals) is drawn as their
    // own surface, lit the same, so a slit at a joint shows cloth, not the
    // sky. uHoles 1 paints it flat uInside instead: the model lab's
    // magenta, for finding such holes (?holes, key V).
    uInside: { value: new THREE.Color(1, 0, 1) },
    uHoles: { value: 0 },
    uLightPos: { value: [] },   // xyz + radius
    uLightColor: { value: [] },
  };
  for (let i = 0; i < MAX_LIGHTS; i++) {
    Game.uniforms.uLightPos.value.push(new THREE.Vector4(0, -999, 0, 1));
    Game.uniforms.uLightColor.value.push(new THREE.Vector3(0, 0, 0));
  }

  const BAYER = [
    "float bayer4(vec2 p) {",
    "  ivec2 i = ivec2(mod(p, 4.0));",
    "  int n = i.x + i.y * 4;",
    "  float m[16] = float[16](0.,8.,2.,10., 12.,4.,14.,6., 3.,11.,1.,9., 15.,7.,13.,5.);",
    "  return (m[n] + 0.5) / 16.0;",
    "}",
  ].join("\n");

  const VERTEX_COMMON = [
    "uniform vec2 uSnap;",
    "vec4 snapped(vec4 p) {",
    "  if (uSnap.x > 0.0 && p.w > 0.05) {",
    "    vec2 g = uSnap * 0.5;",
    "    p.xy = floor(p.xy / p.w * g + 0.5) / g * p.w;",
    "  }",
    "  return p;",
    "}",
  ].join("\n");

  const LIGHT_VERTEX = [
    "uniform vec3 uAmbientSky; uniform vec3 uAmbientGround;",
    "uniform vec3 uSunDir; uniform vec3 uSunColor;",
    "vec3 daylight(vec3 n) {",
    "  return mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5)",
    "       + uSunColor * max(dot(n, uSunDir), 0.0);",
    "}",
  ].join("\n");

  // Lanterns and fires, per pixel so big flat walls catch them too.
  const LIGHT_FRAGMENT = [
    "uniform vec4 uLightPos[" + MAX_LIGHTS + "]; uniform vec3 uLightColor[" + MAX_LIGHTS + "];",
    "uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform float uFogMost; uniform float uFogSoft; uniform float uFogGone;",
    "varying vec3 vWorld; varying vec3 vNormal2; varying float vDist;",
    "vec3 lamps() {",
    "  vec3 sum = vec3(0.0);",
    "  for (int i = 0; i < " + MAX_LIGHTS + "; i++) {",
    "    vec3 d = uLightPos[i].xyz - vWorld;",
    "    float f = clamp(1.0 - length(d) / uLightPos[i].w, 0.0, 1.0);",
    "    float facing = 0.35 + 0.65 * max(dot(normalize(d), vNormal2), 0.0);",
    "    sum += uLightColor[i] * f * f * facing;",
    "  }",
    "  return sum;",
    "}",
    // Very close to a lamp: hold back all channels together, so warm
    // light stays warm instead of clipping to yellow.
    "vec3 capped(vec3 l) { return l * min(1.0, 1.35 / max(l.r, max(l.g, l.b))); }",
    "float fogAmount() {",
    "  float f = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
    // On a clear day never total: distant hills stay a shade darker
    // than the sky. In thick fog they are gone.
    // Far beyond that, though, the haze closes in: the far side of the
    // world fades in as you come nearer, instead of walling you in.
    "  float most = mix(1.0 - (1.0 - f) * (1.0 - f), f * f * (3.0 - 2.0 * f), uFogSoft) * uFogMost;",
    "  return mix(most, 1.0, smoothstep(uFogFar, uFogGone, vDist));",
    "}",
  ].join("\n");
  Game.glsl = {
    bayer: BAYER, vertexCommon: VERTEX_COMMON,
    lightVertex: LIGHT_VERTEX, lightFragment: LIGHT_FRAGMENT,
  };

  // Things come and go in the distance through the dither pattern,
  // each as a whole: `near` is 1 up close and 0 from `to` metres on.
  // A simple far version uses the same pattern the other way round, so
  // together they always cover exactly every pixel.
  const FADE_VERTEX = [
    "varying vec2 vFade;", // x: show below this, y: hide below this
    "float nearness(float d, float to) { return clamp((to - d) / (to * 0.15), 0.0, 1.0); }",
    "bool faded(vec2 home, float from, float to) {",
    "  float d = distance(home, cameraPosition.xz);",
    "  vFade = vec2(nearness(d, to), from > 0.0 ? nearness(d, from) : 0.0);",
    "  return vFade.x <= 0.0 || vFade.y >= 1.0;",
    "}",
  ].join("\n");
  const FADE_FRAGMENT = [
    "varying vec2 vFade;",
    "bool unseen() { float b = bayer4(gl_FragCoord.xy); return b >= vFade.x || b < vFade.y; }",
  ].join("\n");
  const NOWHERE = "vec4(0.0, 0.0, 2.0, 1.0)"; // outside the picture
  Game.glsl.fadeVertex = FADE_VERTEX;
  Game.glsl.fadeFragment = FADE_FRAGMENT;
  Game.glsl.nowhere = NOWHERE;

  const WORLD_VERTEX = [
    VERTEX_COMMON, LIGHT_VERTEX,
    "#ifdef FADE", FADE_VERTEX, "#endif",
    "#ifdef HOMES", "attribute vec4 home;", "#endif", // centre x, z; from, to
    "#ifdef ATLAS",
    "  attribute float tex; flat varying int vTex; uniform sampler2D uAtlasInfo;",
    "#endif",
    "#ifdef REACH_UNIFORM", "uniform float uReach;", "#endif",
    "#ifdef BONES", "attribute float bone; uniform mat4 uBones[BONES];", "#endif", // (Game.meltRig, js/rig.js)
    "uniform float uTime;",
    "varying vec2 vUv; varying vec3 vTint; varying vec3 vLight;",
    "varying vec3 vWorld; varying vec3 vNormal2; varying float vDist;",
    "void main() {",
    "  vUv = uv; vTint = color.rgb;",
    "  bool windy = false;",
    "  #ifdef WIND",
    "    windy = true;",
    "  #endif",
    "  #ifdef ATLAS",
    "    vTex = int(tex + 0.5);",
    "  #endif",
    "  vec4 p = vec4(position, 1.0); vec3 n = normal;",
    "  #ifdef USE_INSTANCING",
    "    p = instanceMatrix * p;",
    "  #endif",
    "  #ifdef USE_INSTANCING_COLOR",
    "    vTint *= instanceColor;",
    "  #endif",
    "  #ifdef BONES",
    "    mat4 place = uBones[int(bone + 0.5)];",
    "  #else",
    "    mat4 place = modelMatrix;",
    "  #endif",
    "  p = place * p;",
    "  n = normalize(mat3(place) * n);",
    "  if (windy) p.xz += uv.y * uv.y * 0.07 * sin(uTime * 1.3 + p.x * 0.6 + vec2(0.0, 1.4) + p.z * 0.4);",
    "  vWorld = p.xyz; vNormal2 = n; vLight = daylight(n);",
    "  vec4 mv = viewMatrix * p; vDist = length(mv.xyz);",
    // Rigs (people, horses, the wagon) snap each part whole: every
    // vertex moves by the step that puts the part's pivot on a pixel.
    // Snapped one by one, the layers of a part (a beard over the chin,
    // a collar over the neck, a sleeve over the arm) each moved their
    // own way, and a pixel of what lies tucked under showed through.
    // The part still jumps from pixel to pixel as it moves.
    "  #ifdef SOLID",
    "    vec4 c = projectionMatrix * mv;",
    "    vec4 o = projectionMatrix * (viewMatrix * vec4(place[3].xyz, 1.0));",
    "    if (uSnap.x > 0.0 && o.w > 0.05 && c.w > 0.05) c.xy += (snapped(o).xy - o.xy) / o.w * c.w;",
    "    gl_Position = c;",
    "  #else",
    "    gl_Position = snapped(projectionMatrix * mv);",
    "  #endif",
    "  #ifdef HOMES",
    "    vTint *= 1.25;", // stored in bytes, with room above 1
    "    if (faded(home.xy, home.z, home.w)) gl_Position = " + NOWHERE + ";",
    "  #endif",
    "  #ifdef REACH",
    "    if (faded((modelMatrix * instanceMatrix[3]).xz, 0.0, REACH)) gl_Position = " + NOWHERE + ";",
    "  #endif",
    "  #ifdef REACH_UNIFORM",
    "    if (faded((modelMatrix * instanceMatrix[3]).xz, 0.0, uReach)) gl_Position = " + NOWHERE + ";",
    "  #endif",
    "}",
  ].join("\n");

  // Many textures in one picture (Game.atlas, js/builder.js), so that
  // merged scenery needs one draw instead of one per texture. Each
  // corner says which texture it uses. Repeating, and the pre-shrunk
  // copies chosen as the graphics card would, are done here by hand:
  // the screen is small, so this costs next to nothing.
  //   uAtlasInfo, row = texture: columns 0-7 where each shrunken copy
  //   is (x, y, w, h); column 8 (cutout, glow, wind, fit); 9 (copies).
  const ATLAS_FRAGMENT = [
    "uniform sampler2D uAtlas; uniform sampler2D uAtlasInfo; flat varying int vTex;",
    "vec4 atlas(vec2 uv, inout bool glows, inout bool nightly) {",
    "  vec4 flags = texelFetch(uAtlasInfo, ivec2(8, vTex), 0);",
    "  float copies = texelFetch(uAtlasInfo, ivec2(9, vTex), 0).x;",
    "  vec4 r = texelFetch(uAtlasInfo, ivec2(0, vTex), 0);",
    "  vec2 t = uv * r.zw;", // in pixels of the full-size copy
    "  float rho = max(length(dFdx(t)), length(dFdy(t)));",
    "  float l = log2(max(rho, 1e-6)) - 0.6;", // the same bias as texture2D(map, uv, -0.6)
    "  float level = l <= 0.5 ? 0.0 : min(ceil(l + 0.5) - 1.0, copies - 1.0);",
    "  if (level > 0.0) r = texelFetch(uAtlasInfo, ivec2(int(level), vTex), 0);",
    "  vec2 f = vec2(fract(uv.x), flags.x > 0.5 ? clamp(uv.y, 0.0, 0.99999) : fract(uv.y));",
    "  if (flags.y > 0.5) glows = true;",
    "  if (flags.y > 1.5) nightly = true;",
    "  return texelFetch(uAtlas, ivec2(r.xy + min(floor(f * r.zw), r.zw - 1.0)), 0);",
    "}",
  ].join("\n");

  const WORLD_FRAGMENT = [
    "uniform sampler2D map; uniform float uGlow; uniform float uLamp; uniform float uOpacity; uniform vec3 uInside; uniform float uHoles;",
    BAYER, LIGHT_FRAGMENT,
    "#ifdef FADE", FADE_FRAGMENT, "#endif",
    "varying vec2 vUv; varying vec3 vTint; varying vec3 vLight;",
    "#ifdef ATLAS", ATLAS_FRAGMENT, "#endif",
    "void main() {",
    "  #ifdef FADE",
    "    if (unseen()) discard;",
    "  #endif",
    "  bool glows = false; bool nightly = false;",
    "  #ifdef GLOW",
    "    glows = true;",
    "  #endif",
    "  #ifdef NIGHTLY",
    "    nightly = true;",
    "  #endif",
    "  #ifdef ATLAS",
    "    vec4 t = atlas(vUv, glows, nightly);",
    "    if (t.a < 0.5) discard;",
    "  #elif defined(CUTOUT)",
    "    vec4 t = texture2D(map, vUv);",
    "    if (t.a < 0.5) discard;",
    "  #else",
    "    vec4 t = texture2D(map, vUv, -0.6);",
    "  #endif",
    "  if (uOpacity < bayer4(gl_FragCoord.xy)) discard;", // editor's placement ghost
    "  vec3 light = capped(vLight + lamps());",
    "  float fog = fogAmount();",
    "  #ifdef SOLID",
    // Seen from inside: lit as the surface itself, so a gap at a joint
    // shows only more of the same cloth, never a dark spot. Also the
    // sliver along an outline where the pixel snapping turns an
    // edge-on face round: it must look like the surface, or every
    // outline gets a dark rim.
    "    if (!gl_FrontFacing && uHoles > 0.5) { gl_FragColor = vec4(uInside, 1.0); return; }",
    "  #endif",
    "  if (glows) {",
    // Only the warm pixels shine; stone and iron around them do not.
    "    float warm = smoothstep(0.02, 0.14, t.r - t.b);",
    "    float shine = uGlow * warm;",
    // Lit only at night: by day the same glass is dull and dark.
    "    if (nightly) { shine *= uLamp; t.rgb = mix(t.rgb, mix(vec3(dot(t.rgb, vec3(0.4))) * vec3(0.55, 0.60, 0.58), t.rgb, uLamp), warm); }",
    "    light = mix(light, vec3(1.25), shine); fog *= 1.0 - 0.35 * shine;",
    "  }",
    "  gl_FragColor = vec4(mix(t.rgb * vTint * light, uFogColor, fog), 1.0);",
    "}",
  ].join("\n");

  // options: { cutout, glow, wind }
  //   solid: drawn on both sides, the inside as the surface itself,
  //          so a gap between two parts never shows what is behind them
  //   homes: every vertex knows its object's centre and range (merged
  //          scenery, js/world/scenery.js)
  //   reach: instances fade out at this many metres
  Game.makeMaterial = function (texture, options) {
    const o = options || {};
    const defines = {};
    if (o.cutout) defines.CUTOUT = 1;
    if (o.glow) defines.GLOW = 1;
    if (o.glow === "night") defines.NIGHTLY = 1;
    if (o.wind) defines.WIND = 1;
    if (o.solid && !o.cutout) defines.SOLID = 1;
    if (o.homes) defines.FADE = defines.HOMES = 1;
    if (o.reach) { defines.FADE = 1; defines.REACH = o.reach.toFixed(1); }
    return new THREE.ShaderMaterial({
      uniforms: Object.assign(
        { map: { value: texture }, uOpacity: { value: 1 } }, Game.uniforms),
      defines: defines,
      vertexColors: true,
      // From afar, a window and its wall are all but the same distance
      // away: let the window win.
      polygonOffset: !!(o.far && o.fit), polygonOffsetFactor: -2, polygonOffsetUnits: -16,
      side: o.cutout || o.solid ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: WORLD_VERTEX,
      fragmentShader: WORLD_FRAGMENT,
    });
  };

  // The world material over the atlas: one for all textures.
  //   options: double (both sides: cutouts), wind, homes, far, fit (the far
  //   copies of windows and doors, drawn just in front of their wall),
  //   reach (instances fade out at this many metres; a uniform, so one
  //   shader serves every distance)
  Game.makeAtlasMaterial = function (options) {
    const o = options || {}, atlas = Game.atlas();
    const defines = { ATLAS: 1 };
    if (o.homes) defines.FADE = defines.HOMES = 1;
    if (o.reach) defines.FADE = defines.REACH_UNIFORM = 1;
    if (o.wind) defines.WIND = 1;
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uAtlas: { value: atlas.texture }, uAtlasInfo: { value: atlas.info },
        uOpacity: { value: 1 }, uReach: { value: o.reach || 0 },
      }, Game.uniforms),
      defines: defines,
      vertexColors: true,
      polygonOffset: !!o.fit, polygonOffsetFactor: -2, polygonOffsetUnits: -16,
      side: o.double ? THREE.DoubleSide : THREE.FrontSide,
      vertexShader: WORLD_VERTEX,
      fragmentShader: WORLD_FRAGMENT,
    });
  };

  // For a whole rig in one draw: `atlas` holds what it wears, `bones`
  // are its parts' matrices (Game.meltRig, js/rig.js).
  // `most`: the most parts any of them has, so all share one program.
  const STILL = new THREE.Matrix4();
  Game.makeRigMaterial = function (atlas, bones, most) {
    while (bones.length < most) bones.push(STILL);
    return new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uAtlas: { value: atlas.texture }, uAtlasInfo: { value: atlas.info }, uOpacity: { value: 1 }, uBones: { value: bones },
      }, Game.uniforms),
      defines: { ATLAS: 1, SOLID: 1, BONES: bones.length },
      vertexColors: true, side: THREE.DoubleSide,
      vertexShader: WORLD_VERTEX, fragmentShader: WORLD_FRAGMENT,
    });
  };

  // ---------------------------------------------------------------
  // The screen. The scene is drawn into a small target, then copied
  // up by a whole number of device pixels. Grading, vignette and
  // dithering happen on the small grid, so there is exactly one pixel
  // size on screen and nothing is ever smoothed.
  // ---------------------------------------------------------------
  // Where the scene is drawn first. Whatever warms up the graphics card
  // must draw into one just like it: the card prepares every material
  // once for each kind of picture it is drawn into.
  Game.frameTarget = function (w, h) {
    const target = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      generateMipmaps: false,
    });
    target.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    return target;
  };

  // `byPage`: the canvas stays as small as the picture and the page
  // enlarges it, pixel for pixel the same (css: image-rendering); it
  // saves working out every screen pixel ourselves. Without it the
  // canvas is as large as the window, for tools that read it back.
  Game.createScreen = function (canvas, byPage) {
    const cfg = Game.CONFIG;
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas, antialias: false, powerPreference: "high-performance",
    });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    const target = Game.frameTarget(320, 240);

    const material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        frame: { value: target.texture },
        uPixel: { value: 1 },
        uSize: { value: new THREE.Vector2() },
        uLevels: { value: cfg.colorLevels },
        uDither: { value: cfg.ditherAmount },
        uSaturation: { value: cfg.saturation },
        uContrast: { value: cfg.contrast },
        uVignette: { value: cfg.vignette },
      },
      vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: [
        "uniform sampler2D frame; uniform float uPixel; uniform vec2 uSize;",
        "uniform float uLevels; uniform float uDither; uniform float uSaturation;",
        "uniform float uContrast; uniform float uVignette;",
        BAYER,
        "void main() {",
        "  vec2 p = floor(gl_FragCoord.xy / uPixel);",
        "  vec3 c = texelFetch(frame, ivec2(p), 0).rgb;",
        "  float l = dot(c, vec3(0.30, 0.59, 0.11));",
        "  c = mix(vec3(l), c, uSaturation);",
        // Old-print split tone: cold soot shadows, bone highlights.
        "  c *= mix(vec3(0.96, 0.99, 1.05), vec3(1.03, 1.0, 0.94), smoothstep(0.05, 0.6, l));",
        "  c = (c - 0.42) * uContrast + 0.42;",
        "  vec2 v = (p + 0.5) / uSize * 2.0 - 1.0;",
        "  c *= 1.0 - uVignette * smoothstep(0.45, 1.75, dot(v, v));",
        "  float threshold = mix(0.5, bayer4(p), uDither);",
        "  c = floor(clamp(c, 0.0, 1.0) * (uLevels - 1.0) + threshold) / (uLevels - 1.0);",
        "  gl_FragColor = vec4(c, 1.0);",
        "}",
      ].join("\n"),
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    const quadScene = new THREE.Scene();
    quadScene.add(quad);
    const quadCamera = new THREE.Camera();

    return {
      renderer: renderer,
      material: material,
      pixelSize: 1, // in CSS pixels, for the interface to match
      resize: function (lines) {
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(1, Math.round(window.innerWidth * dpr));
        const h = Math.max(1, Math.round(window.innerHeight * dpr));
        const pixel = Math.max(1, Math.round(h / lines));
        const lw = Math.ceil(w / pixel), lh = Math.ceil(h / pixel);
        renderer.setSize(byPage ? lw : w, byPage ? lh : h, false);
        if (byPage) { // (a cut-off last row or column hangs over the top and right)
          canvas.style.marginTop = (h - lh * pixel) / dpr + "px";
          canvas.style.width = lw * pixel / dpr + "px";
          canvas.style.height = lh * pixel / dpr + "px";
        }
        target.setSize(lw, lh);
        this.enlarged = byPage ? pixel : 1;
        this.size = [w, h];
        material.uniforms.uPixel.value = byPage ? 1 : pixel;
        material.uniforms.uSize.value.set(lw, lh);
        if (cfg.vertexSnap) Game.uniforms.uSnap.value.set(lw, lh);
        this.pixelSize = pixel / dpr;
        document.documentElement.style.setProperty("--px", pixel / dpr + "px");
        // Interface pixels: the same size, unless the window is narrow.
        const ui = Math.max(1, Math.min(pixel, Math.floor(w / 270)));
        document.documentElement.style.setProperty("--ui", ui / dpr + "px");
        return lw / lh;
      },
      // Everything there is, in sight or not, drawn once before play
      // starts: a shader made or a shape sent to the card the moment
      // something first comes round a corner is a hitch.
      prime: function (scene, camera, held) {
        const undo = [];
        const set = function (o, key, value) {
          if (o[key] === value) return;
          const was = o[key];
          undo.push(function () { o[key] = was; });
          o[key] = value;
        };
        [scene, held && held.scene].forEach(function (s) {
          if (!s) return;
          set(s, "visible", true);
          s.children.forEach(function (o) { set(o, "visible", true); });
          s.traverse(function (o) { set(o, "frustumCulled", false); });
        });
        this.render(scene, camera, held);
        undo.forEach(function (f) { f(); });
      },
      // `held` (js/held.js) is drawn over the finished world, so the
      // player's arm never sinks into a wall.
      render: function (scene, camera, held) {
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        if (held && held.scene.visible) {
          held.beforeRender();
          renderer.autoClear = false;
          renderer.clearDepth();
          renderer.render(held.scene, camera);
          renderer.autoClear = true;
        }
        renderer.setRenderTarget(null);
        renderer.render(quadScene, quadCamera);
      },
    };
  };
})();
