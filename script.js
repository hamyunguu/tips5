// Stripe Press catalogue — spine colors approximate the real editions.
const BOOKS = [
  { title: "Maintenance", author: "Stewart Brand", bg: "#1f3a5f", fg: "#f3efe6" },
  { title: "The Origins of Efficiency", author: "Brian Potter", bg: "#3b5b7a", fg: "#f3efe6" },
  { title: "The Scaling Era", author: "Dwarkesh Patel", bg: "#101012", fg: "#e9e4d6" },
  { title: "Boom", author: "Byrne Hobart", bg: "#e8541e", fg: "#fff7ee" },
  { title: "Poor Charlie's Almanack", author: "Peter D. Kaufman", bg: "#7a1f24", fg: "#f6e7c4" },
  { title: "Scaling People", author: "Claire Hughes Johnson", bg: "#d8c7a6", fg: "#3a2f1c" },
  { title: "Pieces of the Action", author: "Vannevar Bush", bg: "#4f5d3a", fg: "#f1efe2" },
  { title: "Where Is My Flying Car?", author: "J. Storrs Hall", bg: "#7fb3d5", fg: "#10243a" },
  { title: "The Big Score", author: "Michael S. Malone", bg: "#9aa0a6", fg: "#1c1c1c" },
  { title: "Scientific Freedom", author: "Donald W. Braben", bg: "#5b4b8a", fg: "#f0ecf7" },
  { title: "Working in Public", author: "Nadia Eghbal", bg: "#f0ece0", fg: "#2a2a2a" },
  { title: "The Art of Doing Science and Engineering", author: "Richard W. Hamming", bg: "#1f7a6f", fg: "#eef7f4" },
  { title: "The Making of Prince of Persia", author: "Jordan Mechner", bg: "#c9a24b", fg: "#241c08" },
  { title: "Get Together", author: "Bailey Richardson et al.", bg: "#f4c542", fg: "#332700" },
  { title: "An Elegant Puzzle", author: "Will Larson", bg: "#16403a", fg: "#e7f0ec" },
  { title: "The Revolt of the Public", author: "Martin Gurri", bg: "#dcdad2", fg: "#262626" },
  { title: "Stubborn Attachments", author: "Tyler Cowen", bg: "#e0726a", fg: "#3a0f0c" },
  { title: "The Dream Machine", author: "M. Mitchell Waldrop", bg: "#16243f", fg: "#dfe6f2" },
  { title: "High Growth Handbook", author: "Elad Gil", bg: "#ee7d2b", fg: "#fff4e8" },
];

const LEN = BOOKS.length;
const shelf = document.getElementById("shelf");

// Resting 3D pose of the whole row (also re-applied each frame with the scroll
// offset). Strong angle + perspective, but the rendered row is windowed so the
// geometry never runs past the camera.
const REST = "rotateX(4deg) rotateY(-34deg)";

// ---- Build a reusable book element (a real 3D box of 6 faces) ----
function createBook() {
  const book = document.createElement("div");
  book.className = "book";

  const spine = face("book__spine");
  const spineText = document.createElement("div");
  spineText.className = "book__spine-text";
  const st = document.createElement("span"); st.className = "book__spine-title";
  const sa = document.createElement("span"); sa.className = "book__spine-author";
  spineText.append(st, sa);
  spine.appendChild(spineText);

  const cover = face("book__cover");
  const ct = document.createElement("div"); ct.className = "book__cover-title";
  const ca = document.createElement("div"); ca.className = "book__cover-author";
  cover.append(ct, ca);

  const back = face("book__back");
  const pages = face("book__pages");
  const top = face("book__top");

  book.append(spine, cover, back, pages, top);
  book._refs = { book, st, sa, ct, ca, spine, cover, back };
  book._idx = -1;
  return book;
}

function face(cls) {
  const el = document.createElement("div");
  el.className = "book__face " + cls;
  return el;
}

// Pour catalogue data into an existing book element (cheap — only on recycle).
function fillBook(book, b) {
  const r = book._refs;
  book.style.color = b.fg;
  r.st.textContent = b.title;
  r.sa.textContent = b.author;
  r.ct.textContent = b.title;
  r.ca.textContent = b.author;
  r.spine.style.background = b.bg;
  r.cover.style.background = b.bg;
  r.back.style.background = b.bg;
}

// Enough books to overfill the viewport, plus off-screen buffer on each side
// where recycling happens unseen.
function neededCount() {
  return Math.ceil(window.innerWidth / 40) + 12;
}

let N = 0;
function buildSlots() {
  shelf.innerHTML = "";
  N = neededCount();
  for (let i = 0; i < N; i++) {
    const el = createBook();
    fillBook(el, BOOKS[((i % LEN) + LEN) % LEN]);
    shelf.appendChild(el);
  }
}
buildSlots();

const mod = (n, m) => ((n % m) + m) % m;

// Distance between adjacent books (fixed by CSS, so stable & font-independent).
let step = shelf.children[1].offsetLeft - shelf.children[0].offsetLeft;

// `frontLogical` = catalogue index represented by the FIRST book in the DOM.
// The row keeps a fixed element count; as it scrolls we recycle the few books
// that cross an edge (move the node to the other end + refill its text once),
// instead of relabelling every book each step. O(1) per frame → no jank.
let frontLogical = 0;
let cMid = Math.floor(N / 2);

// ---- Infinite scroll: wheel slides the row along its own (rotated) axis ----
let target = 0;  // accumulated scroll in px
let cur = 0;

window.addEventListener(
  "wheel",
  (e) => {
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    e.preventDefault();
    target += d;
    clearHover();           // books are sliding — drop the pop until the mouse moves
  },
  { passive: false }
);

// ---- Hover by cursor position ----
// 3D-transformed boxes hit-test unreliably (overlap / phantom gaps), so we map
// the cursor's X to the book whose spine column it's over and toggle a class.
const scene = document.getElementById("scene");
let mx = -1, my = -1, hovered = null;

// Update immediately on move so hover never depends on the rAF loop.
scene.addEventListener("mousemove", (e) => { mx = e.clientX; my = e.clientY; updateHover(); });
scene.addEventListener("mouseleave", () => { mx = my = -1; clearHover(); });

function clearHover() {
  if (hovered) { hovered.classList.remove("is-hovered"); hovered = null; }
}

function updateHover() {
  if (mx < 0) { clearHover(); return; }

  // Measure in the RESTING pose: drop the current pop first so the popped
  // book's shifted geometry can't change which column the cursor maps to.
  // (No repaint happens between here and re-applying, so it stays invisible —
  //  this kills the pop⇄hit-test feedback loop that made two books flicker.)
  if (hovered) hovered.classList.remove("is-hovered");

  let pick = null;
  // children are in left→right visual order; the first spine whose right edge
  // reaches the cursor owns the column from the previous spine up to its own.
  for (const book of shelf.children) {
    const sp = book.querySelector(".book__spine").getBoundingClientRect();
    if (sp.right >= mx) {
      if (my >= sp.top - 10 && my <= sp.bottom + 10) pick = book;
      break;
    }
  }

  hovered = pick;
  if (hovered) hovered.classList.add("is-hovered");
}

window.addEventListener("resize", () => {
  if (N !== neededCount()) { buildSlots(); cMid = Math.floor(N / 2); frontLogical = Math.round(cur / step) - cMid; }
  step = shelf.children[1].offsetLeft - shelf.children[0].offsetLeft;
});

function recycle(desiredFront) {
  // If we jumped a long way, just relabel everything once.
  if (Math.abs(desiredFront - frontLogical) >= N) {
    frontLogical = desiredFront;
    let i = 0;
    for (let el = shelf.firstElementChild; el; el = el.nextElementSibling, i++) {
      fillBook(el, BOOKS[mod(frontLogical + i, LEN)]);
    }
    return;
  }
  // Scrolled forward: take books off the left, refill, append to the right.
  while (frontLogical < desiredFront) {
    const el = shelf.firstElementChild;
    fillBook(el, BOOKS[mod(frontLogical + N, LEN)]);
    shelf.appendChild(el);
    frontLogical++;
  }
  // Scrolled back: take books off the right, refill, prepend to the left.
  while (frontLogical > desiredFront) {
    const el = shelf.lastElementChild;
    fillBook(el, BOOKS[mod(frontLogical - 1, LEN)]);
    shelf.insertBefore(el, shelf.firstElementChild);
    frontLogical--;
  }
}

function render() {
  cur += (target - cur) * 0.12;

  // Keep the middle book aligned with the scroll position; recycle edges.
  recycle(Math.round(cur / step) - cMid);

  // Sub-step slide (bounded to a fraction of one book → never runs off camera).
  const offset = (frontLogical + cMid) * step - cur;
  shelf.style.transform = `${REST} translateX(${offset.toFixed(2)}px)`;

  requestAnimationFrame(render);
}
render();
