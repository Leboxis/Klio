// swipeui:popover@1.10.1
export type PopoverAnchor = {
  /** Window-space x. */ x: number;
  /** Window-space y. */ y: number;
  /** Width. */ width: number;
  /** Height. */ height: number;
};
/** Which edge of the trigger the surface lines up with. `auto` uses the end edge for triggers in the end half of the screen. */
export type PopoverAlign = 'start' | 'center' | 'end' | 'auto';
/** Clamp an anchored surface to safe/keyboard bounds and prefer the edge that fits. */
export type PopoverSide = 'auto' | 'below' | 'top' | 'right' | 'bottom' | 'left';

export function popoverPlacement(
  anchor: PopoverAnchor,
  size: { width: number; height: number },
  bounds: { left: number; top: number; right: number; bottom: number },
  align: PopoverAlign = 'start',
  side: PopoverSide = 'auto',
  /**
   * Slide a `below` panel up, over its trigger if needed, so its full height fits above the
   * keyboard instead of shrinking to a sliver. It drops back once the keyboard closes.
   */
  lift = false,
) {
  if (side !== 'auto' && side !== 'below')
    return placeDirectionalPopover(anchor, size, bounds, align, side).panel;
  const width = Math.max(0, Math.min(size.width, bounds.right - bounds.left));
  const height = Math.max(0, Math.min(size.height, bounds.bottom - bounds.top));
  const below = anchor.y + anchor.height + 8;
  if (side === 'below') {
    const top =
      lift && below + height > bounds.bottom
        ? Math.max(bounds.top, bounds.bottom - height)
        : Math.min(below, bounds.bottom);
    const end =
      align === 'end' ||
      (align === 'auto' && anchor.x + anchor.width / 2 > (bounds.left + bounds.right) / 2);
    const left = Math.max(
      bounds.left,
      Math.min(
        end
          ? anchor.x + anchor.width - width
          : align === 'center'
            ? anchor.x + (anchor.width - width) / 2
            : anchor.x,
        bounds.right - width,
      ),
    );
    return { left, top, width, maxHeight: Math.max(0, Math.min(height, bounds.bottom - top)) };
  }
  const top = below + height <= bounds.bottom ? below : Math.max(bounds.top, anchor.y - height - 8);
  const end =
    align === 'end' ||
    (align === 'auto' && anchor.x + anchor.width / 2 > (bounds.left + bounds.right) / 2);
  const preferred = end
    ? anchor.x + anchor.width - width
    : align === 'center'
      ? anchor.x + (anchor.width - width) / 2
      : anchor.x;
  const left = Math.max(bounds.left, Math.min(preferred, bounds.right - width));
  return { left, top: Math.min(top, bounds.bottom - height), width, maxHeight: height };
}

type PhysicalSide = Exclude<PopoverSide, 'auto' | 'below'>;
const opposite: Record<PhysicalSide, PhysicalSide> = {
  top: 'bottom',
  bottom: 'top',
  left: 'right',
  right: 'left',
};
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

export function placeDirectionalPopover(
  anchor: PopoverAnchor,
  size: { width: number; height: number },
  bounds: { left: number; top: number; right: number; bottom: number },
  align: PopoverAlign,
  preferred: PhysicalSide,
  rtl = false,
) {
  const space = {
    top: anchor.y - bounds.top - 8,
    right: bounds.right - anchor.x - anchor.width - 8,
    bottom: bounds.bottom - anchor.y - anchor.height - 8,
    left: anchor.x - bounds.left - 8,
  };
  const vertical = preferred === 'top' || preferred === 'bottom';
  const wanted = vertical ? size.height : size.width;
  const other = opposite[preferred];
  const side = space[preferred] < wanted && space[other] > space[preferred] ? other : preferred;
  const width = Math.max(
    0,
    Math.min(size.width, vertical ? bounds.right - bounds.left : space[side]),
  );
  const maxHeight = Math.max(
    0,
    Math.min(size.height, vertical ? space[side] : bounds.bottom - bounds.top),
  );
  const axis =
    rtl && vertical ? (align === 'start' ? 'end' : align === 'end' ? 'start' : align) : align;
  const left = clamp(
    side === 'left'
      ? anchor.x - 8 - width
      : side === 'right'
        ? anchor.x + anchor.width + 8
        : axis === 'end'
          ? anchor.x + anchor.width - width
          : axis === 'start'
            ? anchor.x
            : anchor.x + (anchor.width - width) / 2,
    bounds.left,
    bounds.right - width,
  );
  const top = clamp(
    side === 'top'
      ? anchor.y - 8 - maxHeight
      : side === 'bottom'
        ? anchor.y + anchor.height + 8
        : axis === 'start'
          ? anchor.y
          : axis === 'end'
            ? anchor.y + anchor.height - maxHeight
            : anchor.y + (anchor.height - maxHeight) / 2,
    bounds.top,
    bounds.bottom - maxHeight,
  );
  return {
    panel: { left, top, width, maxHeight },
    side,
    pointer: vertical
      ? clamp(anchor.x + anchor.width / 2 - left, 16, width - 16)
      : clamp(anchor.y + anchor.height / 2 - top, 16, maxHeight - 16),
  };
}
