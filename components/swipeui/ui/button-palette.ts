// swipeui:button@2.4.1
/**
 * Light that sits on a button's material rather than a UI colour, so it stays the same in every
 * theme. Pass a partial `palette` to `Button` to change it.
 */
export type ButtonPalette = {
  /** The rim of light along the top edge of solid buttons. */
  highlight: string;
};

/** The default palette: a soft white rim, as if lit from above. */
export const BUTTON_PALETTE: ButtonPalette = {
  highlight: 'rgba(255, 255, 255, 0.24)',
};
