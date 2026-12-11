(() => {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const tearTime = .135;
  const colors = ['184,232,245', '221,186,249', '255,215,183', '179,239,218'];

  function puncturePoint(bubble, event) {
    if (!event.detail) return { x: .22, y: -.24 };
    const rect = bubble.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - .5;
    const y = (event.clientY - rect.top) / rect.height - .5;
    const limit = Math.max(1, Math.hypot(x, y) / .38);
    return { x: x / limit, y: y / limit };
  }

  function drawTornFilm(ctx, image, origin, progress) {
    ctx.save();
    ctx.drawImage(image, -.5, -.5, 1, 1);
    ctx.beginPath();
    const radius = .016 + .89 * progress ** .86;
    for (let i = 0; i < 40; i++) {
      const angle = i * Math.PI / 20;
      const edge = radius * (1 + .045 * Math.sin(angle * 7) + .026 * Math.cos(angle * 13));
      const x = origin.x + Math.cos(angle) * edge;
      const y = origin.y + Math.sin(angle) * edge;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = 'rgba(217,249,244,.78)';
    ctx.lineWidth = .009;
    ctx.stroke();
    ctx.restore();
  }

  function makeFragments(origin) {
    return Array.from({ length: 38 }, (_, index) => {
      const angle = (index + Math.random()) / 38 * Math.PI * 2;
      const radius = .29 + Math.random() * .13;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const heading = angle + (Math.random() - .5) * .82;
      const speed = .7 + Math.random() * 1.55;
      const film = index % 5 === 0;
      return {
        x, y, angle, film,
        vx: Math.cos(heading) * speed + (x - origin.x) * .7,
        vy: Math.sin(heading) * speed + (y - origin.y) * .55,
        release: .012 + Math.hypot(x - origin.x, y - origin.y) * .11,
        life: .35 + Math.random() * .25,
        size: film ? .085 + Math.random() * .08 : .005 + Math.random() ** 1.7 * .020,
        spin: (Math.random() - .5) * 13,
        color: colors[index % colors.length],
      };
    });
  }

  function drawRibbon(ctx, image, piece, time) {
    const width = piece.size;
    const height = width * (.18 + .12 * Math.abs(Math.cos(time * 10 + piece.angle)));
    ctx.rotate(piece.angle + Math.PI / 2 + piece.spin * time);
    ctx.beginPath();
    ctx.moveTo(-width * .51, height * .31);
    ctx.bezierCurveTo(-width * .21, -height, width * .21, -height * .63, width * .51, -height * .05);
    ctx.bezierCurveTo(width * .27, height * .15, -width * .24, height * .04, -width * .51, height * .31);
    ctx.closePath();
    ctx.clip();
    const crop = image.naturalWidth * .105;
    const sourceX = image.naturalWidth * (.5 + piece.x * .86) - crop / 2;
    const sourceY = image.naturalHeight * (.5 + piece.y * .86) - crop / 2;
    ctx.drawImage(image, sourceX, sourceY, crop, crop, -width / 2, -height, width, height * 1.45);
    ctx.strokeStyle = 'rgba(236,254,255,.65)';
    ctx.lineWidth = .004;
    ctx.stroke();
  }

  function drawDroplet(ctx, piece, time) {
    const size = piece.size * (1 - time * .45);
    const angle = Math.atan2(piece.vy + time * 2.4, piece.vx);
    ctx.rotate(angle);
    const shine = ctx.createRadialGradient(-size * .22, -size * .3, 0, 0, 0, size * 1.25);
    shine.addColorStop(0, 'rgba(255,255,255,.98)');
    shine.addColorStop(.34, `rgba(${piece.color},.82)`);
    shine.addColorStop(.62, `rgba(${piece.color},.53)`);
    shine.addColorStop(.86, 'rgba(72,105,131,.43)');
    shine.addColorStop(1, 'rgba(228,249,255,.86)');
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.ellipse(0, 0, size * (1.1 + 1.05 * Math.exp(-time * 7)), size * .7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function burst(bubble, image, event) {
    const size = bubble.clientWidth;
    if (!size || !image.naturalWidth) return;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Use the same pose as the drifting or bouncing image when it is punctured.
    const transform = getComputedStyle(image).transform;
    const pose = new DOMMatrixReadOnly(transform === 'none' ? undefined : transform);
    const point = puncturePoint(bubble, event);
    const origin = pose.inverse().transformPoint({ x: point.x * size, y: point.y * size });
    origin.x /= size;
    origin.y /= size;
    const fragments = makeFragments(origin);
    const scale = size * Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.ceil(scale * 2.16);
    canvas.className = 'bubble-burst';
    canvas.setAttribute('aria-hidden', 'true');
    bubble.append(canvas);

    const center = canvas.width / 2;
    const start = performance.now();
    let frame;

    function draw(now) {
      const age = Math.max(0, (now - start) / 1000);
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (age >= .72) return;
      ctx.setTransform(scale, 0, 0, scale, center, center);
      ctx.transform(pose.a, pose.b, pose.c, pose.d, pose.e / size, pose.f / size);

      if (age < tearTime) drawTornFilm(ctx, image, origin, age / tearTime);
      for (const fragment of fragments) {
        const time = age - fragment.release;
        if (time < 0 || time >= fragment.life) continue;
        // Water slows in air while gravity pulls the spray down.
        const distance = (1 - Math.exp(-2.8 * time)) / 2.8;
        ctx.save();
        ctx.translate(fragment.x + fragment.vx * distance, fragment.y + fragment.vy * distance + 1.2 * time ** 2);
        ctx.globalAlpha = (1 - time / fragment.life) ** 1.35;
        if (fragment.film) drawRibbon(ctx, image, fragment, time);
        else drawDroplet(ctx, fragment, time);
        ctx.restore();
      }
      frame = requestAnimationFrame(draw);
    }

    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      canvas.remove();
    };
  }

  for (const bubble of document.querySelectorAll('.bubble-pop')) {
    const frame = bubble.querySelector('.bubble-pop-frame');
    const image = frame.querySelector('img');
    let cleanUp;
    bubble.addEventListener('click', event => {
      if (bubble.hasAttribute('data-popping')) return;
      if (!reducedMotion.matches) cleanUp = burst(bubble, image, event);
      bubble.toggleAttribute('data-liquid', Boolean(cleanUp));
      bubble.setAttribute('data-popping', '');
    });

    function finish(event) {
      if (event.target !== frame) return;
      cleanUp?.();
      cleanUp = undefined;
      bubble.removeAttribute('data-liquid');
      bubble.removeAttribute('data-popping');
    }
    frame.addEventListener('animationend', finish);
    frame.addEventListener('animationcancel', finish);
  }
})();
