const TOKEN_STORAGE_KEY = "trello_token";
const TRELLO_KEY = "0ff5ac0bee3956878324b09b88fbf3c6"; // same as before

const $boards = document.getElementById("boards");
const $use = document.getElementById("useBoard");
const $create = document.getElementById("createBoard");
const $newBoard = document.getElementById("newBoard");
const $status = document.getElementById("status");
const $error = document.getElementById("error");

function setStatus(s) { $status.textContent = s || ""; }
function setError(e) { $error.textContent = e || ""; }

function getToken() {
  return new Promise((resolve) => {
    chrome.storage.sync.get([TOKEN_STORAGE_KEY], (res) => resolve(res[TOKEN_STORAGE_KEY] || null));
  });
}

async function trelloGet(path, token) {
  const url = `https://api.trello.com${path}${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(TRELLO_KEY)}&token=${encodeURIComponent(token)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Trello GET failed ${res.status}: ${await res.text()}`);
  return res.json();
}

async function trelloPost(path, token, bodyParams = {}) {
  const params = new URLSearchParams({ key: TRELLO_KEY, token, ...bodyParams });
  const url = `https://api.trello.com${path}?${params.toString()}`;
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error(`Trello POST failed ${res.status}: ${await res.text()}`);
  return res.json();
}

async function loadBoards() {
  setError("");
  setStatus("Loading boards…");

  const token = await getToken();
  if (!token) {
    setStatus("");
    setError("No Trello token found. Go through Trello connect flow first.");
    return;
  }
  if (!TRELLO_KEY || TRELLO_KEY === "YOUR_TRELLO_API_KEY") {
    setStatus("");
    setError("Missing Trello API key (TRELLO_KEY) in board_picker.js");
    return;
  }

  // Get boards visible to the user (open boards only)
  const boards = await trelloGet("/1/members/me/boards?fields=name,url,closed&filter=open", token);

  $boards.innerHTML = "";
  boards
    .filter((b) => !b.closed)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((b) => {
      const opt = document.createElement("option");
      opt.value = b.id;
      opt.textContent = b.name;
      opt.dataset.url = b.url;
      $boards.appendChild(opt);
    });

  setStatus(`Loaded ${$boards.options.length} boards.`);
}

$use.addEventListener("click", async () => {
  setError("");
  const id = $boards.value;
  const url = $boards.selectedOptions[0]?.dataset?.url;

  if (!id) return setError("Select a board first.");

  // Store chosen board (so the ChatGPT button can use it next)
  chrome.storage.sync.set({ trello_selected_board_id: id }, () => {
    setStatus("Board selected. You can close this tab and click Trello again in ChatGPT.");
    if (url) window.open(url, "_blank");
  });
});

$create.addEventListener("click", async () => {
  setError("");
  setStatus("");

  const name = ($newBoard.value || "").trim();
  if (!name) return setError("Enter a board name.");

  const token = await getToken();
  if (!token) return setError("No Trello token found.");

  setStatus("Creating board…");
  const board = await trelloPost("/1/boards/", token, { name });

  chrome.storage.sync.set({ trello_selected_board_id: board.id }, () => {
    setStatus("Board created & selected. Opening it…");
    window.open(board.url, "_blank");
  });
});

// boot
loadBoards().catch((e) => setError(e?.message || String(e)));
