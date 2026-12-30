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
    const geo = new RoundedBoxGeometry(3, 0.22, 3, 6, 0.105);
    const stack = new T.Group();
    scene.add(stack);
    const plates = Array.from({ length: 9 }, (_, i) => {
      const mat = new T.ShaderMaterial({
        uniforms: { id: { value: i }, time: { value: 0 } },
        vertexShader: `
varying vec3 n,p;
void main(){n=normalMatrix*normal;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,
        fragmentShader: `
varying vec3 n,p;uniform float id,time;
float shine(float v,float w){return exp(-v*v/w);}
void main(){
vec3 N=normalize(n);float f=pow(1.-abs(N.z),2.);
vec3 R=reflect(vec3(0.,0.,-1.),N);
float a=R.x*.75+R.y*.55+R.z*.24+p.x*.32+p.z*.21+sin(time*.55+id*.25)*.24;
float band=shine(a-.48,.035)+shine(a+.82,.009)+.5*shine(a+.15,.002);
bool gold=id==4.;bool silver=id==8.||id==0.;
vec3 base=gold?vec3(.86,.42,.045):silver?vec3(.29,.41,.6):vec3(.012,.10,.52);
vec3 light=gold?vec3(1.,.83,.42):silver?vec3(.9,.97,1.):vec3(.21,.61,1.);
vec3 c=base*(.42+.64*cos(a*5.)+.36*N.y)+light*(.27+.36*band+.49*f);
c+=vec3(.95,.97,1.)*(shine(a-.51,.002)*.56+shine(a+.8,.001)*.6+f*.5);
if(id==8.&&p.y>.108){
float d=max(abs(p.x),abs(p.z));
c+=.32*shine(d-1.28,.00004);
float mark=abs(max(abs(p.x),abs(p.z))-.53)-.05;
mark=min(mark,max(abs(p.z),abs(p.x))-.29);
c=mix(c,vec3(.035,.105,.25)+.24*band,1.-smoothstep(-.008,.008,mark));
}
gl_FragColor=vec4(c,1.);}`,
      });
      let m = new T.Mesh(geo, mat);
      stack.add(m);
      return m;
    });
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
      const grid = smooth(u - 1) - smooth(u - 2),
        spread = Math.sin(Math.min(1, u / 2) * Math.PI),
        finish = smooth(u - 3);
      stack.rotation.set(
        0.48 +
          grid * 1.09 +
          Math.sin(t * 0.6) * 0.042 +
          (motion.matches ? 0 : py * 0.15),
        0.7 +
          u * Math.PI * 0.64 +
          Math.sin(t * 0.37) * 0.15 +
          (motion.matches ? 0 : px * 0.25),
        -0.09 * Math.cos(u * 3) * (1 - grid),
      );
      stack.rotation.y *= 1 - grid;
      stack.position.y = Math.sin(t * 1.2) * 0.08;
      plates.forEach((m, i) => {
        let z = i - 4;
        m.material.uniforms.time.value = t;
        m.scale.setScalar(1 - 0.53 * grid - 0.32 * finish);
        m.position.set(
          grid * ((i % 3) - 1) * 1.65,
          z * (0.29 + 0.18 * spread) * (1 - grid) +
            finish * Math.sign(z) * Math.abs(z) * 0.36,
          grid * (Math.floor(i / 3) - 1) * 1.65,
        );
        m.rotation.y =
          (z * (0.105 + 0.075 * Math.sin(t * 0.75) + spread * 0.28) +
            finish * z * 0.22) *
          (1 - grid);
      });
      renderer?.render(scene, cam);
    }
    window.addEventListener("pointermove", move);
    draw(32);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("pointermove", move);
      geo.dispose();
      plates.forEach((m) => m.material.dispose());
      renderer?.dispose();
    };
  }, []);
  return (
    <div className="object" ref={root} aria-hidden="true">
      <canvas />
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} style={{ top: 28 + i * 6 + "%" }} />
      ))}
    </div>
  );
}
