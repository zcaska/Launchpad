import { useEffect, useId, useRef, useState } from 'react';
import { DotsSixVertical, PencilSimple, Clock, Plus, Trash, X } from '@phosphor-icons/react';
import type { QuickNote, Subtask } from '../../types';
import { MAX_ESTIMATED_MINUTES } from '../../utils/estimatedDuration';
import { formatMinutesToHours } from '../../utils/timeBudget';
import { moveFocusSubtask } from './focusSubtasks';

export function FocusSubtasksDialog({ task, onSave, onClose }: {
  task: QuickNote;
  onSave: (subtasks: Subtask[]) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [items, setItems] = useState<Subtask[]>(() => (task.subtasks ?? []).map(item => ({ ...item })));
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<string>();
  const [timing, setTiming] = useState<string>();
  const dragging = useRef<string | undefined>(undefined);
  const [draggedId, setDraggedId] = useState<string>();
  const list = useRef<HTMLOListElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const frame = useRef(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  function moveAtPointer() {
    const id = dragging.current;
    const scroller = body.current;
    if (!id || !scroller) return;
    const bounds = scroller.getBoundingClientRect();
    const y = Math.max(bounds.top + 1, Math.min(bounds.bottom - 1, pointer.current.y));
    const hit = document.elementFromPoint(pointer.current.x, y)?.closest<HTMLElement>('[data-subtask-id]');
    const target = hit?.dataset.subtaskId;
    const current = itemsRef.current;
    const from = current.findIndex(entry => entry.id === id);
    const to = current.findIndex(entry => entry.id === target);
    if (from >= 0 && to >= 0 && from !== to) {
      const next = [...current];
      next.splice(to, 0, next.splice(from, 1)[0]);
      itemsRef.current = next;
      setItems(next);
      setNotice('Subtask moved to position ' + (to + 1));
    }
    const edge = 45;
    const speed = pointer.current.y < bounds.top + edge ? -12 : pointer.current.y > bounds.bottom - edge ? 12 : 0;
    if (speed) scroller.scrollBy(0, speed);
    frame.current = requestAnimationFrame(moveAtPointer);
  }
  function endDrag() {
    dragging.current = undefined;
    setDraggedId(undefined);
    cancelAnimationFrame(frame.current);
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const total = items.reduce((sum, item) => sum + (item.durationMinutes ?? 0), 0);
  const valid = items.every(item => item.text.trim() && (item.durationMinutes === undefined ||
    Number.isSafeInteger(item.durationMinutes) && item.durationMinutes > 0 && item.durationMinutes <= MAX_ESTIMATED_MINUTES))
    && total <= MAX_ESTIMATED_MINUTES;
  useEffect(() => {
    const prior = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => { if (prior?.isConnected) prior.focus(); };
  }, []);
  const update = (id: string, change: Partial<Subtask>) => setItems(current => current.map(item => item.id === id ? { ...item, ...change } : item));

  return <dialog ref={dialog} className="focus-subtasks-dialog" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!valid) return;
      onSave(items.map(item => ({ ...item, text: item.text.trim() })));
      onClose();
    }}>
      <header className="focus-subtasks-header">
        <div><h2 id={title}>Subtasks</h2><p>{task.text}</p></div>
        <button type="button" aria-label="Close subtasks" onClick={onClose}><X size={22} aria-hidden="true" /></button>
      </header>
      <div className="focus-subtasks-body" ref={body}>
        <p className="focus-subtasks-summary">{items.filter(item => !item.isDone).length} remaining{total > 0 && ' / ' + formatMinutesToHours(total) + ' estimated'}</p>
        {!items.length && <p>No subtasks yet. Add the first step below.</p>}
        <p id="focus-reorder-hint" className="focus-reorder-hint">Drag to reorder. Use arrow keys when the handle is focused.</p>
        <ol ref={list} onPointerMove={event => {
          if (dragging.current && event.currentTarget.hasPointerCapture(event.pointerId)) pointer.current = { x: event.clientX, y: event.clientY };
        }} onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
          {items.map((item, index) => <li key={item.id} data-subtask-id={item.id} data-dragging={draggedId === item.id}>
            <div className="focus-subtasks-row">
              <button type="button" className="focus-subtask-drag" title="Drag to reorder" aria-label={'Reorder ' + (item.text || 'new subtask')}
                aria-describedby="focus-reorder-hint" onPointerDown={event => {
                  if (event.button !== 0) return;
                  dragging.current = item.id;
                  setDraggedId(item.id);
                  pointer.current = { x: event.clientX, y: event.clientY };
                  list.current?.setPointerCapture(event.pointerId);
                  cancelAnimationFrame(frame.current);
                  frame.current = requestAnimationFrame(moveAtPointer);
                }}
                onKeyDown={event => {
                  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                  event.preventDefault();
                  const direction = event.key === 'ArrowUp' ? -1 : 1;
                  const destination = Math.max(0, Math.min(items.length - 1, index + direction));
                  setItems(current => moveFocusSubtask(current, item.id, direction));
                  setNotice('Subtask moved to position ' + (destination + 1));
                  const handle = event.currentTarget;
                  requestAnimationFrame(() => handle.isConnected && handle.focus());
                }}><DotsSixVertical size={20} aria-hidden="true" /></button>
              <label className="focus-subtasks-done"><input type="checkbox" checked={item.isDone} aria-label={'Complete ' + (item.text || 'new subtask')} onChange={event => update(item.id, { isDone: event.target.checked })} /></label>
              <div className="focus-subtask-name">{item.text || 'New subtask'}{item.durationMinutes ? <small>{formatMinutesToHours(item.durationMinutes)}</small> : null}</div>
              <div className="focus-subtasks-order">
                <button type="button" aria-label={'Edit ' + (item.text || 'new subtask')} aria-expanded={editing === item.id} onClick={() => setEditing(editing === item.id ? undefined : item.id)}><PencilSimple size={18} aria-hidden="true" /></button>
                <button type="button" aria-label={'Edit estimate for ' + (item.text || 'new subtask')} aria-expanded={timing === item.id} onClick={() => setTiming(timing === item.id ? undefined : item.id)}><Clock size={18} aria-hidden="true" /></button>
                <button type="button" aria-label={'Remove ' + (item.text || 'new subtask')} onClick={() => setItems(current => current.filter(entry => entry.id !== item.id))}><Trash size={18} aria-hidden="true" /></button>
              </div>
            </div>
            {(editing === item.id || !item.text) && <label className="focus-subtasks-detail">Subtask title<textarea required rows={2} value={item.text} onChange={event => update(item.id, { text: event.target.value })} /></label>}
            {timing === item.id && <label className="focus-subtasks-estimate">Estimated minutes<input type="number" min={1} max={MAX_ESTIMATED_MINUTES} step={1} value={item.durationMinutes ?? ''} placeholder="Optional" onChange={event => update(item.id, { durationMinutes: event.target.value === '' ? undefined : Number(event.target.value) })} /></label>}
          </li>)}

        </ol>
        <button type="button" className="focus-subtasks-add" onClick={() => setItems(current => [...current, { id: crypto.randomUUID(), text: '', isDone: false }])}><Plus size={18} aria-hidden="true" />Add subtask</button>
        {total > MAX_ESTIMATED_MINUTES && <p role="alert">Combined estimates exceed the supported limit.</p>}
        <span className="sr-only" role="status">{notice}</span>
      </div>
      <footer><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="focus-subtasks-save" disabled={!valid}>Save subtasks</button></footer>
    </form>
  </dialog>;
}
