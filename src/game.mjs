/* global GAME_CSS, GAME_HTML */
// Everything behind the cat: its own styles, markup, art and code, in one file
// that the link page asks for only when somebody pets Cheese.
const style = document.createElement('style')
style.textContent = GAME_CSS
document.head.append(style)
document.querySelector('.night').innerHTML = GAME_HTML
window.cheeseRush = require('./web.mjs').default
