const create = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
};

export function formatDuration(milliseconds) {
  const seconds = Math.floor(Number(milliseconds) / 1000);
  if (!Number.isFinite(seconds) || seconds < 0) return '—';
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function renderLoading(container) {
  container.replaceChildren();
  for (let index = 0; index < 6; index += 1) {
    const card = create('div', 'skeleton-card');
    card.setAttribute('aria-hidden', 'true');
    for (let line = 0; line < 4; line += 1) card.append(create('div', 'skeleton-line'));
    container.append(card);
  }
}

function makeLoadMoreButton(loadingMore) {
  const button = create('button', 'load-more-button', loadingMore ? 'Cargando resultados…' : 'Cargar más resultados');
  button.type = 'button';
  button.dataset.action = 'load-more';
  button.disabled = loadingMore;
  return button;
}

export function renderEmpty(container, title, description, { hasMore = false, loadingMore = false } = {}) {
  const state = create('div', 'empty-state');
  state.append(create('strong', '', title), create('p', '', description));
  container.replaceChildren(state);
  if (hasMore) container.append(makeLoadMoreButton(loadingMore));
}

function makeCover(track, className = 'track-cover') {
  if (track.artworkUrl100) {
    const image = create('img', className);
    image.src = track.artworkUrl100.replace('100x100bb', '300x300bb');
    image.alt = `Portada de ${track.collectionName || track.trackName || 'álbum'}`;
    image.loading = 'lazy';
    image.addEventListener('error', () => image.replaceWith(create('div', `${className} track-cover-placeholder`, 'SS')), { once: true });
    return image;
  }
  return create('div', `${className} track-cover-placeholder`, 'SS');
}

function makeCard(track, index, favoriteIds, activeTrackId) {
  const card = create('article', 'track-card');
  card.dataset.trackId = String(track.trackId);
  if (Number(track.trackId) === Number(activeTrackId)) card.classList.add('is-playing');

  const main = create('div', 'track-card-main');
  main.append(makeCover(track));
  const info = create('div', 'track-info');
  const overline = create('div', 'track-overline');
  overline.append(create('span', 'track-index', String(index + 1).padStart(2, '0')));
  overline.append(create('span', 'track-year mono', track.releaseDate ? track.releaseDate.slice(0, 4) : '—'));
  const detail = create('button', 'track-title');
  detail.type = 'button';
  detail.dataset.action = 'details';
  detail.textContent = track.trackName || 'Pista sin título';
  const artist = create('div', 'track-artist', track.artistName || 'Artista desconocido');
  const album = create('div', 'track-album', track.collectionName || 'Lanzamiento sin álbum');
  info.append(overline, detail, artist, album);
  main.append(info);

  const actions = create('div', 'track-actions');
  actions.append(create('span', 'track-genre', track.primaryGenreName || 'Género sin especificar'));
  const group = create('div', 'track-action-group');
  const play = create('button', 'icon-button play-card-button', Number(track.trackId) === Number(activeTrackId) ? 'Ⅱ' : '▶');
  play.type = 'button';
  play.dataset.action = 'play';
  play.setAttribute('aria-label', `${Number(track.trackId) === Number(activeTrackId) ? 'Pausar' : 'Reproducir'} ${track.trackName || 'pista'}`);
  play.disabled = !track.previewUrl;
  const duration = create('span', 'track-duration', formatDuration(track.trackTimeMillis));
  const favorite = create('button', `icon-button favorite-button${favoriteIds.has(Number(track.trackId)) ? ' is-favorite' : ''}`, favoriteIds.has(Number(track.trackId)) ? '♥' : '♡');
  favorite.type = 'button';
  favorite.dataset.action = 'favorite';
  favorite.setAttribute('aria-label', `${favoriteIds.has(Number(track.trackId)) ? 'Quitar de' : 'Añadir a'} mi colección: ${track.trackName || 'pista'}`);
  favorite.setAttribute('aria-pressed', String(favoriteIds.has(Number(track.trackId))));
  group.append(play, duration, favorite);
  actions.append(group);
  card.append(main, actions);
  return card;
}

export function renderTracks(container, tracks, { favoriteIds = new Set(), activeTrackId = null, hasMore = false, loadingMore = false } = {}) {
  const cards = tracks.map((track, index) => makeCard(track, index, favoriteIds, activeTrackId));
  if (hasMore) {
    container.replaceChildren(...cards, makeLoadMoreButton(loadingMore));
    return;
  }
  container.replaceChildren(...cards);
}

export function renderGenres(select, tracks, selected = 'all') {
  const genres = [...new Set(tracks.map((track) => track.primaryGenreName).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  select.replaceChildren(new Option('Todos', 'all'), ...genres.map((genre) => new Option(genre, genre)));
  select.value = genres.includes(selected) ? selected : 'all';
}

export function renderDetails(dialog, track, index) {
  const title = document.querySelector('#detail-title');
  const artist = document.querySelector('#detail-artist');
  const count = document.querySelector('#detail-index');
  const grid = document.querySelector('#detail-grid');
  const link = document.querySelector('#detail-link');
  title.textContent = track.trackName || 'Pista sin título';
  artist.replaceChildren();
  if (track.artistName) {
    const artistButton = create('button', 'detail-search-button', track.artistName);
    artistButton.type = 'button';
    artistButton.dataset.searchTerm = track.artistName;
    artist.append(artistButton);
  } else {
    artist.textContent = 'Artista desconocido';
  }
  count.textContent = String(index + 1).padStart(2, '0');
  const items = [
    ['Álbum', track.collectionName || '—', false, track.collectionName],
    ['Fecha de lanzamiento', track.releaseDate ? new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(track.releaseDate)) : '—', false],
    ['Duración', formatDuration(track.trackTimeMillis), true],
    ['Género', track.primaryGenreName || '—', false],
    ['Precio / país', `${track.trackPrice == null ? '—' : new Intl.NumberFormat('es', { style: 'currency', currency: track.currency || 'USD' }).format(track.trackPrice)} · ${track.country || '—'}`, true],
    ['Artista', track.artistName || '—', false, track.artistName],
  ];
  grid.replaceChildren(...items.map(([label, value, mono, searchTerm]) => {
    const wrapper = create('div', 'detail-item');
    const term = create('dt', '', label);
    const description = create('dd', mono ? 'mono-value' : '');
    if (searchTerm) {
      const searchButton = create('button', 'detail-search-button', value);
      searchButton.type = 'button';
      searchButton.dataset.searchTerm = searchTerm;
      description.append(searchButton);
    } else {
      description.textContent = value;
    }
    wrapper.append(term, description);
    return wrapper;
  }));
  if (track.trackViewUrl) {
    link.href = track.trackViewUrl;
    link.hidden = false;
  } else {
    link.removeAttribute('href');
    link.hidden = true;
  }
  if (!dialog.open) dialog.showModal();
}

export function downloadCollection(tracks) {
  const blob = new Blob([JSON.stringify(tracks, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = create('a');
  link.href = url;
  link.download = 'soundscope-collection.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readCollectionFile(file) {
  return JSON.parse(await file.text());
}

export function updatePlayer(track, elements) {
  elements.title.textContent = track?.trackName || 'Selecciona una pista';
  elements.artist.textContent = track?.artistName || 'Vista previa de 30 segundos';
  elements.play.disabled = !track?.previewUrl;
  elements.progress.disabled = !track?.previewUrl;
  elements.progress.value = '0';
  elements.state.textContent = track ? '00:00 / 00:30' : '00:00 / 00:30';
  elements.art.replaceChildren();
  if (track?.artworkUrl100) elements.art.append(makeCover(track));
  else elements.art.append(create('span', '', 'SS'));
}

export function setPlayButton(button, isPlaying) {
  button.querySelector('.play-glyph').textContent = isPlaying ? 'Ⅱ' : '▶';
  button.setAttribute('aria-label', isPlaying ? 'Pausar' : 'Reproducir');
}