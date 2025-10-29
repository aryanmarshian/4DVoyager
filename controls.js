// controls.js — slider-driven controller to swap model-viewer src/ios-src
(function (){
  const viewer = document.getElementById('viewer');
  const modelListScript = document.getElementById('modelList');
  const slider = document.getElementById('modelSlider');
  const sliderValue = document.getElementById('sliderValue');
  if (!viewer || !modelListScript || !slider || !sliderValue) return;

  let models = [];
  try { models = JSON.parse(modelListScript.textContent || '[]'); } catch(e){ models = []; }
  if (!Array.isArray(models) || models.length === 0) return;

  // --- Preload model files as Blob URLs to avoid network stalls on switch ---
  async function preloadModelBlobs(list, onProgress) {
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || item._blobUrl) {
        if (onProgress) onProgress(i + 1, list.length);
        continue;
      }

      try {
        // try to fetch the .glb; use force-cache so local dev can benefit
        const resp = await fetch(item.src, { cache: 'force-cache' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        item._blobUrl = URL.createObjectURL(blob);
      } catch (err) {
        // fallback: keep original src path
        console.warn('Preload failed for', item.src, err);
        item._blobUrl = item.src;
      }

      if (onProgress) onProgress(i + 1, list.length);
    }
    return list;
  }

  // start preloading in background (don't await blocking startup)
  preloadModelBlobs(models, (done, total) => {
    console.log(`[preload] ${done}/${total} models ready`);
  }).then(() => console.log('[preload] all models processed'));

  // helper: parse orbit radius and compute model bounding radius (best-effort)
  const parseOrbitRadius = orbit => {
    if (!orbit) return null;
    if (typeof orbit === 'object' && orbit.radius) return Number(orbit.radius);
    if (typeof orbit === 'string') {
      const parts = orbit.trim().split(/\s+/);
      const r = parts[2] || parts[parts.length-1];
      if (!r) return null;
      return Number(String(r).replace(/m$/, '')) || null;
    }
    return null;
  };

  const computeModelRadius = root => {
    try {
      const THREE = window.THREE;
      if (THREE && root) {
        const box = new THREE.Box3();
        box.setFromObject(root);
        const sphere = box.getBoundingSphere(new THREE.Sphere());
        if (sphere && typeof sphere.radius === 'number') return sphere.radius;
      }

      if (root && typeof root.getBoundingSphere === 'function') {
        const s = root.getBoundingSphere(new (window.THREE?window.THREE.Sphere:Object)());
        if (s && typeof s.radius === 'number') return s.radius;
      }

      if (viewer && viewer.model) {
        const m = viewer.model;
        if (m && typeof m.getWorldBoundingBox === 'function') {
          const box = m.getWorldBoundingBox();
          if (box && typeof box.getBoundingSphere === 'function') {
            const sp = box.getBoundingSphere(new (window.THREE?window.THREE.Sphere: Object)());
            if (sp && typeof sp.radius === 'number') return sp.radius;
          }
        }
      }
    } catch (e) {
      // ignore
    }
    return null;
  };

  // main activation: preserve camera and (best-effort) normalize radius between models
  const activateIndex = index => {
    index = Math.max(0, Math.min(models.length - 1, index));
    // show numeric value
    sliderValue.textContent = String(index + 1);
    slider.value = String(index + 1);

    // Capture camera state
    let preservedOrbit = null;
    let preservedFov = null;
    try { if (typeof viewer.getCameraOrbit === 'function') preservedOrbit = viewer.getCameraOrbit(); } catch(e){}
    if (!preservedOrbit) preservedOrbit = viewer.getAttribute('camera-orbit');
    try { if (typeof viewer.getFieldOfView === 'function') preservedFov = viewer.getFieldOfView(); } catch(e){}
    if (!preservedFov) preservedFov = viewer.getAttribute('field-of-view');

    const preservedRadius = parseOrbitRadius(preservedOrbit);
    const oldModelRoot = viewer.model || null;
    const oldModelRadius = computeModelRadius(oldModelRoot);

  // set new src (use preloaded Blob URL when available)
  const m = models[index] || {};
  const effectiveSrc = (m && m._blobUrl) ? m._blobUrl : (m && m.src);
  if (effectiveSrc) viewer.setAttribute('src', effectiveSrc);
  if (m.ios) viewer.setAttribute('ios-src', m.ios);

    // after load, reapply camera and normalize radius
    const onLoad = () => {
      try {
        const newModelRoot = viewer.model || null;
        const newModelRadius = computeModelRadius(newModelRoot);

        if (preservedOrbit) {
          if (typeof preservedOrbit === 'object') {
            let radius = Number(preservedOrbit.radius) || preservedOrbit.radius;
            if (preservedRadius && oldModelRadius && newModelRadius) {
              const scale = newModelRadius / oldModelRadius;
              radius = preservedRadius * scale;
            }
            const s = `${preservedOrbit.theta}rad ${preservedOrbit.phi}rad ${radius}m`;
            if (typeof viewer.setCameraOrbit === 'function') {
              try { viewer.setCameraOrbit(s); } catch(e) { viewer.setAttribute('camera-orbit', s); }
            } else {
              viewer.setAttribute('camera-orbit', s);
            }
          } else {
            let orbitStr = preservedOrbit;
            if (preservedRadius && oldModelRadius && newModelRadius) {
              const parts = String(preservedOrbit).trim().split(/\s+/);
              const rpart = parts[2] || parts[parts.length-1];
              const r = Number(String(rpart || '').replace(/m$/, '')) || preservedRadius;
              const newR = r * (oldModelRadius && newModelRadius ? newModelRadius / oldModelRadius : 1);
              parts[2] = `${newR}m`;
              orbitStr = parts.join(' ');
            }
            if (typeof viewer.setCameraOrbit === 'function') {
              try { viewer.setCameraOrbit(orbitStr); } catch(e) { viewer.setAttribute('camera-orbit', orbitStr); }
            } else {
              viewer.setAttribute('camera-orbit', orbitStr);
            }
          }
        }

        if (preservedFov) {
          if (typeof viewer.setFieldOfView === 'function') {
            try { viewer.setFieldOfView(preservedFov); } catch(e) { viewer.setAttribute('field-of-view', preservedFov); }
          } else {
            viewer.setAttribute('field-of-view', preservedFov);
          }
        }

        if (typeof viewer.jumpCameraToGoal === 'function') {
          try { viewer.jumpCameraToGoal(); } catch(e){}
        }
      } catch (e) {
        // ignore
      } finally {
        viewer.removeEventListener('load', onLoad);
      }
    };

    viewer.addEventListener('load', onLoad);
    if (typeof viewer.load === 'function') {
      try { viewer.load(); } catch(e){}
    }
  };

  // wire slider
  slider.addEventListener('input', e => {
    const i = Number(slider.value) - 1;
    activateIndex(i);
  }, { passive: true });

  // initialize to slider's starting value
  const startIndex = Math.max(0, Math.min(models.length - 1, Number(slider.value) - 1));
  activateIndex(startIndex);

  // Cleanup blob URLs when the page unloads
  window.addEventListener('unload', () => {
    try {
      models.forEach(m => { if (m && m._blobUrl && m._blobUrl.startsWith('blob:')) URL.revokeObjectURL(m._blobUrl); });
    } catch (e) { /* ignore */ }
  });
})();
