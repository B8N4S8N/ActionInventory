import { useEffect, useRef } from "react";
import * as T from "three";

export default function Art() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!,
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
    const logo = new T.Group();
    scene.add(logo);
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
    function draw(ms: number) {
      raf = requestAnimationFrame(draw);
      if (
        ms - last < 32 ||
        document.hidden ||
        el.getBoundingClientRect().bottom < 0 ||
        (motion.matches && old === 1)
      )
        return;
      old = 1;
      last = ms;
      let t = motion.matches ? 0 : ms * 0.001;
      time.value = t;
      logo.rotation.set(
        motion.matches ? 0 : py * 0.16,
        Math.sin(t * 0.64) * 0.22 + (motion.matches ? 0 : px * 0.32),
        0,
      );
      renderer?.render(scene, cam);
    }
    draw(40);
    window.addEventListener("pointermove", move);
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
      renderer?.dispose();
    };
  }, []);
  return (
    <div className="emblem" aria-hidden="true" ref={root}>
      <canvas />
      <img src="/icon-512.png" alt="" />
    </div>
  );
}
