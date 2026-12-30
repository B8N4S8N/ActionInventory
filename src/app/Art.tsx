"use client";
import { useRef, useEffect } from "react";
export default function Art() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!,
      g = c.getContext("2d")!,
      motion = matchMedia("(prefers-reduced-motion: reduce)");
    let id = 0;
    function draw(t: number) {
      const w = c.clientWidth,
        h = c.clientHeight,
        d = Math.min(devicePixelRatio, 2);
      if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) {
        c.width = Math.round(w * d);
        c.height = Math.round(h * d);
      }
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, w, h);
      let p = motion.matches ? 0 : Math.min(1, scrollY / innerHeight),
        time = motion.matches ? 0 : t / 1260;
      g.translate(w / 2, h * 0.5);
      let scale = Math.min(w, h) / 550;
      g.scale(scale, scale);
      g.rotate(-0.12 + 0.055 * Math.sin(time * 0.6));
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 100; i++) {
          let u = i / 99,
            theta = u * 2.6 + time * 0.45 + j * 1.5;
          let x = (j ? 1 : -1) * (u * 186 + p * 138),
            y = -177 + u * 333;
          g.save();
          g.translate(
            x + Math.sin(theta) * 16,
            y + Math.sin(theta + u * 5) * 10,
          );
          g.rotate(
            (j ? -1 : 1) * (0.54 + 0.4 * Math.sin(theta + u * 2)) + p * 3,
          );
          let r = 61 + 16 * Math.cos(theta);
          let grad = g.createLinearGradient(-r, -30, r, 30);
          let gold = j === 1 && u > 0.56;
          let colors = gold
            ? ["#9d5109", "#ffaa22", "#fff4cc", "#ffb330", "#985111"]
            : ["#0044bb", "#3185ff", "#e4f2ff", "#79b6ff", "#0044bb"];
          colors.forEach((v, k) => grad.addColorStop(k / 4, v));
          g.strokeStyle = grad;
          g.lineWidth = 1.7;
          g.beginPath();
          g.roundRect(-r, -32, r * 2, 64, 27);
          g.stroke();
          g.restore();
        }
      }
      g.beginPath();
      g.arc(0, 95 + 8 * Math.sin(time), 21, 0, Math.PI * 2);
      g.fillStyle = "#ffaa22";
      g.shadowBlur = 34;
      g.shadowColor = "#fa2";
      g.fill();
      g.shadowBlur = 0;
      if (!motion.matches && scrollY < innerHeight * 1.6)
        id = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(draw);
    }
    refresh();
    addEventListener("resize", refresh);
    addEventListener("scroll", refresh);
    motion.addEventListener("change", refresh);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener("resize", refresh);
      removeEventListener("scroll", refresh);
      motion.removeEventListener("change", refresh);
    };
  }, []);
  return <canvas aria-hidden ref={ref} />;
}
