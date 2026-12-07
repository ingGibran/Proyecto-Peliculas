window.MovieCard = {
  props: {
    movie: { type: Object, required: true },
    isFavorite: Boolean,
    interactive: { type: Boolean, default: true },
  },
  emits: ["select", "toggle-favorite"],
  computed: {
    posterStyle() {
      const colors = ["#003b2a, #00845a", "#00533a, #38a169", "#0b5d46, #78b894", "#004d36, #1d8b63"];
      return `linear-gradient(145deg, ${colors[(this.movie.id || 0) % colors.length]})`;
    },
    rating() {
      return this.movie.average_rating ? `★ ${Number(this.movie.average_rating).toFixed(1)}` : "Sin rating";
    },
    meta() {
      if (this.movie.meta_label) return this.movie.meta_label;
      const duration = this.movie.runtime_minutes ? `${this.movie.runtime_minutes} min` : "Largometraje";
      return `${this.movie.release_year || "—"} · ${duration}`;
    },
  },
  template: `
    <article class="movie-card">
      <div class="poster" :class="{ 'poster-static': !interactive }" :style="{ background: posterStyle }" @click="interactive && $emit('select', movie)">
        <img v-if="movie.poster_url" class="poster-image" :src="movie.poster_url"
          :alt="'Portada de ' + movie.title" loading="lazy">
        <span class="poster-title">{{ movie.title }}</span>
        <button class="favorite-button" :class="{ active: isFavorite }" type="button"
          :aria-label="isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'"
          @click.stop="$emit('toggle-favorite', movie)">
          {{ isFavorite ? "★" : "☆" }}
        </button>
      </div>
      <div class="movie-info">
        <h3 class="movie-title" :title="movie.title">{{ movie.title }}</h3>
        <span class="movie-meta">{{ meta }}</span>
        <span class="rating">{{ rating }}</span>
      </div>
    </article>
  `,
};
