const $ = (id) => document.getElementById(id);
const clock = $('clock');
let kst;
try {
  kst = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    hourCycle: 'h23',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
} catch {
  /* UTC+9 fallback below. */
}
function updateClock() {
  const date = new Date();
  clock.dateTime = date.toISOString();
  const time = kst
    ? kst.format(date)
    : new Date(date.getTime() + 9 * 3600000).toISOString().slice(11, 19);
  clock.textContent = time + ' KST';
}
let clockTimer;
function syncClock() {
  const visible = !document.hidden && clock.parentElement.getClientRects().length > 0;
  if (!visible) {
    clearInterval(clockTimer);
    clockTimer = null;
  } else if (!clockTimer) {
    updateClock();
    clockTimer = setInterval(updateClock, 1000);
  }
}
syncClock();
document.addEventListener('visibilitychange', syncClock);
if (window.ResizeObserver) new ResizeObserver(syncClock).observe(clock.parentElement);
else window.addEventListener('resize', syncClock);

let dismiss;
function toast(message, delay = 2000) {
  const notice = $('notice');
  notice.textContent = message;
  notice.classList.add('show');
  clearTimeout(dismiss);
  dismiss = setTimeout(() => {
    notice.classList.remove('show');
  }, delay);
}
$('copy').addEventListener('click', async () => {
  const address = $('email').getAttribute('href').slice(7);
  let copied = false;
  try {
    await navigator.clipboard.writeText(address);
    copied = true;
  } catch {
    const tmp = document.createElement('textarea');
    tmp.value = address;
    tmp.readOnly = true;
    tmp.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
    document.body.appendChild(tmp);
    tmp.focus();
    tmp.select();
    tmp.setSelectionRange(0, address.length);
    try {
      copied = document.execCommand('copy');
    } catch {
      /* A manual copy prompt is the final fallback. */
    }
    tmp.remove();
    $('copy').focus({ preventScroll: true });
  }
  if (copied) toast('Email copied');
  else window.prompt('Copy this email address', address);
});

$('shell').addEventListener('orbit-sound-error', () => toast('Sound unavailable on this device'));

document.documentElement.classList.add('has-interface');
