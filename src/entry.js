// A file URL cannot access account sessions or the database. Open the application server.
if (location.protocol === 'file:') location.replace('http://localhost:3000/' + (location.hash || '#/login'));
// The loading screen is tiny, so it paints before the rest of the app has arrived.
else import('./startup.js').then(({ startupView }) => { const app = document.getElementById('app'); if (!app.firstChild) app.innerHTML = startupView(); });
