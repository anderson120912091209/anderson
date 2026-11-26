/* Shared slide chrome: logo, story tag, credit, pager — injected so every slide stays identical.
   <body data-tag="GHOST CORE">       → top-right tag on every slide
   <section data-credit="影像：…">     → bottom-left credit
   <section data-page="4" data-total="10"> → video stand-ins borrow the page of the still they replace */
const BRAND = new URL("../brand/", document.currentScript.src).href;
const TAG = document.body.dataset.tag || "";
const slides = [...document.querySelectorAll(".slide")];

slides.forEach((s, idx) => {
  const i = s.dataset.page ? Number(s.dataset.page) - 1 : idx;
  const count = Number(s.dataset.total || slides.length);
  const n = String(i + 1).padStart(2, "0"), total = String(count).padStart(2, "0");
  s.insertAdjacentHTML("afterbegin",
    `<header class="chrome"><img class="wm" src="${BRAND}techbay-word.png" alt="techbay"><span class="tag">${TAG}</span></header>`);
  s.insertAdjacentHTML("beforeend",
    `<footer class="foot"><span class="credit">${s.dataset.credit || ""}</span>
    <span class="pager">${n} / ${total}<span class="dots">${Array.from({ length: count }, (_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</span></span></footer>`);
  if (s.classList.contains("photo-slide") || s.classList.contains("ink")) {
    const c = s.querySelector(".chrome"); c.style.color = "var(--white)"; c.classList.add("on-dark");
  }
});
document.querySelectorAll("img[data-brand]").forEach(img => { img.src = BRAND + img.dataset.brand; });
