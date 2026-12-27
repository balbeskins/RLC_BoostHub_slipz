"use strict";

/**
 * Car presets: the 3D car (game window).
 *
 * The game ships three.js and an Octane model (renderer/vendor/three.min.js, renderer/models/octane-model.js) for
 * the car on its own screens (renderer/car3d.js). That car is one shared canvas the game moves around on every
 * redraw, so we draw our own: one renderer of this plugin, moved between our places (the editor, the home card,
 * the match preview). Small places get a still picture of it instead of a live canvas.
 *
 * What the model can show: the body shape of the Octane, the two body colours (primary and accent, through the
 * model's paint mask), the finish (how matte or metallic), the paint of the wheels (on the rims) and the
 * esports decals the game can read from Rocket League (images of { kind, images } from its decal reader).
 *
 * ctx.carStage = { available(), attach(host), look(look), spin(dx), snapshot(look, w, h) }
 */
module.exports = function activate(ctx) {
  const log = ctx.log;
  const SPIN = 0.28; // rad per second while idle
  const REST = -0.62; // the three-quarter view
  const IDLE_AFTER = 2.4; // seconds after a drag before it turns again

  let loading = null;
  let S = null; // the scene, once built

  function webgl() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) {
      return false;
    }
  }
  const haveLibs = () => !!(window.THREE && window.OCTANE_MODEL && window.OCTANE_MODEL.parts);

  function addScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("could not load " + src));
      document.head.appendChild(s);
    });
  }

  /** three.js and the model: through the game's own loader when it is there (so they load once) */
  function load() {
    if (haveLibs()) return Promise.resolve(true);
    if (loading) return loading;
    if (!webgl()) return (loading = Promise.resolve(false));
    loading = new Promise((resolve) => {
      let spare = null;
      const car = window.car3d;
      if (car && typeof car.place === "function") {
        // a hidden place for the game's car: it loads the files, then stops drawing when the place goes
        spare = document.createElement("div");
        spare.style.cssText = "position:fixed;left:-5000px;top:0;width:8px;height:4px;overflow:hidden;pointer-events:none;";
        document.body.appendChild(spare);
        try {
          car.place(spare, { primary: "#2b6cb0", secondary: "#f2f2f2" }, null);
        } catch (e) {
          log.warn("the game's car did not start: " + (e && e.message));
        }
      } else {
        addScript("vendor/three.min.js")
          .then(() => addScript("models/octane-model.js"))
          .catch((e) => log.warn(e.message));
      }
      const started = Date.now();
      const wait = () => {
        if (haveLibs() || Date.now() - started > 20000) {
          if (spare) spare.remove();
          if (!haveLibs()) log.warn("three.js or the car model is missing: the presets show without a 3D car");
          resolve(haveLibs());
          return;
        }
        setTimeout(wait, 120);
      };
      wait();
    });
    return loading;
  }

  // ------------------------------------------------------------------ the scene

  function bytes(b64) {
    const s = atob(b64);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out.buffer;
  }

  /** one part of the model: positions are 16-bit, scaled by the model's box; normals 8-bit */
  function geometry(T, part, scale) {
    const raw = new Int16Array(bytes(part.position));
    const pos = new Float32Array(raw.length);
    for (let i = 0; i < raw.length; i++) pos[i] = (raw[i] / 32767) * scale[i % 3];
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.BufferAttribute(pos, 3));
    g.setAttribute("normal", new T.BufferAttribute(new Int8Array(bytes(part.normal)), 3, true));
    g.setAttribute("uv", new T.BufferAttribute(new Float32Array(bytes(part.uv)), 2));
    if (part.uv1) g.setAttribute("cpUv1", new T.BufferAttribute(new Float32Array(bytes(part.uv1)), 2));
    g.setIndex(new T.BufferAttribute(part.index32 ? new Uint32Array(bytes(part.index)) : new Uint16Array(bytes(part.index)), 1));
    return g;
  }

  /** soft studio light for reflections: a dark room with three bright panels */
  function studio(T, renderer) {
    const room = new T.Scene();
    room.add(new T.Mesh(new T.BoxGeometry(14, 14, 14), new T.MeshBasicMaterial({ color: 0x24262b, side: T.BackSide })));
    const panel = (w, hgt, at, level) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, hgt), new T.MeshBasicMaterial({ color: new T.Color(level, level * 0.97, level * 0.92), side: T.DoubleSide }));
      m.position.set(at[0], at[1], at[2]);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel(8, 3, [0, 6, 0.5], 4.2);
    panel(3, 5, [-6, 2, 3], 2.2);
    panel(3, 5, [6, 1.5, -3], 1.4);
    const pm = new T.PMREMGenerator(renderer);
    const tex = pm.fromScene(room, 0.04).texture;
    pm.dispose();
    return tex;
  }

  function floorShadow(T) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(128, 128, 6, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.6)");
    grad.addColorStop(0.55, "rgba(0,0,0,0.26)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const m = new T.Mesh(new T.PlaneGeometry(1.9, 1.25), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    return m;
  }

  function build() {
    const T = window.THREE;
    const M = window.OCTANE_MODEL;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const canvas = renderer.domElement;
    canvas.className = "cp-canvas";

    const scene = new T.Scene();
    scene.environment = studio(T, renderer);
    const key = new T.DirectionalLight(0xffffff, 1.7);
    key.position.set(-2, 3, 2.5);
    const rim = new T.DirectionalLight(0xfff0dc, 1.0);
    rim.position.set(2.5, 1.6, -3);
    const front = new T.DirectionalLight(0xffffff, 0.8);
    front.position.set(0.6, 1.2, 3);
    scene.add(key, rim, front, new T.HemisphereLight(0xffffff, 0x2a2a2a, 0.5));

    const loader = new T.TextureLoader();
    const waits = [];
    const tex = (src, colour) => {
      let done;
      waits.push(new Promise((r) => (done = r)));
      const t = loader.load(src, () => done(), undefined, () => done());
      t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const mask = tex(M.textures.mask, false);
    const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    blank.needsUpdate = true;

    // the body: the mask's red channel says where the primary (high), the accent (middle) and bare parts (low) are
    const u = {
      cpFirst: { value: new T.Color("#2463c9") },
      cpSecond: { value: new T.Color("#e6e6e6") },
      cpBare: { value: new T.Color("#16181c") },
      cpDecalMode: { value: 0 },
      cpDecal: { value: blank },
    };
    const body = new T.MeshStandardMaterial({ map: mask, metalness: 0.3, roughness: 0.36 });
    body.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 cpUv1;\nvarying vec2 vCpUv1;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvCpUv1 = cpUv1;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 cpFirst;\nuniform vec3 cpSecond;\nuniform vec3 cpBare;\nuniform int cpDecalMode;\nuniform sampler2D cpDecal;\nvarying vec2 vCpUv1;"
        )
        .replace(
          "#include <map_fragment>",
          [
            "#ifdef USE_MAP",
            "  float zone = texture2D( map, vMapUv ).r;",
            "  vec3 paint = mix( cpBare, cpSecond, smoothstep( 0.10, 0.20, zone ) );",
            "  paint = mix( paint, cpFirst, smoothstep( 0.45, 0.65, zone ) );",
            "  if ( cpDecalMode == 1 ) paint = texture2D( cpDecal, vMapUv ).rgb;",
            "  else if ( cpDecalMode == 3 ) { vec4 ink = texture2D( cpDecal, vMapUv ); paint = mix( cpFirst, ink.rgb, ink.a ); }",
            "  else if ( cpDecalMode == 2 ) paint = mix( paint, texture2D( cpDecal, vCpUv1 ).rgb, smoothstep( 0.10, 0.20, zone ) );",
            "  diffuseColor.rgb *= paint;",
            "#endif",
          ].join("\n")
        );
    };
    const mats = {
      body,
      paint: new T.MeshStandardMaterial({ color: 0xe6e6e6, metalness: 0.4, roughness: 0.35 }),
      chassis: new T.MeshStandardMaterial({ color: 0x33373e, metalness: 0.55, roughness: 0.45 }),
      window: new T.MeshStandardMaterial({ color: 0x0a0d12, metalness: 0.2, roughness: 0.06 }),
      lights: new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3d6, emissiveIntensity: 1.2 }),
      rim: new T.MeshStandardMaterial({ color: 0x43474e, metalness: 0.88, roughness: 0.26 }),
      tread: new T.MeshStandardMaterial({ map: tex(M.textures.tire, true), normalMap: tex(M.textures.tireNormal, false), metalness: 0, roughness: 0.85 }),
    };
    const car = new T.Group();
    for (const part of M.parts) car.add(new T.Mesh(geometry(T, part, M.scale), mats[part.kind] || mats.chassis));
    car.rotation.y = REST;
    scene.add(floorShadow(T), car);

    const camera = new T.PerspectiveCamera(22, 2, 0.05, 30);
    const s = {
      T,
      renderer,
      canvas,
      scene,
      camera,
      car,
      mats,
      u,
      blank,
      loader,
      host: null,
      size: "",
      running: false,
      last: 0,
      dragX: null,
      idleUntil: 0,
      lookKey: "",
      decalKey: "",
      decalWant: "",
      textures: new Map(),
      // the model's own pictures (paint mask, tyres): a still picture waits for them
      ready: Promise.all(waits),
    };

    canvas.addEventListener("pointerdown", (e) => {
      s.dragX = e.clientX;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (e) => {
      if (s.dragX == null) return;
      s.car.rotation.y += (e.clientX - s.dragX) * 0.012;
      s.dragX = e.clientX;
    });
    const up = () => {
      s.dragX = null;
      s.idleUntil = performance.now() / 1000 + IDLE_AFTER;
      canvas.classList.remove("dragging");
    };
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    if (window.ResizeObserver) s.observer = new ResizeObserver(() => fit(s));
    return s;
  }

  /** frame the car for a width x height picture: the whole car fits at any angle */
  function frame(s, w, h, still) {
    const aspect = w / h;
    const v = (s.camera.fov * Math.PI) / 360;
    const hv = Math.atan(Math.tan(v) * aspect);
    // turning, the car needs room for every angle; a still picture only for the three-quarter view
    const r = still ? 0.5 : 0.8;
    const d = Math.max(r / Math.tan(v), r / Math.tan(hv)) * 1.04;
    const dir = new s.T.Vector3(0, 0.34, 1).normalize();
    s.camera.aspect = aspect;
    s.camera.position.set(dir.x * d, 0.24 + dir.y * d, dir.z * d);
    s.camera.lookAt(0, 0.22, 0);
    s.camera.updateProjectionMatrix();
  }

  function fit(s) {
    if (!s.host) return;
    const w = Math.max(1, Math.round(s.host.clientWidth));
    const h = Math.max(1, Math.round(s.host.clientHeight));
    if (s.size === w + "x" + h) return;
    s.size = w + "x" + h;
    s.renderer.setSize(w, h, false);
    s.canvas.style.width = "100%";
    s.canvas.style.height = "100%";
    frame(s, w, h);
  }

  function tick(now) {
    const s = S;
    if (!s.host || !s.canvas.isConnected) {
      s.running = false;
      return;
    }
    const t = now / 1000;
    const dt = s.last ? Math.min(0.1, t - s.last) : 0;
    s.last = t;
    if (s.dragX == null && t >= s.idleUntil && !document.hidden) s.car.rotation.y += SPIN * dt;
    fit(s);
    s.renderer.render(s.scene, s.camera);
    requestAnimationFrame(tick);
  }

  // ------------------------------------------------------------------ looks

  function applyLook(s, look) {
    const l = look || {};
    const key = [l.primary, l.secondary, l.rim, JSON.stringify(l.finish || {}), JSON.stringify(l.accentFinish || {})].join("|");
    if (key !== s.lookKey) {
      s.lookKey = key;
      s.u.cpFirst.value.set(l.primary || "#2463c9");
      s.u.cpSecond.value.set(l.secondary || "#e6e6e6");
      s.mats.paint.color.set(l.secondary || "#e6e6e6");
      s.mats.rim.color.set(l.rim || "#43474e");
      const f = l.finish || {};
      s.mats.body.metalness = f.metalness != null ? f.metalness : 0.3;
      s.mats.body.roughness = f.roughness != null ? f.roughness : 0.36;
      const a = l.accentFinish || {};
      s.mats.paint.metalness = a.metalness != null ? a.metalness : 0.4;
      s.mats.paint.roughness = a.roughness != null ? a.roughness : 0.35;
    }
  }

  /** a decal picture: { kind: "octane"|"season", asset, images: { diffuse }|{ bg } } (the game's decal reader) */
  function decalTexture(s, decal) {
    const key = decal.kind + ":" + (decal.asset || "");
    if (s.textures.has(key)) return s.textures.get(key);
    const src = decal.kind === "season" ? decal.images.bg : decal.images.diffuse;
    const p = new Promise((resolve) => {
      const t = s.loader.load(
        src,
        () => resolve(t),
        undefined,
        () => {
          log.warn(`decal picture ${decal.asset || decal.kind} could not be loaded as a texture`);
          resolve(null);
        }
      );
      t.colorSpace = s.T.SRGBColorSpace;
      t.anisotropy = 4;
      t.wrapS = t.wrapT = s.T.RepeatWrapping;
    });
    s.textures.set(key, p);
    return p;
  }

  /** put a decal on (null: none); resolves when it is on */
  function applyDecal(s, decal) {
    const ok = decal && decal.images && (decal.images.bg || decal.images.diffuse);
    const key = ok ? decal.kind + ":" + (decal.asset || "") : "";
    s.decalWant = key;
    if (!ok) {
      s.decalKey = "";
      s.u.cpDecalMode.value = 0;
      return Promise.resolve();
    }
    if (s.decalKey === key) return Promise.resolve();
    return decalTexture(s, decal).then((t) => {
      if (s.decalWant !== key) return;
      s.decalKey = key;
      if (!t) {
        s.u.cpDecalMode.value = 0;
        return;
      }
      s.u.cpDecal.value = t;
      s.u.cpDecalMode.value = decal.kind === "season" ? 2 : decal.kind === "own" ? 3 : 1;
    });
  }

  // ------------------------------------------------------------------ what the plugin uses

  let current = null; // the look on the live canvas: { look, decal }
  const shots = new Map();

  const stage = {
    /** resolves true when the 3D car can be drawn */
    available() {
      return load().then((ok) => {
        if (!ok) return false;
        if (!S) {
          try {
            S = build();
          } catch (e) {
            log.warn("the 3D car could not be built: " + (e && e.message));
            return false;
          }
        }
        return true;
      });
    },

    /** show the live car inside host (an element with a size); returns a function that takes it away again */
    attach(host) {
      if (!S || !host) return () => {};
      if (S.host && S.observer) S.observer.unobserve(S.host);
      S.host = host;
      S.size = "";
      host.appendChild(S.canvas);
      if (S.observer) S.observer.observe(host);
      fit(S);
      if (!S.running) {
        S.running = true;
        S.last = 0;
        requestAnimationFrame(tick);
      }
      return () => {
        if (S.host !== host) return;
        if (S.observer) S.observer.unobserve(host);
        S.host = null;
        S.canvas.remove();
      };
    },

    /** the look of the live car: { look, decal } (decal: a picture of the game's decal reader, or null) */
    look(look, decal) {
      current = { look, decal: decal || null };
      if (!S) return;
      applyLook(S, look);
      applyDecal(S, decal || null);
    },

    /** turn the live car (the right stick) */
    spin(dx) {
      if (!S) return;
      S.car.rotation.y += dx;
      S.idleUntil = performance.now() / 1000 + IDLE_AFTER;
    },

    /** a still picture (data URL) of a look, three-quarter view; null without 3D */
    snapshot(look, decal, w, h) {
      const key = JSON.stringify([look, decal ? decal.kind + ":" + decal.asset : "", w, h]);
      if (shots.has(key)) return shots.get(key);
      const p = stage.available().then((ok) => {
        if (!ok) return null;
        const s = S;
        return Promise.all([s.ready, applyDecal(s, decal || null)]).then(() => {
          applyLook(s, look);
          const turn = s.car.rotation.y;
          s.car.rotation.y = REST;
          s.renderer.setSize(w, h, false);
          frame(s, w, h, true);
          s.renderer.render(s.scene, s.camera);
          const url = s.canvas.toDataURL("image/png");
          // back to the live car
          s.car.rotation.y = turn;
          s.size = "";
          if (current) {
            applyLook(s, current.look);
            applyDecal(s, current.decal);
          }
          if (s.host) fit(s);
          return url;
        });
      });
      shots.set(key, p);
      if (shots.size > 40) shots.delete(shots.keys().next().value);
      return p;
    },
  };

  ctx.carStage = stage;
};
