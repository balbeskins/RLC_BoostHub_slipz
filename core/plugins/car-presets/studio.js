"use strict";

/**
 * The decal editor (game window and the menu inside Rocket League): a plain drawing program over the car's skin, with
 * the car itself turning beside it.
 *
 *   ctx.decalStudio.open({ body, bodyName, id?, name?, layers?, picture?, primary, secondary, live }) -> Promise<decal | null>
 *
 * Left the tools, in the middle the picture (2048 x 2048) with the car's parts over it, right the car in 3D, what the
 * chosen thing looks like, and the layers. The mouse draws; a controller draws too: on the picture the left stick is
 * the hand, the confirm button the pen, the right stick turns the car.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const KIT = ctx.decalKit;
  const STAGE = ctx.carStage;
  const SIDE = KIT.SIDE;
  const UNDO = 60;

  const COLOURS = ["#ffffff", "#c8ccd2", "#7a7f87", "#2b2e34", "#000000", "#7a1430", "#e0202e", "#ff5a1f", "#ff9d00", "#ffd400", "#9be22d", "#1fae4b", "#0b6b45", "#19c8c0", "#57b5f0", "#1e6bff", "#1b2f8f", "#5a2fc2", "#a04be0", "#ff3fa4", "#ffb3d1", "#8a4b22", "#d9c08c", "#e5b453"];
  const TOOLS = [
    { id: "select", key: "v", name: L("Auswählen", "Select"), d: "M5 3l14 9-6.5 1.2L9 20z" },
    { id: "brush", key: "b", name: L("Pinsel", "Brush"), d: "M4 20c0-3 1-5 3.5-5S11 17 9 19s-5 1-5 1zM9.5 14.5L19 4l1.5 1.5L10.8 16" },
    { id: "eraser", key: "e", name: L("Radierer", "Eraser"), d: "M8 20h12M5 15l8-9 6 5.5L12 20H8.5z" },
    { id: "line", key: "l", name: L("Linie", "Line"), d: "M5 19L19 5" },
    { id: "rect", key: "r", name: L("Rechteck", "Rectangle"), d: "M4 6h16v12H4z" },
    { id: "ellipse", key: "o", name: L("Kreis", "Circle"), d: "M12 5c5 0 8 3 8 7s-3 7-8 7-8-3-8-7 3-7 8-7z" },
    { id: "triangle", key: "d", name: L("Dreieck", "Triangle"), d: "M12 4l9 16H3z" },
    { id: "text", key: "t", name: L("Text", "Text"), d: "M5 5h14M12 5v15M9 20h6" },
    { id: "image", key: "i", name: L("Bild einfügen", "Add a picture"), d: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.5h.01" },
  ];
  const GLYPH = {
    undo: "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3",
    redo: "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3",
    up: "M12 19V5M6 11l6-6 6 6",
    down: "M12 5v14M6 13l6 6 6-6",
    copy: "M9 9h11v11H9zM5 15H4V4h11v1",
    del: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    lines: "M4 4h16v16H4zM4 12h16M12 4v16",
    fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  };
  const glyph = (d) => {
    const el = h("i", { class: "ds-g" });
    el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    return el;
  };
  const NAMES = { image: L("Bild", "Picture"), rect: L("Rechteck", "Rectangle"), ellipse: L("Kreis", "Circle"), triangle: L("Dreieck", "Triangle"), line: L("Linie", "Line"), text: L("Text", "Text"), stroke: L("Pinselstrich", "Brush stroke") };

  // ------------------------------------------------------------------ pictures

  /** @type {Map<string, HTMLImageElement>} */ const loaded = new Map();
  /** a data URL as a picture that can be painted @param {string} src @returns {Promise<HTMLImageElement>} */
  function load(src) {
    const had = loaded.get(src);
    if (had) return Promise.resolve(had);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => (loaded.set(src, img), resolve(img));
      img.onerror = () => reject(new Error("no picture"));
      img.src = src;
    });
  }
  const picture = (src) => loaded.get(src) || null;
  const canvasOf = (w, hh) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = hh;
    return c;
  };
  /** a file somebody picked, as a data URL no bigger than the skin (a photo of 40 megapixels is no layer) */
  async function fileUrl(file) {
    const raw = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsDataURL(file);
    });
    const img = new Image();
    await new Promise((resolve, reject) => ((img.onload = resolve), (img.onerror = () => reject(new Error("no picture"))), (img.src = raw)));
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("no picture");
    const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const small = k === 1 && /^data:image\/(png|jpeg|webp);/.test(raw) && raw.length < 6e6;
    let url = raw;
    if (!small) {
      const c = canvasOf(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      url = c.toDataURL("image/webp", 0.95);
    }
    await load(url);
    return { url, raw, w: img.naturalWidth, h: img.naturalHeight };
  }
  /** asks for a picture file; inside Rocket League the menu's own list comes up for it (ingame/ui/p-files.js) */
  function pickFile() {
    return new Promise((resolve) => {
      const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp" });
      input.addEventListener("change", () => resolve(input.files && input.files[0] ? input.files[0] : null));
      input.addEventListener("cancel", () => resolve(null));
      input.click();
    });
  }

  /** a drawing as the files the library keeps */
  async function files(doc) {
    for (const x of doc.layers) if (x.t === "image") await load(x.src).catch(() => null);
    const full = canvasOf(SIDE, SIDE);
    KIT.paint(full.getContext("2d", { willReadFrequently: false }), doc, picture);
    const small = canvasOf(192, 192);
    const g = small.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(full, 0, 0, 192, 192);
    return { picture: full.toDataURL("image/png"), share: full.toDataURL("image/webp", 0.86), thumb: small.toDataURL("image/png") };
  }

  // ------------------------------------------------------------------ the car in 3D

  const un = (b64, T) => {
    const s = atob(b64);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new T(u.buffer);
  };
  const part = (x) => x && { position: un(x.position, Float32Array), normal: un(x.normal, Int8Array), uv: un(x.uv, Float32Array), index: un(x.index, Uint32Array) };
  /** the shape of a car (body-mesh.js), or null: Rocket League keeps about half of them to itself */
  let kept = { body: 0, mesh: /** @type {any} */ (null) };
  async function meshOf(body) {
    if (kept.body === body && kept.mesh) return kept.mesh;
    const m = await ctx.invoke("bodyMesh", { body }).catch(() => null);
    const mesh = m && m.skin ? { skin: part(m.skin), rest: part(m.rest), wheels: m.wheels || [] } : null;
    kept = { body, mesh };
    return mesh;
  }

  /** a small stage of its own: { el, texture(), turn(dx, dy), colours(a, b), stop() } @param {any} mesh @param {HTMLCanvasElement} skin */
  function stage(mesh, skin, primary, secondary) {
    const T = window.THREE;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = T.ACESFilmicToneMapping;
    const el = renderer.domElement;
    el.className = "ds-3d";
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0x3a3f48, 2.1));
    for (const [c, k, p] of [[0xffffff, 2.4, [120, 160, 90]], [0xfff0dc, 1.6, [-140, 80, -120]], [0xffffff, 1.1, [20, 60, 180]]]) {
      const l = new T.DirectionalLight(c, k);
      l.position.set(...p);
      scene.add(l);
    }
    const map = new T.CanvasTexture(skin);
    map.flipY = false;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const own = { value: new T.Color(primary) };
    const paint = new T.MeshStandardMaterial({ map, metalness: 0.25, roughness: 0.42, side: T.DoubleSide });
    paint.onBeforeCompile = (sh) => {
      sh.uniforms.dsOwn = own;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 dsOwn;")
        // what is see-through on the decal is the car's own paint
        .replace("#include <map_fragment>", "vec4 dsInk = texture2D( map, vMapUv );\n  diffuseColor.rgb = mix( dsOwn, dsInk.rgb, dsInk.a );");
    };
    const dark = new T.MeshStandardMaterial({ color: secondary, metalness: 0.4, roughness: 0.55, side: T.DoubleSide });
    dark.color.lerp(new T.Color("#23272e"), 0.82);
    const tyre = new T.MeshStandardMaterial({ color: 0x17191d, metalness: 0.1, roughness: 0.85 });
    const rim = new T.MeshStandardMaterial({ color: 0x8f959e, metalness: 0.8, roughness: 0.35 });
    const car = new T.Group();
    const add = (p, m) => {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(p.position, 3));
      g.setAttribute("normal", new T.BufferAttribute(p.normal, 3, true));
      g.setAttribute("uv", new T.BufferAttribute(p.uv, 2));
      g.setIndex(new T.BufferAttribute(p.index, 1));
      car.add(new T.Mesh(g, m));
    };
    add(mesh.skin, paint);
    if (mesh.rest) add(mesh.rest, dark);
    for (const w of mesh.wheels) {
      for (const [r, wide, m] of [[w.r, w.w, tyre], [w.r * 0.62, w.w + 0.6, rim]]) {
        const x = new T.Mesh(new T.CylinderGeometry(r, r, wide, 28), m);
        x.rotation.x = Math.PI / 2;
        x.position.set(w.at[0], w.at[1], w.at[2]);
        car.add(x);
      }
    }
    const box = new T.Box3().setFromObject(car);
    const mid = box.getCenter(new T.Vector3());
    car.position.set(-mid.x, -mid.y, -mid.z);
    scene.add(car);
    const camera = new T.PerspectiveCamera(26, 1.6, 1, 2000);
    const far = box.getSize(new T.Vector3()).length() * 1.32;
    let yaw = 0.75, pitch = 0.38, raf = 0, stopped = false;
    const draw = () => {
      raf = 0;
      if (stopped) return;
      const w = el.parentElement ? el.parentElement.clientWidth : 0;
      const hh = el.parentElement ? el.parentElement.clientHeight : 0;
      if (!w || !hh) return;
      const size = renderer.getSize(new T.Vector2());
      if (size.x !== w || size.y !== hh) {
        renderer.setSize(w, hh, false);
        camera.aspect = w / hh;
        camera.updateProjectionMatrix();
      }
      camera.position.set(Math.cos(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.sin(yaw) * Math.cos(pitch) * far);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    };
    const soon = () => (raf = raf || requestAnimationFrame(draw));
    const turn = (dx, dy) => {
      yaw += dx;
      pitch = Math.max(-0.5, Math.min(1.45, pitch + dy));
      soon();
    };
    el.addEventListener("pointerdown", (e) => el.setPointerCapture(e.pointerId));
    el.addEventListener("pointermove", (e) => el.hasPointerCapture(e.pointerId) && turn(e.movementX * 0.011, e.movementY * 0.009));
    const ro = new ResizeObserver(soon);
    soon();
    return {
      el,
      turn,
      watch: (host) => ro.observe(host),
      texture: () => ((map.needsUpdate = true), soon()),
      stop() {
        stopped = true;
        cancelAnimationFrame(raf);
        ro.disconnect();
        map.dispose();
        car.traverse((x) => x.geometry && x.geometry.dispose());
        renderer.dispose();
        renderer.forceContextLoss();
      },
    };
  }

  // ------------------------------------------------------------------ the editor

  let openNow = false;
  /** @returns {Promise<any>} the saved decal, or null */
  function open(q) {
    if (openNow) return Promise.resolve(null);
    openNow = true;
    return new Promise((resolve) => {
      let result = null;
      let end = () => {};
      const o = ctx.ui.overlay({
        kind: "full",
        className: "ds-ov",
        dismiss: false,
        render: (el) => {
          end = editor(el, q, (r) => {
            result = r;
            o.close(r);
          });
        },
        onClose: () => {
          openNow = false;
          end();
          resolve(result);
        },
      });
    });
  }

  function editor(host, q, done) {
    let doc = KIT.clean(q.layers || (q.picture ? KIT.fromPicture(q.picture) : null));
    let name = q.name || "";
    let id = q.id || null;
    let tool = q.picture || q.id ? "select" : "brush";
    let at = -1; // the chosen layer
    let dirty = !!q.picture;
    let busy = false;
    const pen = { fill: "#e0202e", line: "#000000", lw: 40, o: 1, font: KIT.FONTS[0][0], outline: false };
    let lines = true;
    /** @type {any[]} */ const undo = [];
    /** @type {any[]} */ let redo = [];
    const view = { k: 1, x: 0, y: 0, fit: true };
    /** @type {any} */ let car = null;
    /** @type {any} */ let mesh = null;
    let closed = false;

    // the drawing at its real size; the canvas on the page shows a piece of it
    const full = canvasOf(SIDE, SIDE);
    const fg = full.getContext("2d");
    const guide = canvasOf(SIDE, SIDE);
    const board = h("canvas", { class: "ds-canvas", tabindex: "0", "data-focus-key": "ds/board", "aria-label": t(L("Zeichenfläche", "Drawing area")) });
    const bg = board.getContext("2d");
    const wrap = h("div", { class: "ds-board" }, board);
    const cursor = h("i", { class: "ds-hand" });
    wrap.append(cursor);
    const top = h("div", { class: "ds-top" });
    const left = h("div", { class: "ds-tools" });
    const box3d = h("div", { class: "ds-car" });
    const props = h("div", { class: "ds-props" });
    const list = h("div", { class: "ds-layers" });
    const foot = h("div", { class: "ds-foot" });
    wrap.append(foot);
    host.append(h("div", { class: "ds" }, top, left, wrap, h("div", { class: "ds-side" }, box3d, props, list)));

    // ---- painting

    let raf = 0;
    let stale = true;
    /** @type {any} */ let draft = null; // the layer being drawn
    function soon(changed) {
      if (changed) stale = true;
      if (!raf) raf = requestAnimationFrame(show);
    }
    function repaint() {
      KIT.paint(fg, draft ? { ...doc, layers: [...doc.layers, draft] } : doc, picture);
      stale = false;
      if (car) car.texture();
    }
    const scale = () => (window.devicePixelRatio || 1) * (board.clientWidth ? board.getBoundingClientRect().width / board.clientWidth : 1);
    function fitView() {
      const k = Math.min(board.width, board.height) / (SIDE * 1.03);
      view.k = k;
      view.x = (board.width - SIDE * k) / 2;
      view.y = (board.height - SIDE * k) / 2;
    }
    function show() {
      raf = 0;
      if (closed) return;
      const s = scale();
      const w = Math.max(1, Math.round(wrap.clientWidth * s));
      const hh = Math.max(1, Math.round(wrap.clientHeight * s));
      if (board.width !== w || board.height !== hh) {
        board.width = w;
        board.height = hh;
        if (view.fit) fitView();
      }
      if (stale) repaint();
      bg.setTransform(1, 0, 0, 1, 0, 0);
      bg.clearRect(0, 0, w, hh);
      bg.setTransform(view.k, 0, 0, view.k, view.x, view.y);
      // the car's own paint under what is see-through
      bg.fillStyle = q.primary || "#2463c9";
      bg.fillRect(0, 0, SIDE, SIDE);
      bg.imageSmoothingQuality = "medium";
      bg.drawImage(full, 0, 0);
      if (lines) bg.drawImage(guide, 0, 0);
      const x = !draft && doc.layers[at];
      if (x) frame(KIT.boxOf(x), x);
    }
    const HANDLE = 11;
    /** the chosen layer's frame with its corners and the handle to turn it */
    function frame(b, x) {
      bg.save();
      bg.translate(b.x + b.w / 2, b.y + b.h / 2);
      bg.rotate((b.r * Math.PI) / 180);
      const p = 1 / view.k;
      for (const [c, w] of [["rgba(0,0,0,.75)", 4], ["#ffffff", 2]]) {
        bg.strokeStyle = c;
        bg.lineWidth = w * p;
        bg.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      }
      const dots = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => [(sx * b.w) / 2, (sy * b.h) / 2]);
      if (turns(x)) dots.push([0, -b.h / 2 - 34 * p]);
      for (const [dx, dy] of dots) {
        bg.beginPath();
        bg.arc(dx, dy, HANDLE * 0.65 * p, 0, Math.PI * 2);
        bg.fillStyle = "#ffffff";
        bg.fill();
        bg.strokeStyle = "#111";
        bg.lineWidth = 2 * p;
        bg.stroke();
      }
      bg.restore();
    }
    const turns = (x) => x.t !== "stroke" && x.t !== "line";

    // ---- changes, and back again

    function keep() {
      undo.push(doc);
      if (undo.length > UNDO) undo.shift();
      redo = [];
      dirty = true;
    }
    function change(next, sel) {
      keep();
      doc = next;
      if (sel !== undefined) at = sel;
      at = Math.min(at, doc.layers.length - 1);
      soon(true);
      drawSide();
      drawTop();
    }
    function step(from, to) {
      if (!from.length) return;
      to.push(doc);
      doc = from.pop();
      at = Math.min(at, doc.layers.length - 1);
      dirty = true;
      soon(true);
      drawSide();
      drawTop();
    }
    const back = () => step(undo, redo);
    const again = () => step(redo, undo);
    const setLayer = (i, x) => ({ ...doc, layers: doc.layers.map((y, k) => (k === i ? x : y)) });
    /** a slider or a colour being pulled: one step back for all of it */
    let pulling = 0;
    function tweak(patch) {
      const x = doc.layers[at];
      if (!x) return;
      const next = KIT.cleanLayer({ ...x, ...patch });
      if (!next) return;
      if (Date.now() - pulling > 700) keep(), drawTop();
      pulling = Date.now();
      doc = setLayer(at, next);
      soon(true);
    }

    // ---- the hand: mouse, pen, finger, or a controller's stick

    /** a place on the page, on the picture */
    function toDoc(px, py) {
      const r = board.getBoundingClientRect();
      const s = board.width / Math.max(1, r.width);
      return [((px - r.left) * s - view.x) / view.k, ((py - r.top) * s - view.y) / view.k];
    }
    /** @type {any} */ let grab = null;
    function press(x, y, shift) {
      const room = 12 / view.k;
      if (tool === "image" || tool === "text") return;
      if (tool === "select") {
        const chosen = doc.layers[at];
        if (chosen) {
          const b = KIT.boxOf(chosen);
          const a = (-b.r * Math.PI) / 180;
          const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
          const [u, v] = [(x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
          const grip = (HANDLE + 7) / view.k;
          if (turns(chosen) && Math.hypot(u, v + b.h / 2 + 34 / view.k) < grip) return void (grab = { how: "turn", from: chosen, cx, cy });
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (Math.hypot(u - (sx * b.w) / 2, v - (sy * b.h) / 2) < grip) return void (grab = { how: "size", from: chosen, b, sx, sy });
        }
        at = KIT.at(doc, x, y, room);
        grab = at >= 0 ? { how: "move", from: doc.layers[at], x, y } : null;
        drawSide();
        return soon();
      }
      at = -1;
      grab = { how: "draw", x, y };
      if (tool === "brush" || tool === "eraser") draft = { t: "stroke", pts: [x, y], line: pen.fill, lw: pen.lw, off: tool === "eraser", o: tool === "eraser" ? 1 : pen.o };
      else if (tool === "line") draft = { t: "line", x, y, x2: x, y2: y, line: pen.fill, lw: pen.lw, o: pen.o };
      else draft = { t: tool, x, y, w: 1, h: 1, r: 0, fill: pen.fill, line: pen.outline ? pen.line : null, lw: pen.outline ? Math.max(2, pen.lw / 2) : 0, o: pen.o };
      void shift;
      soon(true);
    }
    function move(x, y, shift) {
      if (!grab) return;
      if (grab.how === "draw") {
        if (draft.t === "stroke") {
          const p = draft.pts;
          if (shift) draft.pts = [p[0], p[1], x, y];
          else if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) > 3) {
            p.push(x, y);
            // a very long stroke goes on as the next one: a layer holds only so many points
            if (p.length >= KIT.MAX_POINTS - 2) {
              const done = KIT.cleanLayer(draft);
              const next = { ...draft, pts: [x, y] };
              draft = null;
              if (done) change({ ...doc, layers: [...doc.layers, done] }, -1);
              draft = next;
            }
          }
        } else if (draft.t === "line") {
          if (shift) Math.abs(x - grab.x) > Math.abs(y - grab.y) ? (y = grab.y) : (x = grab.x);
          draft.x2 = x;
          draft.y2 = y;
        } else {
          let [w, hh] = [x - grab.x, y - grab.y];
          if (shift) {
            const m = Math.max(Math.abs(w), Math.abs(hh));
            w = Math.sign(w || 1) * m;
            hh = Math.sign(hh || 1) * m;
          }
          Object.assign(draft, { x: Math.min(grab.x, grab.x + w), y: Math.min(grab.y, grab.y + hh), w: Math.max(1, Math.abs(w)), h: Math.max(1, Math.abs(hh)) });
        }
        return soon(true);
      }
      let next = grab.from;
      if (grab.how === "move") next = KIT.moved(grab.from, x - grab.x, y - grab.y);
      else if (grab.how === "turn") {
        let r = (Math.atan2(y - grab.cy, x - grab.cx) * 180) / Math.PI + 90;
        if (shift) r = Math.round(r / 15) * 15;
        next = { ...grab.from, r: ((r + 540) % 360) - 180 };
      } else {
        // the corner across stays where it is, also on a turned layer
        const { b, sx, sy } = grab;
        const a = (b.r * Math.PI) / 180;
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
        const [fx, fy] = [cx + ((-sx * b.w) / 2) * cos - ((-sy * b.h) / 2) * sin, cy + ((-sx * b.w) / 2) * sin + ((-sy * b.h) / 2) * cos];
        let w = ((x - fx) * cos + (y - fy) * sin) * sx;
        let hh = (-(x - fx) * sin + (y - fy) * cos) * sy;
        // a picture and a text keep their shape; with Shift it is the other way round
        const same = (grab.from.t === "image" || grab.from.t === "text") !== !!shift;
        if (same) {
          const k = Math.max(w / b.w, hh / b.h, 0.02);
          w = b.w * k;
          hh = b.h * k;
        }
        w = Math.max(8, w);
        hh = Math.max(8, hh);
        const [mx, my] = [fx + ((sx * w) / 2) * cos - ((sy * hh) / 2) * sin, fy + ((sx * w) / 2) * sin + ((sy * hh) / 2) * cos];
        next = KIT.fitted(grab.from, { x: mx - w / 2, y: my - hh / 2, w, h: hh });
      }
      if (!grab.kept) keep(), (grab.kept = true);
      doc = setLayer(at, next);
      soon(true);
    }
    function lift() {
      const g = grab;
      grab = null;
      if (!g) return;
      if (g.how !== "draw") return g.kept ? (drawSide(), drawTop()) : undefined;
      const x = draft;
      draft = null;
      // a click without a pull is no shape of one pixel
      const small = x.t === "line" ? Math.hypot(x.x2 - x.x, x.y2 - x.y) < 6 : x.t !== "stroke" && (x.w < 6 || x.h < 6);
      const clean = small ? null : KIT.cleanLayer(x);
      if (!clean) return soon(true);
      change({ ...doc, layers: [...doc.layers, clean] }, clean.t === "stroke" ? -1 : doc.layers.length);
    }

    /** @type {any} */ let pan = null;
    let space = false;
    board.addEventListener("pointerdown", (e) => {
      if (busy) return;
      board.focus({ preventScroll: true });
      board.setPointerCapture(e.pointerId);
      if (e.button === 1 || e.button === 2 || space) return void (pan = { x: e.clientX, y: e.clientY });
      if (e.button) return;
      press(...toDoc(e.clientX, e.clientY), e.shiftKey);
    });
    board.addEventListener("pointermove", (e) => {
      if (pan) {
        const s = board.width / Math.max(1, board.getBoundingClientRect().width);
        view.x += (e.clientX - pan.x) * s;
        view.y += (e.clientY - pan.y) * s;
        view.fit = false;
        pan = { x: e.clientX, y: e.clientY };
        return soon();
      }
      // every place between two pictures counts: a quick hand draws round
      const all = tool === "brush" || tool === "eraser" ? (e.getCoalescedEvents && e.getCoalescedEvents()) || [e] : [e];
      for (const x of all.length ? all : [e]) move(...toDoc(x.clientX, x.clientY), e.shiftKey);
      size(e.clientX, e.clientY);
    });
    const up = () => (pan ? (pan = null) : lift());
    board.addEventListener("pointerup", up);
    board.addEventListener("pointercancel", up);
    board.addEventListener("pointerleave", () => cursor.classList.remove("on"));
    board.addEventListener("contextmenu", (e) => e.preventDefault());
    board.addEventListener("dblclick", () => tool === "select" && doc.layers[at] && doc.layers[at].t === "text" && editText());
    board.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
      },
      { passive: false }
    );
    function zoom(k, px, py) {
      const r = board.getBoundingClientRect();
      const s = board.width / Math.max(1, r.width);
      const [cx, cy] = [((px == null ? r.left + r.width / 2 : px) - r.left) * s, ((py == null ? r.top + r.height / 2 : py) - r.top) * s];
      const next = Math.max(0.1, Math.min(8, view.k * k));
      view.x = cx - ((cx - view.x) * next) / view.k;
      view.y = cy - ((cy - view.y) * next) / view.k;
      view.k = next;
      view.fit = false;
      soon();
    }
    /** how big the pen is, around the pointer */
    function size(px, py) {
      const on = tool === "brush" || tool === "eraser" || tool === "line" || hand.on;
      cursor.classList.toggle("on", on);
      if (!on) return;
      const r = wrap.getBoundingClientRect();
      const s = wrap.clientWidth / Math.max(1, r.width);
      const d = tool === "brush" || tool === "eraser" || tool === "line" ? Math.max(6, (pen.lw * view.k * wrap.clientWidth) / Math.max(1, board.width)) : 14;
      Object.assign(cursor.style, { width: d + "px", height: d + "px", transform: `translate(${(px - r.left) * s - d / 2}px, ${(py - r.top) * s - d / 2}px)` });
    }

    // a controller: the board is one button like any other; pressed, the stick is the hand until "back"
    const hand = { on: false, x: SIDE / 2, y: SIDE / 2, down: false, raf: 0 };
    const onPage = () => {
      const r = board.getBoundingClientRect();
      const s = r.width / Math.max(1, board.width);
      return [r.left + (hand.x * view.k + view.x) * s, r.top + (hand.y * view.k + view.y) * s];
    };
    function takeHand(on) {
      if (hand.on === on) return;
      hand.on = on;
      wrap.classList.toggle("hand", on);
      cancelAnimationFrame(hand.raf);
      if (!on) {
        if (hand.down) (hand.down = false), lift();
        cursor.classList.remove("on");
        return hints();
      }
      let last = performance.now();
      let ready = false; // the press that brought the hand here is no first stroke
      const beat = (now) => {
        if (!hand.on || closed) return;
        const dt = Math.min(50, now - last);
        last = now;
        const p = ctx.input.pads()[0];
        if (p) {
          const dead = (v) => (Math.abs(v || 0) < 0.16 ? 0 : (v || 0) * Math.abs(v || 0));
          const speed = (0.75 * dt * scale()) / view.k;
          const [dx, dy] = [dead(p.axes[0]), dead(p.axes[1])];
          if (dx || dy) {
            hand.x = Math.max(0, Math.min(SIDE, hand.x + dx * speed));
            hand.y = Math.max(0, Math.min(SIDE, hand.y + dy * speed));
            if (hand.down) move(hand.x, hand.y, false);
          }
          const down = !!(p.buttons[0] && p.buttons[0].pressed);
          if (!down) ready = true;
          if (ready && down !== hand.down) {
            hand.down = down;
            if (down) press(hand.x, hand.y, false);
            else lift();
          }
        }
        size(...onPage());
        hand.raf = requestAnimationFrame(beat);
      };
      hand.raf = requestAnimationFrame(beat);
      hints();
    }

    // ---- text and pictures

    function ask(title, value, max, ok) {
      let input;
      const go = (o) => (ok(input.value), o && o.close());
      ctx.ui.overlay({
        kind: "popup",
        title,
        render(body, o) {
          input = h("input", { class: "rlc-input ig-in", maxlength: max, value, spellcheck: "false", onkeydown: (e) => e.key === "Enter" && go(o) });
          body.append(input);
          setTimeout(() => (input.focus(), input.select()), 60);
        },
        buttons: [{ label: L("Abbrechen", "Cancel") }, { label: L("Fertig", "Done"), kind: "gold", onClick: () => void go(null) }],
      });
    }
    function addText() {
      ask(L("Text", "Text"), "", 60, (s) => {
        if (!s.trim()) return;
        // as wide as the letters are, in the middle of what is on screen
        const g = canvasOf(4, 4).getContext("2d");
        g.font = `400 200px ${KIT.FONTS.find((f) => f[0] === pen.font)[1]}`;
        const m = g.measureText(s);
        const hh = 220;
        const w = Math.min(1700, (hh * (m.actualBoundingBoxLeft + m.actualBoundingBoxRight)) / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent));
        const [cx, cy] = middle();
        const x = KIT.cleanLayer({ t: "text", text: s, font: pen.font, x: cx - w / 2, y: cy - hh / 2, w, h: hh, r: 0, fill: pen.fill, line: pen.outline ? pen.line : null, lw: pen.outline ? 12 : 0, o: pen.o });
        if (x) (tool = "select"), change({ ...doc, layers: [...doc.layers, x] }, doc.layers.length), drawTools();
      });
    }
    function editText() {
      const x = doc.layers[at];
      ask(L("Text", "Text"), x.text, 60, (s) => {
        const next = KIT.cleanLayer({ ...x, text: s, w: Math.max(20, (x.w * s.length) / Math.max(1, x.text.length)) });
        if (next && s !== x.text) change(setLayer(at, next));
      });
    }
    const middle = () => [Math.max(200, Math.min(SIDE - 200, (board.width / 2 - view.x) / view.k)), Math.max(200, Math.min(SIDE - 200, (board.height / 2 - view.y) / view.k))];
    async function addPicture() {
      const f = await pickFile();
      if (!f || closed) return;
      try {
        const p = await fileUrl(f);
        // a square one is a design for the whole car, anything else a logo
        const whole = p.w === p.h && p.w >= 1024;
        const k = whole ? SIDE / p.w : Math.min(700 / p.w, 700 / p.h);
        const [cx, cy] = whole ? [SIDE / 2, SIDE / 2] : middle();
        const x = KIT.cleanLayer({ t: "image", src: p.url, x: cx - (p.w * k) / 2, y: cy - (p.h * k) / 2, w: p.w * k, h: p.h * k, r: 0 });
        tool = "select";
        if (x) change({ ...doc, layers: [...doc.layers, x] }, doc.layers.length), drawTools();
      } catch (e) {
        ctx.ui.toast(t(L("Das ist kein Bild, das hier geht (PNG, JPG oder WebP).", "That is no picture that works here (PNG, JPG or WebP).")), "error");
      }
    }

    // ---- the page around it

    const btn = (key, title, d, run, o = {}) => h("button", { class: ["ds-b", o.on && "on", o.cls], "data-focus-key": "ds/" + key, title: title + (o.key ? ` (${o.key})` : ""), "aria-label": title, disabled: !!o.off, onclick: run }, glyph(d));
    /** the controller stays on the button it pressed */
    function swap(el, nodes) {
      const root = el.getRootNode();
      const a = root.activeElement;
      const key = a && el.contains(a) ? a.getAttribute("data-focus-key") : null;
      el.replaceChildren(...nodes.filter(Boolean));
      const again2 = key && [...el.querySelectorAll("[data-focus-key]")].find((x) => x.getAttribute("data-focus-key") === key);
      if (again2) ctx.input.pointer ? again2.focus({ preventScroll: true }) : ctx.focus.mark(again2, true);
    }
    function drawTools() {
      swap(left, TOOLS.map((x) => btn("t/" + x.id, t(x.name), x.d, () => pickTool(x.id), { on: tool === x.id, key: x.key.toUpperCase() })));
      board.style.cursor = tool === "select" ? "default" : "crosshair";
      hints();
    }
    function pickTool(id2) {
      if (id2 === "text") return addText();
      if (id2 === "image") return void addPicture();
      tool = id2;
      if (tool !== "select") at = -1;
      drawTools();
      drawSide();
      soon();
      if (!ctx.input.pointer) ctx.focus.mark(board, true);
    }
    function drawTop() {
      swap(top, [
        h("button", { class: "ds-back", "data-focus-key": "ds/close", onclick: leave }, ctx.icon("back", 18), h("span", null, t(L("Garage", "Garage")))),
        h("input", { class: "ds-name", "data-focus-key": "ds/name", maxlength: 32, value: name, placeholder: t(L("Name des Aufklebers", "Name of the decal")), spellcheck: "false", oninput: (e) => ((name = e.target.value), (dirty = true)) }),
        h("span", { class: "ds-for" }, q.bodyName || ""),
        h("span", { class: "ds-gap" }),
        btn("undo", t(L("Rückgängig", "Undo")), GLYPH.undo, back, { off: !undo.length, key: "Ctrl+Z" }),
        btn("redo", t(L("Wiederholen", "Redo")), GLYPH.redo, again, { off: !redo.length, key: "Ctrl+Y" }),
        btn("fit", t(L("Ganzes Bild", "Whole picture")), GLYPH.fit, () => ((view.fit = true), fitView(), soon()), { key: "0" }),
        mesh ? btn("lines", t(L("Linien des Autos", "The car's lines")), GLYPH.lines, () => ((lines = !lines), drawTop(), soon()), { on: lines, key: "G" }) : null,
        h("button", { class: "ds-save", "data-focus-key": "ds/save", disabled: busy, onclick: save }, busy ? t(L("Speichert …", "Saving …")) : t(L("Speichern", "Save"))),
      ]);
    }
    const slider = (key, label, value, lo, hi, set) => {
      const out = h("em", null, String(Math.round(value)));
      return h("label", { class: "ds-row" }, h("span", null, label), h("input", { type: "range", min: lo, max: hi, value, "data-focus-key": "ds/" + key, oninput: (e) => ((out.textContent = e.target.value), set(Number(e.target.value))) }), out);
    };
    function swatches(key, label, value, set, none) {
      const pickC = h("input", { type: "color", value: value || "#ffffff", "data-focus-key": `ds/${key}/own`, title: t(L("Eigene Farbe", "Your own colour")), oninput: (e) => set(e.target.value), onchange: () => drawSide() });
      return h(
        "div",
        { class: "ds-colours" },
        h("span", null, label),
        h("div", null, none ? h("button", { class: ["ds-c", "none", !value && "on"], "data-focus-key": `ds/${key}/none`, title: none, "aria-label": none, onclick: () => (set(null), drawSide()) }) : null, COLOURS.map((c) => h("button", { class: ["ds-c", c === value && "on"], style: { background: c }, "data-focus-key": `ds/${key}/${c}`, title: c, "aria-label": c, onclick: () => (set(c), drawSide()) })), pickC)
      );
    }
    function drawSide() {
      const x = doc.layers[at];
      const nodes = [];
      if (x) {
        const own = (k) => (v) => tweak({ [k]: v });
        if (x.t === "text") nodes.push(h("div", { class: "ds-row" }, h("button", { class: "ds-wide", "data-focus-key": "ds/text", onclick: editText }, x.text), h("select", { class: "ds-font", "data-focus-key": "ds/font", onchange: (e) => (tweak({ font: e.target.value }), (pen.font = e.target.value)) }, KIT.FONTS.map((f) => h("option", { value: f[0], selected: f[0] === x.font }, f[0])))));
        if (x.t === "line" || x.t === "stroke") {
          if (!x.off) nodes.push(swatches("line", t(L("Farbe", "Colour")), x.line, own("line")));
          nodes.push(slider("lw", t(L("Dicke", "Width")), x.lw, 2, 300, own("lw")));
        } else if (x.t !== "image") {
          nodes.push(swatches("fill", t(L("Farbe", "Colour")), x.fill, own("fill"), t(L("Ohne Füllung", "No fill"))));
          nodes.push(swatches("line", t(L("Rand", "Outline")), x.lw ? x.line : null, (v) => tweak({ line: v, lw: v ? x.lw || 12 : 0 }), t(L("Kein Rand", "No outline"))));
          if (x.lw) nodes.push(slider("lw", t(L("Randdicke", "Outline width")), x.lw, 1, 120, own("lw")));
        }
        nodes.push(slider("o", t(L("Deckkraft", "Opacity")), x.o * 100, 5, 100, (v) => tweak({ o: v / 100 })));
        if (turns(x)) nodes.push(slider("r", t(L("Drehung", "Turn")), x.r, -180, 180, own("r")));
      } else if (tool !== "select") {
        if (tool !== "eraser") nodes.push(swatches("fill", t(L("Farbe", "Colour")), pen.fill, (v) => (pen.fill = v || pen.fill)));
        if (["rect", "ellipse", "triangle"].includes(tool)) nodes.push(swatches("line", t(L("Rand", "Outline")), pen.outline ? pen.line : null, (v) => ((pen.outline = !!v), (pen.line = v || pen.line)), t(L("Kein Rand", "No outline"))));
        nodes.push(slider("lw", tool === "eraser" || tool === "brush" ? t(L("Grösse", "Size")) : t(L("Dicke", "Width")), pen.lw, 2, 300, (v) => (pen.lw = v)));
        if (tool !== "eraser") nodes.push(slider("o", t(L("Deckkraft", "Opacity")), pen.o * 100, 5, 100, (v) => (pen.o = v / 100)));
      } else nodes.push(swatches("base", t(L("Grundfarbe des ganzen Autos", "Base colour of the whole car")), doc.base, (v) => change({ ...doc, base: v }), t(L("Die eigene Farbe des Autos", "The car's own colour"))));
      swap(props, nodes);
      drawLayers();
    }
    function drawLayers() {
      const x = doc.layers[at];
      const shift = (by) => {
        const to = at + by;
        if (to < 0 || to >= doc.layers.length) return;
        const l = doc.layers.slice();
        l.splice(to, 0, l.splice(at, 1)[0]);
        change({ ...doc, layers: l }, to);
      };
      swap(list, [
        h("div", { class: "ds-lhead" }, h("b", null, t(L("Ebenen", "Layers"))), h("span", { class: "ds-gap" }), btn("l/up", t(L("Nach vorne", "Forward")), GLYPH.up, () => shift(1), { off: !x || at === doc.layers.length - 1 }), btn("l/down", t(L("Nach hinten", "Backward")), GLYPH.down, () => shift(-1), { off: !x || !at }), btn("l/copy", t(L("Kopieren", "Copy")), GLYPH.copy, copy, { off: !x, key: "Ctrl+D" }), btn("l/del", t(L("Löschen", "Delete")), GLYPH.del, remove, { off: !x, key: "Del" })),
        h(
          "div",
          { class: "ds-llist" },
          doc.layers.length ? doc.layers.map((y, i) => h("button", { class: ["ds-l", i === at && "on"], "data-focus-key": "ds/layer/" + i, onclick: () => ((at = i), (tool = "select"), drawTools(), drawSide(), soon()) }, h("i", { style: { background: y.t === "image" ? "none" : y.off ? "none" : y.fill || y.line || "none" } }), h("span", null, y.t === "text" ? y.text : y.off ? t(L("Radiert", "Rubbed out")) : t(NAMES[y.t])))).reverse() : h("p", { class: "ds-none" }, t(L("Noch leer. Male los oder füge ein Bild ein.", "Still empty. Start painting or add a picture.")))
        ),
      ]);
    }
    function copy() {
      const x = doc.layers[at];
      if (x) change({ ...doc, layers: [...doc.layers.slice(0, at + 1), KIT.moved(x, 40, 40), ...doc.layers.slice(at + 1)] }, at + 1);
    }
    function remove() {
      if (doc.layers[at]) change({ ...doc, layers: doc.layers.filter((_, i) => i !== at) }, -1);
    }

    // ---- saving, leaving

    async function save() {
      if (busy) return null;
      if (!doc.layers.length && !doc.base) return void ctx.ui.toast(t(L("Der Aufkleber ist noch leer.", "The decal is still empty.")), "error");
      busy = true;
      drawTop();
      await new Promise((r) => setTimeout(r, 30));
      const r = await files(doc)
        .then((f) => ctx.invoke("decalSave", { id, name: name.trim() || t(L("Mein Aufkleber", "My decal")), body: q.body, layers: doc, from: "editor", ...f }))
        .catch((e) => ({ ok: false, error: String((e && e.message) || e) }));
      busy = false;
      if (closed) return null;
      drawTop();
      if (!r || !r.ok) {
        ctx.ui.toast(t(r && r.error === "full" ? L("Deine Sammlung ist voll. Lösche zuerst einen Aufkleber.", "Your collection is full. Delete a decal first.") : L("Speichern hat nicht geklappt.", "Could not save.")), "error");
        return null;
      }
      if (r.layersLost) ctx.ui.toast(t(L("Gespeichert. Für die einzelnen Ebenen sind die Bilder zu gross: beim nächsten Mal ist es ein Bild.", "Saved. The pictures are too big to keep the layers: next time it is one picture.")), "info");
      id = r.decal.id;
      dirty = false;
      done(r.decal);
      return r.decal;
    }
    async function leave() {
      if (busy) return;
      if (!dirty) return done(null);
      const pick = await ctx.ui.choice({ title: L("Aufkleber speichern?", "Save the decal?"), options: [{ label: L("Speichern", "Save"), value: "save", kind: "primary", first: true }, { label: L("Verwerfen", "Discard"), value: "drop", kind: "danger" }, { label: L("Weiter malen", "Keep painting"), value: null }] });
      if (closed) return;
      if (pick === "save") save();
      else if (pick === "drop") done(null);
    }

    // ---- keys and buttons

    const typing = (e) => {
      const a = e.composedPath ? e.composedPath()[0] : e.target;
      return a && (a.tagName === "TEXTAREA" || a.tagName === "SELECT" || (a.tagName === "INPUT" && !/^(range|color|checkbox)$/.test(a.type)));
    };
    const above = () => host.getRootNode().querySelectorAll(".rlc-ov").length > 1; // a question stands over the editor
    function onKey(e) {
      if (closed || above()) return;
      if (e.key === " " && !typing(e)) return void ((space = true), e.preventDefault());
      if (typing(e)) return;
      const k = e.key.toLowerCase();
      let used = true;
      if (e.ctrlKey || e.metaKey) {
        if (k === "z" && !e.shiftKey) back();
        else if (k === "y" || (k === "z" && e.shiftKey)) again();
        else if (k === "d") copy();
        else if (k === "s") save();
        else used = false;
      } else if (k === "delete" || k === "backspace") remove();
      else if (k === "0") (view.fit = true), fitView(), soon();
      else if (k === "g" && mesh) (lines = !lines), drawTop(), soon();
      else if (k === "[" || k === "]") (pen.lw = Math.max(2, Math.min(300, Math.round(pen.lw * (k === "]" ? 1.2 : 0.83))))), drawSide();
      else if (k.startsWith("arrow") && tool === "select" && doc.layers[at] && host.getRootNode().activeElement === board) {
        const d = e.shiftKey ? 20 : 4;
        change(setLayer(at, KIT.moved(doc.layers[at], k === "arrowleft" ? -d : k === "arrowright" ? d : 0, k === "arrowup" ? -d : k === "arrowdown" ? d : 0)));
      } else {
        const x = TOOLS.find((y) => y.key === k);
        if (x) pickTool(x.id);
        else used = false;
      }
      if (used) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    const onKeyUp = (e) => e.key === " " && (space = false);
    // before the core's own keys: "e" and "1" mean something else there
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKeyUp, true);
    const offMode = ctx.input.onMode ? ctx.input.onMode(hints) : null;
    const offAction = ctx.input.onAction((a, source, extra) => {
      if (closed || above()) return false;
      if (a === "scroll" && extra) return car && car.turn(extra.dx * 0.0022, extra.dy * 0.0016), true;
      if (hand.on) {
        if (a === "back") return takeHand(false), true;
        if (a === "prevTab" || a === "nextTab") return zoom(a === "nextTab" ? 1.25 : 0.8, ...onPage()), true;
        if (a === "prev" || a === "next") return (pen.lw = Math.max(2, Math.min(300, Math.round(pen.lw * (a === "next" ? 1.25 : 0.8))))), drawSide(), true;
        if (a === "aux") return back(), true;
        if (a === "aux2") return again(), true;
        return true; // the stick is the hand now, not the selection
      }
      if (a === "confirm" && source !== "key" && host.getRootNode().querySelector(".rlc-gp-focus, .gp-focus") === board) return takeHand(true), true;
      if (a === "back") return leave(), true;
      if (a === "aux") return back(), true;
      if (a === "aux2") return again(), true;
      if (["prev", "next", "prevTab", "nextTab", "menu", "quick", "social"].includes(a)) return true;
      return false;
    });
    /** the buttons of the controller in use, for the line under the picture (the menu's own bar lies under the editor) */
    const BUTTONS = { ps: ["✕", "L1 R1", "L2 R2", "□", "△", "○"], xbox: ["A", "LB RB", "LT RT", "X", "Y", "B"] };
    function hints() {
      const b = BUTTONS[ctx.input.mode];
      const line = !b
        ? []
        : hand.on
          ? [[b[0], L("Malen", "Paint")], [b[1], L("Grösse", "Size")], [b[2], L("Zoom", "Zoom")], [b[3], L("Rückgängig", "Undo")], [b[4], L("Wiederholen", "Redo")], [b[5], L("Werkzeuge", "Tools")]]
          : [[b[0], L("Auswählen", "Select")], [b[3], L("Rückgängig", "Undo")], [b[5], L("Zurück", "Back")]];
      foot.replaceChildren(...line.map(([k, x]) => h("span", null, h("b", null, k), t(x))));
      if (!ctx.ui.setContextHints) return;
      ctx.ui.setContextHints(
        "decal-studio",
        hand.on
          ? [{ action: "confirm", label: L("Malen", "Paint") }, { action: "next", label: L("Dicker", "Bigger") }, { action: "nextTab", label: L("Näher", "Closer") }, { action: "aux", label: L("Rückgängig", "Undo") }, { action: "back", label: L("Werkzeuge", "Tools") }]
          : [{ action: "aux", key: "Ctrl+Z", label: L("Rückgängig", "Undo"), run: back }]
      );
    }

    const ro = new ResizeObserver(() => soon());
    ro.observe(wrap);
    // the fonts of the text layers are the PC's own: they are there. The pictures are asked for once
    Promise.all(doc.layers.filter((x) => x.t === "image").map((x) => load(x.src).catch(() => null))).then(() => soon(true));
    box3d.append(h("p", { class: "ds-none" }, t(L("Das Auto wird geladen …", "Loading the car …"))));
    Promise.all([meshOf(q.body), STAGE ? STAGE.available() : false]).then(([m, can]) => {
      if (closed) return;
      mesh = m;
      box3d.replaceChildren();
      if (m) KIT.drawTemplate(guide.getContext("2d"), m.skin, "lines", ctx.i18n.language());
      if (m && can)
        try {
          repaint();
          car = stage(m, full, q.primary || "#2463c9", q.secondary || "#e6e6e6");
          box3d.append(car.el);
          car.watch(box3d);
        } catch (e) {
          ctx.log.warn("the car in the decal editor: " + e.message);
        }
      if (!car) box3d.append(h("p", { class: "ds-none" }, t(L("Von diesem Auto gibt Rocket League die Form nicht her. Im Freeplay siehst du den Aufkleber nach dem Speichern an deinem Auto.", "Rocket League does not hand out this car's shape. In free play you see the decal on your car once it is saved."))));
      drawTop();
      soon(true);
    });
    drawTop();
    drawTools();
    drawSide();
    soon(true);
    setTimeout(() => !closed && !ctx.input.pointer && ctx.focus.mark(left.querySelector(".on") || left.firstChild, true), 80);

    return () => {
      closed = true;
      takeHand(false);
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKeyUp, true);
      if (typeof offAction === "function") offAction();
      if (typeof offMode === "function") offMode();
      if (car) car.stop();
      if (ctx.ui.setContextHints) ctx.ui.setContextHints("decal-studio", []);
      loaded.clear();
    };
  }

  // a friend's decal came as a small picture: made the way Rocket League needs it
  ctx.on("presets", async (m) => {
    if (!m || m.kind !== "friend-decal") return;
    let url = null;
    try {
      const img = await load(m.picture);
      if (img.naturalWidth === img.naturalHeight && img.naturalWidth >= 256 && img.naturalWidth <= 4096) {
        const c = canvasOf(m.side, m.side);
        c.getContext("2d").drawImage(img, 0, 0, m.side, m.side); // some come smaller
        url = c.toDataURL("image/png");
      }
      loaded.delete(m.picture);
    } catch (e) {
      ctx.log.warn("a friend's decal: " + e.message);
    }
    ctx.invoke("decalFriend", { hash: m.hash, picture: url }).catch(() => null);
  });

  ctx.decalStudio = { isOpen: () => openNow, open, fileUrl, pickFile, files, meshOf };
  ctx.ui.addStyle(CSS);
};

const CSS = `
.rlc-ov.ds-ov .rlc-ov-box { overflow: visible; }
.rlc-ov.ds-ov .rlc-ov-body { padding: 0; overflow: hidden; height: 100vh; }
.ds { display: grid; grid-template: calc(var(--rlc-ui-top, 0px) + 64px) minmax(0, 1fr) / 66px minmax(0, 1fr) 350px; height: 100%; padding-bottom: var(--rlc-hints-h, 0px); box-sizing: border-box; background: var(--rlc-bg); color: var(--rlc-text); user-select: none; }
.ds-top { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; padding: var(--rlc-ui-top, 0px) 16px 0; border-bottom: 1px solid var(--rlc-line); }
.ds button { font: inherit; color: inherit; cursor: pointer; }
.ds-gap { flex: 1; }
.ds-back { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px 0 10px; border-radius: 10px; border: 1px solid var(--rlc-line-2); background: rgba(255,255,255,.04); }
.ds-name { width: 280px; height: 40px; padding: 0 14px; border-radius: 10px; border: 1px solid var(--rlc-line-2); background: rgba(255,255,255,.04); color: var(--rlc-text); font: 600 15px var(--rlc-font); outline: none; }
.ds-name:focus { border-color: var(--rlc-gold); }
.ds-for { color: var(--rlc-text-dim); font-size: 14px; }
.ds-b { width: 40px; height: 40px; display: grid; place-items: center; padding: 0; border-radius: 10px; border: 1px solid transparent; background: none; color: var(--rlc-text-dim); }
.ds-b:hover:not(:disabled) { background: rgba(255,255,255,.07); color: var(--rlc-text); }
.ds-b.on { background: var(--rlc-gold-soft); border-color: var(--rlc-gold); color: var(--rlc-text); }
.ds-b:disabled { opacity: .3; cursor: default; }
.ds-g svg { display: block; width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.ds-save { height: 40px; padding: 0 22px; border-radius: 10px; border: 0; background: var(--rlc-gold); color: var(--rlc-gold-ink) !important; font-weight: 750 !important; }
.ds-save:disabled { opacity: .6; }
.ds-tools { display: grid; align-content: start; justify-items: center; gap: 6px; padding: 14px 0; border-right: 1px solid var(--rlc-line); overflow: hidden auto; }
.ds-tools .ds-b { width: 46px; height: 46px; }
.ds-board { position: relative; min-width: 0; min-height: 0; overflow: hidden; background: repeating-conic-gradient(rgba(255,255,255,.035) 0 25%, transparent 0 50%) 0 0 / 28px 28px, #0d0f13; }
.ds-canvas { position: absolute; inset: 0; width: 100%; height: 100%; outline: none; touch-action: none; }
.ds-board:has(.ds-canvas.rlc-gp-focus)::after, .ds-board.hand::after { content: ""; position: absolute; inset: 0; border: 2px solid var(--rlc-gold); pointer-events: none; }
.ds-hand { position: absolute; left: 0; top: 0; border-radius: 50%; border: 1.5px solid #fff; box-shadow: 0 0 0 1.5px rgba(0,0,0,.7), inset 0 0 0 1px rgba(0,0,0,.5); pointer-events: none; opacity: 0; }
.ds-hand.on { opacity: 1; }
.ds-side { display: grid; grid-template: 236px auto minmax(110px, 1fr) / minmax(0, 1fr); min-width: 0; min-height: 0; border-left: 1px solid var(--rlc-line); }
.ds-car { position: relative; display: grid; place-items: center; overflow: hidden; border-bottom: 1px solid var(--rlc-line); background: radial-gradient(70% 70% at 50% 45%, rgba(255,255,255,.1), transparent); }
.ds-3d { position: absolute; inset: 0; width: 100% !important; height: 100% !important; cursor: grab; touch-action: none; }
.ds-none { margin: 0; padding: 14px 20px; color: var(--rlc-text-dim); font-size: 13.5px; line-height: 1.5; text-align: center; }
.ds-props { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px 18px; border-bottom: 1px solid var(--rlc-line); overflow: hidden auto; max-height: 46vh; }
.ds-row { display: flex; align-items: center; gap: 12px; font-size: 13.5px; color: var(--rlc-text-dim); }
.ds-row > span { flex: 0 0 84px; } .ds-row input[type=range] { flex: 1; min-width: 0; accent-color: var(--rlc-gold); } .ds-row em { width: 34px; text-align: right; font-style: normal; color: var(--rlc-text); font-variant-numeric: tabular-nums; }
.ds-wide { flex: 1; min-width: 0; height: 36px; padding: 0 12px; border-radius: 9px; border: 1px solid var(--rlc-line-2); background: rgba(255,255,255,.04); text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ds-font { height: 36px; border-radius: 9px; border: 1px solid var(--rlc-line-2); background: var(--rlc-surface-solid); color: var(--rlc-text); padding: 0 8px; }
.ds-colours > span { display: block; margin-bottom: 8px; font-size: 13.5px; color: var(--rlc-text-dim); }
.ds-colours > div { display: grid; grid-template-columns: repeat(13, minmax(0, 1fr)); gap: 4px; }
.ds-c, .ds-colours input[type=color] { width: 100%; aspect-ratio: 1; padding: 0; border-radius: 6px; border: 1px solid rgba(255,255,255,.18); cursor: pointer; }
.ds-c.none { background: linear-gradient(135deg, transparent 46%, #e8665f 46% 54%, transparent 54%), rgba(255,255,255,.05); }
.ds-c.on { outline: 2px solid var(--rlc-gold); outline-offset: 1px; }
.ds-colours input[type=color] { background: conic-gradient(#f44, #fd0, #4d4, #4dd, #44f, #f4f, #f44); overflow: hidden; } .ds-colours input[type=color]::-webkit-color-swatch-wrapper { padding: 0; } .ds-colours input[type=color]::-webkit-color-swatch { border: 0; opacity: 0; }
.ds-layers { display: grid; grid-template-rows: auto minmax(0, 1fr); min-height: 0; }
.ds-lhead { display: flex; align-items: center; padding: 8px 10px 4px 18px; font-size: 14px; } .ds-lhead .ds-b { width: 34px; height: 34px; } .ds-lhead .ds-g svg { width: 18px; height: 18px; }
.ds-llist { overflow: hidden auto; padding: 0 10px 12px; }
.ds-l { display: flex; align-items: center; gap: 11px; width: 100%; height: 38px; padding: 0 10px; border-radius: 9px; border: 1px solid transparent; background: none; text-align: left; font-size: 14px !important; }
.ds-l:hover { background: rgba(255,255,255,.05); } .ds-l.on { background: var(--rlc-gold-soft); border-color: var(--rlc-gold); }
.ds-l i { flex: none; width: 18px; height: 18px; border-radius: 5px; border: 1px solid rgba(255,255,255,.25); } .ds-l span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ds-foot { position: absolute; left: 0; right: 0; bottom: 12px; display: flex; justify-content: center; flex-wrap: wrap; gap: 8px 20px; pointer-events: none; font-size: 14px; color: var(--rlc-text); text-shadow: 0 1px 4px #000, 0 0 2px #000; } .ds-foot span { display: inline-flex; align-items: center; gap: 7px; } .ds-foot b { padding: 2px 8px; border-radius: 6px; background: rgba(0,0,0,.72); border: 1px solid rgba(255,255,255,.35); font-weight: 650; }
/* across the room, in the menu inside Rocket League: bigger, and the whole picture is the editor's */
:host-context(html.rlc-ingame) .rlc-ov.ds-ov .rlc-ov-body { padding: 0 !important; }
:host-context(html.rlc-ingame) .ds { --rlc-ui-top: 0px; --rlc-hints-h: 0px; zoom: 1.3; }
:host-context(html.rlc-ingame) .ds-colours input[type=color] { background: conic-gradient(#f44, #fd0, #4d4, #4dd, #44f, #f4f, #f44) !important; min-height: 0 !important; padding: 0 !important; }
.ds :is(button, input, select).rlc-gp-focus { outline: 2px solid var(--rlc-gold); outline-offset: 1px; }
`;
