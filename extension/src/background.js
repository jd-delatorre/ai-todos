// src/background.js (module)

import { trelloPost, trelloGet } from "./trello_api.js";
import { parseTasksFromText } from "./parser.js";

const TOKEN_STORAGE_KEY = "trello_token";
const SELECTED_BOARD_KEY = "trello_selected_board_id";
const TRELLO_KEY = "0ff5ac0bee3956878324b09b88fbf3c6"; // your Trello API Key (NOT secret)

async function parseWithAI(text, sourceUrl) {
  const res = await fetch("https://YOUR_DOMAIN.com/api/parse", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, sourceUrl })
  });

  if (!res.ok) throw new Error(`Parser API failed: ${res.status} ${await res.text()}`);
  return res.json(); // { listName, cards: [{title, description}] }
}


// ----- tiny promisify helpers -----
function tabsCreate(createProps) {
  return new Promise((resolve, reject) => {
    chrome.tabs.create(createProps, (tab) => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      resolve(tab);
    });
  });
}

function tabsRemove(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabs.remove(tabId, () => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      resolve();
    });
  });
}

function storageGet(keys) {
  return new Promise((resolve) => chrome.storage.sync.get(keys, resolve));
}

function storageSet(obj) {
  return new Promise((resolve) => chrome.storage.sync.set(obj, resolve));
}

// ----- main listener -----
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    // 1) From ChatGPT: user clicked the Trello button
    if (message?.type === "CGTB_EXTRACTED_MESSAGE") {
      const { [TOKEN_STORAGE_KEY]: token } = await storageGet([TOKEN_STORAGE_KEY]);

      if (!token) {
        await startTrelloAuthTab();
        sendResponse({ ok: false, needsAuth: true });
        return;
      }

      const { [SELECTED_BOARD_KEY]: boardId } = await storageGet([SELECTED_BOARD_KEY]);
      if (!boardId) {
        await openBoardPicker();
        sendResponse({ ok: false, needsBoard: true });
        return;
      }

      // ✅ Create Trello list + cards
      const result = await createListAndCards({
        token,
        boardId,
        text: message.text,
        sourceUrl: message.url
      });

      sendResponse({ ok: true, created: result });
      return;
    }

    // 2) From trello.com token page: content script found the token
    if (message?.type === "CGTB_TRELLO_TOKEN_FOUND") {
      await storageSet({ [TOKEN_STORAGE_KEY]: message.token });
      console.log("[CGTB] Trello token saved.");

      if (sender?.tab?.id) await tabsRemove(sender.tab.id);
      await openBoardPicker();

      sendResponse({ ok: true });
      return;
    }

    sendResponse({ ok: true, ignored: true });
  })().catch((err) => {
    console.error("[CGTB background] error:", err);
    sendResponse({ ok: false, error: err?.message || String(err) });
  });

  return true;
});

async function createListAndCards({ token, boardId, text, sourceUrl }) {
  const extracted = await parseWithAI(text, sourceUrl);

  const cards = extracted.cards || [];
  const listName = extracted.listName || `ChatGPT – ${formatNow()}`;

  if (!cards.length) throw new Error("AI parser returned no actionable tasks. Try asking ChatGPT to format as a task list.");

  const list = await trelloPost("/1/lists", TRELLO_KEY, token, {
    idBoard: boardId,
    name: listName,
    pos: "top"
  });

  for (const c of cards) {
    await trelloPost("/1/cards", TRELLO_KEY, token, {
      idList: list.id,
      name: c.title,
      desc: `${c.description}\n\nSource: ${sourceUrl}`
    });
  }

  const board = await trelloGet(`/1/boards/${boardId}`, TRELLO_KEY, token, { fields: "url" });
  await tabsCreate({ url: board.url, active: true });

  return { boardId, boardUrl: board.url, listId: list.id, listName, cardsCreated: cards.length };
}


function formatNow() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let h = d.getHours();
  const ampm = h >= 12 ? "pm" : "am";
  h = h % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${h}:${m}${ampm}`;
}

async function startTrelloAuthTab() {
  if (!TRELLO_KEY) throw new Error("Missing Trello API key (TRELLO_KEY) in background.js");

  const authUrl =
    "https://trello.com/1/authorize" +
    `?expiration=never` +
    `&name=${encodeURIComponent("ChatGPT→Trello MVP")}` +
    `&scope=read,write` +
    `&response_type=token` +
    `&key=${encodeURIComponent(TRELLO_KEY)}`;

  await tabsCreate({ url: authUrl, active: true });
}

async function openBoardPicker() {
  const url = chrome.runtime.getURL("src/board_picker.html");
  await tabsCreate({ url, active: true });
}
