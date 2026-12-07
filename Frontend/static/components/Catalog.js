const PAGE_SIZE = 20;
const EARLIEST_MOVIE_YEAR = 1888;
const CAROUSEL_PAGE_SIZE = 12;
const GENRE_SECTIONS = [
  { title: "Acción", genre: "Action" },
  { title: "Aventura", genre: "Adventure" },
  { title: "Animación", genre: "Animation" },
  { title: "Comedia", genre: "Comedy" },
  { title: "Drama", genre: "Drama" },
  { title: "Ciencia ficción", genre: "Sci-Fi" },
  { title: "Suspenso", genre: "Thriller" },
];

const MovieCarousel = {
  components: { MovieCard: window.MovieCard },
  props: {
    title: { type: String, required: true },
    movies: { type: Array, default: () => [] },
    favorites: { type: Array, default: () => [] },
    subtitle: { type: String, default: "" },
    emptyMessage: { type: String, default: "" },
    interactive: { type: Boolean, default: true },
    rows: { type: Number, default: 1 },
  },
  emits: ["select-movie", "toggle-favorite"],
  methods: {
    scrollMovies(direction) {
      const carousel = this.$refs.carousel;
      if (carousel) carousel.scrollBy({ left: direction * carousel.clientWidth * 0.8, behavior: "smooth" });
    },
  },
  template: `
    <section v-if="movies.length || emptyMessage" class="movie-shelf" :aria-label="title">
      <div class="movie-shelf-header">
        <div><h2>{{ title }}</h2><p v-if="subtitle" class="shelf-subtitle">{{ subtitle }}</p></div>
        <div v-if="movies.length > 1" class="carousel-controls" :aria-label="'Controles de ' + title">
          <button class="carousel-control" type="button" :aria-label="'Películas anteriores: ' + title" @click="scrollMovies(-1)">←</button>
          <button class="carousel-control" type="button" :aria-label="'Películas siguientes: ' + title" @click="scrollMovies(1)">→</button>
        </div>
      </div>
      <div v-if="movies.length" ref="carousel" class="movie-carousel" :class="{ 'movie-carousel-multirow': rows > 1 }" role="region" :aria-label="'Carrusel: ' + title" tabindex="0">
        <div class="movie-grid" :class="{ 'movie-grid-multirow': rows > 1 }" aria-live="polite">
          <MovieCard v-for="movie in movies" :key="movie.id" :movie="movie" :is-favorite="favorites.includes(movie.id)" :interactive="interactive"
            @select="$emit('select-movie', $event)" @toggle-favorite="$emit('toggle-favorite', $event)" />
        </div>
      </div>
      <p v-else class="empty-carousel">{{ emptyMessage }}</p>
    </section>
  `,
};

window.Catalog = {
  components: { MovieCarousel },
  props: { authRevision: { type: Number, default: 0 } },
  emits: ["select-movie"],
  data: () => ({
    movies: [], favorites: [], favoriteMovies: [], myContent: [],
    trendingMovies: [], recommendedMovies: [], genreRows: GENRE_SECTIONS.map((section) => ({ ...section, movies: [] })),
    isAuthenticated: false, personalLoading: false, personalError: "", personalRequestId: 0,
    skip: 0, loading: false, hasMore: false, error: "", query: "", genre: "", sort: "rating", catalogRequestId: 0,
    minRating: 0, releaseYear: "", earliestMovieYear: EARLIEST_MOVIE_YEAR, currentYear: new Date().getFullYear(), showExtraFilters: false,
  }),
  computed: {
    hasActiveFilters() {
      return Boolean(
        this.query.trim()
        || this.genre
        || this.releaseYear
        || this.minRating > 0
        || this.sort !== "rating"
      );
    },
    ratingLabel() { return this.minRating ? `${this.minRating}+ rating` : "Cualquier rating"; },
    yearError() {
      if (!this.releaseYear) return "";
      const year = Number(this.releaseYear);
      if (!Number.isInteger(year)) return "Ingresa un año entero.";
      if (year < EARLIEST_MOVIE_YEAR) return `El año no puede ser anterior a ${EARLIEST_MOVIE_YEAR}.`;
      if (year > this.currentYear) return `El año no puede ser posterior a ${this.currentYear}.`;
      return "";
    },
  },
  methods: {
    async fetchMovies(filters = {}) {
      const params = new URLSearchParams({ limit: CAROUSEL_PAGE_SIZE, skip: 0 });
      Object.entries(filters).forEach(([key, value]) => params.set(key, String(value)));
      return request(`${API_URL}?${params}`);
    },
    filters() {
      const params = new URLSearchParams({ limit: PAGE_SIZE, skip: this.skip });
      if (this.query.trim()) params.set("q", this.query.trim());
      if (this.genre) params.set("genre", this.genre);
      if (this.releaseYear) params.set("release_year", this.releaseYear);
      if (this.minRating > 0) params.set("min_rating", this.minRating);
      params.set("sort_by", this.sort === "rating" ? "average_rating" : this.sort === "newest" ? "release_year" : "title");
      params.set("descending", String(this.sort !== "title"));
      return params;
    },
    async loadHighlights() {
      try {
        const [trending, recommended, ...genres] = await Promise.all([
          this.fetchMovies({ sort_by: "release_year", descending: true }),
          this.fetchMovies({ sort_by: "average_rating", descending: true }),
          ...GENRE_SECTIONS.map(({ genre }) => this.fetchMovies({
            genre,
            sort_by: "average_rating",
            descending: true,
          })),
        ]);
        this.trendingMovies = trending;
        this.recommendedMovies = recommended;
        this.genreRows = GENRE_SECTIONS.map((section, index) => ({
          ...section,
          movies: genres[index],
        }));
      } catch (error) {
        this.error = "No se pudieron cargar los carruseles del catálogo.";
        console.error(error);
      }
    },
    async load(reset = false) {
      if (this.yearError) {
        if (reset) {
          this.catalogRequestId++;
          this.loading = false;
        }
        return;
      }
      if (reset && !this.hasActiveFilters) {
        this.catalogRequestId++;
        this.movies = [];
        this.skip = 0;
        this.hasMore = false;
        this.loading = false;
        this.error = "";
        return;
      }
      if (this.loading && !reset) return;
      if (reset) {
        this.skip = 0;
        this.movies = [];
        this.hasMore = true;
      }
      const requestId = ++this.catalogRequestId;
      this.loading = true; this.error = "";
      try {
        const page = await request(`${API_URL}?${this.filters()}`);
        if (requestId !== this.catalogRequestId) return;
        page.forEach((movie) => this.movies.push(movie));
        this.skip += page.length; this.hasMore = page.length === PAGE_SIZE;
      } catch (error) {
        if (requestId !== this.catalogRequestId) return;
        this.error = "No se pudo cargar el catálogo. Verifica que la API esté activa.";
        console.error(error);
      } finally {
        if (requestId === this.catalogRequestId) this.loading = false;
      }
    },
    async loadPersonalCollections() {
      const requestId = ++this.personalRequestId;
      if (!localStorage.getItem(TOKEN_KEY)) {
        this.personalLoading = false;
        this.clearPersonalCollections();
        return;
      }
      this.isAuthenticated = false;
      this.favorites = [];
      this.favoriteMovies = [];
      this.myContent = [];
      this.personalLoading = true;
      this.personalError = "";
      try {
        await request(`${API_BASE_URL}/users/me`, { headers: authHeaders() });
        if (requestId !== this.personalRequestId) return;
        this.isAuthenticated = true;
        const [favorites, rents, purchases] = await Promise.all([
          request(`${API_BASE_URL}/favorites/me`, { headers: authHeaders() }),
          request(`${API_BASE_URL}/rents/me`, { headers: authHeaders() }),
          request(`${API_BASE_URL}/purchases/me`, { headers: authHeaders() }),
        ]);
        if (requestId !== this.personalRequestId) return;
        this.favorites = favorites.map((favorite) => favorite.movie_id);
        this.favoriteMovies = favorites.map((favorite) => ({
          id: favorite.movie_id,
          title: favorite.movie_title,
          poster_url: favorite.poster_url,
          meta_label: "En tu lista",
        }));
        const dateLabel = (value) => new Date(value).toLocaleDateString("es-MX", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });
        this.myContent = [
          ...rents.map((rent) => ({
            id: rent.movie_id,
            title: rent.movie_title,
            poster_url: rent.poster_url,
            meta_label: rent.returned_at ? "Renta finalizada" : `Renta hasta ${dateLabel(rent.due_at)}`,
            content_date: rent.rented_at,
          })),
          ...purchases.map((purchase) => ({
            id: purchase.movie_id,
            title: purchase.movie_title,
            poster_url: purchase.poster_url,
            meta_label: `Comprada el ${dateLabel(purchase.bought_at)}`,
            content_date: purchase.bought_at,
          })),
        ].sort((a, b) => new Date(b.content_date) - new Date(a.content_date));
      } catch (error) {
        if (requestId !== this.personalRequestId) return;
        if (error.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          this.clearPersonalCollections();
          return;
        }
        this.isAuthenticated = Boolean(localStorage.getItem(TOKEN_KEY));
        this.personalError = "No se pudo cargar tu contenido. Vuelve a iniciar sesión.";
        console.error(error);
      } finally {
        if (requestId === this.personalRequestId) this.personalLoading = false;
      }
    },
    clearPersonalCollections() {
      this.isAuthenticated = false;
      this.favorites = [];
      this.favoriteMovies = [];
      this.myContent = [];
      this.personalError = "";
    },
    async toggleFavorite(movie) {
      if (!this.isAuthenticated) {
        this.error = "Inicia sesión para guardar favoritos.";
        return;
      }
      const saved = this.favorites.includes(movie.id);
      try {
        if (saved) {
          await request(`${API_BASE_URL}/favorites/${movie.id}`, {
            method: "DELETE",
            headers: authHeaders(),
          });
          this.favorites = this.favorites.filter((id) => id !== movie.id);
          this.favoriteMovies = this.favoriteMovies.filter((favorite) => favorite.id !== movie.id);
        } else {
          const favorite = await request(`${API_BASE_URL}/favorites/${movie.id}`, {
            method: "POST",
            headers: authHeaders(),
          });
          this.favorites = this.favorites.concat(favorite.movie_id);
          this.favoriteMovies = [{
            id: favorite.movie_id,
            title: favorite.movie_title,
            poster_url: favorite.poster_url,
            meta_label: "En tu lista",
          }, ...this.favoriteMovies];
        }
      } catch (error) { this.error = error.message; }
    },
    debounceLoad() {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.load(true), 350);
    },
  },
  watch: {
    authRevision() { this.loadPersonalCollections(); },
  },
  mounted() {
    if (this.hasActiveFilters) this.load(true);
    this.loadHighlights();
    this.loadPersonalCollections();
  },
  template: `
    <section class="catalog-section" id="discover" aria-labelledby="discover-title">
      <div class="section-heading"><div><p class="eyebrow">Santos TV · Películas</p><h1 id="discover-title">Catálogo de películas</h1>
        <p class="catalog-subtitle">Busca por título o filtra por género, año y calificación.</p></div>
      </div>
      <form id="movie-filters" class="filter-bar" @submit.prevent="load(true)">
        <label class="search-field"><span class="search-icon" aria-hidden="true">⌕</span><input v-model="query" type="search" placeholder="Buscar película" autocomplete="off" @input="debounceLoad"></label>
        <label class="select-field"><span class="sr-only">Género</span><select v-model="genre" @change="load(true)">
          <option value="">Todos los géneros</option><option value="Action">Acción</option><option value="Adventure">Aventura</option><option value="Animation">Animación</option><option value="Comedy">Comedia</option><option value="Crime">Crimen</option><option value="Drama">Drama</option><option value="Fantasy">Fantasía</option><option value="Horror">Terror</option><option value="Romance">Romance</option><option value="Sci-Fi">Ciencia ficción</option><option value="Thriller">Suspenso</option>
        </select></label>
        <label class="select-field sort-field"><span class="sr-only">Ordenar</span><select v-model="sort" @change="load(true)">
          <option value="rating">Mejor valoradas</option><option value="newest">Más nuevas</option><option value="title">Título A-Z</option>
        </select></label>
        <button class="filter-toggle" type="button" @click="showExtraFilters = !showExtraFilters">Más filtros <span>＋</span></button>
      </form>
      <div v-if="showExtraFilters" class="extra-filters">
        <label>Rating mínima <input v-model.number="minRating" type="range" min="0" max="10" step="0.5" @change="load(true)"></label>
        <output>{{ ratingLabel }}</output>
        <div class="year-filter">
          <label class="year-field" for="release-year">Año</label>
          <input id="release-year" v-model="releaseYear" type="number" :min="earliestMovieYear" :max="currentYear" step="1" placeholder="p. ej. 1999" :aria-invalid="Boolean(yearError)" :aria-describedby="yearError ? 'year-error' : null" @change="load(true)">
          <p v-if="yearError" id="year-error" class="field-error" role="alert">{{ yearError }}</p>
        </div>
      </div>
      <p class="status-message" :class="{ error }" role="status">{{ error || (loading && !movies.length ? "Cargando películas..." : "") }}</p>
      <MovieCarousel v-if="hasActiveFilters" title="Resultados" :subtitle="loading ? 'Buscando...' : movies.length + ' resultados'" :movies="movies" :favorites="favorites" :rows="3"
        :empty-message="loading ? 'Buscando películas...' : 'No encontramos películas con esos filtros.'"
        @select-movie="$emit('select-movie', $event)" @toggle-favorite="toggleFavorite" />
      <template v-if="isAuthenticated">
        <p v-if="personalError" class="status-message error" role="alert">{{ personalError }}</p>
        <MovieCarousel title="Mi lista de favoritos" subtitle="Películas guardadas para después" :movies="favoriteMovies" :favorites="favorites"
          :empty-message="personalLoading ? 'Cargando tus favoritos...' : 'Todavía no has guardado favoritos.'"
          @select-movie="$emit('select-movie', $event)" @toggle-favorite="toggleFavorite" />
        <MovieCarousel title="Mi contenido" subtitle="Tus rentas y compras" :movies="myContent" :favorites="favorites" :interactive="false"
          :empty-message="personalLoading ? 'Cargando tu contenido...' : 'Aún no tienes películas rentadas o compradas.'"
          @toggle-favorite="toggleFavorite" />
      </template>
      <MovieCarousel title="Tendencias" subtitle="Estrenos y películas más recientes" :movies="trendingMovies" :favorites="favorites"
        @select-movie="$emit('select-movie', $event)" @toggle-favorite="toggleFavorite" />
      <MovieCarousel title="Recomendadas" subtitle="Las mejor calificadas" :movies="recommendedMovies" :favorites="favorites"
        @select-movie="$emit('select-movie', $event)" @toggle-favorite="toggleFavorite" />
      <MovieCarousel v-for="row in genreRows" :key="row.genre" :title="row.title" :movies="row.movies" :favorites="favorites"
        @select-movie="$emit('select-movie', $event)" @toggle-favorite="toggleFavorite" />
      <button v-if="hasMore && movies.length" class="button button-outline load-more" type="button" @click="load()">Cargar más</button>
    </section>
  `,
};
