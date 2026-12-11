'use strict';

const PLATFORMS = {
  youtube: {
    name: 'YouTube Shorts',
    shortName: 'Short',
    url: 'https://www.youtube.com/shorts/',
    description: 'Move to the next Short as soon as this one ends.',
    hint: 'Open YouTube Shorts and leave the scrolling to us.'
  },
  instagram: {
    name: 'Instagram Reels',
    shortName: 'Reel',
    url: 'https://www.instagram.com/reels/',
    description: 'Move to the next Reel as soon as this one ends.',
    hint: 'Open Instagram Reels and leave the scrolling to us.'
  },
  tiktok: {
    name: 'TikTok',
    shortName: 'TikTok',
    url: 'https://www.tiktok.com/foryou',
    description: 'Move to the next TikTok as soon as this one ends.',
    hint: 'Open TikTok and leave the scrolling to us.'
  }
};

const DEFAULT_PLATFORM_SETTINGS = {
  enabled: false,
  delay: 0.5,
  activeTabOnly: true,
  showToast: true
};

const app = document.getElementById('app');
const platformButtons = [...document.querySelectorAll('.platform-option')];
const enabledToggle = document.getElementById('enabled-toggle');
const delayRange = document.getElementById('delay-range');
const delayValue = document.getElementById('delay-value');
const activeTabOnly = document.getElementById('active-tab-only');
const showToast = document.getElementById('show-toast');
const statusPill = document.getElementById('status-pill');
const statusText = document.getElementById('status-text');

let selectedPlatform = 'youtube';
let platformSettings = createDefaultSettings();
let activeTabUrl = '';

function createDefaultSettings() {
  return Object.fromEntries(
    Object.keys(PLATFORMS).map((key) => [key, { ...DEFAULT_PLATFORM_SETTINGS }])
  );
}

function normalizeSettings(saved = {}) {
  const defaults = createDefaultSettings();

  for (const key of Object.keys(PLATFORMS)) {
    const settings = saved[key] || {};
    defaults[key] = {
      enabled: Boolean(settings.enabled),
      delay: Number.isFinite(Number(settings.delay))
        ? Math.min(5, Math.max(0, Number(settings.delay)))
        : DEFAULT_PLATFORM_SETTINGS.delay,
      activeTabOnly: settings.activeTabOnly !== false,
      showToast: settings.showToast !== false
    };
  }

  return defaults;
}

function render() {
  const config = PLATFORMS[selectedPlatform];
  const settings = platformSettings[selectedPlatform];

  app.dataset.platform = selectedPlatform;

  for (const button of platformButtons) {
    const isSelected = button.dataset.platform === selectedPlatform;
    button.classList.toggle('is-selected', isSelected);
    button.setAttribute('aria-pressed', String(isSelected));
  }

  const selectedIcon = document.querySelector(
    `.platform-option[data-platform="${selectedPlatform}"] .platform-icon`
  );
  document.getElementById('selected-platform-icon').innerHTML = selectedIcon.innerHTML;
  document.getElementById('platform-eyebrow').textContent = config.name.toUpperCase();
  document.getElementById('control-description').textContent = config.description;
  document.getElementById('open-platform-label').textContent = `Open ${config.name}`;

  enabledToggle.setAttribute('aria-checked', String(settings.enabled));
  enabledToggle.setAttribute('aria-label', `${settings.enabled ? 'Disable' : 'Enable'} auto-swipe for ${config.name}`);
  statusPill.classList.toggle('is-on', settings.enabled);
  statusText.textContent = settings.enabled ? 'On' : 'Off';

  delayRange.value = String(settings.delay);
  delayValue.textContent = settings.delay === 0 ? 'Instant' : `${settings.delay.toFixed(1)}s`;
  delayRange.style.setProperty('--range-progress', `${(settings.delay / 5) * 100}%`);
  activeTabOnly.checked = settings.activeTabOnly;
  showToast.checked = settings.showToast;

  updatePageHint();
}

function updatePageHint() {
  const hint = document.getElementById('page-status');
  const isOnPlatformPage = activeTabUrl && isMatchingPage(activeTabUrl, selectedPlatform);
  hint.parentElement.classList.toggle('is-ready', Boolean(isOnPlatformPage));
  hint.textContent = isOnPlatformPage
    ? `You’re on ${PLATFORMS[selectedPlatform].name}. Turn it on and enjoy.`
    : PLATFORMS[selectedPlatform].hint;
}

function isMatchingPage(value, platform) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');

    if (platform === 'youtube') {
      return host === 'youtube.com' && url.pathname.startsWith('/shorts');
    }
    if (platform === 'instagram') {
      return host === 'instagram.com' && /^\/reels?\//.test(url.pathname);
    }
    return host === 'tiktok.com';
  } catch {
    return false;
  }
}

function saveSettings() {
  if (typeof chrome !== 'undefined' && chrome.storage) {
    chrome.storage.sync.set({ platforms: platformSettings });
  }
}

for (const button of platformButtons) {
  button.addEventListener('click', () => {
    selectedPlatform = button.dataset.platform;
    if (typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.sync.set({ selectedPlatform });
    }
    render();
  });
}

enabledToggle.addEventListener('click', () => {
  const settings = platformSettings[selectedPlatform];
  settings.enabled = !settings.enabled;
  saveSettings();
  render();
});

delayRange.addEventListener('input', () => {
  const delay = Number(delayRange.value);
  platformSettings[selectedPlatform].delay = delay;
  delayValue.textContent = delay === 0 ? 'Instant' : `${delay.toFixed(1)}s`;
  delayRange.style.setProperty('--range-progress', `${(delay / 5) * 100}%`);
});

delayRange.addEventListener('change', saveSettings);

activeTabOnly.addEventListener('change', () => {
  platformSettings[selectedPlatform].activeTabOnly = activeTabOnly.checked;
  saveSettings();
});

showToast.addEventListener('change', () => {
  platformSettings[selectedPlatform].showToast = showToast.checked;
  saveSettings();
});

document.getElementById('open-platform').addEventListener('click', () => {
  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.create({ url: PLATFORMS[selectedPlatform].url });
    window.close();
  }
});

if (typeof chrome !== 'undefined' && chrome.storage) {
  chrome.storage.sync.get(
    { selectedPlatform: 'youtube', platforms: createDefaultSettings() },
    (result) => {
      selectedPlatform = PLATFORMS[result.selectedPlatform] ? result.selectedPlatform : 'youtube';
      platformSettings = normalizeSettings(result.platforms);
      render();
    }
  );

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    activeTabUrl = tabs[0]?.url || '';
    updatePageHint();
  });
} else {
  render();
}
