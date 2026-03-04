(() => {
  const STYLE_ID = "gdocs-dark-mode-style";
  const WIDGET_ID = "gdocs-dark-mode-widget";

  const DEFAULTS = {
    enabled: false,
    theme: "true-dark",
    brightness: 100,
    contrast: 100,
    sepia: 0,
    grayscale: 0,
    fabHidden: false
  };

  const THEMES = {
    "true-dark": { invert: 1, hueRotate: 180 },
    "softer-dark": { invert: 0.9, hueRotate: 180 },
    "nord": { invert: 0.85, hueRotate: 180, sepia: 0.15 }
  };

  let prefs = { ...DEFAULTS };
  let dead = false;
  let shadow = null;

  function isAlive() {
    if (dead) return false;
    try { void chrome.runtime.id; return true; }
    catch (e) { dead = true; observer.disconnect(); return false; }
  }

  // ── Build CSS filter string ──

  function buildUserAdjustments() {
    let f = "";
    if (prefs.brightness !== 100) f += ` brightness(${prefs.brightness / 100})`;
    if (prefs.contrast !== 100) f += ` contrast(${prefs.contrast / 100})`;
    if (prefs.sepia > 0) f += ` sepia(${prefs.sepia / 100})`;
    if (prefs.grayscale > 0) f += ` grayscale(${prefs.grayscale / 100})`;
    return f;
  }

  // ── Theme application ──

  function applyTheme() {
    removeTheme();
    const t = THEMES[prefs.theme] || THEMES["true-dark"];
    let css;

    {
      // Dark themes: invert-based
      let filter = `invert(${t.invert}) hue-rotate(${t.hueRotate}deg)`;
      if (t.sepia) filter += ` sepia(${t.sepia})`;
      filter += buildUserAdjustments();

      let imgCounter = `invert(${t.invert}) hue-rotate(${t.hueRotate}deg)`;
      if (t.sepia) imgCounter += ` sepia(${t.sepia})`;

      css = `
        body {
          filter: ${filter} !important;
          background: #fff !important;
        }

        body img, body video, body svg image,
        body [style*="background-image"],
        body .docs-icon-img-container img {
          filter: ${imgCounter} !important;
        }

        body .kix-canvas-tile-content canvas {
          filter: ${imgCounter} !important;
        }

        .kix-appview-editor { background-color: #fff !important; }
        .kix-page { background-color: #e8e8e8 !important; }
        .kix-page-content-wrapper { background-color: #e8e8e8 !important; }
        .kix-page-paginated .kix-page { box-shadow: 0 2px 10px rgba(0,0,0,0.15) !important; }

        ::-webkit-scrollbar { background-color: #f5f5f5 !important; }
        ::-webkit-scrollbar-thumb { background-color: #bbb !important; border-radius: 4px !important; }
      `;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = css;
    document.head.appendChild(style);
  }

  function removeTheme() {
    const existing = document.getElementById(STYLE_ID);
    if (existing) existing.remove();
  }

  function update() {
    if (prefs.enabled) {
      applyTheme();
    } else {
      removeTheme();
    }
    updateWidgetState();
  }

  // ── Floating widget ──

  function createWidget() {
    if (document.getElementById(WIDGET_ID)) return;

    const host = document.createElement("div");
    host.id = WIDGET_ID;
    host.style.cssText = "position:fixed;bottom:80px;right:24px;z-index:999999;";

    shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          position: fixed;
          bottom: 80px;
          right: 24px;
          z-index: 999999;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        }

        /* FAB */
        .dm-fab {
          width: 40px; height: 40px; border-radius: 50%;
          background: #1a1a1a; border: 1px solid rgba(255,255,255,0.08); color: #888;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          box-shadow: 0 1px 6px rgba(0,0,0,0.3);
          transition: transform 0.15s, box-shadow 0.15s, color 0.15s;
          opacity: 0.7;
        }
        .dm-fab:hover { transform: scale(1.08); opacity: 1; box-shadow: 0 2px 12px rgba(0,0,0,0.4); }
        .dm-fab.active { color: #7cacf8; opacity: 0.8; }
        .dm-fab svg { width: 24px; height: 24px; }

        /* Panel */
        .dm-panel {
          position: absolute; bottom: 50px; right: 0;
          background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 14px;
          padding: 18px; width: 280px;
          box-shadow: 0 8px 32px rgba(0,0,0,0.6);
          color: #ccc; font-size: 13px;
          opacity: 0; transform: translateY(8px) scale(0.96);
          pointer-events: none;
          transition: opacity 0.2s ease, transform 0.2s ease;
        }
        .dm-panel.open {
          opacity: 1; transform: translateY(0) scale(1);
          pointer-events: auto;
        }

        /* Header */
        .dm-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
        .dm-title { font-weight: 700; font-size: 15px; color: #fff; letter-spacing: -0.3px; }
        .dm-badge {
          font-size: 9px; background: #2a5a2a; color: #6fcf6f; padding: 2px 6px;
          border-radius: 4px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;
        }

        /* Toggle */
        .dm-toggle { position: relative; width: 44px; height: 24px; cursor: pointer; flex-shrink: 0; }
        .dm-toggle input { opacity: 0; width: 0; height: 0; position: absolute; }
        .dm-toggle-track { position: absolute; inset: 0; background: #333; border-radius: 24px; transition: background 0.2s; }
        .dm-toggle input:checked + .dm-toggle-track { background: #7cacf8; }
        .dm-toggle-thumb { position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; background: #fff; border-radius: 50%; transition: transform 0.2s; pointer-events: none; }
        .dm-toggle input:checked ~ .dm-toggle-thumb { transform: translateX(20px); }

        .dm-row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
        .dm-row-label { font-size: 13px; color: #ddd; }

        .dm-divider { height: 1px; background: #262626; margin: 14px 0; }

        /* Section label */
        .dm-section {
          font-size: 10px; font-weight: 600; text-transform: uppercase;
          letter-spacing: 1px; color: #666; margin-bottom: 10px;
        }

        /* Themes */
        .dm-themes { display: flex; gap: 8px; margin-bottom: 4px; }
        .dm-theme-btn {
          flex: 1; padding: 8px 4px; border-radius: 10px;
          border: 2px solid #262626; background: #1f1f1f;
          cursor: pointer; text-align: center; font-size: 10px;
          color: #888; transition: all 0.15s; font-family: inherit;
        }
        .dm-theme-btn:hover { border-color: #444; color: #bbb; }
        .dm-theme-btn.selected { border-color: #7cacf8; color: #7cacf8; background: #1a2436; }
        .dm-theme-swatch { width: 100%; height: 22px; border-radius: 6px; margin-bottom: 5px; }

        /* Sliders */
        .dm-slider-row { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
        .dm-slider-label { font-size: 11px; color: #888; width: 65px; flex-shrink: 0; }
        .dm-slider-value { font-size: 11px; color: #666; width: 32px; text-align: right; flex-shrink: 0; font-variant-numeric: tabular-nums; }

        input[type="range"] {
          -webkit-appearance: none; appearance: none;
          flex: 1; height: 4px; background: #333; border-radius: 4px; outline: none;
          cursor: pointer;
        }
        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none; appearance: none;
          width: 16px; height: 16px; border-radius: 50%;
          background: #7cacf8; cursor: pointer; border: 2px solid #1a1a1a;
          box-shadow: 0 1px 4px rgba(0,0,0,0.4);
        }
        input[type="range"]::-webkit-slider-thumb:hover { background: #9bbfff; }

        /* Hide button */
        .dm-hide-btn {
          display: flex; align-items: center; gap: 6px;
          background: none; border: none; color: #555;
          font-size: 11px; cursor: pointer; padding: 0;
          font-family: inherit; transition: color 0.15s;
          margin-top: 12px;
        }
        .dm-hide-btn:hover { color: #999; }
        .dm-hide-btn svg { width: 13px; height: 13px; }

        #dm-controls {
          overflow: hidden;
          max-height: 300px;
          opacity: 1;
          transition: max-height 0.3s ease, opacity 0.2s ease, margin 0.3s ease;
        }
        .dm-controls-hidden {
          max-height: 0 !important;
          opacity: 0 !important;
          margin: 0 !important;
        }

        .dm-reset-btn {
          background: none; border: 1px solid #333; color: #666;
          font-size: 10px; padding: 4px 10px; border-radius: 6px;
          cursor: pointer; font-family: inherit; transition: all 0.15s;
          margin-left: auto; display: block;
        }
        .dm-reset-btn:hover { border-color: #555; color: #aaa; }
      </style>

      <div class="dm-panel" id="dm-panel">
        <div class="dm-header">
          <span class="dm-title">Dark Mode</span>
        </div>

        <div class="dm-row">
          <span class="dm-row-label">Enable dark mode</span>
          <label class="dm-toggle">
            <input type="checkbox" id="dm-toggle-input">
            <div class="dm-toggle-track"></div>
            <div class="dm-toggle-thumb"></div>
          </label>
        </div>

        <div class="dm-divider"></div>
        <div class="dm-section">Theme</div>
        <div class="dm-themes" id="dm-themes">
          <button class="dm-theme-btn" data-theme="true-dark">
            <div class="dm-theme-swatch" style="background:linear-gradient(135deg,#0a0a0a 50%,#1a1a1a 50%)"></div>
            True Dark
          </button>
          <button class="dm-theme-btn" data-theme="softer-dark">
            <div class="dm-theme-swatch" style="background:linear-gradient(135deg,#1e1e1e 50%,#2d2d2d 50%)"></div>
            Softer
          </button>
          <button class="dm-theme-btn" data-theme="nord">
            <div class="dm-theme-swatch" style="background:linear-gradient(135deg,#2e3440 50%,#3b4252 50%)"></div>
            Nord
          </button>
        </div>

        <div id="dm-controls" class="dm-controls-hidden">
          <div class="dm-divider"></div>
          <div class="dm-section">Adjustments</div>

          <div class="dm-slider-row">
            <span class="dm-slider-label">Brightness</span>
            <input type="range" id="dm-brightness" min="50" max="150" value="100">
            <span class="dm-slider-value" id="dm-brightness-val">100</span>
          </div>
          <div class="dm-slider-row">
            <span class="dm-slider-label">Contrast</span>
            <input type="range" id="dm-contrast" min="50" max="150" value="100">
            <span class="dm-slider-value" id="dm-contrast-val">100</span>
          </div>
          <div class="dm-slider-row">
            <span class="dm-slider-label">Sepia</span>
            <input type="range" id="dm-sepia" min="0" max="100" value="0">
            <span class="dm-slider-value" id="dm-sepia-val">0</span>
          </div>
          <div class="dm-slider-row">
            <span class="dm-slider-label">Grayscale</span>
            <input type="range" id="dm-grayscale" min="0" max="100" value="0">
            <span class="dm-slider-value" id="dm-grayscale-val">0</span>
          </div>

          <button class="dm-reset-btn" id="dm-reset-btn">Reset to defaults</button>
        </div>

        <button class="dm-hide-btn" id="dm-hide-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
            <line x1="1" y1="1" x2="23" y2="23"/>
          </svg>
          Hide floating button
        </button>
      </div>

      <div class="dm-fab" id="dm-fab" title="Toggle Dark Mode">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
      </div>
    `;

    document.documentElement.appendChild(host);

    // Wire up events
    const fab = shadow.getElementById("dm-fab");
    const panel = shadow.getElementById("dm-panel");
    const toggleInput = shadow.getElementById("dm-toggle-input");
    const controls = shadow.getElementById("dm-controls");
    const themesContainer = shadow.getElementById("dm-themes");
    const hideBtn = shadow.getElementById("dm-hide-btn");
    const resetBtn = shadow.getElementById("dm-reset-btn");

    const sliders = {
      brightness: shadow.getElementById("dm-brightness"),
      contrast: shadow.getElementById("dm-contrast"),
      sepia: shadow.getElementById("dm-sepia"),
      grayscale: shadow.getElementById("dm-grayscale")
    };
    const sliderVals = {
      brightness: shadow.getElementById("dm-brightness-val"),
      contrast: shadow.getElementById("dm-contrast-val"),
      sepia: shadow.getElementById("dm-sepia-val"),
      grayscale: shadow.getElementById("dm-grayscale-val")
    };

    fab.addEventListener("click", (e) => {
      e.stopPropagation();
      panel.classList.toggle("open");
    });

    // Only close panel when clicking outside the widget.
    // Track mousedown origin so dragging sliders doesn't close it.
    let mouseDownInWidget = false;
    host.addEventListener("mousedown", () => { mouseDownInWidget = true; });
    document.addEventListener("mousedown", (e) => {
      if (!host.contains(e.target)) mouseDownInWidget = false;
    });
    document.addEventListener("click", (e) => {
      if (!mouseDownInWidget && !host.contains(e.target)) {
        panel.classList.remove("open");
      }
      mouseDownInWidget = false;
    });

    toggleInput.addEventListener("change", () => {
      if (!isAlive()) return;
      prefs.enabled = toggleInput.checked;
      saveAndUpdate();
    });

    themesContainer.querySelectorAll(".dm-theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isAlive()) return;
        prefs.theme = btn.dataset.theme;
        prefs.enabled = true;
        saveAndUpdate();
      });
    });

    // Slider events
    Object.keys(sliders).forEach((key) => {
      sliders[key].addEventListener("input", () => {
        if (!isAlive()) return;
        prefs[key] = parseInt(sliders[key].value);
        sliderVals[key].textContent = prefs[key];
        // Live update without saving (debounce save)
        if (prefs.enabled) applyTheme();
      });
      sliders[key].addEventListener("change", () => {
        if (!isAlive()) return;
        prefs[key] = parseInt(sliders[key].value);
        saveAndUpdate();
      });
    });

    hideBtn.addEventListener("click", () => {
      if (!isAlive()) return;
      prefs.fabHidden = true;
      chrome.storage.sync.set({ fabHidden: true });
      updateWidgetState();
    });

    resetBtn.addEventListener("click", () => {
      if (!isAlive()) return;
      prefs.brightness = 100;
      prefs.contrast = 100;
      prefs.sepia = 0;
      prefs.grayscale = 0;
      saveAndUpdate();
    });
  }

  let lastSelfWrite = 0;

  function saveAndUpdate() {
    if (!isAlive()) return;
    lastSelfWrite = Date.now();
    chrome.storage.sync.set({
      enabled: prefs.enabled,
      theme: prefs.theme,
      brightness: prefs.brightness,
      contrast: prefs.contrast,
      sepia: prefs.sepia,
      grayscale: prefs.grayscale
    });
    update();
  }

  function updateWidgetState() {
    if (!shadow) return;
    const fab = shadow.getElementById("dm-fab");
    const toggleInput = shadow.getElementById("dm-toggle-input");
    const controls = shadow.getElementById("dm-controls");
    const themesContainer = shadow.getElementById("dm-themes");
    const host = document.getElementById(WIDGET_ID);

    fab.classList.toggle("active", prefs.enabled);
    toggleInput.checked = prefs.enabled;
    controls.classList.toggle("dm-controls-hidden", !prefs.enabled);

    themesContainer.querySelectorAll(".dm-theme-btn").forEach((btn) => {
      btn.classList.toggle("selected", prefs.enabled && btn.dataset.theme === prefs.theme);
    });

    // Sync sliders
    ["brightness", "contrast", "sepia", "grayscale"].forEach((key) => {
      const slider = shadow.getElementById("dm-" + key);
      const val = shadow.getElementById("dm-" + key + "-val");
      if (slider) slider.value = prefs[key];
      if (val) val.textContent = prefs[key];
    });

    if (host) host.style.display = prefs.fabHidden ? "none" : "";
  }

  // ── MutationObserver ──

  const observer = new MutationObserver(() => {
    if (!isAlive()) return;
    const style = document.getElementById(STYLE_ID);
    if (!style && prefs.enabled) applyTheme();
  });

  // ── Init ──

  if (!isAlive()) return;

  try {
    chrome.storage.sync.get(DEFAULTS, (stored) => {
      if (!isAlive()) return;
      Object.assign(prefs, stored);
      if (prefs.enabled) applyTheme();
      createWidget();
    });

    chrome.runtime.onMessage.addListener((msg) => {
      if (!isAlive()) return;
      if (msg.type === "updateDarkMode") {
        prefs.enabled = msg.enabled;
        if (msg.theme) prefs.theme = msg.theme;
        update();
      }
      if (msg.type === "showFab") {
        prefs.fabHidden = false;
        chrome.storage.sync.set({ fabHidden: false });
        updateWidgetState();
      }
    });

    chrome.storage.onChanged.addListener(() => {
      if (!isAlive()) return;
      // Ignore changes we triggered ourselves (within last 2 seconds)
      if (Date.now() - lastSelfWrite < 2000) return;
      chrome.storage.sync.get(DEFAULTS, (stored) => {
        if (!isAlive()) return;
        Object.assign(prefs, stored);
        update();
      });
    });
  } catch (e) { return; }

  observer.observe(document.body, { childList: true, subtree: true });
})();
