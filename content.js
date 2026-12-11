(() => {
  'use strict';

  const hostname = location.hostname.replace(/^www\./, '').replace(/^m\./, '');
  const platform = hostname === 'youtube.com'
    ? 'youtube'
    : hostname === 'instagram.com'
      ? 'instagram'
      : hostname === 'tiktok.com'
        ? 'tiktok'
        : null;

  if (!platform) return;

  const DEFAULT_SETTINGS = {
    enabled: false,
    delay: 0.5,
    activeTabOnly: true,
    showToast: true
  };

  const videoStates = new WeakMap();
  const trackedVideos = new Set();
  let settings = { ...DEFAULT_SETTINGS };
  let lastAdvanceAt = 0;
  let toastHost;
  let toastTimer;

  function getState(video) {
    let state = videoStates.get(video);
    if (!state) {
      state = {
        lastTime: 0,
        timer: null,
        reason: null
      };
      videoStates.set(video, state);
      trackedVideos.add(video);
    }
    return state;
  }

  function clearQueue(state) {
    if (state.timer !== null) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    state.reason = null;
  }

  function clearAllQueues() {
    for (const video of trackedVideos) {
      if (!video.isConnected) {
        trackedVideos.delete(video);
        continue;
      }
      clearQueue(getState(video));
    }
  }

  function canSwipe() {
    if (!settings.enabled) return false;
    if (settings.activeTabOnly && (document.hidden || !document.hasFocus())) return false;
    return true;
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
  }

  function clickFirstVisible(selectors, predicate = () => true) {
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        if (!isVisible(element) || element.disabled || !predicate(element)) continue;
        element.click();
        return true;
      }
    }
    return false;
  }

  function findNextContainer(video) {
    const current = video.closest(
      'ytd-reel-video-renderer, article, [data-e2e="recommend-list-item-container"], [data-e2e="browse-item"]'
    );
    if (!current) return null;

    let next = current.nextElementSibling;
    while (next && !next.querySelector('video')) {
      next = next.nextElementSibling;
    }
    return next;
  }

  function getScrollableParent(video) {
    let element = video.parentElement;
    while (element && element !== document.body && element !== document.documentElement) {
      const style = getComputedStyle(element);
      if (
        /(auto|scroll|overlay)/.test(style.overflowY) &&
        element.scrollHeight > element.clientHeight + 20
      ) {
        return element;
      }
      element = element.parentElement;
    }
    return null;
  }

  function scrollToNext(video) {
    const next = findNextContainer(video);
    if (next) {
      next.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return true;
    }

    const scroller = getScrollableParent(video);
    if (scroller) {
      scroller.scrollBy({
        top: Math.max(300, scroller.clientHeight * 0.88),
        behavior: 'smooth'
      });
      return true;
    }

    window.scrollBy({ top: window.innerHeight * 0.9, behavior: 'smooth' });
    return true;
  }

  const adapters = {
    youtube: {
      next(video) {
        const clicked = clickFirstVisible([
          '#navigation-button-down button',
          '#navigation-button-down [role="button"]',
          'ytd-shorts button[aria-label="Next video"]',
          'ytd-shorts button[aria-label="Next Short"]',
          'button[aria-label="Next video"]'
        ]);
        return clicked || scrollToNext(video);
      },
      activeVideo() {
        const active = document.querySelector('ytd-reel-video-renderer[is-active] video');
        if (active && active.getBoundingClientRect().height > 100) return active;
        return null;
      }
    },
    instagram: {
      next(video) {
        const explicitNext = clickFirstVisible([
          'button[aria-label="Next reel"]',
          '[role="button"][aria-label="Next reel"]',
          'button[aria-label="Next post"]',
          '[role="button"][aria-label="Next post"]'
        ]);
        if (explicitNext) return true;

        const currentArticle = video.closest('article');
        const genericNext = clickFirstVisible(
          ['button[aria-label="Next"]', '[role="button"][aria-label="Next"]'],
          (element) => !currentArticle || element.closest('article') !== currentArticle
        );
        return genericNext || scrollToNext(video);
      }
    },
    tiktok: {
      next(video) {
        const clicked = clickFirstVisible([
          '[data-e2e="arrow-right"]',
          'button[aria-label="Next video"]',
          '[role="button"][aria-label="Next video"]',
          'button[aria-label="Next"]'
        ]);
        return clicked || scrollToNext(video);
      }
    }
  };

  function getActiveVideo() {
    const platformVideo = adapters[platform].activeVideo?.();
    if (platformVideo) return platformVideo;

    const videos = [...document.querySelectorAll('video')];
    let bestVideo = null;
    let bestScore = 0;

    for (const video of videos) {
      const rect = video.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 120) continue;

      const visibleWidth = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0));
      const visibleHeight = Math.max(0, Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0));
      const visibleRatio = (visibleWidth * visibleHeight) / (rect.width * rect.height);
      if (visibleRatio < 0.35) continue;

      const score = visibleRatio + (!video.paused ? 0.2 : 0) + (video.readyState >= 2 ? 0.05 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestVideo = video;
      }
    }

    return bestVideo;
  }

  function queueAdvance(video, reason, untilEndMs = 0) {
    if (!settings.enabled || !video.isConnected) return;

    const state = getState(video);
    if (state.timer !== null || Date.now() - lastAdvanceAt < 900) return;

    state.reason = reason;
    const wait = Math.max(0, untilEndMs) + settings.delay * 1000;

    state.timer = setTimeout(() => {
      state.timer = null;
      state.reason = null;

      if (!canSwipe() || !video.isConnected || getActiveVideo() !== video) return;
      if (Date.now() - lastAdvanceAt < 900) return;

      if (reason === 'nearEnd') {
        const remaining = video.duration - video.currentTime;
        if ((video.paused && !video.ended) || (!video.ended && remaining > 0.65)) return;
      }

      const advanced = adapters[platform].next(video);
      if (!advanced) return;

      lastAdvanceAt = Date.now();
      clearAllQueues();
      if (settings.showToast) showSwipeToast();
    }, wait);
  }

  function inspectVideo(video) {
    if (!(video instanceof HTMLVideoElement)) return;

    const state = getState(video);
    const currentTime = video.currentTime;
    const duration = video.duration;
    const previousTime = state.lastTime;
    state.lastTime = Number.isFinite(currentTime) ? currentTime : 0;

    if (!settings.enabled || !Number.isFinite(duration) || duration <= 0) return;

    const looped = previousTime > duration * 0.65 &&
      currentTime < Math.min(1.5, duration * 0.2) &&
      previousTime - currentTime > Math.max(0.75, duration * 0.45);

    if (looped) {
      clearQueue(state);
      queueAdvance(video, 'loop');
      return;
    }

    if (currentTime < previousTime - 0.75 && state.reason === 'nearEnd') {
      clearQueue(state);
    }

    if (video.ended) {
      queueAdvance(video, 'ended');
      return;
    }

    if (video.paused) return;

    const remaining = duration - currentTime;
    if (remaining <= 0.28 && remaining >= 0) {
      // Some sites loop videos without firing "ended". Finish the remaining
      // fraction first, then apply the user's configured delay.
      queueAdvance(video, 'nearEnd', remaining * 1000);
    } else if (remaining > 0.7 && state.reason === 'nearEnd') {
      clearQueue(state);
    }
  }

  function resumeIfReady() {
    if (!canSwipe()) return;
    const video = getActiveVideo();
    if (video) inspectVideo(video);
  }

  function showSwipeToast() {
    if (!toastHost) {
      toastHost = document.createElement('div');
      toastHost.id = 'autoswipe-toast-host';

      const shadow = toastHost.attachShadow({ mode: 'open' });
      shadow.innerHTML = `
        <style>
          :host {
            position: fixed;
            right: 22px;
            bottom: 22px;
            z-index: 2147483647;
            pointer-events: none;
          }
          .toast {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 11px 15px 11px 11px;
            color: #f5f7fa;
            border: 1px solid rgba(255,255,255,.12);
            border-radius: 13px;
            background: rgba(20,23,29,.94);
            box-shadow: 0 10px 35px rgba(0,0,0,.3);
            font: 500 13px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            opacity: 0;
            transform: translateY(10px) scale(.97);
            transition: opacity .18s ease, transform .18s ease;
            backdrop-filter: blur(12px);
          }
          .toast.show { opacity: 1; transform: translateY(0) scale(1); }
          .icon {
            width: 27px;
            height: 27px;
            display: grid;
            place-items: center;
            color: #11150e;
            border-radius: 8px;
            background: #a7ef78;
            font-size: 18px;
            font-weight: 700;
          }
          .label { display: block; margin-bottom: 2px; font-weight: 650; }
          .sub { display: block; color: #929aa8; font-size: 10px; }
        </style>
        <div class="toast" role="status" aria-live="polite">
          <span class="icon">↓</span>
          <span><span class="label">Next video</span><span class="sub">AutoSwipe is on</span></span>
        </div>
      `;
      (document.documentElement || document.body).appendChild(toastHost);
    }

    const toast = toastHost.shadowRoot.querySelector('.toast');
    clearTimeout(toastTimer);
    requestAnimationFrame(() => toast.classList.add('show'));
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1700);
  }

  function applySettings(nextSettings) {
    settings = {
      enabled: Boolean(nextSettings?.enabled),
      delay: Number.isFinite(Number(nextSettings?.delay))
        ? Math.min(5, Math.max(0, Number(nextSettings.delay)))
        : DEFAULT_SETTINGS.delay,
      activeTabOnly: nextSettings?.activeTabOnly !== false,
      showToast: nextSettings?.showToast !== false
    };

    clearAllQueues();
    if (settings.enabled) resumeIfReady();
  }

  for (const eventName of ['ended', 'timeupdate', 'loadedmetadata', 'durationchange']) {
    document.addEventListener(eventName, (event) => inspectVideo(event.target), true);
  }

  document.addEventListener('pause', (event) => {
    if (event.target instanceof HTMLVideoElement && !event.target.ended) {
      clearQueue(getState(event.target));
    }
  }, true);

  document.addEventListener('seeking', (event) => {
    if (event.target instanceof HTMLVideoElement && !event.target.ended) {
      clearQueue(getState(event.target));
    }
  }, true);

  document.addEventListener('visibilitychange', resumeIfReady);
  window.addEventListener('focus', resumeIfReady);

  const observer = new MutationObserver(() => {
    for (const video of trackedVideos) {
      if (!video.isConnected) trackedVideos.delete(video);
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  chrome.storage.sync.get({ platforms: {} }, (result) => {
    applySettings(result.platforms?.[platform] || DEFAULT_SETTINGS);
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.platforms) {
      applySettings(changes.platforms.newValue?.[platform] || DEFAULT_SETTINGS);
    }
  });
})();
