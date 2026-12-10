(() => {
  const nodes = {
    trigger: {
      title: 'Start batch',
      description: 'A scheduled n8n run starts processing the product catalog.',
      input: 'Content schedule',
      output: 'New batch queued',
    },
    source: {
      title: 'Load product',
      description: 'Google Drive supplies the reference image and product variant for this draft.',
      input: 'Product catalog folder',
      output: 'Storefront photo of a blush-pink, screenless fitness band',
      preview: 'Product photo loaded',
      duration: 1000,
    },
    draft: {
      title: 'Generate image and caption',
      description: 'The image and caption are drafted from the reference and its variant details.',
      input: 'Product photo and image brief',
      output: 'Lifestyle image draft and caption',
      preview: 'From storefront to lifestyle image',
      duration: 1300,
    },
    brand: {
      title: 'Apply branding',
      description: 'Cloudinary applies the brand overlay and prepares an image sized for review and publishing.',
      input: 'Image draft and brand settings',
      output: 'Publication-ready JPEG and caption',
      preview: 'Formatted post preview',
    },
    review: {
      title: 'Review draft in Telegram',
      description: 'n8n sends the draft to a reviewer and waits for Approve or Decline.',
      input: 'Branded preview and caption',
      output: 'Approval decision with reviewer and time',
      preview: 'Telegram approval screen',
    },
    decision: {
      title: 'Route the approval decision',
      description: 'The IF node sends approved drafts to Instagram and declined drafts to the next catalog item.',
      input: 'Telegram review result',
      output: 'Yes → Publish · No → Skip draft',
    },
    publish: {
      title: 'Publish to Instagram',
      description: 'The approved image and caption go to Instagram through the Meta Graph API.',
      input: 'Approved draft',
      output: 'Instagram post published',
      preview: 'Instagram post',
    },
    skip: {
      title: 'Skip draft',
      description: 'n8n records the decline and moves on to the next product.',
      input: 'Declined draft',
      output: 'Draft skipped · Next product ready',
    },
  };

  const steps = ['trigger', 'source', 'draft', 'brand', 'review'];
  const get = id => document.getElementById(id);
  const cards = [...document.querySelectorAll('[data-card]')];
  const controls = get('pipeline-controls');
  const inspector = get('pipeline-inspector');
  const status = get('pipeline-status');
  const run = get('pipeline-run');
  const reset = get('pipeline-reset');
  const example = get('pipeline-example');
  const exampleTitle = get('pipeline-example-title');
  const previewPair = get('pipeline-preview-pair');
  const telegramPreview = get('pipeline-telegram');
  const previewOutput = get('pipeline-preview-output');
  const previewCaption = get('pipeline-preview-caption');
  const previewImage = previewOutput.querySelector('img');
  const postLink = get('pipeline-post-link');
  const reviewControls = get('pipeline-review');
  const approve = get('pipeline-approve');
  const completed = new Set();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = steps[0];
  let active;
  let route;
  let phase = 'idle';
  let timer;

  function render() {
    const waiting = phase === 'waiting';
    const node = nodes[selected];
    cards.forEach(card => {
      const key = card.dataset.card;
      const bypassed = route && (key === 'publish' || key === 'skip') && key !== route;
      card.dataset.state = completed.has(key) ? 'done' : key === active ? phase : bypassed ? 'bypassed' : 'idle';
      card.querySelector('button').setAttribute('aria-pressed', String(key === selected));
    });
    run.disabled = phase === 'running' || waiting;
    reset.disabled = phase === 'idle';
    status.dataset.phase = phase;
    status.textContent = {
      idle: 'Ready to run',
      running: active ? 'Running · ' + nodes[active].title : 'Running',
      waiting: 'Paused · Telegram approval required',
      finished: route === 'publish' ? 'Complete · Published in the demo' : 'Complete · Draft skipped',
    }[phase];
    get('pipeline-node-title').textContent = node.title;
    get('pipeline-node-description').textContent = node.description;
    get('pipeline-input').textContent = node.input;
    get('pipeline-output-label').textContent = completed.has(selected) ? 'Output' : 'Expected';
    get('pipeline-output').textContent =
      selected === 'decision' && route ? (route === 'publish' ? 'Yes → Publish' : 'No → Skip draft') : node.output;
    const reviewing = waiting || selected === 'review';
    const preview = reviewing ? nodes.review.preview : node.preview;
    const published = selected === 'publish' && completed.has('publish');
    example.hidden = !preview;
    example.dataset.preview = published ? 'published' : 'visual';
    exampleTitle.textContent = published ? 'Published client post' : preview || '';
    previewPair.hidden = reviewing;
    telegramPreview.hidden = !reviewing;
    previewOutput.hidden = selected === 'source';
    previewCaption.textContent = published ? 'Published on Instagram' : 'Generated visual';
    previewImage.alt = published
      ? 'Anonymized Instagram screenshot of the generated lifestyle image and caption'
      : 'A lifestyle image of the pink band worn on a wrist in morning light';
    postLink.hidden = !published;
    reviewControls.hidden = !waiting;
  }

  function execute(key, advance) {
    active = key;
    selected = key;
    phase = 'running';
    render();
    timer = setTimeout(() => {
      completed.add(key);
      advance();
    }, nodes[key].duration ?? (reducedMotion.matches ? 0 : 380));
  }

  function runStep(index) {
    const key = steps[index];
    if (key === 'review') {
      phase = 'waiting';
      active = key;
      selected = key;
      render();
      if (document.activeElement === status) approve.focus({ preventScroll: true });
      return;
    }
    execute(key, () => runStep(index + 1));
  }

  function start() {
    completed.clear();
    route = undefined;
    runStep(0);
    status.focus({preventScroll: true});
    if (matchMedia('(max-width: 580px)').matches) {
      inspector.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
    }
  }

  function decide(nextRoute) {
    if (phase !== 'waiting') return;
    route = nextRoute;
    completed.add('review');
    execute('decision', () => execute(route, () => {
      phase = 'finished';
      active = undefined;
      render();
    }));
    status.focus();
  }

  cards.forEach(card => {
    const button = card.querySelector('button');
    button.disabled = false;
    button.setAttribute('aria-controls', 'pipeline-inspector');
    button.addEventListener('click', () => {
      selected = card.dataset.card;
      render();
    });
  });
  run.addEventListener('click', start);
  reset.addEventListener('click', () => {
    clearTimeout(timer);
    completed.clear();
    selected = steps[0];
    route = undefined;
    active = undefined;
    phase = 'idle';
    render();
    run.focus();
  });
  approve.addEventListener('click', () => decide('publish'));
  get('pipeline-decline').addEventListener('click', () => decide('skip'));
  inspector.hidden = false;
  controls.hidden = false;
  render();
})();
