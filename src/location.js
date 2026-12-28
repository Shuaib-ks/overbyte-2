/* One-tap location. Rounded to about 100 m; read once, only when the button is pressed. */
export function currentLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser cannot share a location. Enter it in Settings instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: Math.round(coords.latitude * 1000) / 1000, lng: Math.round(coords.longitude * 1000) / 1000 }),
      (error) => reject(new Error(error.code === 1 ? "Location is blocked. Allow it in your browser, or enter it in Settings." : "Could not find your location. Try again, or enter it in Settings.")),
      { timeout: 15000, maximumAge: 300000 },
    );
  });
}
