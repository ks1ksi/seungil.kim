// Selector support is checked once. Older WebKit throws on matches() with
// an unknown pseudo-class even when the rest of the controls work.
const selector = window.CSS?.supports?.('selector(:focus-visible)') ? ':focus-visible' : ':focus';
export const keyboardFocus = (element) => element.matches(selector);
