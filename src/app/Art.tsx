import { useEffect, useRef } from "react";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
export default function Art() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!,
      story = el.closest(".story")!,
      frame = el.parentElement!,
      motion = matchMedia("(prefers-reduced-motion: reduce)");
    let renderer: T.WebGLRenderer | undefined;
    try {
      renderer = new T.WebGLRenderer({
        alpha: true,
        antialias: true,
        canvas: el.querySelector("canvas")!,
      });
    } catch {
      el.classList.add("backup");
    }
    const scene = new T.Scene(),
      cam = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 50);
    cam.position.z = 10;
    const groups = Array.from({ length: 5 }, () => {
      let g = new T.Group();
      scene.add(g);
      return g;
    });
    const [logo, hand, choice, profile, done] = groups;
    scene.add(new T.HemisphereLight(0xf0fbff, 0x344673, 2));
    for (const [x, y, c] of [
      [4, 3, 0xffffff],
      [-3, 1, 0x64ccff],
      [1, -3, 0xffba64],
    ]) {
      let l = new T.DirectionalLight(c, 2);
      l.position.set(x, y, 3);
      scene.add(l);
    }
    function add(
      parent: T.Object3D,
      g: T.BufferGeometry,
      m: T.Material | number,
      x = 0,
      y = 0,
      z = 0,
    ) {
      let obj = new T.Mesh(
        g,
        typeof m === "number"
          ? new T.MeshStandardMaterial({
              color: m,
              metalness: 0.35,
              roughness: 0.28,
            })
          : m,
      );
      obj.position.set(x, y, z);
      parent.add(obj);
      return obj;
    }
    function box(
      parent: T.Object3D,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: number,
      r = 0.09,
    ) {
      return add(parent, new RoundedBoxGeometry(w, h, d, 4, r), c, x, y, z);
    }
    const time = { value: 0 };
    function blade(s: T.Shape, id: number) {
      const mat = new T.ShaderMaterial({
        uniforms: { time, id: { value: id } },
        vertexShader: `
varying vec3 p,n; void main(){p=position;n=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,
        fragmentShader: `
varying vec3 p,n;uniform float time,id;
void main(){
vec3 N=normalize(n);
float a=(id==0.?p.y-.65*p.x:id==1.?p.x+.24*p.y:p.x*.6+p.y+2.)+.17*sin(time+id)+.38*N.x;
float v=sin(a*2.35+id*2.1);
vec3 ink=vec3(.032,.045,.18), sky=vec3(.01,.86,1.),amber=vec3(1.,.48,.09);
vec3 c=mix(ink,sky,smoothstep(.0,1.,v));
c=mix(c,amber,smoothstep(.36,.92,-v));
c+=vec3(.67,.65,.52)*exp(-pow(abs(v+.94)*8.,2.));
c+=vec3(.13,.34,.55)*(1.-abs(N.z))+.115*step(0.,p.x*.45+p.y-.2);
c+=.14*step(.0,sin(p.x*2.-p.y*1.3+id));
if(id==0.)c=mix(c,sky,smoothstep(.45,2.25,p.y));
if(id==2.)c=mix(c,vec3(.16,.06,.88),.43);
gl_FragColor=vec4(c,1.);}`,
      });
      add(
        logo,
        new T.ExtrudeGeometry(s, {
          depth: 0.26,
          bevelThickness: 0.05,
          bevelSize: 0.035,
          bevelSegments: 4,
        }),
        mat,
      );
    }
    blade(
      new T.Shape()
        .moveTo(-2.34, -1.32)
        .lineTo(-0.48, 1.86)
        .quadraticCurveTo(-0.16, 2.39, 0.38, 2.08)
        .lineTo(-1.59, -1.32)
        .closePath(),
      0,
    );
    blade(
      new T.Shape()
        .moveTo(0.5, 1.9)
        .lineTo(2.4, -1.42)
        .quadraticCurveTo(2.65, -1.96, 2.13, -2.17)
        .lineTo(0.12, 1.27)
        .closePath(),
      1,
    );
    blade(
      new T.Shape()
        .moveTo(-2.42, -1.54)
        .lineTo(1.51, -1.54)
        .lineTo(1.88, -2.19)
        .lineTo(-1.91, -2.19)
        .quadraticCurveTo(-2.58, -2.13, -2.42, -1.54)
        .closePath(),
      2,
    );
    const inner = new T.Shape()
      .moveTo(-1.32, -1.29)
      .lineTo(0, 0.93)
      .lineTo(1.32, -1.29)
      .closePath();
    inner.holes.push(
      new T.Path()
        .moveTo(-1.14, -1.19)
        .lineTo(1.14, -1.19)
        .lineTo(0, 0.73)
        .closePath(),
    );
    add(
      logo,
      new T.ExtrudeGeometry(inner, { depth: 0.1, bevelEnabled: false }),
      0x145ad0,
    );
    const textures: T.Texture[] = [];
    function screen(step: number) {
      const cv = document.createElement("canvas");
      cv.width = 540;
      cv.height = 1080;
      const c = cv.getContext("2d")!,
        white = "#f4faff",
        gold = "#ffbf54";
      function rect(
        x: number,
        y: number,
        w: number,
        h: number,
        color: string,
        r = 24,
      ) {
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(x, y, w, h, r);
        c.fill();
      }
      function label(str: string, y: number, size = 36, color = white) {
        c.font = "bold " + size + "px Arial";
        c.textAlign = "center";
        c.fillStyle = color;
        c.fillText(str, 270, y);
      }
      rect(0, 0, 540, 1080, "#061328", 0);
      rect(195, 26, 150, 35, "#02050e");
      label("ACTION OS    /    DEMO", 132, 26, gold);
      label(
        ["", "Supply room", "Add or use?", "Match profiles", "Stock updated"][
          step
        ],
        220,
        50,
      );
      if (step <= 2) {
        rect(22, 270, 496, 425, "#254267");
        for (let j = 0; j < 2; j++) {
          let x = 60 + 217 * j;
          rect(x, 406, 197, 202, j ? "#c98941" : "#4094eb", 9);
          rect(x + 76, 406, 43, 65, "#ffe6aa", 1);
          for (let i = 0; i < 3; i++) {
            rect(x + 11 + i * 60, 337, 54, 68, white, 7);
            rect(x + 24 + i * 60, 338, 28, 10, "#748297", 5);
          }
          rect(x + 32, 493, 133, 53, "#f2f6ff", 4);
          c.fillStyle = "#0c1c36";
          c.font = "bold 28px Arial";
          c.fillText("24 rolls", x + 98, 529);
        }
        rect(30, 614, 480, 13, "#a7bbcc", 3);
        if (step === 1) {
          label("PHOTO", 795, 30, gold);
          rect(196, 850, 148, 148, white, 74);
          rect(204, 858, 132, 132, "#020916", 66);
          rect(212, 866, 116, 116, white, 58);
        } else {
          rect(40, 740, 460, 108, gold);
          label("+   Add supplies", 807, 40, "#08142b");
          rect(40, 873, 460, 108, "#233757");
          label("−   Use supplies", 941, 40);
        }
      } else {
        label("Toilet paper", 329, 42);
        if (step === 3) {
          for (let j = 0; j < 2; j++) {
            rect(35, 391 + j * 150, 470, 126, "#163462");
            label("Case " + (j + 1) + "     →     24 rolls", 470 + j * 150, 38);
          }
          label("One product profile", 786, 34);
          rect(35, 849, 470, 125, gold);
          label("Confirm +48", 927, 44, "#041324");
        } else {
          label("60", 558, 182, "#57e4ca");
          label("rolls on hand", 634, 40);
          rect(42, 722, 456, 125, "#123157");
          label("12   +   48   =   60", 800, 44);
          label("Supply room", 945, 36, gold);
        }
      }
      const map = new T.CanvasTexture(cv);
      map.colorSpace = T.SRGBColorSpace;
      textures.push(map);
      return new T.MeshBasicMaterial({ map });
    }
    for (let i = 1; i <= 4; i++) {
      let g = groups[i];
      box(g, 0, 0, 0, 2.52, 4.84, 0.32, 0x779ad2, 0.16);
      box(g, 0, 0, 0.11, 2.44, 4.76, 0.19, 0x040916);
      add(g, new T.PlaneGeometry(2.23, 4.46), screen(i), 0, 0, 0.214);
      box(g, -1.27, 0.63, 0, 0.07, 0.63, 0.12, 0xffb640);
    }
    const glove = 0x266de3;
    function oval(
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      angle = 0,
    ) {
      let o = add(hand, new T.SphereGeometry(1, 28, 20), glove, x, y, z);
      o.scale.set(w, h, d);
      o.rotation.z = angle;
    }
    oval(-0.6, -1.42, -0.62, 1.35, 1.79, 0.49, 0.47);
    oval(-1.29, -2.54, -0.61, 0.87, 0.82, 0.48, -0.44);
    for (let j = 0; j < 4; j++)
      oval(1.22 - j * 0.055, 0.65 - j * 0.64, 0.03, 0.37, 0.292, 0.34, 0.38);
    oval(-1.38, -0.84, 0.1, 0.54, 1.38, 0.46, 0.23);
    oval(-1.15, -0.43, 0.43, 0.362, 0.946, 0.31, -0.54);
    box(hand, -1.6, -3.17, -0.51, 1.97, 0.7, 1.12, 0x091c48, 0.27).rotation.z =
      -0.42;
    hand.scale.setScalar(0.73);
    hand.position.y = 0.53;
    const flash = add(
      hand,
      new T.PlaneGeometry(2.23, 4.46),
      new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
      }),
      0,
      0,
      0.22,
    );
    const shards = new T.InstancedMesh(
      new T.OctahedronGeometry(1),
      new T.MeshStandardMaterial({ roughness: 0.25, metalness: 0.48 }),
      540,
    );
    scene.add(shards);
    shards.frustumCulled = false;
    const temp = new T.Object3D();
    const starts = groups.map((g) => {
      g.updateMatrixWorld();
      const pts: T.Vector3[] = [];
      g.traverse((m) => {
        if (m instanceof T.Mesh) {
          let p = m.geometry.attributes.position;
          for (
            let j = 0;
            j < p.count;
            j += Math.max(1, Math.floor(p.count / 90))
          )
            pts.push(
              new T.Vector3()
                .fromBufferAttribute(p, j)
                .applyMatrix4(m.matrixWorld),
            );
        }
      });
      return Array.from(
        { length: shards.count },
        () => pts[Math.floor(Math.random() * pts.length)],
      );
    });
    for (let i = 0; i < shards.count; i++)
      shards.setColorAt(
        i,
        new T.Color([0x065eff, 0x33dfff, 0xffa82b, 0xbfdcff][i % 4]),
      );
    let raf = 0,
      last = -1,
      px = 0,
      py = 0,
      old = -1;
    const move = (e: PointerEvent) => {
      px = e.clientX / innerWidth - 0.5;
      py = e.clientY / innerHeight - 0.5;
    };
    const resize = () => {
      let size = el.clientWidth;
      renderer?.setPixelRatio(Math.min(devicePixelRatio, 1.65));
      renderer?.setSize(size, size, false);
      old = -1;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    const smooth = (x: number) => T.MathUtils.smoothstep(x, 0, 1);
    function draw(ms: number) {
      raf = requestAnimationFrame(draw);
      if (ms - last < 24) return;
      last = ms;
      let r = story.getBoundingClientRect(),
        s = T.MathUtils.clamp(
          (-r.top / (r.height - frame.offsetHeight)) * 4,
          0,
          4,
        );
      if ((motion.matches || r.bottom < 0 || document.hidden) && old === s)
        return;
      old = s;
      let k = Math.round(s),
        u = motion.matches ? k : s,
        t = motion.matches ? 0 : ms * 0.001;
      frame.dataset.step = String(k);
      frame.style.setProperty("--depth", String(s / 4));
      frame.querySelectorAll<HTMLElement>(".beat").forEach((b, j) => {
        let d = j - u;
        b.inert = j !== k;
        b.style.opacity = String(1 - smooth(Math.abs(d) * 1.63));
        b.style.transform = "translateY(" + d * 95 + "px)";
      });
      time.value = t;
      const j = Math.min(3, Math.floor(u)),
        a = smooth((u - j - 0.15) / 0.7),
        burst = Math.sin(Math.PI * a);
      el.style.left =
        innerWidth <= 760 ? "50%" : 50 + 23 * Math.cos(Math.PI * (j + a)) + "%";
      groups.forEach((g, i) => {
        g.visible = i === k && burst < 0.96;
        g.rotation.set(
          Math.sin(t * 0.8) * 0.065 + py * 0.12,
          Math.sin(t * 0.63) * 0.19 +
            px * 0.23 +
            (i === 1 ? -0.2 : 0) +
            burst * 1.35,
          i === 1 ? -0.11 : 0,
        );
        g.scale.setScalar((i === 1 ? 0.73 : 1) * (1 - smooth(burst) * 0.96));
      });
      (flash.material as T.MeshBasicMaterial).opacity = motion.matches
        ? 0
        : Math.pow(Math.max(0, Math.cos(t * 2)), 64) * 0.86;
      shards.visible = burst > 0.002;
      if (shards.visible)
        for (let i = 0; i < shards.count; i++) {
          temp.position.copy(starts[j][i]).lerp(starts[j + 1][i], a);
          temp.position.x += burst * (Math.cos(i * 17 + a * 4) * 1.52);
          temp.position.y += burst * Math.sin(i * 27 + a * 5) * 1.42;
          temp.position.z += burst * Math.sin(i + a * 4) * 1.8;
          temp.rotation.set(i + a * 7, i * 0.3 + a * 9, a * 6);
          temp.scale.set(0.036 * burst, 0.143 * burst, 0.063 * burst);
          temp.updateMatrix();
          shards.setMatrixAt(i, temp.matrix);
        }
      shards.instanceMatrix.needsUpdate = true;
      renderer?.render(scene, cam);
    }
    window.addEventListener("pointermove", move);
    draw(32);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      scene.traverse((m) => {
        if (m instanceof T.Mesh) {
          m.geometry.dispose();
          m.material.dispose();
        }
      });
      textures.forEach((x) => x.dispose());
      shards.dispose();
      renderer?.dispose();
    };
  }, []);
  return (
    <div className="object" ref={root} aria-hidden="true">
      <canvas />
      <div className="still">
        <img src="/icon-512.png" alt="" />
        <b />
      </div>
    </div>
  );
}
