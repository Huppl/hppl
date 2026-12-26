"use client";

import { useEffect } from "react";

const MIN_PRESS_MS = 90;
const PRESSABLE_SELECTOR = ".ui-press, .ui-switch, .ui-dim";

interface PressRecord {
  pressAt: number;
  timerId?: ReturnType<typeof setTimeout>;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function isDisabled(el: HTMLElement): boolean {
  return (
    ("disabled" in el && Boolean((el as HTMLButtonElement).disabled)) ||
    el.getAttribute("aria-disabled") === "true"
  );
}

function computePressScale(el: HTMLElement): string {
  if (el.classList.contains("ui-press--surface")) return "0.985";
  const rect = el.getBoundingClientRect();
  const sum = rect.width + rect.height;
  if (sum <= 0) return "0.96";
  return clamp(1 - 8 / sum, 0.9, 0.985).toFixed(4);
}

export function InteractionInit() {
  useEffect(() => {
    const records = new WeakMap<HTMLElement, PressRecord>();
    const activeTimers = new Set<ReturnType<typeof setTimeout>>();
    let activeEl: HTMLElement | null = null;

    const clearRecordTimer = (record: PressRecord | undefined) => {
      if (record?.timerId !== undefined) {
        clearTimeout(record.timerId);
        activeTimers.delete(record.timerId);
        record.timerId = undefined;
      }
    };

    const pressOn = (el: HTMLElement, x?: number, y?: number) => {
      if (isDisabled(el)) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--ui-press-scale", computePressScale(el));

      if (x !== undefined && y !== undefined && rect.width > 0 && rect.height > 0) {
        el.style.setProperty("--ui-px", `${(((x - rect.left) / rect.width) * 100).toFixed(1)}%`);
        el.style.setProperty("--ui-py", `${(((y - rect.top) / rect.height) * 100).toFixed(1)}%`);
      } else {
        el.style.setProperty("--ui-px", "50%");
        el.style.setProperty("--ui-py", "50%");
      }

      const existing = records.get(el);
      clearRecordTimer(existing);
      records.set(el, { pressAt: performance.now() });
      el.setAttribute("data-pressed", "");
    };

    const pressOff = (el: HTMLElement | null) => {
      if (!el || !el.hasAttribute("data-pressed")) return;
      const record = records.get(el);
      const held = performance.now() - (record?.pressAt ?? 0);
      const wait = Math.max(0, MIN_PRESS_MS - held);

      clearRecordTimer(record);

      const timerId = setTimeout(() => {
        activeTimers.delete(timerId);
        el.removeAttribute("data-pressed");
        const latest = records.get(el);
        if (latest && latest.timerId === timerId) {
          latest.timerId = undefined;
        }
      }, wait);

      activeTimers.add(timerId);
      records.set(el, { pressAt: record?.pressAt ?? 0, timerId });
    };

    const findPressable = (target: EventTarget | null): HTMLElement | null => {
      if (!(target instanceof Element)) return null;
      const match = target.closest<HTMLElement>(PRESSABLE_SELECTOR);
      return match && document.contains(match) ? match : null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const el = findPressable(event.target);
      if (!el) return;
      activeEl = el;
      pressOn(el, event.clientX, event.clientY);
    };

    const handlePointerUp = () => {
      pressOff(activeEl);
      activeEl = null;
    };

    const handleKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key !== " " && event.key !== "Enter") return;
      const el = findPressable(event.target);
      if (!el) return;
      if (event.type === "keydown") {
        pressOn(el);
      } else {
        pressOff(el);
      }
    };

    const handleFocusOut = (event: FocusEvent) => {
      const el = findPressable(event.target);
      if (el) pressOff(el);
    };

    // Global delegated 3D card tilt + glass sheen for [data-tilt] wrappers.
    const reducedMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = reducedMq.matches;
    let activeTiltEl: HTMLElement | null = null;

    const resetTilt = (el: HTMLElement | null) => {
      if (!el) return;
      el.style.setProperty("--tilt-rx", "0deg");
      el.style.setProperty("--tilt-ry", "0deg");
      el.style.setProperty("--sheen-o", "0");
      el.removeAttribute("data-tilt-active");
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion && activeTiltEl) {
        resetTilt(activeTiltEl);
        activeTiltEl = null;
      }
    };

    const handleTiltMove = (event: PointerEvent) => {
      if (reducedMotion || event.pointerType !== "mouse") return;
      const el =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>("[data-tilt]")
          : null;
      if (activeTiltEl && activeTiltEl !== el) {
        resetTilt(activeTiltEl);
      }
      if (!el) {
        activeTiltEl = null;
        return;
      }
      activeTiltEl = el;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const maxDeg = Number(el.getAttribute("data-tilt")) || 5;
      const x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      const nx = (x - 0.5) * 2;
      const ny = (y - 0.5) * 2;
      el.style.setProperty("--tilt-rx", `${(-ny * maxDeg).toFixed(2)}deg`);
      el.style.setProperty("--tilt-ry", `${(nx * maxDeg).toFixed(2)}deg`);
      el.style.setProperty("--sheen-x", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--sheen-y", `${(y * 100).toFixed(1)}%`);
      el.style.setProperty("--sheen-o", "1");
      el.setAttribute("data-tilt-active", "true");
    };

    const clearActiveTilt = () => {
      if (!activeTiltEl) return;
      resetTilt(activeTiltEl);
      activeTiltEl = null;
    };

    reducedMq.addEventListener("change", handleMotionChange);
    document.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", handlePointerUp, { passive: true });
    document.addEventListener("pointermove", handleTiltMove, { passive: true });
    document.addEventListener("pointerleave", clearActiveTilt, { passive: true });
    window.addEventListener("blur", clearActiveTilt);
    window.addEventListener("scroll", clearActiveTilt, { passive: true });
    document.addEventListener("keydown", handleKey);
    document.addEventListener("keyup", handleKey);
    document.addEventListener("focusout", handleFocusOut);

    return () => {
      reducedMq.removeEventListener("change", handleMotionChange);
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      document.removeEventListener("pointermove", handleTiltMove);
      document.removeEventListener("pointerleave", clearActiveTilt);
      window.removeEventListener("blur", clearActiveTilt);
      window.removeEventListener("scroll", clearActiveTilt);
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("keyup", handleKey);
      document.removeEventListener("focusout", handleFocusOut);
      clearActiveTilt();
      for (const timerId of activeTimers) {
        clearTimeout(timerId);
      }
      activeTimers.clear();
    };
  }, []);

  return null;
}
