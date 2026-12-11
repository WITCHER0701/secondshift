for (const bubble of document.querySelectorAll('.bubble-pop')) {
  const frame = bubble.querySelector('.bubble-pop-frame');
  bubble.addEventListener('click', () => bubble.setAttribute('data-popping', ''));

  function finish(event) {
    if (event.target === frame) bubble.removeAttribute('data-popping');
  }
  frame.addEventListener('animationend', finish);
  frame.addEventListener('animationcancel', finish);
}
