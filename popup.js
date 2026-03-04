document.addEventListener("DOMContentLoaded", () => {
  const DEFAULTS = {
    enabled: false,
    theme: "true-dark",
    brightness: 100,
    contrast: 100,
    sepia: 0,
    grayscale: 0,
    fabHidden: false
  };

  const toggle = document.getElementById("toggle");
  const controls = document.getElementById("controls");
  const themeRadios = document.querySelectorAll('input[name="theme"]');
  const showFabBtn = document.getElementById("show-fab");
  const resetBtn = document.getElementById("reset-btn");

  const sliders = {
    brightness: document.getElementById("brightness"),
    contrast: document.getElementById("contrast"),
    sepia: document.getElementById("sepia"),
    grayscale: document.getElementById("grayscale")
  };
  const sliderVals = {
    brightness: document.getElementById("brightness-val"),
    contrast: document.getElementById("contrast-val"),
    sepia: document.getElementById("sepia-val"),
    grayscale: document.getElementById("grayscale-val")
  };

  chrome.storage.sync.get(DEFAULTS, (prefs) => {
    try {
      toggle.checked = prefs.enabled;
      controls.classList.toggle("controls-hidden", !prefs.enabled);
      const radio = document.querySelector(`input[value="${prefs.theme}"]`);
      if (radio && prefs.enabled) radio.checked = true;
      Object.keys(sliders).forEach((key) => {
        sliders[key].value = prefs[key];
        sliderVals[key].textContent = prefs[key];
      });
      showFabBtn.style.display = prefs.fabHidden ? "block" : "none";
    } catch (e) {}
  });

  function save() {
    const data = {
      enabled: toggle.checked,
      theme: document.querySelector('input[name="theme"]:checked')?.value || "true-dark",
      brightness: parseInt(sliders.brightness.value),
      contrast: parseInt(sliders.contrast.value),
      sepia: parseInt(sliders.sepia.value),
      grayscale: parseInt(sliders.grayscale.value)
    };
    chrome.storage.sync.set(data);
    notify(data);
  }

  function notify(data) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: "updateDarkMode",
          ...data
        }).catch(() => {});
      }
    });
  }

  toggle.addEventListener("change", () => {
    controls.classList.toggle("controls-hidden", !toggle.checked);
    if (!toggle.checked) {
      themeRadios.forEach((r) => { r.checked = false; });
    } else {
      // Re-select the stored theme
      chrome.storage.sync.get({ theme: "true-dark" }, (p) => {
        const r = document.querySelector(`input[value="${p.theme}"]`);
        if (r) r.checked = true;
      });
    }
    save();
  });

  themeRadios.forEach((radio) => {
    radio.addEventListener("change", () => {
      toggle.checked = true;
      controls.classList.remove("controls-hidden");
      save();
    });
  });

  Object.keys(sliders).forEach((key) => {
    sliders[key].addEventListener("input", () => {
      sliderVals[key].textContent = sliders[key].value;
      save();
    });
  });

  resetBtn.addEventListener("click", () => {
    sliders.brightness.value = 100; sliderVals.brightness.textContent = "100";
    sliders.contrast.value = 100; sliderVals.contrast.textContent = "100";
    sliders.sepia.value = 0; sliderVals.sepia.textContent = "0";
    sliders.grayscale.value = 0; sliderVals.grayscale.textContent = "0";
    save();
  });

  showFabBtn.addEventListener("click", () => {
    chrome.storage.sync.set({ fabHidden: false });
    showFabBtn.style.display = "none";
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        chrome.tabs.sendMessage(tabs[0].id, { type: "showFab" }).catch(() => {});
      }
    });
  });
});
