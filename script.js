const fabricStudy = {
  color: [223, 148, 165],
  angle: -0.48,
  folds: 12,
  amplitude: 0.19,
  twist: 0.72,
  scale: 0.93,
  stitches: '#f0b5c0',
};

const rows = 42;
const columns = 66;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const pointerInput = window.matchMedia('(any-pointer: fine)');

function createFabric(study) {
  const points = [];

  for (let row = 0; row <= rows; row++) {
    const v = 2 * row / rows - 1;

    for (let column = 0; column <= columns; column++) {
      const u = 2 * column / columns - 1;
      const fold = study.folds * u + 3.2 * v + 1.4 * Math.sin(2.4 * v);
      const drape = study.amplitude * Math.sin(fold) * (0.84 + 0.16 * Math.cos(3 * v));
      const ripple = 0.022 * Math.sin(fold * 2.1);
      const y = 0.67 * v * (0.7 + 0.28 * Math.sin(2.0 * u + 0.7)) + 0.2 * Math.sin(2.6 * u);
      const bend = study.twist * u;
      const x = 0.96 * u + 0.16 * Math.sin(2.5 * v + 1.8 * u);

      points.push({
        x,
        y: y * Math.cos(bend) - drape * Math.sin(bend),
        z: y * Math.sin(bend) + drape * Math.cos(bend) + ripple,
      });
    }
  }
  return points;
}

function projectPoint(point, angle, tiltX, tiltY, width, height, scale) {
  const yawX = point.x * Math.cos(tiltY) - point.z * Math.sin(tiltY);
  const yawZ = point.x * Math.sin(tiltY) + point.z * Math.cos(tiltY);
  const pitchY = point.y * Math.cos(tiltX) - yawZ * Math.sin(tiltX);
  const z = point.y * Math.sin(tiltX) + yawZ * Math.cos(tiltX);
  const x = yawX * Math.cos(angle) - pitchY * Math.sin(angle);
  const y = yawX * Math.sin(angle) + pitchY * Math.cos(angle);
  const perspective = 3.8 / (3.8 - z);

  return { x, y, z, px: width * 0.5 + x * scale * perspective, py: height * 0.53 + y * scale * perspective };
}

function fabricColor(a, b, c, pigment) {
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const facing = (-0.35 * nx - 0.50 * ny + 0.79 * nz) / (Math.hypot(nx, ny, nz) || 1);
  const diffuse = 0.29 + 0.65 * Math.abs(facing);
  const sheen = 61 * Math.abs(facing) ** 8;
  const [r, g, blue] = pigment.map(channel => Math.min(255, Math.round(channel * diffuse + sheen)));
  return 'rgb(' + r + ' ' + g + ' ' + blue + ')';
}

function displayFabric(element, study) {
  const canvas = element.querySelector('canvas');
  const context = canvas.getContext('2d');
  if (!context) return;

  const mesh = createFabric(study);
  let tiltX = 0;
  let tiltY = 0;
  let frame = 0;

  function render() {
    frame = 0;
    const width = element.clientWidth;
    const height = element.clientHeight;
    if (!width || !height) return;

    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);

    const scale = Math.min(width * 0.45, height * 0.58) * study.scale;
    const points = mesh.map(point => projectPoint(point, study.angle, tiltX, tiltY, width, height, scale));
    const facets = [];

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const index = row * (columns + 1) + column;
        const a = points[index];
        const b = points[index + 1];
        const d = points[index + columns + 1];
        const c = points[index + columns + 2];
        facets.push({ a, b, c, d, depth: a.z + b.z + c.z + d.z, hem: row === 0 || row === rows - 1 });
      }
    }

    facets.sort((first, second) => first.depth - second.depth);
    context.lineJoin = 'round';
    context.lineWidth = 0.7;

    for (const { a, b, c, d, hem } of facets) {
      const color = fabricColor(a, b, d, study.color);
      context.fillStyle = color;
      context.strokeStyle = color;
      context.beginPath();
      context.moveTo(a.px, a.py);
      context.lineTo(b.px, b.py);
      context.lineTo(c.px, c.py);
      context.lineTo(d.px, d.py);
      context.closePath();
      context.fill();
      context.stroke();

      if (hem) {
        context.strokeStyle = study.stitches;
        context.globalAlpha = 0.28;
        context.beginPath();
        context.moveTo((a.px + d.px) / 2, (a.py + d.py) / 2);
        context.lineTo((b.px + c.px) / 2, (b.py + c.py) / 2);
        context.stroke();
        context.globalAlpha = 1;
      }
    }
  }

  function queueRender() {
    if (!frame) frame = window.requestAnimationFrame(render);
  }

  function resetTilt() {
    tiltX = 0;
    tiltY = 0;
    queueRender();
  }

  new ResizeObserver(queueRender).observe(element);
  queueRender();

  element.addEventListener('pointermove', event => {
    if (reducedMotion.matches || !pointerInput.matches || event.pointerType === 'touch') return;
    const bounds = element.getBoundingClientRect();
    tiltX = (0.5 - (event.clientY - bounds.top) / bounds.height) * 0.44;
    tiltY = ((event.clientX - bounds.left) / bounds.width - 0.5) * 0.56;
    queueRender();
  });
  element.addEventListener('pointerleave', resetTilt);
  reducedMotion.addEventListener('change', resetTilt);
}

function initGallery(dialog) {
  if (typeof dialog.showModal !== 'function') return;

  const viewerImage = dialog.querySelector('.gallery-image');
  const caption = dialog.querySelector('#gallery-caption');
  const position = dialog.querySelector('.gallery-position');
  const photoLinks = Array.from(document.querySelectorAll('[data-gallery]'));
  let activeGroup = [];
  let activeIndex = 0;
  let opener;

  function showImage(index) {
    activeIndex = (index + activeGroup.length) % activeGroup.length;
    const link = activeGroup[activeIndex];
    const thumbnail = link.querySelector('img');
    const description = link.closest('figure').querySelector('figcaption');
    viewerImage.alt = thumbnail.alt;
    viewerImage.src = link.href;
    caption.textContent = description.textContent;
    position.textContent = (activeIndex + 1) + ' / ' + activeGroup.length;
  }

  for (const link of photoLinks) {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      activeGroup = photoLinks.filter(photo => photo.dataset.gallery === link.dataset.gallery);
      showImage(activeGroup.indexOf(link));
      dialog.showModal();
    });
  }

  dialog.querySelector('.gallery-previous').addEventListener('click', () => showImage(activeIndex - 1));
  dialog.querySelector('.gallery-next').addEventListener('click', () => showImage(activeIndex + 1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showImage(activeIndex + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => opener.focus());
}

initGallery(document.querySelector('.gallery-dialog'));
if ('ResizeObserver' in window) displayFabric(document.querySelector('[data-fabric]'), fabricStudy);
