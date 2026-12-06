import { projects } from './portfolio-projects.js';

const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const container = document.querySelector('#projects');
const dialog = document.querySelector('#demo-dialog');
const scenario = document.querySelector('#demo-scenario');
const runButton = document.querySelector('#run-demo');
const results = document.querySelector('#demo-result');
let activeProject = null;
let timer = null;
let opener = null;

function preview(id) {
  if (id === 'leads') return `<div class="preview" aria-hidden="true"><div class="workflow-window"><div class="window-bar"><i></i><i></i><i></i><span>lead-response.workflow</span><b>● SAMPLE RUN</b></div><div class="workflow">${[['message','New enquiry'],['spark','Understand'],['mail','Draft reply'],['table','Log & follow up']].map(([image,label],i) => `${i ? '<div class="connector"></div>' : ''}<div class="node"><div class="node-icon">${icon(image)}</div><small>${label}</small></div>`).join('')}</div><div class="event-row">${icon('check')}<span>Reply prepared. Next step recorded.</span><span>Just now</span></div></div><span class="preview-caption">A little less manual. A lot more connected.</span></div>`;
  if (id === 'voice') return `<div class="preview voice-preview" aria-hidden="true"><div class="voice-panel"><div class="mini-heading">${icon('phone')}SecondShift reception<small>SAMPLE CALL</small></div><div class="waveform">${[12,18,30,20,39,48,29,42,25,50,37,21,33,45,25,16,28,13].map(h => `<i style="--h:${h}px"></i>`).join('')}</div><div class="mini-transcript">“Hi there. Thanks for calling.<br>How can I help you today?”</div></div></div>`;
  if (id === 'reviews') return `<div class="preview review-preview" aria-hidden="true"><div class="message-preview"><div class="mini-heading">${icon('star')}A little follow-up goes a long way.</div><p>Thanks for visiting! We’d love to hear about your experience.</p><div class="review-link">Leave an honest review ↗</div></div></div>`;
  return `<div class="preview content-preview" aria-hidden="true"><div class="content-board">${[['MON','Something new.'],['WED','Behind the scenes.'],['FRI','See you soon.']].map(([day,title])=>`<div class="content-post"><small>${day} / DRAFT</small><div class="post-art">${title}</div><div class="post-line"></div><div class="post-line short"></div></div>`).join('')}</div><span class="preview-caption">Your content. Your final say.</span></div>`;
}

function renderProjects(filter = 'All') {
  const visible = projects.filter(project => filter === 'All' || project.category === filter);
  container.classList.toggle('filtered', filter !== 'All');
  container.innerHTML = visible.map(project => `<article class="project ${project.id === 'leads' ? 'featured' : ''}" aria-labelledby="title-${project.id}"><div class="project-copy"><div class="project-heading"><div class="project-kicker">${icon(project.icon)}${project.id === 'leads' ? 'Featured system' : escape(project.category)} · ${escape(project.shortTitle)}</div></div><h3 id="title-${project.id}">${escape(project.title)}</h3><p>${escape(project.description)}</p><div class="tools" aria-label="Workflow tools and capabilities">${project.tools.map(tool => `<span>${escape(tool)}</span>`).join('')}</div><div class="card-bottom"><button class="demo-button" data-demo="${project.id}" aria-label="Try ${escape(project.shortTitle)} demo">Quick walkthrough ${icon('right')}</button><a class="demo-deep-link" href="${project.demoLink}">${escape(project.demoLinkLabel)} ↗</a></div></div>${preview(project.id)}</article>`).join('');
  document.querySelector('#filter-status').textContent = `${visible.length} ${filter === 'All' ? '' : filter.toLowerCase() + ' '}automation demos shown.`;
}

function resetDemo() {
  clearInterval(timer);
  timer = null;
  runButton.disabled = false;
  scenario.disabled = false;
  runButton.querySelector('span').textContent = 'Run walkthrough';
  results.hidden = true;
  results.replaceChildren();
  if (!activeProject) return;
  document.querySelector('#demo-steps').innerHTML = activeProject.steps.map((step,i) => `<li><span class="step-number">${i+1}</span>${escape(step)}</li>`).join('');
}

function openDemo(id, trigger) {
  activeProject = projects.find(project => project.id === id);
  if (!activeProject) return;
  opener = trigger;
  document.querySelector('#demo-title').textContent = activeProject.shortTitle;
  document.querySelector('#scenario-label').textContent = activeProject.inputLabel;
  scenario.innerHTML = activeProject.scenarios.map((text,i) => `<option value="${i}">${escape(text)}</option>`).join('');
  const link = document.querySelector('#full-demo-link');
  link.hidden = !activeProject.demoLink;
  if (activeProject.demoLink) { link.href = activeProject.demoLink; link.textContent = activeProject.demoLinkLabel + ' ↗'; }
  else { link.removeAttribute('href'); link.textContent = ''; }
  document.querySelector('#demo-deal-link').href = '/deal.html?auto=' + activeProject.slug;
  resetDemo();
  dialog.showModal();
}

document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-filter]').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
  renderProjects(button.dataset.filter);
}));
container.addEventListener('click', event => {
  const trigger = event.target.closest('[data-demo]');
  if (trigger) openDemo(trigger.dataset.demo, trigger);
});
scenario.addEventListener('change', resetDemo);
runButton.addEventListener('click', () => {
  if (!activeProject || timer) return;
  resetDemo();
  runButton.disabled = true;
  scenario.disabled = true;
  runButton.querySelector('span').textContent = 'Walking through the workflow…';
  const steps = [...document.querySelectorAll('#demo-steps li')];
  let completed = 0;
  timer = setInterval(() => {
    steps[completed].classList.add('done');
    steps[completed].querySelector('.step-number').textContent = '✓';
    completed += 1;
    if (completed === steps.length) {
      clearInterval(timer);
      timer = null;
      const output = scenario.value === '1' ? activeProject.alternateResult : activeProject.result;
      results.innerHTML = `<h3>Sample output · ${escape(activeProject.outcome)}</h3>${output.map(line => `<p>${escape(line)}</p>`).join('')}`;
      results.hidden = false;
      runButton.disabled = false;
      scenario.disabled = false;
      runButton.querySelector('span').textContent = 'Run again';
    }
  }, 550);
});
document.querySelector('.close-demo').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) { const box = dialog.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close(); } });
dialog.addEventListener('close', () => { resetDemo(); activeProject = null; opener?.focus(); });

renderProjects();
