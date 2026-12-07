const STORAGE_KEY = 'soundscope.collection.v1';

function readCollection() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((track) => track && Number.isFinite(Number(track.trackId))) : [];
  } catch {
    return [];
  }
}

function writeCollection(collection) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(collection));
    return true;
  } catch {
    return false;
  }
}

export function getFavorites() {
  return readCollection();
}

export function isFavorite(trackId) {
  return readCollection().some((track) => Number(track.trackId) === Number(trackId));
}

export function toggleFavorite(track) {
  if (!track || !Number.isFinite(Number(track.trackId))) return { isFavorite: false, persisted: false };

  const collection = readCollection();
  const index = collection.findIndex((saved) => Number(saved.trackId) === Number(track.trackId));
  const shouldSave = index < 0;
  if (shouldSave) collection.unshift(track);
  else collection.splice(index, 1);

  return { isFavorite: shouldSave, persisted: writeCollection(collection) };
}

export function importFavorites(tracks) {
  const isValidTrack = (track) => track
    && typeof track === 'object'
    && !Array.isArray(track)
    && Number.isSafeInteger(Number(track.trackId))
    && Number(track.trackId) > 0
    && typeof track.trackName === 'string'
    && track.trackName.trim()
    && typeof track.artistName === 'string'
    && track.artistName.trim();

  if (!Array.isArray(tracks) || !tracks.every(isValidTrack)) {
    return { valid: false, imported: 0, persisted: false };
  }

  const collection = readCollection();
  const merged = [];
  const trackIds = new Set();
  for (const track of [...collection, ...tracks]) {
    const trackId = Number(track.trackId);
    if (trackIds.has(trackId)) continue;
    trackIds.add(trackId);
    merged.push(track);
  }

  const existingIds = new Set(collection.map((track) => Number(track.trackId)));
  const importedIds = new Set();
  let imported = 0;
  for (const track of tracks) {
    const trackId = Number(track.trackId);
    if (!existingIds.has(trackId) && !importedIds.has(trackId)) imported += 1;
    importedIds.add(trackId);
  }

  return { valid: true, imported, persisted: writeCollection(merged) };
}