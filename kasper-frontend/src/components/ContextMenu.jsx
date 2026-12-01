import { useEffect, useRef } from 'react';
import { Icon } from './UI';

const MENU_WIDTH = 224;
const ITEM_HEIGHT = 40; // keep in sync with the h-10 class below (used to keep the menu on screen)
const PADDING = 8;

// menu = { x, y, align?: 'right', items: [{ label, icon, onClick, danger?, disabled? }] } or null
export default function ContextMenu({ menu, onClose }) {
    const ref = useRef(null);

    useEffect(() => {
        if (!menu) return undefined;

        // A right-click elsewhere fires mousedown first, so this also closes the menu before the next one opens
        const onDown = (event) => {
            if (!ref.current?.contains(event.target)) onClose();
        };
        const onKey = (event) => {
            if (event.key === 'Escape') onClose();
        };

        window.addEventListener('mousedown', onDown);
        window.addEventListener('keydown', onKey);
        window.addEventListener('resize', onClose);
        window.addEventListener('scroll', onClose, true);
        return () => {
            window.removeEventListener('mousedown', onDown);
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onClose);
            window.removeEventListener('scroll', onClose, true);
        };
    }, [menu, onClose]);

    if (!menu) return null;

    const height = menu.items.length * ITEM_HEIGHT + 16;
    const wantedLeft = menu.align === 'right' ? menu.x - MENU_WIDTH : menu.x;
    const left = Math.max(PADDING, Math.min(wantedLeft, window.innerWidth - MENU_WIDTH - PADDING));
    const top = Math.max(PADDING, Math.min(menu.y, window.innerHeight - height - PADDING));

    return (
        <div
            ref={ref}
            role="menu"
            style={{ left, top, width: MENU_WIDTH }}
            className="fixed z-50 rounded-xl border border-white/10 bg-[#161c27] py-2 shadow-2xl shadow-black/40"
        >
            {menu.items.map((item) => (
                <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                        onClose();
                        item.onClick();
                    }}
                    className={`flex h-10 w-full items-center gap-3 px-4 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        item.danger
                            ? 'text-red-300 hover:bg-red-500/10'
                            : 'text-slate-200 hover:bg-white/[0.06]'
                    }`}
                >
                    <Icon name={item.icon} className="size-[18px] shrink-0" />
                    {item.label}
                </button>
            ))}
        </div>
    );
}