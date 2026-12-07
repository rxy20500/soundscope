import { SEARCH_PAGE_SIZE, searchTracks } from './api.js';
import { getFavorites, importFavorites, toggleFavorite } from './storage.js';
import { downloadCollection, formatDuration, readCollectionFile, renderDetails, renderEmpty, renderGenres, renderLoading, renderTracks, setPlayButton, updatePlayer } from './ui.js';

const $ = (selector) => document.querySelector(selector);
const elements = {
  searchForm: $('#search-form'), searchInput: $('#search-input'), searchClear: $('#search-clear'),
  results: $('#results'), resultsTitle: $('#results-title'), resultsCount: $('#results-count'),
  resultsCaption: $('#results-caption'), status: $('#status-message'), genre: $('#genre-filter'), sort: $('#sort-select'),
  favoritesToggle: $('#favorites-toggle'), favoritesFilter: $('#favorites-filter'), favoritesCount: $('#favorites-count'),
  collectionActions: $('#collection-actions'), exportCollection: $('#export-collection'), importCollection: $('#import-collection'), collectionFile: $('#collection-file'),
  collectionNotice: $('#collection-notice'),
  viewLabel: $('#view-label'), viewButtons: [...document.querySelectorAll('.view-button')],
  dialog: $('#track-dialog'), dialogClose: $('#dialog-close'), audio: $('#audio'),
  playerTitle: $('#player-title'), playerArtist: $('#player-artist'), playerArt: $('#player-art'),
  playToggle: $('#play-toggle'), playerState: $('#player-state'), progress: $('#progress'), volume: $('#volume'),
};

const state = { tracks: [], favoritesOnly: false, genre: 'all', sort: 'relevance', view: 'grid', activeTrack: null, request: null, moreRequest: null, debounce: null, query: '', offset: 0, hasMore: false, loadingMore: false };
const favoriteIds = () => new Set(getFavorites().map((track) => Number(track.trackId)));

function currentSource() {
  if (state.favoritesOnly) {
    const query = elements.searchInput.value.trim().toLocaleLowerCase();
    return getFavorites().filter((track) => !query || `${track.trackName || ''} ${track.artistName || ''} ${track.collectionName || ''}`.toLocaleLowerCase().includes(query));
  }
  return state.tracks;
}

function sortedTracks(tracks) {
  const sorted = [...tracks];
  if (state.sort === 'recent') {
    return sorted.sort((a, b) => {
      const firstDate = Date.parse(a.releaseDate || '');
      const secondDate = Date.parse(b.releaseDate || '');
      if (!Number.isFinite(firstDate)) return Number.isFinite(secondDate) ? 1 : 0;
      if (!Number.isFinite(secondDate)) return -1;
      return secondDate - firstDate;
    });
  }
  if (state.sort === 'duration') {
    return sorted.sort((a, b) => {
      const firstDuration = a.trackTimeMillis == null ? Infinity : Number(a.trackTimeMillis);
      const secondDuration = b.trackTimeMillis == null ? Infinity : Number(b.trackTimeMillis);
      return (Number.isFinite(firstDuration) ? firstDuration : Infinity) - (Number.isFinite(secondDuration) ? secondDuration : Infinity);
    });
  }
  if (state.sort === 'title') {
    return sorted.sort((a, b) => (a.trackName || '').localeCompare(b.trackName || '', 'es', { sensitivity: 'base' }));
  }
  return sorted;
}

function refresh() {
  const source = currentSource();
  const tracks = sortedTracks(source).filter((track) => state.genre === 'all' || track.primaryGenreName === state.genre);
  renderTracks(elements.results, tracks, {
    favoriteIds: favoriteIds(),
    activeTrackId: state.activeTrack?.trackId,
    hasMore: !state.favoritesOnly && state.hasMore,
    loadingMore: state.loadingMore,
  });
  elements.resultsCount.textContent = String(tracks.length).padStart(2, '0');
  elements.resultsCaption.textContent = state.favoritesOnly ? 'COLECCIÓN PERSONAL' : 'CATÁLOGO ITUNES';
  elements.resultsTitle.childNodes[0].textContent = state.favoritesOnly ? 'Mi colección ' : 'Resultados ';
  elements.collectionActions.hidden = !state.favoritesOnly;
  renderGenres(elements.genre, source, state.genre);
  elements.favoritesCount.textContent = String(getFavorites().length);
  elements.status.textContent = `${tracks.length} ${tracks.length === 1 ? 'pista' : 'pistas'} mostradas`;
  elements.results.setAttribute('aria-busy', 'false');
  if (tracks.length === 0) {
    const isSearching = state.favoritesOnly || elements.searchInput.value.trim();
    renderEmpty(elements.results, state.favoritesOnly ? 'Tu colección está vacía.' : isSearching ? 'No hay pistas para mostrar.' : 'Busca algo para empezar.', state.favoritesOnly ? 'Guarda pistas con el icono de corazón y aparecerán aquí.' : isSearching ? 'Prueba otro término o cambia los filtros.' : 'Escribe el nombre de un artista, canción o álbum.', {
      hasMore: !state.favoritesOnly && state.hasMore,
      loadingMore: state.loadingMore,
    });
  }
}

async function runSearch() {
  const query = elements.searchInput.value.trim();
  elements.searchClear.hidden = !query;
  if (state.request) state.request.abort();
  state.request = null;
  if (state.moreRequest) state.moreRequest.abort();
  state.moreRequest = null;
  state.loadingMore = false;
  if (state.favoritesOnly) {
    state.genre = 'all';
    refresh();
    return;
  }
  if (!query) {
    state.tracks = [];
    state.query = '';
    state.offset = 0;
    state.hasMore = false;
    state.genre = 'all';
    refresh();
    return;
  }

  state.tracks = [];
  state.query = query;
  state.offset = 0;
  state.hasMore = false;
  state.genre = 'all';
  const controller = new AbortController();
  state.request = controller;
  elements.results.setAttribute('aria-busy', 'true');
  elements.resultsCount.textContent = '··';
  elements.resultsCaption.textContent = 'BUSCANDO';
  renderLoading(elements.results);
  try {
    const tracks = await searchTracks(query, { signal: controller.signal, offset: 0 });
    if (controller.signal.aborted) return;
    state.tracks = tracks;
    state.offset = tracks.length;
    state.hasMore = tracks.length === SEARCH_PAGE_SIZE;
    refresh();
    if (tracks.length === 0) renderEmpty(elements.results, 'Sin resultados.', 'Prueba con otro artista, título o álbum.');
  } catch (error) {
    if (error.name === 'AbortError') return;
    elements.results.setAttribute('aria-busy', 'false');
    elements.resultsCaption.textContent = 'ERROR DE CONEXIÓN';
    renderEmpty(elements.results, 'No se pudo cargar el catálogo.', error.message || 'Comprueba tu conexión e inténtalo de nuevo.');
  } finally {
    if (state.request === controller) state.request = null;
  }
}

async function loadMore() {
  const query = elements.searchInput.value.trim();
  if (!query || state.favoritesOnly || !state.hasMore || state.loadingMore) return;
  if (query !== state.query) {
    window.clearTimeout(state.debounce);
    runSearch();
    return;
  }

  const controller = new AbortController();
  state.moreRequest = controller;
  state.loadingMore = true;
  refresh();
  let loadError = '';
  try {
    const tracks = await searchTracks(query, { signal: controller.signal, offset: state.offset });
    if (controller.signal.aborted) return;
    const knownIds = new Set(state.tracks.map((track) => Number(track.trackId)));
    const additions = tracks.filter((track) => {
      const trackId = Number(track.trackId);
      if (!Number.isFinite(trackId) || knownIds.has(trackId)) return false;
      knownIds.add(trackId);
      return true;
    });
    state.tracks.push(...additions);
    state.offset += tracks.length;
    state.hasMore = tracks.length === SEARCH_PAGE_SIZE;
  } catch (error) {
    if (error.name !== 'AbortError') loadError = error.message || 'No se pudieron cargar más resultados.';
  } finally {
    if (state.moreRequest === controller) {
      state.moreRequest = null;
      state.loadingMore = false;
      refresh();
      if (loadError) elements.status.textContent = loadError;
    }
  }
}

function scheduleSearch() {
  window.clearTimeout(state.debounce);
  state.debounce = window.setTimeout(runSearch, 400);
}

function findTrack(id) {
  return [...state.tracks, ...getFavorites()].find((track) => Number(track.trackId) === Number(id));
}

async function playTrack(track) {
  if (!track?.previewUrl) return;
  const isSameTrack = Number(state.activeTrack?.trackId) === Number(track.trackId);
  if (isSameTrack && !elements.audio.paused) {
    elements.audio.pause();
    setPlayButton(elements.playToggle, false);
    refresh();
    return;
  }
  if (!isSameTrack) {
    state.activeTrack = track;
    elements.audio.src = track.previewUrl;
    updatePlayer(track, { title: elements.playerTitle, artist: elements.playerArtist, art: elements.playerArt, play: elements.playToggle, progress: elements.progress, state: elements.playerState });
  }
  try {
    await elements.audio.play();
    setPlayButton(elements.playToggle, true);
    refresh();
  } catch {
    elements.status.textContent = 'El audio de vista previa no está disponible en este momento.';
  }
}

function setView(view) {
  state.view = view;
  elements.results.classList.toggle('is-list', view === 'list');
  elements.viewLabel.textContent = state.favoritesOnly ? 'COLECCIÓN' : 'EXPLORAR';
  elements.viewButtons.forEach((button) => {
    const selected = button.dataset.view === view;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

elements.searchForm.addEventListener('submit', (event) => { event.preventDefault(); window.clearTimeout(state.debounce); runSearch(); });
elements.searchInput.addEventListener('input', scheduleSearch);
elements.searchClear.addEventListener('click', () => { elements.searchInput.value = ''; elements.searchInput.focus(); runSearch(); });
elements.genre.addEventListener('change', () => { state.genre = elements.genre.value; refresh(); });
elements.sort.addEventListener('change', () => { state.sort = elements.sort.value; refresh(); });
elements.viewButtons.forEach((button) => button.addEventListener('click', () => { setView(button.dataset.view); }));

function toggleFavoritesView() {
  state.favoritesOnly = !state.favoritesOnly;
  $('#search-nav').classList.toggle('is-current', !state.favoritesOnly);
  if (state.favoritesOnly) $('#search-nav').removeAttribute('aria-current');
  else $('#search-nav').setAttribute('aria-current', 'page');
  elements.favoritesToggle.classList.toggle('is-current', state.favoritesOnly);
  elements.favoritesToggle.setAttribute('aria-pressed', String(state.favoritesOnly));
  elements.favoritesFilter.classList.toggle('is-active', state.favoritesOnly);
  elements.favoritesFilter.setAttribute('aria-pressed', String(state.favoritesOnly));
  elements.viewLabel.textContent = state.favoritesOnly ? 'COLECCIÓN' : 'EXPLORAR';
  refresh();
}
elements.favoritesToggle.addEventListener('click', toggleFavoritesView);
elements.favoritesFilter.addEventListener('click', () => { if (!state.favoritesOnly) toggleFavoritesView(); else toggleFavoritesView(); });
$('#search-nav').addEventListener('click', () => {
  if (state.favoritesOnly) toggleFavoritesView();
  elements.searchInput.focus();
});

elements.results.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'load-more') {
    loadMore();
    return;
  }
  const card = button.closest('[data-track-id]');
  const track = card && findTrack(card.dataset.trackId);
  if (!track) return;
  if (button.dataset.action === 'play') playTrack(track);
  if (button.dataset.action === 'favorite') {
    const result = toggleFavorite(track);
    if (!result.persisted) elements.status.textContent = 'No se pudo guardar la colección en este navegador.';
    refresh();
  }
  if (button.dataset.action === 'details') {
    const index = currentSource().findIndex((item) => Number(item.trackId) === Number(track.trackId));
    renderDetails(elements.dialog, track, Math.max(index, 0));
  }
});

elements.dialogClose.addEventListener('click', () => elements.dialog.close());
elements.dialog.addEventListener('click', (event) => { if (event.target === elements.dialog) elements.dialog.close(); });
elements.dialog.addEventListener('click', (event) => {
  const button = event.target.closest('[data-search-term]');
  if (!button) return;
  elements.dialog.close();
  if (state.favoritesOnly) toggleFavoritesView();
  elements.searchInput.value = button.dataset.searchTerm;
  window.clearTimeout(state.debounce);
  runSearch();
});
elements.playToggle.addEventListener('click', () => {
  if (!state.activeTrack) return;
  if (elements.audio.paused) playTrack(state.activeTrack);
  else elements.audio.pause();
});
elements.audio.addEventListener('play', () => setPlayButton(elements.playToggle, true));
elements.audio.addEventListener('pause', () => { setPlayButton(elements.playToggle, false); refresh(); });
elements.audio.addEventListener('ended', () => { setPlayButton(elements.playToggle, false); elements.progress.value = '0'; refresh(); });
elements.audio.addEventListener('timeupdate', () => {
  const duration = elements.audio.duration || 30;
  elements.progress.max = String(duration);
  elements.progress.value = String(elements.audio.currentTime || 0);
  elements.playerState.textContent = `${formatDuration(elements.audio.currentTime * 1000)} / ${formatDuration(duration * 1000)}`;
});
elements.progress.addEventListener('input', () => { if (Number.isFinite(elements.audio.duration)) elements.audio.currentTime = Number(elements.progress.value); });
elements.volume.addEventListener('input', () => { elements.audio.volume = Number(elements.volume.value); });
elements.audio.volume = Number(elements.volume.value);

elements.exportCollection.addEventListener('click', () => downloadCollection(getFavorites()));
elements.importCollection.addEventListener('click', () => elements.collectionFile.click());
elements.collectionFile.addEventListener('change', async () => {
  const [file] = elements.collectionFile.files || [];
  if (!file) return;
  elements.collectionNotice.hidden = true;
  try {
    const result = importFavorites(await readCollectionFile(file));
    if (!result.valid) throw new Error('El archivo no contiene una colección válida de pistas.');
    if (!result.persisted) throw new Error('No se pudo guardar la colección en este navegador.');
    refresh();
    const message = `${result.imported} ${result.imported === 1 ? 'pista importada' : 'pistas importadas'} a la colección.`;
    elements.status.textContent = message;
    elements.collectionNotice.textContent = message;
    elements.collectionNotice.classList.remove('is-error');
    elements.collectionNotice.hidden = false;
  } catch (error) {
    const message = error.message || 'No se pudo importar el archivo JSON.';
    elements.status.textContent = message;
    elements.collectionNotice.textContent = message;
    elements.collectionNotice.classList.add('is-error');
    elements.collectionNotice.hidden = false;
  } finally {
    elements.collectionFile.value = '';
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && elements.dialog.open) {
    event.preventDefault();
    elements.dialog.close();
    return;
  }

  const activeElement = document.activeElement;
  if (activeElement?.closest('input, select, textarea, [contenteditable="true"]')) return;

  if ((event.code === 'Space' || event.key === ' ') && !event.repeat && state.activeTrack) {
    if (activeElement?.closest('button, a')) return;
    event.preventDefault();
    if (elements.audio.paused) playTrack(state.activeTrack);
    else elements.audio.pause();
    return;
  }

  const searchShortcut = (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey)
    || ((event.ctrlKey || event.metaKey) && event.key.toLocaleLowerCase() === 'k' && !event.altKey);
  if (searchShortcut) {
    event.preventDefault();
    elements.searchInput.focus();
    elements.searchInput.select();
  }
});

setView('grid');
refresh();
elements.searchInput.value = 'Radiohead';
runSearch();