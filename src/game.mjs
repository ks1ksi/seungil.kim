/* global GAME_CSS, GAME_HTML */
// Everything behind the cat: its own styles, markup, art and code, in one file
// that the link page asks for only when somebody pets Cheese.
// Hover can warm the script cache. Wait for a real visit before creating
// canvases, loading artwork or attaching game controls to the document.
window.mountCheese = (night) => {
  const style = document.createElement('style')
  style.textContent = GAME_CSS
  document.head.append(style)
  night.innerHTML = GAME_HTML
  return require('./web.mjs').default
}
