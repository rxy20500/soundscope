const SEARCH_ENDPOINT = 'https://itunes.apple.com/search';
export const SEARCH_PAGE_SIZE = 18;

export async function searchTracks(term, { signal, offset = 0 } = {}) {
  const query = term.trim();
  if (!query) return [];

  const params = new URLSearchParams({
    term: query,
    media: 'music',
    entity: 'song',
    limit: String(SEARCH_PAGE_SIZE),
    offset: String(Math.max(0, Math.floor(Number(offset) || 0))),
  });
  const response = await fetch(`${SEARCH_ENDPOINT}?${params.toString()}`, { signal });
  if (!response.ok) throw new Error(`La búsqueda no está disponible (${response.status}).`);

  const data = await response.json();
  if (!Array.isArray(data.results)) throw new Error('La respuesta del catálogo no tiene el formato esperado.');
  return data.results;
}