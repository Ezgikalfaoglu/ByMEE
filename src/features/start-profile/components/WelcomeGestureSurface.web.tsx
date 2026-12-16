import { useEffect, useRef, type ComponentRef } from 'react';
import { View } from 'react-native';
import type { WelcomeGestureSurfaceProps } from './WelcomeGestureSurface';

export default function WelcomeGestureSurface({ children, style, onSwipe }: WelcomeGestureSurfaceProps) {
  const surface = useRef<ComponentRef<typeof View>>(null);
  const swipe = useRef(onSwipe);
  swipe.current = onSwipe;

  useEffect(() => {
    const element = surface.current as unknown as HTMLElement | null;
    if (!element) return;
    let origin: { x: number; y: number; id: number } | null = null;
    let suppressClick = false;
    let wheelX = 0;
    let wheelY = 0;
    let wheelHandled = false;
    let wheelDirection = 0;
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;

    const down = (event: PointerEvent) => {
      if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
      suppressClick = false;
      origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
      const target = event.target as Element;
      if (event.pointerType === 'mouse' && !target.closest('button, a, [role="button"], input')) {
        element.setPointerCapture(event.pointerId);
        event.preventDefault();
      }
    };
    const move = (event: PointerEvent) => {
      if (!origin || origin.id !== event.pointerId) return;
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        suppressClick = true;
        if (!element.hasPointerCapture(event.pointerId)) element.setPointerCapture(event.pointerId);
      }
    };
    const up = (event: PointerEvent) => {
      if (!origin || origin.id !== event.pointerId) return;
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      origin = null;
      if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        suppressClick = true;
        swipe.current(dx, dy);
      }
    };
    const cancel = () => { origin = null; };
    const click = (event: MouseEvent) => {
      if (suppressClick && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); suppressClick = false; }
    };
    const wheel = (event: WheelEvent) => {
      const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
      const dy = event.shiftKey ? 0 : event.deltaY;
      if (!dx || Math.abs(dx) <= Math.abs(dy) * 1.5) return;
      event.preventDefault();
      if (Math.sign(dx) !== wheelDirection) {
        wheelX = 0;
        wheelY = 0;
        wheelHandled = false;
        wheelDirection = Math.sign(dx);
      }
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1;
      wheelX += dx * scale;
      wheelY += dy * scale;
      if (!wheelHandled && Math.abs(wheelX) >= 40) {
        swipe.current(-wheelX, wheelY);
        wheelHandled = true;
      }
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => { wheelX = 0; wheelY = 0; wheelHandled = false; wheelDirection = 0; }, 180);
    };
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', cancel);
    element.addEventListener('click', click, true);
    element.addEventListener('wheel', wheel, { passive: false });
    return () => {
      clearTimeout(wheelTimer);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', cancel);
      element.removeEventListener('click', click, true);
      element.removeEventListener('wheel', wheel);
    };
  }, []);

  return <View ref={surface} style={[style, { touchAction: 'pan-y', overscrollBehaviorX: 'contain', userSelect: 'none' } as never]}>{children}</View>;
}
