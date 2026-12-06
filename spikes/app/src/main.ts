const buttons = document.querySelectorAll<HTMLButtonElement>("nav button");
const panels = document.querySelectorAll<HTMLElement>("section");

buttons.forEach((button, index) => {
  button.addEventListener("click", () => {
    buttons.forEach((other, otherIndex) => {
      const selected = otherIndex === index;
      other.setAttribute("aria-selected", String(selected));
      panels[otherIndex].hidden = !selected;
    });
  });
});
