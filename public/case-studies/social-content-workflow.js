(() => {
  const steps = [
    {
      title: 'Product selected',
      description: 'A scheduled n8n run reads the next product and its reference image from Drive.',
      outputTitle: 'Sample catalog item',
      output: 'Product: Everyday insulated bottle\nVariant: Forest green, 750 ml\nReference: bottle-green.jpg',
    },
    {
      title: 'Branded draft prepared',
      description: 'The workflow uses the product reference to guide the lifestyle image, writes a caption, and formats the export with Cloudinary.',
      outputTitle: 'Sample draft',
      output: 'Image brief: Green bottle on a picnic table. Retain the shape, color, and cap.\nCaption: A refill for the long way home.\nExport: Branded JPEG',
    },
    {
      title: 'Waiting for your review',
      description: 'The workflow pauses at Telegram so a reviewer can check the image and caption before anything goes live.',
      outputTitle: 'Simulated Telegram review',
      output: 'Everyday insulated bottle · Forest green\nCaption: A refill for the long way home.\nChoose what should happen to this draft.',
    },
    {
      title: 'Approval needed',
      description: 'The workflow waits for a reviewer before choosing a publishing path.',
      outputTitle: 'Sample publishing status',
      output: 'Awaiting a decision in Telegram.',
    },
  ];

  const outcomes = {
    approved: {
      title: 'Approved draft published',
      description: 'In production, n8n sends an approved draft to Instagram through the Meta Graph API. This walkthrough simulates that result.',
      outputTitle: 'Sample publishing status',
      output: 'Decision: Approved\nDestination: Instagram\nResult: Published in the simulation',
    },
    declined: {
      title: 'Declined draft skipped',
      description: 'The draft stays unpublished and the workflow moves on to the next product in the batch.',
      outputTitle: 'Sample publishing status',
      output: 'Decision: Declined\nDestination: Next catalog item\nResult: Skipped in the simulation',
    },
  };

  const buttons = [...document.querySelectorAll('#workflow-steps button')];
  const preview = document.querySelector('#workflow-preview');
  const title = document.querySelector('#workflow-stage');
  const description = document.querySelector('#workflow-description');
  const outputTitle = document.querySelector('#workflow-output-title');
  const outputText = document.querySelector('#workflow-output-text');
  const review = document.querySelector('#workflow-review');
  const next = document.querySelector('#workflow-next');
  const reset = document.querySelector('#workflow-reset');
  const announcement = document.querySelector('#workflow-announcement');
  const reviewStep = 2;
  const resultStep = 3;
  let activeStep = 0;
  let decision;

  function showStep(index, focusTitle = false) {
    activeStep = index;
    const step = index === resultStep && decision ? outcomes[decision] : steps[index];
    buttons.forEach((button, position) => {
      if (position === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    title.textContent = step.title;
    description.textContent = step.description;
    outputTitle.textContent = step.outputTitle;
    outputText.textContent = step.output;
    review.hidden = index !== reviewStep;
    next.hidden = index === reviewStep || (index === resultStep && Boolean(decision));
    next.textContent = index === resultStep ? 'Go to review' : 'Next step';
    reset.hidden = index === 0 && !decision;
    if (focusTitle) title.focus();
    else announcement.textContent = step.title;
  }

  buttons.forEach((button, index) => {
    button.disabled = false;
    button.addEventListener('click', () => showStep(index));
  });
  next.addEventListener('click', () => showStep(activeStep === resultStep ? reviewStep : activeStep + 1, true));
  reset.addEventListener('click', () => {
    decision = undefined;
    showStep(0, true);
  });
  for (const [id, value] of [['workflow-approve', 'approved'], ['workflow-decline', 'declined']]) {
    document.getElementById(id).addEventListener('click', () => {
      decision = value;
      showStep(resultStep, true);
    });
  }
  preview.hidden = false;
  showStep(0);
})();
