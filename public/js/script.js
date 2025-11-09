const socket = io();

const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
const userName = isMobile ? "Pet" : "Me";

const map = L.map("map").setView([0, 0], 2);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution: "OpenStreetMap",
}).addTo(map);

const markers = {};
let mePos = null;
let petPos = null;
let farAlerted = false;

const btn = document.getElementById("startTracking");
const statusDiv = document.getElementById("status");
const alertBox = document.getElementById("alertBox");

btn.textContent = userName === "Me" ? "Start tracking Me" : "Start tracking Pet";

btn.addEventListener("click", () => {
  if (!("geolocation" in navigator)) {
    alert("Geolocation not supported on this device");
    return;
  }

  btn.disabled = true;
  statusDiv.textContent =
    userName === "Me" ? "Sharing Me location..." : "Sharing Pet location...";

  navigator.geolocation.watchPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      socket.emit("send-location", { latitude, longitude, name: userName });
    },
    (error) => {
      console.error(error);
      alert("Error getting location: " + error.message);
      btn.disabled = false;
      statusDiv.textContent = "Error, try again.";
    },
    {
      enableHighAccuracy: true,
      timeout: 5000,
      maximumAge: 0,
    }
  );
});

socket.on("receive-location", (data) => {
  const { id, latitude, longitude, name } = data;

  if (name === "Me") mePos = { lat: latitude, lng: longitude };
  if (name === "Pet") petPos = { lat: latitude, lng: longitude };

  if (name === "Pet") map.setView([latitude, longitude], 16);

  // marker color by name
  const icon = L.icon({
    iconUrl:
      name === "Me"
        ? "https://cdn-icons-png.flaticon.com/512/64/64113.png" // blue marker
        : "https://cdn-icons-png.flaticon.com/512/616/616408.png", // red paw
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });

  if (markers[id]) {
    markers[id].setLatLng([latitude, longitude]);
  } else {
    markers[id] = L.marker([latitude, longitude], { icon })
      .addTo(map)
      .bindPopup(name)
      .openPopup();
  }

  checkDistance();
});

socket.on("user-disconnected", (id) => {
  if (markers[id]) {
    map.removeLayer(markers[id]);
    delete markers[id];
  }
});

// --- Distance check ---
function checkDistance() {
  if (!mePos || !petPos) return;

  const dKm = haversineKm(mePos.lat, mePos.lng, petPos.lat, petPos.lng);

  if (dKm > 0.1 && !farAlerted) {
    showAlert(`🚨 Your pet is going far! Distance ≈ ${(dKm * 1000).toFixed(0)} m`);
    farAlerted = true;
  } else if (dKm <= 0.1) {
    if (farAlerted) {
      showAlert("✅ Pet is back within 100m", "safe");
    }
    farAlerted = false;
  }
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// --- Red banner alert ---
function showAlert(message, type = "danger") {
  alertBox.textContent = message;
  alertBox.className = type === "danger" ? "alert alert-danger" : "alert alert-safe";

  setTimeout(() => {
    alertBox.className = "";
    alertBox.textContent = "";
  }, 5000);
}
