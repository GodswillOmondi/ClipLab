import { createPortal } from 'react-dom';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface ActionMenuItem {
  readonly label: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly destructive?: boolean;
}

interface ActionMenuProps {
  readonly label: string;
  readonly items: readonly ActionMenuItem[];
  readonly className?: string;
}

export function ActionMenu({ label, items, className = '' }: ActionMenuProps) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 8, left: 8 });

  useLayoutEffect(() => {
    if (!open) return undefined;

    function positionMenu() {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (trigger === null || menu === null) return;

      const triggerBounds = trigger.getBoundingClientRect();
      const menuBounds = menu.getBoundingClientRect();
      const left = Math.min(
        window.innerWidth - menuBounds.width - 8,
        Math.max(8, triggerBounds.right - menuBounds.width),
      );
      const below = triggerBounds.bottom + 6;
      const top = below + menuBounds.height <= window.innerHeight - 8
        ? below
        : Math.max(8, triggerBounds.top - menuBounds.height - 6);
      setPosition({ top, left });
    }

    positionMenu();
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);
    return () => {
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;

    function closeOutside(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)
        || triggerRef.current?.contains(target)
        || menuRef.current?.contains(target)) return;
      setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    }

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function selectItem(item: ActionMenuItem) {
    if (item.disabled) return;
    setOpen(false);
    item.onSelect();
    triggerRef.current?.focus();
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`action-menu-trigger ${className}`.trim()}
        aria-label={label}
        aria-expanded={open}
        aria-controls={menuId}
        title={label}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          className="action-menu-popover"
          role="group"
          aria-label={label}
          style={position}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`action-menu-item ${item.destructive ? 'is-destructive' : ''}`}
              disabled={item.disabled}
              onClick={() => selectItem(item)}
            >
              {item.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
