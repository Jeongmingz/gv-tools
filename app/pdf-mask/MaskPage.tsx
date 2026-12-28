import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { rectangle, relativePoint, type Mask, type Point } from "@/lib/pdf-mask";
import { pageLayout, type Zoom } from "@/lib/pdf-editor";
import PageCanvas, { Area } from "./PageCanvas";

type Props = {
  pdf: PDFDocumentProxy;
  number: number;
  masks: Mask[];
  zoom: Zoom;
  pan: boolean;
  disabled: boolean;
  onAdd: (mask: Mask) => void;
  onPercent: (percent: number) => void;
};

type Drag = { id: number; start: Point; pan: boolean };
const maskCursor = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='25' height='25' viewBox='0 0 25 25'%3E%3Cpath d='M12.5 1v23M1 12.5h23' stroke='white' stroke-width='3'/%3E%3Cpath d='M12.5 1v23M1 12.5h23' stroke='%230f172a'/%3E%3C/svg%3E") 12 12, crosshair`;

export default function MaskPage({ pdf, number, masks, zoom, pan, disabled, onAdd, onPercent }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [draft, setDraft] = useState<Mask | null>(null);
  const [grabbing, setGrabbing] = useState(false);
  const [size, setSize] = useState({ width: 595, height: 842 });
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const layout = pageLayout(size, viewport, zoom);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setViewport({ width, height });
    });
    observer.observe(scroller.current!);
    return () => observer.disconnect();
  }, []);

  // Keep the same document point under the viewport center when changing zoom.
  const previous = useRef({ zoom, layout });
  const scroll = useRef({ x: 0, y: 0 });
  useLayoutEffect(() => {
    const box = scroller.current!;
    const old = previous.current;
    if (old.zoom !== zoom) {
      const center = (offset: number, length: number, before: number, after: number) =>
        (before <= length ? 0.5 : (offset + length / 2 - old.layout.padding) / before) * after +
        layout.padding -
        length / 2;
      box.scrollLeft = center(scroll.current.x, box.clientWidth, old.layout.width, layout.width);
      box.scrollTop = center(scroll.current.y, box.clientHeight, old.layout.height, layout.height);
    }
    scroll.current = { x: box.scrollLeft, y: box.scrollTop };
    previous.current = { zoom, layout };
    onPercent(layout.percent);
  }, [zoom, layout, onPercent]);

  function cancel() {
    drag.current = null;
    setDraft(null);
    setGrabbing(false);
  }

  useEffect(() => {
    function interrupt(event: KeyboardEvent) {
      if (!drag.current) return;
      if (
        ["Escape", "PageUp", "PageDown", "ArrowRight", "ArrowLeft"].includes(event.code) ||
        (["KeyZ", "KeyY"].includes(event.code) && (event.ctrlKey || event.metaKey))
      ) {
        event.preventDefault();
        cancel();
      }
    }
    window.addEventListener("keydown", interrupt, true);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("keydown", interrupt, true);
      window.removeEventListener("blur", cancel);
    };
  }, []);

  function point(event: PointerEvent<HTMLDivElement>) {
    return relativePoint(event.clientX, event.clientY, sheet.current!.getBoundingClientRect());
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || !event.isPrimary || event.button !== 0 || drag.current) return;
    if (pan && event.pointerType === "touch") return;
    if (!pan && !(event.target instanceof HTMLCanvasElement)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setGrabbing(pan);
    drag.current = {
      id: event.pointerId,
      start: pan
        ? {
            x: event.clientX + event.currentTarget.scrollLeft,
            y: event.clientY + event.currentTarget.scrollTop,
          }
        : point(event),
      pan,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const origin = drag.current.start;
    if (drag.current.pan) {
      event.currentTarget.scrollTo(origin.x - event.clientX, origin.y - event.clientY);
    } else {
      setDraft(rectangle(origin, point(event)));
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    if (!drag.current.pan && !disabled) {
      const mask = rectangle(drag.current.start, point(event));
      const { width, height } = sheet.current!.getBoundingClientRect();
      if (mask.width * width >= 2 && mask.height * height >= 2) onAdd(mask);
    }
    cancel();
  }

  return (
    <div
      ref={scroller}
      role="region"
      tabIndex={0}
      aria-label="문서 보기"
      onScroll={({ currentTarget }) => {
        scroll.current = { x: currentTarget.scrollLeft, y: currentTarget.scrollTop };
      }}
      className="min-w-0 flex-1 touch-auto overflow-auto overscroll-contain bg-slate-200/80 select-none [overflow-anchor:none]"
      style={{
        cursor: disabled ? "wait" : grabbing ? "grabbing" : pan ? "grab" : draft ? maskCursor : "default",
      }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
    >
      <div
        className="grid min-h-full w-max min-w-full place-items-center"
        style={{ padding: layout.padding }}
      >
        <div
          ref={sheet}
          style={{
            width: layout.width,
            height: layout.height,
            touchAction: pan ? "auto" : "none",
            cursor: pan || disabled || grabbing ? "inherit" : maskCursor,
          }}
          className="relative shadow-md"
        >
          <PageCanvas key={number} pdf={pdf} number={number} masks={masks} onSize={setSize} />
          {draft && <Area mask={draft} />}
        </div>
      </div>
    </div>
  );
}
