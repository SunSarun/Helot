import { useEffect, useRef, useState } from 'react';

const columnAt = (x, y) => document.elementFromPoint(x, y)?.closest('[data-task-column]')?.dataset.taskColumn || '';

function activate(state, x, y, setDrag) {
  state.active = true;
  setDrag({ ...state.view, x, y, over: columnAt(x, y) });
}

// Drags task cards between board columns with pointer events, so it works with a mouse,
// a pen, and touch. A mouse drag starts after a small move; on touch, after a short press,
// so a quick swipe still scrolls the page.
export function useTaskDrag(onDrop) {
  const [drag, setDrag] = useState(null);
  const pending = useRef(null);
  const justDragged = useRef(false);
  const autoScrollRef = useRef(null);
  const dropRef = useRef(onDrop);
  useEffect(() => { dropRef.current = onDrop; }, [onDrop]);

  useEffect(() => {
    const stop = () => {
      clearTimeout(pending.current?.timer);
      cancelAnimationFrame(pending.current?.frame);
      pending.current = null;
      setDrag(null);
    };
    // Near the top or bottom of the screen the page keeps scrolling while the card is held
    // there, so a card can reach a column below (on phones the columns are stacked).
    const autoScroll = () => {
      const state = pending.current;
      if (!state?.active) return;
      const edge = 80;
      const speed = state.y < edge ? -(edge - state.y) / 4 : state.y > window.innerHeight - edge ? (state.y - window.innerHeight + edge) / 4 : 0;
      if (speed) {
        window.scrollBy(0, speed);
        const over = columnAt(state.x, state.y);
        setDrag((current) => current && current.over !== over ? { ...current, over } : current);
      }
      state.frame = requestAnimationFrame(autoScroll);
    };
    autoScrollRef.current = autoScroll;
    const move = (event) => {
      const state = pending.current;
      if (!state || event.pointerId !== state.pointerId) return;
      const distance = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
      state.x = event.clientX;
      state.y = event.clientY;
      if (!state.active) {
        if (state.touch) { if (distance > 8) stop(); return; }
        if (distance < 5) return;
        activate(state, event.clientX, event.clientY, setDrag);
        state.frame = requestAnimationFrame(autoScroll);
      }
      setDrag((current) => current && { ...current, x: event.clientX, y: event.clientY, over: columnAt(event.clientX, event.clientY) });
    };
    const up = (event) => {
      const state = pending.current;
      if (!state || event.pointerId !== state.pointerId) return;
      if (state.active) {
        justDragged.current = true;
        setTimeout(() => { justDragged.current = false; }, 0);
        const over = columnAt(event.clientX, event.clientY);
        if (over && over !== state.view.status) dropRef.current(state.view.id, over);
      }
      stop();
    };
    // While a touch drag is active, the finger moves the card instead of scrolling.
    const holdScroll = (event) => { if (pending.current?.active) event.preventDefault(); };
    const escape = (event) => { if (event.key === 'Escape' && pending.current) stop(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('touchmove', holdScroll, { passive: false });
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('touchmove', holdScroll);
      window.removeEventListener('keydown', escape);
      clearTimeout(pending.current?.timer);
      cancelAnimationFrame(pending.current?.frame);
    };
  }, []);

  const start = (event, task) => {
    if (event.button !== 0 || pending.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const state = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: event.clientX,
      y: event.clientY,
      touch: event.pointerType === 'touch',
      active: false,
      view: {
        id: task.id, status: task.status, title: task.title, clientName: task.clientName,
        width: rect.width, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top,
      },
    };
    if (state.touch) {
      state.timer = setTimeout(() => {
        if (pending.current !== state) return;
        navigator.vibrate?.(15);
        activate(state, state.startX, state.startY, setDrag);
        state.frame = requestAnimationFrame(autoScrollRef.current);
      }, 320);
    }
    pending.current = state;
  };

  return {
    drag,
    start,
    // The click that ends a drag should not also open the task.
    consumeClick: () => justDragged.current,
  };
}
