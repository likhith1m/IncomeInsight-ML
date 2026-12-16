import { useEffect, useRef } from "react";

interface TrailNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Tendril {
  nodes: TrailNode[];
  spring: number;
  friction: number;
  hueOffset: number;
  orbitPhase: number;
  orbitSpeed: number;
  orbitRadius: number;
}

const STRAND_COUNT = 18;
const NODE_COUNT = 26;
const FIXED_STEP = 1 / 60;

// Smoothly maps a phase angle to a vivid rainbow hue biased toward
// purple, pink, coral, yellow, green, cyan, and electric blue.
const sampleRainbowHue = (deg: number): number => ((deg % 360) + 360) % 360;

const NeonCursor = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let isDisposed = false;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    const rawPointer = { x: width * 0.5, y: height * 0.5 };
    const smoothPointer = { x: width * 0.5, y: height * 0.5 };
    let hasMoved = false;
    let lastMoveTime = 0;
    let pointerSpeed = 0;
    let energy = 0;
    let canvasFade = 1;
    let isCleared = true;
    let hueClock = 290;
    let accumulator = 0;
    let lastFrameTime = performance.now();

    const tendrils: Tendril[] = Array.from({ length: STRAND_COUNT }, (_, i) => {
      const t = i / (STRAND_COUNT - 1);
      const nodes: TrailNode[] = Array.from({ length: NODE_COUNT }, () => ({
        x: smoothPointer.x,
        y: smoothPointer.y,
        vx: 0,
        vy: 0,
      }));
      return {
        nodes,
        spring: 0.37 + t * 0.11 + Math.sin(i * 1.7) * 0.012,
        friction: 0.48 + ((i % 5) - 2) * 0.012,
        hueOffset: (t - 0.5) * 95 + Math.sin(i * 2.3) * 22,
        orbitPhase: (i / STRAND_COUNT) * Math.PI * 2,
        orbitSpeed: 1.8 + (i % 4) * 0.55,
        orbitRadius: 4.5 + (i % 5) * 2.8,
      };
    });

    const resetTendrilsTo = (x: number, y: number) => {
      smoothPointer.x = x;
      smoothPointer.y = y;
      for (const tendril of tendrils) {
        for (const node of tendril.nodes) {
          node.x = x;
          node.y = y;
          node.vx = 0;
          node.vy = 0;
        }
      }
    };

    const wakeUpAt = (x: number, y: number) => {
      const now = performance.now();
      if (!hasMoved) {
        hasMoved = true;
        resetTendrilsTo(x, y);
      }
      const dx = x - rawPointer.x;
      const dy = y - rawPointer.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.25) {
        pointerSpeed = Math.min(80, pointerSpeed * 0.4 + dist * 0.6);
        lastMoveTime = now;
        energy = Math.min(1, energy + Math.min(0.45, dist * 0.015 + 0.12));
        if (isCleared || canvasFade < 1) {
          canvasFade = 1;
          canvas.style.opacity = "1";
          isCleared = false;
        }
      }
      rawPointer.x = x;
      rawPointer.y = y;
    };

    const onMouseMove = (e: MouseEvent) => {
      wakeUpAt(e.clientX, e.clientY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        if (!hasMoved) {
          resetTendrilsTo(touch.clientX, touch.clientY);
        }
        wakeUpAt(touch.clientX, touch.clientY);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        wakeUpAt(touch.clientX, touch.clientY);
      }
    };

    const onMouseLeave = () => {
      pointerSpeed = 0;
    };

    window.addEventListener("resize", resizeCanvas, { passive: true });
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    document.addEventListener("mouseleave", onMouseLeave);

    const stepPhysics = (elapsedSec: number) => {
      // Smooth cursor interpolation
      smoothPointer.x += (rawPointer.x - smoothPointer.x) * 0.34;
      smoothPointer.y += (rawPointer.y - smoothPointer.y) * 0.34;

      const ribbonSpread = Math.min(1, 0.28 + pointerSpeed * 0.025) * energy;

      for (let tIdx = 0; tIdx < STRAND_COUNT; tIdx++) {
        const tendril = tendrils[tIdx];
        const nodes = tendril.nodes;
        let spring = tendril.spring;

        const angle = tendril.orbitPhase + elapsedSec * tendril.orbitSpeed;
        const targetX =
          smoothPointer.x + Math.cos(angle) * tendril.orbitRadius * ribbonSpread;
        const targetY =
          smoothPointer.y + Math.sin(angle) * tendril.orbitRadius * ribbonSpread;

        const head = nodes[0];
        head.vx += (targetX - head.x) * spring;
        head.vy += (targetY - head.y) * spring;
        head.vx *= tendril.friction;
        head.vy *= tendril.friction;
        head.x += head.vx;
        head.y += head.vy;

        for (let k = 1; k < NODE_COUNT; k++) {
          const prev = nodes[k - 1];
          const curr = nodes[k];
          // Dampen spring down the chain for fluid ribbon lag
          spring *= 0.965;
          curr.vx += (prev.x - curr.x) * spring;
          curr.vy += (prev.y - curr.y) * spring;
          curr.vx *= tendril.friction;
          curr.vy *= tendril.friction;
          curr.x += curr.vx;
          curr.y += curr.vy;
        }
      }

      pointerSpeed *= 0.88;
    };

    const drawRibbonPath = (nodes: TrailNode[]) => {
      ctx.beginPath();
      ctx.moveTo(nodes[0].x, nodes[0].y);
      const last = nodes.length - 1;
      for (let k = 1; k < last - 1; k++) {
        const curr = nodes[k];
        const next = nodes[k + 1];
        const mx = (curr.x + next.x) * 0.5;
        const my = (curr.y + next.y) * 0.5;
        ctx.quadraticCurveTo(curr.x, curr.y, mx, my);
      }
      const secondLast = nodes[last - 1];
      const tail = nodes[last];
      ctx.quadraticCurveTo(secondLast.x, secondLast.y, tail.x, tail.y);
    };

    const render = (now: number) => {
      if (isDisposed) return;
      rafId = requestAnimationFrame(render);

      const rawDt = (now - lastFrameTime) / 1000;
      lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      if (!hasMoved || isCleared) {
        return;
      }

      const idleSeconds = (now - lastMoveTime) / 1000;
      const elapsedSec = now * 0.001;

      if (idleSeconds > 0.14) {
        energy *= Math.exp(-3.2 * dt);
      }

      // Advance rainbow hue continuously with gentle oscillation
      hueClock =
        (hueClock + dt * (38 + pointerSpeed * 1.9) + Math.sin(elapsedSec * 1.4) * dt * 22) %
        360;

      // Fixed-step spring integration for identical motion across refresh rates
      accumulator += dt;
      let steps = 0;
      while (accumulator >= FIXED_STEP && steps < 4) {
        stepPhysics(elapsedSec);
        accumulator -= FIXED_STEP;
        steps++;
      }

      // Fade previous trails smoothly to transparent without darkening the 3D scene
      const fadeRate = idleSeconds > 0.25 ? 8.2 : 5.4;
      const fadeAlpha = 1 - Math.exp(-fadeRate * dt);
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = `rgba(0, 0, 0, ${fadeAlpha.toFixed(4)})`;
      ctx.fillRect(0, 0, width, height);

      // Once completely idle, dissolve any residual 8-bit alpha floor cleanly
      if (idleSeconds > 0.95 && energy < 0.025) {
        canvasFade = Math.max(0, canvasFade - dt * 2.4);
        canvas.style.opacity = canvasFade.toFixed(3);
        if (canvasFade <= 0.005) {
          ctx.clearRect(0, 0, width, height);
          isCleared = true;
          return;
        }
      }

      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Soft ambient neon bloom around the active cursor zone
      if (energy > 0.03) {
        const bloomRadius = 115 + Math.min(70, pointerSpeed * 1.8);
        const bloomHue = sampleRainbowHue(hueClock);
        const bloomGrad = ctx.createRadialGradient(
          smoothPointer.x,
          smoothPointer.y,
          0,
          smoothPointer.x,
          smoothPointer.y,
          bloomRadius
        );
        bloomGrad.addColorStop(
          0,
          `hsla(${bloomHue.toFixed(0)}, 95%, 68%, ${(0.085 * energy).toFixed(4)})`
        );
        bloomGrad.addColorStop(
          0.45,
          `hsla(${((bloomHue + 35) % 360).toFixed(0)}, 90%, 56%, ${(0.035 * energy).toFixed(4)})`
        );
        bloomGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = bloomGrad;
        ctx.beginPath();
        ctx.arc(smoothPointer.x, smoothPointer.y, bloomRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw multi-strand rainbow neon ribbons
      const activeAlpha = Math.max(0, Math.min(1, energy * 1.15));
      if (activeAlpha > 0.008) {
        for (let i = 0; i < STRAND_COUNT; i++) {
          const tendril = tendrils[i];
          const nodes = tendril.nodes;
          const head = nodes[0];
          const tail = nodes[NODE_COUNT - 1];

          const hueHead = sampleRainbowHue(hueClock + tendril.hueOffset);
          const hueMid = sampleRainbowHue(hueHead + 38);
          const hueTail = sampleRainbowHue(hueHead + 78);

          const dx = tail.x - head.x;
          const dy = tail.y - head.y;
          const spanSq = dx * dx + dy * dy;

          drawRibbonPath(nodes);

          // Use directional gradient when ribbon spans space, solid color when coiled
          let glowStroke: string | CanvasGradient;
          let midStroke: string | CanvasGradient;
          let coreStroke: string | CanvasGradient;

          if (spanSq > 36) {
            const gGlow = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
            gGlow.addColorStop(0, `hsla(${hueHead.toFixed(0)}, 100%, 60%, ${(0.026 * activeAlpha).toFixed(4)})`);
            gGlow.addColorStop(0.5, `hsla(${hueMid.toFixed(0)}, 100%, 56%, ${(0.018 * activeAlpha).toFixed(4)})`);
            gGlow.addColorStop(1, `hsla(${hueTail.toFixed(0)}, 100%, 52%, 0)`);
            glowStroke = gGlow;

            const gMid = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
            gMid.addColorStop(0, `hsla(${hueHead.toFixed(0)}, 100%, 62%, ${(0.105 * activeAlpha).toFixed(4)})`);
            gMid.addColorStop(0.5, `hsla(${hueMid.toFixed(0)}, 98%, 58%, ${(0.072 * activeAlpha).toFixed(4)})`);
            gMid.addColorStop(1, `hsla(${hueTail.toFixed(0)}, 95%, 54%, 0)`);
            midStroke = gMid;

            const gCore = ctx.createLinearGradient(head.x, head.y, tail.x, tail.y);
            gCore.addColorStop(0, `hsla(${hueHead.toFixed(0)}, 96%, 78%, ${(0.22 * activeAlpha).toFixed(4)})`);
            gCore.addColorStop(0.55, `hsla(${hueMid.toFixed(0)}, 95%, 70%, ${(0.13 * activeAlpha).toFixed(4)})`);
            gCore.addColorStop(1, `hsla(${hueTail.toFixed(0)}, 90%, 62%, 0)`);
            coreStroke = gCore;
          } else {
            glowStroke = `hsla(${hueHead.toFixed(0)}, 100%, 60%, ${(0.02 * activeAlpha).toFixed(4)})`;
            midStroke = `hsla(${hueHead.toFixed(0)}, 100%, 62%, ${(0.08 * activeAlpha).toFixed(4)})`;
            coreStroke = `hsla(${hueHead.toFixed(0)}, 96%, 76%, ${(0.16 * activeAlpha).toFixed(4)})`;
          }

          ctx.strokeStyle = glowStroke;
          ctx.lineWidth = 6.5;
          ctx.stroke();

          ctx.strokeStyle = midStroke;
          ctx.lineWidth = 2.1;
          ctx.stroke();

          ctx.strokeStyle = coreStroke;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        // Bright energy point around current cursor position
        const pointRadius = 16 + Math.min(10, pointerSpeed * 0.2);
        const pointHue = sampleRainbowHue(hueClock);
        const pointGrad = ctx.createRadialGradient(
          smoothPointer.x,
          smoothPointer.y,
          0,
          smoothPointer.x,
          smoothPointer.y,
          pointRadius
        );
        pointGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.72 * activeAlpha).toFixed(4)})`);
        pointGrad.addColorStop(
          0.25,
          `hsla(${pointHue.toFixed(0)}, 100%, 78%, ${(0.42 * activeAlpha).toFixed(4)})`
        );
        pointGrad.addColorStop(
          0.6,
          `hsla(${((pointHue + 40) % 360).toFixed(0)}, 100%, 62%, ${(0.14 * activeAlpha).toFixed(4)})`
        );
        pointGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = pointGrad;
        ctx.beginPath();
        ctx.arc(smoothPointer.x, smoothPointer.y, pointRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      document.removeEventListener("mouseleave", onMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        zIndex: 50,
      }}
    />
  );
};

export default NeonCursor;
