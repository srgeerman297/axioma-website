// FAQ accordion: one answer open at a time (the first by default), as in the original page.
// All answers are in the HTML, so search engines can read them; closed ones are `hidden`.
(function () {
  const buttons = [...document.querySelectorAll('button[data-on-click="f.onToggle"]')];
  const items = buttons.map((button, i) => {
    const answer = button.nextElementSibling;
    const [, question, sign] = button.children;
    answer.id = answer.id || `faq-answer-${i + 1}`;
    button.setAttribute('aria-controls', answer.id);
    return { button, answer, question, sign };
  });

  function render(open) {
    items.forEach((it, i) => {
      const isOpen = i === open;
      it.answer.hidden = !isOpen;
      it.button.setAttribute('aria-expanded', String(isOpen));
      it.sign.textContent = isOpen ? '–' : '+';
      it.question.style.color = isOpen ? '#EDEEF0' : '#C4C9D1';
    });
  }

  let open = items.findIndex((it) => !it.answer.hidden);
  render(open);
  items.forEach((it, i) => it.button.addEventListener('click', () => {
    open = open === i ? -1 : i;
    render(open);
  }));
})();
