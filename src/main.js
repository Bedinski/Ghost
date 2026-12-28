import '@fontsource/barlow-condensed/500.css'; import '@fontsource/barlow-condensed/700.css'; import '@fontsource/ibm-plex-mono/500.css'; import './ui/style.css';
const q = new URLSearchParams(location.search), dev = q.get('dev');
if (dev === 'people') import('./devpeople.js').then((m) => m.people()); else if (dev) import('./dev.js').then((m) => m.dev(dev)); else import('./app.js').then((m) => m.start(q));
