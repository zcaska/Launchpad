import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LinkSimple, X } from '@phosphor-icons/react';
import type { TaskUrl } from '../../types';
import { isSafeUrl } from '../../utils/textFormatting';
import { TaskLinks } from './TaskLinks';

export function TaskLinkCatalogue({ links }: { links?: TaskUrl[] }) {
  const safeLinks = links?.filter(link => isSafeUrl(link.url)) ?? [];
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  function close() {
    dialog.current?.close();
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  if (!safeLinks.length) return null;
  return <>
    <button ref={trigger} type="button" className="task-links-trigger" aria-haspopup="dialog"
      aria-expanded={open} onClick={() => setOpen(true)}>
      <LinkSimple aria-hidden="true" size={18} />Links <span>{safeLinks.length}</span>
    </button>
    {open && typeof document !== 'undefined' && createPortal(
      <dialog ref={dialog} className="task-link-catalogue" aria-labelledby={titleId}
        onCancel={event => { event.preventDefault(); close(); }}
        onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); }}
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
        }}>
        <header>
          <div><h2 id={titleId}>Attached links</h2><p>Choose a resource to open.</p></div>
          <button type="button" aria-label="Close attached links" onClick={close}><X size={21} aria-hidden="true" /></button>
        </header>
        <div className="task-link-catalogue-list"><TaskLinks links={safeLinks} variant="plain" /></div>
      </dialog>, document.body)}
  </>;
}
