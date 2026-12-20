const BASE_URL = "https://tmdb-proxy.rifz014-ah.workers.dev"; // proxy Cloudflare Worker (API key disimpan di server)
const IMG_W500 = "https://image.tmdb.org/t/p/w500";
const IMG_BACKDROP = "https://image.tmdb.org/t/p/w1280";

let currentSlide = 0;
let totalSlides = 0;
let slideInterval;

// ===== Language helpers (window.APP_LANG di-set oleh index.html: "id-ID" / "en-US") =====
const STRINGS = {
  "id-ID": {
    newBadge: "Film Terbaru",
    release: "Rilis",
    noOverviewSlide: "Sinopsis belum tersedia dalam bahasa Indonesia.",
    noOverview: "Sinopsis belum tersedia.",
    detailBtn: "Lihat Detail & Trailer",
    posterAlt: "Poster Film",
    minutes: "menit",
    cast: "Pemeran",
    noTrailer: "Trailer belum tersedia.",
    popular: "Film Populer",
    searchResult: "Hasil Pencarian",
    category: "Kategori"
  },
  "en-US": {
    newBadge: "Latest Movie",
    release: "Release",
    noOverviewSlide: "Synopsis is not available yet.",
    noOverview: "Synopsis is not available yet.",
    detailBtn: "View Details & Trailer",
    posterAlt: "Movie Poster",
    minutes: "min",
    cast: "Cast",
    noTrailer: "Trailer is not available yet.",
    popular: "Popular Movies",
    searchResult: "Search Results",
    category: "Category"
  }
};

const lang = () => window.APP_LANG || "id-ID";
const t = (key) => (STRINGS[lang()] || STRINGS["id-ID"])[key];


// Slug untuk URL halaman film (HARUS sama dengan slugify di Worker)
function slugify(t) {
  const s = String(t || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return s || "film";
}
const filmUrl = (m) => `${lang() === "en-US" ? "/en" : ""}/film/${m.id}-${slugify(m.title)}`;

// ===== State supaya bisa di-render ulang saat ganti bahasa =====
let trendingWindow = "day";
let catalogState = { type: "popular" };   // popular | search | genre
let openMovieId = null;

// 1. Load Hero Slider (Film Terbaru / Now Playing)
async function loadHeroSlider() {
  const res = await fetch(`${BASE_URL}/movie/now_playing?language=${lang()}&page=1`);
  const data = await res.json();
  const movies = (data.results || []).slice(0, 5);
  totalSlides = movies.length;
  currentSlide = 0;

  const wrapper = document.getElementById("slidesWrapper");
  const dots = document.getElementById("sliderDots");
  wrapper.innerHTML = "";
  wrapper.style.transform = "translateX(0)";
  dots.innerHTML = "";

  movies.forEach((m, i) => {
    const bg = m.backdrop_path ? `${IMG_BACKDROP}${m.backdrop_path}` : "";
    const slide = document.createElement("div");
    slide.className = "slide";
    slide.style.backgroundImage = `url('${bg}')`;
    slide.innerHTML = `
      <div class="slide-content">
        <span class="badge-new">${t("newBadge")}</span>
        <p class="slide-title" role="heading" aria-level="2">${m.title}</p>
        <div class="slide-meta">⭐ ${m.vote_average.toFixed(1)} / 10 &bull; ${t("release")}: ${m.release_date || "-"}</div>
        <p class="slide-overview">${m.overview || t("noOverviewSlide")}</p>
        <a class="btn-primary" href="${filmUrl(m)}" style="display:inline-block;text-decoration:none">${t("detailBtn")}</a>
      </div>
    `;
    wrapper.appendChild(slide);

    const dot = document.createElement("button");
    dot.className = `dot ${i === 0 ? "active" : ""}`;
    dot.onclick = () => goToSlide(i);
    dots.appendChild(dot);
  });

  startAutoSlide();
}

function goToSlide(index) {
  if (!totalSlides) return;
  currentSlide = (index + totalSlides) % totalSlides;
  document.getElementById("slidesWrapper").style.transform = `translateX(-${currentSlide * 100}%)`;
  document.querySelectorAll(".dot").forEach((d, i) => d.classList.toggle("active", i === currentSlide));
}

function startAutoSlide() {
  clearInterval(slideInterval);
  slideInterval = setInterval(() => goToSlide(currentSlide + 1), 5000);
}

document.getElementById("prevSlide").onclick = () => { goToSlide(currentSlide - 1); startAutoSlide(); };
document.getElementById("nextSlide").onclick = () => { goToSlide(currentSlide + 1); startAutoSlide(); };

const heroEl = document.getElementById("heroSlider");
heroEl.addEventListener("mouseenter", () => clearInterval(slideInterval));
heroEl.addEventListener("mouseleave", startAutoSlide);

// 2. Load Trending Row
async function loadTrending(timeWindow = trendingWindow) {
  trendingWindow = timeWindow;
  const res = await fetch(`${BASE_URL}/trending/movie/${timeWindow}?language=${lang()}`);
  const data = await res.json();
  renderCards(data.results || [], "trendingRow");
}

// 3. Load Popular / Search / Genre
async function loadCatalog() {
  let url, title;
  if (catalogState.type === "search") {
    url = `${BASE_URL}/search/movie?query=${encodeURIComponent(catalogState.q)}&language=${lang()}`;
    title = `${t("searchResult")}: "${catalogState.q}"`;
  } else if (catalogState.type === "genre") {
    url = `${BASE_URL}/discover/movie?with_genres=${catalogState.genre}&language=${lang()}`;
    title = `${t("category")}: ${catalogState.name}`;
  } else {
    url = `${BASE_URL}/movie/popular?language=${lang()}&page=1`;
    title = t("popular");
  }
  document.getElementById("katalogTitle").textContent = title;
  const res = await fetch(url);
  const data = await res.json();
  renderCards(data.results || [], "movieGrid");
}

function renderCards(movies, containerId) {
  const container = document.getElementById(containerId);
  container.innerHTML = movies.map(m => {
    const poster = m.poster_path ? `${IMG_W500}${m.poster_path}` : "https://via.placeholder.com/300x450?text=No+Poster";
    const score = Math.round((m.vote_average || 0) * 10);
    return `
      <a class="movie-card" href="${filmUrl(m)}" style="display:block;text-decoration:none;color:inherit">
        <div class="poster-wrap">
          <img src="${poster}" alt="${t("posterAlt")} ${m.title}" loading="lazy" />
          <div class="rating-badge">${score}%</div>
        </div>
        <div class="card-info">
          <div class="card-title" title="${m.title}">${m.title}</div>
          <div class="card-date">${m.release_date || "-"}</div>
        </div>
      </a>
    `;
  }).join("");
}

// 4. Modal Detail + Trailer YouTube + Dynamic SEO Schema
async function openMovieDetail(id) {
  openMovieId = id;
  const res = await fetch(`${BASE_URL}/movie/${id}?language=${lang()}&append_to_response=videos,credits`);
  const m = await res.json();

  // Inject Schema JSON-LD untuk SEO
  document.getElementById("dynamic-schema").textContent = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Movie",
    "name": m.title,
    "datePublished": m.release_date,
    "description": m.overview,
    "image": m.poster_path ? `${IMG_W500}${m.poster_path}` : "",
    "aggregateRating": { "@type": "AggregateRating", "ratingValue": m.vote_average, "bestRating": "10", "ratingCount": m.vote_count }
  });

  // Trailer: cari yang sesuai bahasa dulu, kalau tidak ada fallback ke bahasa Inggris
  let videos = m.videos?.results || [];
  if (!videos.some(v => v.site === "YouTube" && v.type === "Trailer")) {
    try {
      const r2 = await fetch(`${BASE_URL}/movie/${id}/videos?language=en-US`);
      const d2 = await r2.json();
      videos = d2.results || [];
    } catch (e) {}
  }
  const trailer = videos.find(v => v.site === "YouTube" && v.type === "Trailer");
  const cast = (m.credits?.cast || []).slice(0, 5).map(c => c.name).join(", ");
  const poster = m.poster_path ? `${IMG_W500}${m.poster_path}` : "";

  document.getElementById("modalBody").innerHTML = `
    <div class="modal-grid">
      <img src="${poster}" alt="${t("posterAlt")} ${m.title}" class="modal-poster" />
      <div>
        <h2>${m.title} (${(m.release_date || "").slice(0,4)})</h2>
        <p style="color:var(--tmdb-mint); margin:6px 0; font-weight:600;">⭐ ${m.vote_average.toFixed(1)}/10 &bull; ${m.runtime || "-"} ${t("minutes")}</p>
        <p style="margin:10px 0; color:#e2e8f0;">${m.overview || t("noOverview")}</p>
        <p style="font-size:0.85rem; color:var(--text-muted);"><strong>${t("cast")}:</strong> ${cast || "-"}</p>
      </div>
    </div>
    ${trailer ? `<iframe class="trailer-frame" src="https://www.youtube.com/embed/${trailer.key}" allowfullscreen></iframe>` : `<p style="margin-top:16px; color:var(--text-muted);">${t("noTrailer")}</p>`}
  `;
  document.getElementById("movieModal").classList.add("open");
}

function closeModal() {
  openMovieId = null;
  document.getElementById("movieModal").classList.remove("open");
}
document.getElementById("modalClose").onclick = closeModal;
document.getElementById("movieModal").onclick = (e) => { if (e.target.id === "movieModal") closeModal(); };

// Event Listeners
document.querySelectorAll(".toggle-btn").forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll(".toggle-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    loadTrending(btn.dataset.time);
  };
});

function doSearch() {
  const q = document.getElementById("searchInput").value.trim();
  if (!q) return;
  catalogState = { type: "search", q };
  loadCatalog();
  document.getElementById("katalog").scrollIntoView({ behavior: "smooth" });
}
document.getElementById("searchBtn").onclick = doSearch;
document.getElementById("searchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") doSearch(); });

document.querySelectorAll("[data-genre]").forEach(link => {
  link.onclick = () => {
    catalogState = { type: "genre", genre: link.dataset.genre, name: link.textContent };
    loadCatalog();
  };
});

// Ganti bahasa -> muat ulang semua konten dengan bahasa baru
window.addEventListener("langchange", () => {
  loadHeroSlider();
  loadTrending();
  loadCatalog();
  if (openMovieId) openMovieDetail(openMovieId);
});

// Init
loadHeroSlider();
loadTrending("day");
loadCatalog();
