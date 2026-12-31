import { useCallback, useEffect, useRef, useState } from "react";
import type React from "react";

interface Position {
  x: number;
  y: number;
}

interface Options {
  storageKey: string;
  /** Default offset from viewport right edge (px) */
  defaultRight?: number;
  /** Default offset from viewport bottom edge on desktop (px) */
  defaultBottom?: number;
  /** Default offset from viewport bottom edge on mobile (<1024px) to clear bottom nav (px) */
  defaultBottomMobile?: number;
  /** Minimum margin from viewport edges (px) */
  margin?: number;
  /** Distance (px) pointer must move before a press counts as a drag rather than a click */
  dragThreshold?: number;
}

const DEFAULT_WIDTH = 128;
const DEFAULT_HEIGHT = 44;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export function useDraggableFloatingPosition({
  storageKey,
  defaultRight = 16,
  defaultBottom = 16,
  defaultBottomMobile = 80,
  margin = 10,
  dragThreshold = 6,
}: Options) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);

  const getDefaultPosition = useCallback((): Position => {
    if (typeof window === "undefined") return { x: 0, y: 0 };
    const isMobile = window.innerWidth < 1024;
    const width = elRef.current?.offsetWidth || DEFAULT_WIDTH;
    const height = elRef.current?.offsetHeight || DEFAULT_HEIGHT;
    const bottom = isMobile ? defaultBottomMobile : defaultBottom;
    return {
      x: clamp(window.innerWidth - width - defaultRight, margin, window.innerWidth - width - margin),
      y: clamp(window.innerHeight - height - bottom, margin, window.innerHeight - height - margin),
    };
  }, [defaultRight, defaultBottom, defaultBottomMobile, margin]);

  const clampPosition = useCallback(
    (pos: Position): Position => {
      if (typeof window === "undefined") return pos;
      const width = elRef.current?.offsetWidth || DEFAULT_WIDTH;
      const height = elRef.current?.offsetHeight || DEFAULT_HEIGHT;
      return {
        x: clamp(pos.x, margin, window.innerWidth - width - margin),
        y: clamp(pos.y, margin, window.innerHeight - height - margin),
      };
    },
    [margin],
  );

  const [position, setPosition] = useState<Position>(() => {
    if (typeof window === "undefined") return { x: 0, y: 0 };
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<Position>;
        if (typeof parsed.x === "number" && typeof parsed.y === "number") {
          return { x: parsed.x, y: parsed.y };
        }
      }
    } catch {
      // Ignore storage errors
    }
    return getDefaultPosition();
  });

  // Clamp after mount (with actual measured button width/height) and on resize/orientation change
  useEffect(() => {
    const syncBounds = () => {
      setPosition((prev) => clampPosition(prev));
    };
    syncBounds();
    window.addEventListener("resize", syncBounds);
    window.addEventListener("orientationchange", syncBounds);
    return () => {
      window.removeEventListener("resize", syncBounds);
      window.removeEventListener("orientationchange", syncBounds);
    };
  }, [clampPosition]);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: position.x,
        originY: position.y,
        moved: false,
      };
    },
    [position.x, position.y],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (!state.moved && Math.hypot(dx, dy) < dragThreshold) return;

      if (!state.moved) {
        state.moved = true;
        setIsDragging(true);
      }

      const next = clampPosition({
        x: state.originX + dx,
        y: state.originY + dy,
      });
      setPosition(next);
    },
    [clampPosition, dragThreshold],
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== e.pointerId) return;
      e.currentTarget.releasePointerCapture?.(e.pointerId);
      const wasDrag = state.moved;
      dragStateRef.current = null;
      if (wasDrag) {
        setIsDragging(false);
        setPosition((latest) => {
          const clamped = clampPosition(latest);
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(clamped));
          } catch {
            // Ignore storage errors
          }
          return clamped;
        });
      }
      return wasDrag;
    },
    [clampPosition, storageKey],
  );

  /** Guard onClick so releasing after a drag does not accidentally open the chat. */
  const shouldIgnoreClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const last = dragStateRef.current;
      if (last?.moved || e.currentTarget.dataset.justDragged === "true") {
        e.preventDefault();
        e.stopPropagation();
        delete e.currentTarget.dataset.justDragged;
        return true;
      }
      return false;
    },
    [],
  );

  const onPointerUp = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const target = e.currentTarget;
      const wasDrag = finishDrag(e);
      if (wasDrag) {
        target.dataset.justDragged = "true";
        window.setTimeout(() => {
          delete target.dataset.justDragged;
        }, 120);
      }
    },
    [finishDrag],
  );

  return {
    elRef,
    position,
    isDragging,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
    shouldIgnoreClick,
  };
}
