"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/i18n";
import { createSculpture } from "@/lib/sculpture";
import { Icon } from "./Icon";

function Sculpture({
  wire,
  playing,
  onUnavailable,
}: {
  wire: boolean;
  playing: boolean;
  onUnavailable: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const setMotion = useRef<(enabled: boolean) => void>(() => {});

  useEffect(() => {
    const el = canvas.current!;
    const model = createSculpture(el, wire);
    if (!model) {
      onUnavailable();
      return;
    }
    let frame = 0,
      time = 0,
      last = 0,
      x = 0,
      y = 0,
      targetX = 0,
      targetY = 0;
    let visible = false,
      enabled = false;
    function move(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      const rect = el.getBoundingClientRect();
      targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.9;
      targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.9;
    }
    function reset() {
      targetX = targetY = 0;
    }
    function render(now: number) {
      if (now - last >= 1000 / 32) {
        time += Math.min(now - last, 64) / 1000;
        last = now;
        x += (targetX - x) * 0.09;
        y += (targetY - y) * 0.09;
        model?.draw(time, x, y);
      }
      frame = requestAnimationFrame(render);
    }
    setMotion.current = (play) => {
      enabled = play;
      cancelAnimationFrame(frame);
      if (visible && enabled) frame = requestAnimationFrame(render);
    };
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      setMotion.current(enabled);
    });
    const size = new ResizeObserver(() => {
      el.width = el.height = Math.min(
        1440,
        Math.max(600, Math.round(el.clientWidth * devicePixelRatio)),
      );
      model.draw(time, x, y);
      el.classList.add("ready");
    });
    visibility.observe(el);
    size.observe(el);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", reset);
    function lost() {
      setMotion.current(false);
      el.classList.remove("ready");
      onUnavailable();
    }
    el.addEventListener("webglcontextlost", lost);
    return () => {
      visibility.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", reset);
      el.removeEventListener("webglcontextlost", lost);
      model.dispose();
    };
  }, [wire, onUnavailable]);
  useEffect(() => {
    setMotion.current(playing);
  }, [playing, wire]);

  return (
    <div className="sculpture">
      <img alt="" fetchPriority="high" src={wire ? "/images/wire.webp" : "/images/matrix.webp"} />
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}

function Film({ playing, onUnavailable }: { playing: boolean; onUnavailable: () => void }) {
  const film = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = film.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (playing && entry.isIntersecting)
        el.play().catch((e) => {
          if (e.name !== "AbortError") onUnavailable();
        });
      else el.pause();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [playing, onUnavailable]);
  return (
    <video
      ref={film}
      muted
      playsInline
      loop
      poster="/images/hero-poster.jpg"
      src="/videos/hero-bg.mp4"
    />
  );
}

const studies = ["matrix", "wire", "particles"];

export function Hero() {
  const { t } = useLang();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  const change = (direction: number) => {
    setUnavailable(false);
    setIndex((i) => (i + direction + studies.length) % studies.length);
  };
  const failed = useCallback(() => setUnavailable(true), []);

  return (
    <section className="hero wrap" id="top">
      <div className="intro">
        <p className="eyebrow">
          <span className="dot" />
          {t("designer")}
        </p>
        <h1>
          {t("first_name")}
          <br />
          {t("surname")}
        </h1>
        <p className="disciplines">{t("disciplines")}</p>
        <a href="#works" className="pill primary">
          {t("see_works")} <Icon name="down" />
        </a>
      </div>
      <div className="exhibit" role="group" aria-label={t("studies")}>
        <div className="stage" key={index}>
          {index === 2 ? (
            <Film playing={playing} onUnavailable={failed} />
          ) : (
            <Sculpture playing={playing} wire={index === 1} onUnavailable={failed} />
          )}
        </div>
        <div className="controls">
          <div className="counter" aria-live="polite" aria-atomic="true">
            <span className="sr-only">{t(studies[index])}</span>0{index + 1}
            <i /> <span>03</span>
          </div>
          <button className="circle prev" aria-label={t("previous")} onClick={() => change(-1)}>
            <Icon name="arrow" />
          </button>
          {!unavailable && (
            <button
              className="circle"
              aria-label={t(playing ? "pause" : "play")}
              onClick={() => setPlaying(!playing)}
            >
              <Icon name={playing ? "pause" : "play"} size={16} />
            </button>
          )}
          <button className="circle" aria-label={t("next")} onClick={() => change(1)}>
            <Icon name="arrow" />
          </button>
        </div>
      </div>
    </section>
  );
}
