(function () {
  'use strict';

  // Fast whitelist for keyboard-input-like elements
  const INPUT_TYPES = new Set([
    'text', 'search', 'url', 'tel', 'email', 'password',
    'number', 'date', 'month', 'week', 'time', 'datetime-local'
  ]);

  let hadKeyboardEvent = false;

  // Detect valid elements that can have focus
  const isValidFocusTarget = el =>
    el instanceof HTMLElement &&
    el !== document.body &&
    el !== document.documentElement;

  // Detect if element should always show keyboard modality
  const isKeyboardInput = el =>
    (el.tagName === 'INPUT' && INPUT_TYPES.has(el.type) && !el.readOnly) ||
    (el.tagName === 'TEXTAREA' && !el.readOnly) ||
    el.isContentEditable;

  // Add focus-visible class
  const addFocusVisible = el => {
    if (!el.classList.contains('focus-visible')) {
      el.classList.add('focus-visible');
    }
  };

  // Remove focus-visible class
  const removeFocusVisible = el => {
    el.classList.remove('focus-visible');
  };

  // Keyboard interaction → enable focus-visible
  document.addEventListener('keydown', e => {
    if (!e.metaKey && !e.altKey && !e.ctrlKey) {
      hadKeyboardEvent = true;
    }
  }, { passive: true });

  // Pointer/touch interaction → disable focus-visible
  ['mousedown', 'pointerdown', 'touchstart'].forEach(evt =>
    document.addEventListener(evt, () => hadKeyboardEvent = false, { passive: true })
  );

  // Focus handler
  document.addEventListener('focus', e => {
    const target = e.target;
    if (!isValidFocusTarget(target)) return;

    if (hadKeyboardEvent || isKeyboardInput(target)) {
      addFocusVisible(target);
    }
  }, true);

  // Blur handler
  document.addEventListener('blur', e => {
    const target = e.target;
    if (!isValidFocusTarget(target)) return;

    removeFocusVisible(target);
  }, true);

  // Apply root indicator class (for styling consistency)
  document.documentElement.classList.add('js-focus-visible');

  // Dispatch event for library compatibility
  window.dispatchEvent(new CustomEvent('focus-visible-polyfill-ready'));
})();
