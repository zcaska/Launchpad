import { useRef, useState, type PointerEvent, type PropsWithChildren } from 'react';
import { motion } from 'motion/react';
import { PencilSimple, Trash } from '@phosphor-icons/react';
import { staggerItemVariants } from '../../utils/motion';
import type { QuickNote } from '../../types';

type RowProps = PropsWithChildren<{
  task: QuickNote;
  onView: (trigger: HTMLButtonElement | null) => void;
  onEdit: (trigger: HTMLButtonElement | null) => void;
  onDelete: () => void;
}>;

export function SwipeTaskRow({ task, children, onView, onEdit, onDelete }: RowProps) {
  const start = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const blockClick = useRef(false);
  const [offset, setOffset] = useState(0);
  const threshold = 80;

  function reset() {
    start.current = null;
    setOffset(0);
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return reset();
    blockClick.current = false;
    if (event.button !== 0 || !window.matchMedia('(max-width:767px)').matches) return;
    start.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const point = start.current;
    if (!point || point.id !== event.pointerId) return;
    if (event.pointerType === 'mouse' && !event.buttons) return reset();
    const dx = event.clientX - point.x;
    const dy = event.clientY - point.y;
    if (!point.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.5) return reset();
      point.horizontal = true;
      blockClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setOffset(Math.max(-108, Math.min(108, dx)));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const point = start.current;
    if (!point || point.id !== event.pointerId) return;
    reset();
    const dx = event.clientX - point.x;
    if (!point.horizontal || Math.abs(dx) < threshold ||
        Math.abs(dx) < Math.abs(event.clientY - point.y) * 1.5) return;
    if (dx < 0) onDelete();
    else onEdit(event.currentTarget.querySelector('h3 button'));
  }

  return (
    <motion.div layout variants={staggerItemVariants}
      className="task-line group cursor-pointer" data-priority={task.priority} data-done={task.isDone}
      onPointerDown={begin} onPointerMove={move} onPointerUp={finish}
      onPointerCancel={reset}
      onLostPointerCapture={event => {
        // Touch capture transfers from the tapped child to this row during a swipe.
        if (event.target === event.currentTarget) reset();
      }}
      onClickCapture={event => {
        if (blockClick.current && event.detail !== 0) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClick={event => {
        if (!(event.target instanceof Element) || event.target.closest('button, a, input, label')) return;
        if (window.getSelection()?.isCollapsed === false) return;
        onView(event.currentTarget.querySelector('h3 button'));
      }}
    >
      {offset !== 0 && (
        <div aria-hidden="true" className="task-swipe-hint" data-delete={offset < 0}
          data-ready={Math.abs(offset) >= threshold} style={{ width: Math.abs(offset) }}>
          {offset > 0 ? <><PencilSimple size={20} />Edit</> : <><Trash size={20} />Delete</>}
        </div>
      )}
      <div className="task-line-body" style={offset ? { transform: `translateX(${offset}px)` } : undefined}>
        {children}
      </div>
    </motion.div>
  );
}
