import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { renderPage, type Mask } from "@/lib/pdf-mask";
import type { Size } from "@/lib/pdf-editor";

type Props = {
  pdf: PDFDocumentProxy;
  number: number;
  masks: Mask[];
  onSize?: (size: Size) => void;
};

export function Area({ mask }: { mask: Mask }) {
  return (
    <span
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

export default function PageCanvas({ pdf, number, masks, onSize }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  const thumbnail = !onSize;

  useEffect(() => {
    const element = canvas.current!;
    let cancelled = false;
    let task: RenderTask | undefined;
    async function draw() {
      const page = await pdf.getPage(number);
      if (cancelled) return;
      task = renderPage(page, element, thumbnail);
      await task.promise;
      if (cancelled) return;
      const { width, height } = page.getViewport({ scale: 1 });
      onSize?.({ width, height });
      setSize({ width, height });
      page.cleanup();
    }
    draw().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, number, onSize, thumbnail]);

  const scale = thumbnail && size ? Math.min(94 / size.width, 120 / size.height) : 1;
  return (
    <span
      className="relative block h-full w-full bg-white shadow-sm"
      style={thumbnail && size ? { width: size.width * scale, height: size.height * scale } : undefined}
    >
      {!size && (
        <span
          className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-slate-500"
          role="status"
        >
          {failed ? "페이지를 표시할 수 없습니다." : "불러오는 중…"}
        </span>
      )}
      <canvas
        ref={canvas}
        className="block h-full w-full"
        style={{ visibility: size ? "visible" : "hidden" }}
        aria-hidden={thumbnail}
        aria-label={thumbnail ? undefined : `PDF ${number}페이지`}
      />
      {size && masks.map((mask, index) => <Area key={index} mask={mask} />)}
    </span>
  );
}
