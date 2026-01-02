// src/trello_api.js
export function trelloUrl(path, key, token, params = {}) {
  const qs = new URLSearchParams({ key, token, ...params });
  const glue = path.includes("?") ? "&" : "?";
  return `https://api.trello.com${path}${glue}${qs.toString()}`;
}

export async function trelloGet(path, key, token, params = {}) {
  const url = trelloUrl(path, key, token, params);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Trello GET ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function trelloPost(path, key, token, params = {}) {
  const url = trelloUrl(path, key, token, params);
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error(`Trello POST ${path} failed: ${res.status} ${await res.text()}`);
  return res.json();
}
