export async function fetchImdbSuggestions(query, signal) {
  const response = await fetch(`/api/imdb/suggest?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error(`IMDb suggestions failed (${response.status})`);
  return response.json();
}
