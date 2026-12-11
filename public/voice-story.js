const callStory = document.querySelector('.call-story');
const callStage = callStory.querySelector('.call-stage');
const phoneBubble = callStory.querySelector('.phone-orb');
const scrollMotion = window.matchMedia('(prefers-reduced-motion: no-preference) and (min-height: 601px)');
let scrollFrame;
let lastStoryPosition;

function renderCallStory() {
  scrollFrame = undefined;
  if (!scrollMotion.matches) return;

  const stickyInset = parseFloat(getComputedStyle(callStage).top) || 0;
  const scrollRange = Math.max(1, callStory.offsetHeight - callStage.offsetHeight);
  const pastStart = stickyInset - callStory.getBoundingClientRect().top;
  const progress = Math.max(0, Math.min(1, pastStart / scrollRange));
  if (progress === lastStoryPosition) return;
  lastStoryPosition = progress;

  const scene = progress < .34 ? 'ring' : progress < .72 ? 'answer' : 'invite';
  callStory.dataset.scene = scene;
  phoneBubble.toggleAttribute('inert', scene !== 'invite');
  const turn = Math.sin(progress * Math.PI / 2);
  callStage.style.setProperty('--phone-roll', `${-15 + 22 * turn}deg`);
  callStage.style.setProperty('--phone-turn', `${-34 + 62 * progress}deg`);
  callStage.style.setProperty('--phone-pitch', `${-12 + 17 * progress}deg`);
  callStage.style.setProperty('--glass-angle', `${130 - 43 * progress}deg`);
  callStage.style.setProperty('--phone-lift', `${-5 - 30 * Math.sin(Math.PI * progress)}px`);
  callStage.style.setProperty('--phone-size', .94 + .065 * Math.sin(Math.PI * progress));
}

function requestCallStoryFrame() {
  if (scrollMotion.matches && scrollFrame === undefined) {
    scrollFrame = requestAnimationFrame(renderCallStory);
  }
}

function setCallStoryMotion() {
  callStory.toggleAttribute('data-animated', scrollMotion.matches);
  lastStoryPosition = undefined;
  if (!scrollMotion.matches) {
    callStory.dataset.scene = 'answer';
    phoneBubble.setAttribute('inert', '');
    callStage.removeAttribute('style');
  }
  requestCallStoryFrame();
}

window.addEventListener('scroll', requestCallStoryFrame, { passive: true });
window.addEventListener('resize', requestCallStoryFrame);
window.addEventListener('pageshow', requestCallStoryFrame);
scrollMotion.addEventListener('change', setCallStoryMotion);
setCallStoryMotion();
