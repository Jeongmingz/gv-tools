import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { rectangle, relativePoint, renderPage, type Mask, type Point } from "@/lib/pdf-mask";

type Props = {
  pdf: PDFDocumentProxy;
  number: number;
  masks: Mask[];
  zoom: number;
  pan: boolean;
  disabled: boolean;
  onAdd: (mask: Mask) => void;
};

function Area({ mask }: { mask: Mask }) {
  return (
    <div
      className="pointer-events-none absolute bg-black"
      style={{
        left: `${mask.left * 100}%`,
        top: `${mask.top * 100}%`,
        width: `${mask.width * 100}%`,
        height: `${mask.height * 100}%`,
      }}
    />
  );
}

export default function MaskPage({ pdf, number, masks, zoom, pan, disabled, onAdd }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; start: Point } | null>(null);
  const [draft, setDraft] = useState<Mask | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const element = canvas.current!;
    let cancelled = false;
    let task: RenderTask | undefined;
    async function draw() {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      task = renderPage(page, element);
      await task.promise;
      if (!cancelled) {
        setStatus("ready");
        page.cleanup();
      }
    }
    draw().catch(() => {
      if (!cancelled) setStatus("error");
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, number]);

  function point(event: PointerEvent<HTMLDivElement>) {
    return relativePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || !event.isPrimary || event.button !== 0 || drag.current) return;
    if (pan && event.pointerType === "touch") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      start: pan ? { x: event.clientX, y: event.clientY } : point(event),
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const origin = drag.current.start;
    if (pan) {
      scroller.current?.scrollBy(origin.x - event.clientX, origin.y - event.clientY);
      drag.current.start = { x: event.clientX, y: event.clientY };
    } else {
      setDraft(rectangle(origin, point(event)));
    }
  }

  function cancel() {
    drag.current = null;
    setDraft(null);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    if (!pan && !disabled) {
      const mask = rectangle(drag.current.start, point(event));
      const { width, height } = event.currentTarget.getBoundingClientRect();
      if (mask.width * width >= 2 && mask.height * height >= 2) onAdd(mask);
    }
    cancel();
  }

  return (
    <div ref={scroller} className="max-h-[70dvh] overflow-auto bg-slate-200/80 p-3 sm:p-6">
      {status !== "ready" && (
        <p className="py-24 text-center text-sm" role="status">
          {status === "loading"
            ? "페이지를 불러오는 중…"
            : "페이지를 표시할 수 없습니다. 원본 PDF를 확인해 주세요."}
        </p>
      )}
      <div
        hidden={status !== "ready"}
        style={{ width: `${zoom}%`, maxWidth: 8 * zoom }}
        className={`relative mx-auto select-none bg-white shadow-md ${pan ? "cursor-grab active:cursor-grabbing" : "touch-none cursor-crosshair"}`}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={finish}
        onLostPointerCapture={cancel}
      >
        <canvas className="block h-auto w-full" ref={canvas} aria-label={`PDF ${number}페이지`} />
        {masks.map((mask, index) => (
          <Area key={index} mask={mask} />
        ))}
        {draft && <Area mask={draft} />}
      </div>
    </div>
  );
}
