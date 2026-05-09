// Scroll animations for landing page
document.addEventListener("DOMContentLoaded", () => {
  const elementsToAnimate = document.querySelectorAll('.feature-card, .product-item');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.animation = 'fadeInUp 1s ease forwards';
        entry.target.style.opacity = '1';
        observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1
  });

  elementsToAnimate.forEach(el => {
    el.style.opacity = '0';
    observer.observe(el);
  });
});



function startMapSimulation() {
  const locationDot = document.querySelector('.location-dot');
  const locationPing = document.querySelector('.location-ping');
  
  // Center initially
  locationDot.style.top = '50%';
  locationDot.style.left = '50%';
  locationPing.style.top = 'calc(50% - 15px)';
  locationPing.style.left = 'calc(50% - 15px)';

  // Jitter slightly to simulate live movement
  setInterval(() => {
    const jitterX = (Math.random() - 0.5) * 5; // -2.5 to 2.5 px
    const jitterY = (Math.random() - 0.5) * 5;
    
    // Parse current pos (assuming percentage initially, we will just use transform)
    locationDot.style.transform = `translate(${jitterX}px, ${jitterY}px)`;
    locationPing.style.transform = `translate(${jitterX}px, ${jitterY}px)`;
  }, 3000);
}

// Authentication Logic
async function handleSignup() {
  const role = document.getElementById('signup-role').value;
  const username = document.getElementById('signup-username').value;
  const password = document.getElementById('signup-password').value;
  const consent = document.getElementById('signup-consent').checked;
  const linkedWearer = document.getElementById('signup-linked-wearer') ? document.getElementById('signup-linked-wearer').value : null;
  const relation = document.getElementById('signup-relation') ? document.getElementById('signup-relation').value : null;
  const errorEl = document.getElementById('signup-error');
  const successEl = document.getElementById('signup-success');

  errorEl.style.display = 'none';
  successEl.style.display = 'none';

  if (!username || !password || !consent) {
    errorEl.textContent = 'Please fill all fields and accept the privacy disclaimer.';
    errorEl.style.display = 'block';
    return;
  }

  if (role === 'contact' && (!linkedWearer || !relation)) {
    errorEl.textContent = 'Please provide the wearer username and your relation.';
    errorEl.style.display = 'block';
    return;
  }

  try {
    const response = await fetch('/api/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        username, password, role, consent, 
        linked_wearer: linkedWearer, relation 
      })
    });

    const data = await response.json();

    if (response.ok) {
      successEl.style.display = 'block';
      setTimeout(() => { window.location.href = 'login.html'; }, 2000);
    } else {
      errorEl.textContent = data.error || 'Signup failed.';
      errorEl.style.display = 'block';
    }
  } catch (err) {
    errorEl.textContent = 'Network error. Make sure the server is running.';
    errorEl.style.display = 'block';
  }
}

async function handleLogin() {
  const role = document.getElementById('login-role').value;
  const username = document.getElementById('login-username').value;
  const password = document.getElementById('login-password').value;
  const errorEl = document.getElementById('login-error');

  errorEl.style.display = 'none';

  if (!username || !password) {
    errorEl.textContent = 'Please enter username and password.';
    errorEl.style.display = 'block';
    return;
  }

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, role })
    });

    const data = await response.json();

    if (response.ok) {
      if (role === 'contact') {
        window.location.href = 'portal.html';
      } else {
        localStorage.setItem('wearer_username', username);
        window.location.href = 'wearer.html';
      }
    } else {
      errorEl.textContent = data.error || 'Login failed.';
      errorEl.style.display = 'block';
    }
  } catch (err) {
    errorEl.textContent = 'Network error. Make sure the server is running.';
    errorEl.style.display = 'block';
  }
}

// Wearer Dashboard Logic
async function triggerSOS() {
  const username = localStorage.getItem('wearer_username') || 'demo_wearer';
  
  // Try to get geolocation
  let lat = 40.7128; // Default to NYC
  let lng = -74.0060;
  
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(async (pos) => {
      lat = pos.coords.latitude;
      lng = pos.coords.longitude;
      await sendSOS(username, lat, lng);
    }, async () => {
      await sendSOS(username, lat, lng);
    });
  } else {
    await sendSOS(username, lat, lng);
  }

  // UI Feedback
  document.getElementById('sos-feedback').style.display = 'block';
  
  // Start Webcam
  const video = document.getElementById('webcam');
  const container = document.getElementById('webcam-container');
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      video.srcObject = stream;
      container.style.display = 'block';
    } catch (err) {
      console.log('Webcam access denied or unavailable.');
    }
  }

  // Play alarm sound (mock with short beep)
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(880, ctx.currentTime); // High pitch
  osc.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 1); // 1 sec beep
}

async function sendSOS(username, lat, lng) {
  try {
    await fetch('/api/trigger-sos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wearer_username: username, lat, lng })
    });
  } catch (err) {
    console.error('Failed to trigger SOS on backend', err);
  }
}

// Portal Polling Logic
let portalInterval;
let currentSosId = null;

function startPortalPolling() {
  if (!document.getElementById('portal-view')) return;
  
  startMapSimulation(); // Start the jitter map
  
  portalInterval = setInterval(async () => {
    try {
      const response = await fetch('/api/check-sos');
      const data = await response.json();
      
      const statusDot = document.getElementById('status-dot');
      const statusText = document.getElementById('status-text');
      const statusDesc = document.getElementById('status-desc');
      const latText = document.getElementById('lat-text');
      const lngText = document.getElementById('lng-text');
      const mapPing = document.getElementById('map-ping');
      const mapDot = document.getElementById('map-dot');
      const updateText = document.getElementById('update-text');
      const btn911 = document.getElementById('btn-911');
      const btnDispatch = document.getElementById('btn-dispatch');
      const videoFeed = document.getElementById('video-feed');
      const videoIcon = document.getElementById('video-icon');

      if (data.status === 'SAFE') {
        currentSosId = null;
        statusDot.className = 'dot safe';
        statusText.textContent = 'SAFE';
        statusText.style.color = '#00e676';
        statusDesc.textContent = 'No active emergency detected.';
        mapPing.style.display = 'none';
        mapDot.style.background = '#00e676';
        mapDot.style.boxShadow = '0 0 15px #00e676';
        updateText.textContent = 'STATUS: SAFE';
        updateText.style.color = '#00e676';
        latText.textContent = '--';
        lngText.textContent = '--';
        btn911.style.opacity = '0.5';
        btn911.style.pointerEvents = 'none';
        btnDispatch.style.opacity = '0.5';
        btnDispatch.style.pointerEvents = 'none';
        videoFeed.style.borderColor = '#333';
        videoIcon.className = 'fa-solid fa-video-slash';
        videoIcon.style.color = 'rgba(255,255,255,0.2)';
      } else if (data.status === 'ALERT') {
        currentSosId = data.alert.id;
        statusDot.className = 'dot active';
        statusText.textContent = data.alert.status === 'ACTIVE' ? 'EMERGENCY ACTIVE' : 'HELP DISPATCHED';
        statusText.style.color = data.alert.status === 'ACTIVE' ? 'var(--accent-red)' : '#cba135';
        statusDesc.textContent = `SOS triggered by ${data.alert.wearer_username}.`;
        
        latText.textContent = data.alert.lat.toFixed(4) + '° N';
        lngText.textContent = data.alert.lng.toFixed(4) + '° W';
        
        mapPing.style.display = 'block';
        mapDot.style.background = 'var(--accent-red)';
        mapDot.style.boxShadow = '0 0 15px var(--accent-red)';
        updateText.textContent = 'UPDATING LIVE...';
        updateText.style.color = 'var(--accent-red)';

        btn911.style.opacity = '1';
        btn911.style.pointerEvents = 'auto';
        btnDispatch.style.opacity = '1';
        btnDispatch.style.pointerEvents = 'auto';

        videoFeed.style.borderColor = 'var(--accent-red)';
        videoIcon.className = 'fa-solid fa-video';
        videoIcon.style.color = 'rgba(255,59,59,0.5)';
      }
    } catch (err) {
      console.error(err);
    }
  }, 3000); // Check every 3 seconds
}

async function actionSOS(action) {
  if (!currentSosId) return;
  try {
    await fetch('/api/action-sos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: currentSosId, action })
    });
    alert(action === 'RESOLVED' ? 'Emergency resolved.' : 'Help Dispatched.');
  } catch (err) {
    console.error(err);
  }
}

// Start polling if on portal page
if (window.location.pathname.includes('portal.html')) {
  document.addEventListener('DOMContentLoaded', startPortalPolling);
}
