import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/700.css';
const q = new URLSearchParams(location.search);
if (q.get('dev') === 'people') import('./devpeople.js').then((m) => m.people());
else if (q.get('dev')) import('./dev.js').then((m) => m.dev(q.get('dev')));
else {
  const ui = document.getElementById('ui');
  ui.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;text-align:center;font:500 18px "Barlow Condensed",sans-serif;letter-spacing:.04em';
  ui.innerHTML = '<div style="font-weight:700;font-size:clamp(56px,14vw,160px);line-height:.9">GHOST</div><div style="opacity:.6;margin-top:12px">A sniper game in the making. The first playable build will appear here.</div>';
}
