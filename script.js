/* ================================================================
   WORLD CLOCKS — script.js
   ================================================================
   Architecture overview:
   ┌─────────────────────────────────────────────────────────────┐
   │  initMapPins()   → create pin <button>s on #mapContainer    │
   │  initClocks()    → build all card DOM elements ONCE         │
   │  updateClocks()  → only patch text nodes & classes (1s)     │
   │  handleSearch()  → toggles card.style.display (safe)        │
   │  handleConverter()→ shows/hides .converter-result per card  │
   │  initDarkMode()  → data-theme on <html>                     │
   └─────────────────────────────────────────────────────────────┘
   Key fix: updateClocks() never calls innerHTML or appendChild.
   The DOM structure is built once; only leaf text nodes and
   CSS classes are changed on the tick. Search therefore works. ✓
   ================================================================ */

'use strict';

/* ----------------------------------------------------------------
   DATA — One source of truth. Weather is static/mocked.
   ---------------------------------------------------------------- */
const COUNTRIES = [
  {
    id:       'usa',
    name:     'USA',
    city:     'New York',
    timezone: 'America/New_York',
    weather:  { icon: '🌤️', temp: '18°C', condition: 'Partly Cloudy' },
    currency: 'USD',
    holiday:  { name: 'Thanksgiving',    date: 'Nov 28' },
    /* Percentage-based coords on the world map image */
    pin:      { left: '21%', top: '56%' },
  },
  {
    id:       'uk',
    name:     'UK',
    city:     'London',
    timezone: 'Europe/London',
    weather:  { icon: '🌦️', temp: '12°C', condition: 'Light Rain' },
    currency: 'GBP',
    holiday:  { name: 'Boxing Day',      date: 'Dec 26' },
    pin:      { left: '46%', top: '44%' },
  },
  {
    id:       'india',
    name:     'India',
    city:     'Delhi',
    timezone: 'Asia/Kolkata',
    weather:  { icon: '☀️',  temp: '34°C', condition: 'Sunny & Hot' },
    currency: 'INR',
    holiday:  { name: 'Diwali',           date: 'Oct 20' },
    pin:      { left: '67%', top: '66%' },
  },
  {
    id:       'japan',
    name:     'Japan',
    city:     'Tokyo',
    timezone: 'Asia/Tokyo',
    weather:  { icon: '⛅',  temp: '22°C', condition: 'Mostly Cloudy' },
    currency: 'JPY',
    holiday:  { name: 'Culture Day',      date: 'Nov 3' },
    pin:      { left: '78%', top: '75%' },
  },
  {
    id:       'australia',
    name:     'Australia',
    city:     'Sydney',
    timezone: 'Australia/Sydney',
    weather:  { icon: '🌞',  temp: '25°C', condition: 'Clear & Sunny' },
    currency: 'AUD',
    holiday:  { name: 'Australia Day',    date: 'Jan 26' },
    pin:      { left: '80%', top: '100%' },
  },
  {
    id:       'brazil',
    name:     'Brazil',
    city:     'Brasilia',
    /* ✅ BUG FIX: "Brasilia" is not a valid IANA timezone string.
       Correct IANA identifier is "America/Sao_Paulo". */
    timezone: 'America/Sao_Paulo',
    weather:  { icon: '🌧️', temp: '28°C', condition: 'Thunderstorms' },
    currency: 'BRL',
    holiday:  { name: 'Carnival',         date: 'Mar 4' },
    pin:      { left: '32%', top: '89%' },
  },
];

/* ----------------------------------------------------------------
   DOM REFERENCES — queried once at startup
   ---------------------------------------------------------------- */
const clockContainer = document.getElementById('clockContainer');
const searchBar      = document.getElementById('searchBar');
const darkModeToggle = document.getElementById('darkModeToggle');
const timeConverter  = document.getElementById('timeConverter');
const mapContainer   = document.getElementById('mapContainer');

/* ----------------------------------------------------------------
   HELPERS
   ---------------------------------------------------------------- */

/**
 * Returns the *current wall-clock Date* as experienced in a city.
 * Uses the browser's Intl engine via toLocaleString so no library needed.
 * @param {string} timezone  IANA timezone identifier
 * @returns {Date}
 */
function getLocalDate(timezone) {
  return new Date(new Date().toLocaleString('en-US', { timeZone: timezone }));
}

/**
 * Decides whether it is day or night in a given local Date.
 * Day = 06:00 (inclusive) to 18:00 (exclusive).
 * @param {Date} localDate
 * @returns {{ label: string, cls: 'day'|'night', isNight: boolean }}
 */
function getDayNight(localDate) {
  const h = localDate.getHours();
  if (h >= 6 && h < 18) {
    return { label: '☀️ Day',   cls: 'day',   isNight: false };
  }
  return   { label: '🌙 Night', cls: 'night', isNight: true  };
}

/**
 * Formats a Date to hh:mm:ss AM/PM using tabular, zero-padded digits.
 * @param {Date} date
 * @returns {string}
 */
function formatTime(date) {
  return date.toLocaleTimeString('en-US', {
    hour:   '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Formats a Date to "Mon, Jun 27" short form.
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month:   'short',
    day:     'numeric',
  });
}

/* ----------------------------------------------------------------
   MAP PINS — built once, stay on the map permanently
   ---------------------------------------------------------------- */

/**
 * Creates one <button class="map-pin"> per country and appends it
 * to #mapContainer. Clicking scrolls to and highlights the card.
 */
function initMapPins() {
  COUNTRIES.forEach(country => {
    const btn = document.createElement('button');
    btn.className         = 'map-pin';
    btn.dataset.id        = country.id;
    btn.style.left        = country.pin.left;
    btn.style.top         = country.pin.top;
    btn.setAttribute('aria-label', `Jump to ${country.name} clock`);
    btn.setAttribute('title',      `${country.name} · ${country.city}`);

    btn.innerHTML = /* html */`
      <span class="pin-dot"></span>
      <span class="pin-label">${country.name}</span>
    `;

    btn.addEventListener('click', () => onPinClick(country.id, btn));
    mapContainer.appendChild(btn);
  });
}

/**
 * Handles a map-pin click: highlights the matching card and
 * temporarily marks the pin as active. Clears after 2.5 s.
 * @param {string}      countryId
 * @param {HTMLElement} pinBtn
 */
function onPinClick(countryId, pinBtn) {
  /* Clear any previous highlights first */
  document.querySelectorAll('.clock.highlighted').forEach(el =>
    el.classList.remove('highlighted'));
  document.querySelectorAll('.map-pin.active').forEach(el =>
    el.classList.remove('active'));

  const card = document.getElementById(`clock-${countryId}`);
  if (!card) return;

  card.classList.add('highlighted');
  pinBtn.classList.add('active');
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });

  setTimeout(() => {
    card.classList.remove('highlighted');
    pinBtn.classList.remove('active');
  }, 2500);
}

/* ----------------------------------------------------------------
   CLOCK CARDS — created ONCE by initClocks()
   updateClocks() only patches text content & class names.
   ---------------------------------------------------------------- */

/**
 * Builds an <article class="clock"> for every country and appends
 * it to #clockContainer. Static content (weather, currency,
 * holiday) is rendered here. Dynamic content (time, date, badge)
 * is handled by updateClocks().
 *
 * Call exactly once at startup.
 */
function initClocks() {
  COUNTRIES.forEach(country => {
    const card = document.createElement('article');
    card.className     = 'clock';
    card.id            = `clock-${country.id}`;
    /* Lowercase search string pre-computed for fast filtering */
    card.dataset.search = `${country.name} ${country.city}`.toLowerCase();

    card.innerHTML = /* html */`
      <!-- ── HEADER ROW: Country name + day/night badge ── -->
      <div class="clock-header">
        <h2>
          ${country.name}
          <br />
          <small>${country.city}</small>
        </h2>
        <span class="day-night-badge" id="badge-${country.id}">—</span>
      </div>

      <!-- ── LIVE TIME (updated every second by updateClocks) ── -->
      <div class="time-display" id="time-${country.id}">--:--:--</div>

      <!-- ── LIVE DATE ── -->
      <div class="date-display" id="date-${country.id}">Loading…</div>

      <hr class="card-divider" />

      <!-- ── STATIC WEATHER (mocked — swap with a real API call) ── -->
      <div class="weather-info">
        <span class="weather-icon">${country.weather.icon}</span>
        <strong>${country.weather.temp}</strong>
        &middot; ${country.weather.condition}
      </div>

      <!-- ── CURRENCY + HOLIDAY ── -->
      <div class="meta-row">
        <div class="meta-chip">
          <span class="chip-icon">💱</span>
          <strong>${country.currency}</strong>
        </div>
        <div class="meta-chip">
          <span class="chip-icon">🗓</span>
          <strong>${country.holiday.name}</strong>
          &nbsp;·&nbsp;${country.holiday.date}
        </div>
      </div>

      <!-- ── CONVERTER RESULT (visible only when timeConverter has a value) ── -->
      <div class="converter-result" id="conv-${country.id}"></div>
    `;

    clockContainer.appendChild(card);
  });
}

/**
 * Patches live values (time, date, day/night badge, thermal border
 * class) inside each card without touching the DOM structure.
 *
 * ✅ ARCHITECTURE FIX: This function no longer calls
 *    clockContainer.innerHTML = '' or creates any elements.
 *    The search filter's display toggles therefore survive
 *    setInterval calls without being overwritten.
 */
function updateClocks() {
  COUNTRIES.forEach(country => {
    const localDate = getLocalDate(country.timezone);
    const dn        = getDayNight(localDate);
    const card      = document.getElementById(`clock-${country.id}`);
    if (!card) return;

    /* ── Time ── */
    const timeEl = document.getElementById(`time-${country.id}`);
    if (timeEl) timeEl.textContent = formatTime(localDate);

    /* ── Date ── */
    const dateEl = document.getElementById(`date-${country.id}`);
    if (dateEl) dateEl.textContent = formatDate(localDate);

    /* ── Day/Night badge (class swap only when state changes) ── */
    const badgeEl = document.getElementById(`badge-${country.id}`);
    if (badgeEl) {
      badgeEl.textContent = dn.label;
      badgeEl.className   = `day-night-badge ${dn.cls}`;
    }

    /* ── Thermal top-border: toggle .is-night on the card ── */
    card.classList.toggle('is-night', dn.isNight);
  });
}

/* ----------------------------------------------------------------
   SEARCH FILTER
   ✅ ARCHITECTURE FIX: Toggles display via card.style.display.
   The setInterval ticking on updateClocks() never touches
   display styles, so filtered-out cards stay hidden.
   ---------------------------------------------------------------- */
function handleSearch() {
  const query = searchBar.value.trim().toLowerCase();
  let visibleCount = 0;

  COUNTRIES.forEach(country => {
    const card = document.getElementById(`clock-${country.id}`);
    if (!card) return;

    /* Match against name, city, or id */
    const matches = !query
      || country.id.includes(query)
      || country.name.toLowerCase().includes(query)
      || country.city.toLowerCase().includes(query);

    card.style.display = matches ? '' : 'none';
    if (matches) visibleCount++;
  });

  /* Optionally show an empty-state message */
  let noResults = document.getElementById('noResults');
  if (!noResults) {
    noResults = document.createElement('p');
    noResults.id = 'noResults';
    noResults.textContent = 'No cities match your search.';
    clockContainer.appendChild(noResults);
  }
  noResults.style.display = visibleCount === 0 ? 'block' : 'none';
}

/* ----------------------------------------------------------------
   DARK MODE
   Reads system preference on first load, then respects toggle.
   ---------------------------------------------------------------- */
function initDarkMode() {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (prefersDark) {
    document.documentElement.dataset.theme = 'dark';
    darkModeToggle.checked = true;
  }

  darkModeToggle.addEventListener('change', () => {
    document.documentElement.dataset.theme =
      darkModeToggle.checked ? 'dark' : 'light';
  });
}

/* ----------------------------------------------------------------
   EVENT TIME CONVERTER
   User enters a time (HH:MM) treated as their *local* wall time.
   We display what that same UTC moment looks like in each city.

   Example: user is in Mumbai (IST +5:30) and enters "14:00".
   We convert that 14:00 IST reference to New York, London, etc.
   ---------------------------------------------------------------- */
function handleConverter() {
  const rawValue = timeConverter.value;   /* "HH:MM" or "" */

  COUNTRIES.forEach(country => {
    const resultEl = document.getElementById(`conv-${country.id}`);
    if (!resultEl) return;

    if (!rawValue) {
      /* Input cleared — hide all converter rows */
      resultEl.classList.remove('visible');
      resultEl.textContent = '';
      return;
    }

    /* Build a Date object for today at the user-entered time
       (browser's local timezone is the implicit reference). */
    const [hh, mm] = rawValue.split(':').map(Number);
    const refDate  = new Date();
    refDate.setHours(hh, mm, 0, 0);

    /* Re-express that same UTC moment in the target city's timezone */
    const cityTime = refDate.toLocaleTimeString('en-US', {
      timeZone: country.timezone,
      hour:     '2-digit',
      minute:   '2-digit',
      second:   '2-digit',
    });

    resultEl.textContent = `⏱ Your ${rawValue} → ${cityTime}`;
    resultEl.title       = `Your local ${rawValue} is ${cityTime} in ${country.city}`;
    resultEl.classList.add('visible');
  });
}

/* ----------------------------------------------------------------
   BOOTSTRAP — wire it all up when the DOM is ready
   ---------------------------------------------------------------- */
function init() {
  initMapPins();      /* 1. Place pins on the interactive map */
  initClocks();       /* 2. Build card structure exactly once  */
  updateClocks();     /* 3. Populate with live data immediately */
  initDarkMode();     /* 4. Apply system/saved theme preference */

  /* ── Live clock tick — updates ONLY text nodes / classes ── */
  setInterval(updateClocks, 1000);

  /* ── Search — no debounce needed for 6 items ── */
  searchBar.addEventListener('input', handleSearch);

  /* ── Time converter ── */
  timeConverter.addEventListener('input', handleConverter);

  /* ── Clear highlight on any click outside a pin ── */
  document.addEventListener('click', e => {
    if (!e.target.closest('.map-pin')) {
      document.querySelectorAll('.clock.highlighted').forEach(el =>
        el.classList.remove('highlighted'));
      document.querySelectorAll('.map-pin.active').forEach(el =>
        el.classList.remove('active'));
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
