"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { FullProductPhoto } from "@/components/media";
import type { ProductPhoto } from "@/data/catalogue";

type Point = { x: number; y: number };
type View = Point & { scale: number };
type Gesture = {
  source: string;
  origin: Point;
  view: View;
  pinched: boolean;
  pinch?: { center: Point; distance: number; view: View };
};

const fittedView: View = { x: 0, y: 0, scale: 1 };
const point = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function PhotoLightbox({ photo, index, count, onMove }: {
  photo: ProductPhoto;
  index: number;
  count: number;
  onMove: (offset: number) => void;
}) {
  const canvas = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const tap = useRef<{ source: string; point: Point; time: number } | null>(null);
  const [zoom, setZoom] = useState<{ source: string; view: View } | null>(null);
  const view = zoom?.source === photo.src ? zoom.view : fittedView;

  const navigate = useCallback((offset: number) => {
    if (count < 2) return;
    setZoom(null);
    tap.current = null;
    onMove(offset);
  }, [count, onMove]);

  useEffect(() => {
    const dialog = canvas.current?.closest("dialog");
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      navigate(event.key === "ArrowLeft" ? -1 : 1);
    }
    dialog?.addEventListener("keydown", onKeyDown);
    return () => dialog?.removeEventListener("keydown", onKeyDown);
  }, [navigate]);

  function setView(next: View) {
    const element = canvas.current;
    if (!element) return;
    const { clientWidth: width, clientHeight: height } = element;
    const fit = Math.min(width / photo.width, height / photo.height);
    const xLimit = Math.max(0, (photo.width * fit * next.scale - width) / 2);
    const yLimit = Math.max(0, (photo.height * fit * next.scale - height) / 2);
    setZoom({
      source: photo.src,
      view: { scale: next.scale, x: clamp(next.x, -xLimit, xLimit), y: clamp(next.y, -yLimit, yLimit) },
    });
  }

  function zoomFrom(start: View, scale: number, origin: Point, target: Point) {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect) return;
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const ratio = scale / start.scale;
    setView({
      scale,
      x: target.x - center.x - (origin.x - center.x - start.x) * ratio,
      y: target.y - center.y - (origin.y - center.y - start.y) * ratio,
    });
  }

  function toggleZoom(origin?: Point) {
    if (view.scale > 1) {
      setView(fittedView);
    } else if (origin) {
      zoomFrom(view, 2.4, origin, origin);
    } else {
      setView({ ...fittedView, scale: 2.4 });
    }
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || pointers.current.size >= 2) return;
    const start = point(event);
    const active = pointers.current;
    if (active.size === 0) gesture.current = { source: photo.src, origin: start, view, pinched: false };
    active.set(event.pointerId, start);
    event.currentTarget.setPointerCapture(event.pointerId);
    if (active.size === 2 && gesture.current) {
      const [a, b] = [...active.values()];
      gesture.current.pinched = true;
      gesture.current.pinch = { center: midpoint(a, b), distance: Math.max(1, distance(a, b)), view };
      tap.current = null;
    }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    const active = pointers.current;
    if (!start || start.source !== photo.src || !active.has(event.pointerId)) return;
    const end = point(event);
    active.set(event.pointerId, end);
    if (start.pinch && active.size === 2) {
      const [a, b] = [...active.values()];
      const { view: initial, center, distance: gap } = start.pinch;
      const scale = clamp(initial.scale * distance(a, b) / gap, 1, 4);
      zoomFrom(initial, scale, center, midpoint(a, b));
    } else if (start.view.scale > 1) {
      setView({ scale: start.view.scale, x: start.view.x + end.x - start.origin.x, y: start.view.y + end.y - start.origin.y });
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(event.pointerId)) return;
    const start = gesture.current;
    if (!start) return;
    if (pointers.current.size > 0) {
      const [remaining] = pointers.current.values();
      gesture.current = { source: photo.src, origin: remaining, view, pinched: true };
      return;
    }
    gesture.current = null;
    if (event.type === "pointercancel" || start.pinched || start.source !== photo.src) return;
    const finish = point(event);
    const dx = finish.x - start.origin.x;
    const dy = finish.y - start.origin.y;
    if (event.pointerType === "touch" && view.scale === 1 && Math.abs(dx) >= 42 && Math.abs(dx) > 1.35 * Math.abs(dy)) {
      tap.current = null;
      navigate(dx < 0 ? 1 : -1);
      return;
    }
    if (distance(start.origin, finish) > 7) {
      tap.current = null;
      return;
    }
    if (event.pointerType !== "touch") {
      toggleZoom(finish);
      return;
    }
    const time = performance.now();
    const previous = tap.current;
    if (previous?.source === photo.src && time - previous.time < 330 && distance(previous.point, finish) < 28) {
      tap.current = null;
      toggleZoom(finish);
    } else {
      tap.current = { source: photo.src, point: finish, time };
    }
  }

  const transform = {
    "--photo-zoom": view.scale,
    "--photo-x": `${view.x}px`,
    "--photo-y": `${view.y}px`,
  } as CSSProperties;

  return (
    <div className="lightbox-body">
      <div
        className="image-preview-canvas"
        ref={canvas}
        style={transform}
        data-zoomed={view.scale > 1}
        onPointerDown={begin}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <FullProductPhoto key={photo.src} photo={photo} sizes="(max-width: 700px) 100vw, 80vw" />
      </div>
      <div className="image-preview-controls">
        <div className="lightbox-navigation">
          {count > 1 && (
            <button type="button" className="icon-button" aria-label="Previous photo" onClick={() => navigate(-1)}>
              <ChevronLeft size={22} strokeWidth={1.45} />
            </button>
          )}
          <span role="status">{index + 1} / {count}</span>
          {count > 1 && (
            <button type="button" className="icon-button" aria-label="Next photo" onClick={() => navigate(1)}>
              <ChevronRight size={22} strokeWidth={1.45} />
            </button>
          )}
        </div>
        <button type="button" className="icon-button lightbox-zoom" aria-label={view.scale > 1 ? "Zoom out" : "Zoom in"} onClick={() => toggleZoom()}>
          {view.scale > 1 ? <ZoomOut size={21} strokeWidth={1.45} /> : <ZoomIn size={21} strokeWidth={1.45} />}
        </button>
      </div>
    </div>
  );
}
