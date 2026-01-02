const TOKEN_STORAGE_KEY = "trello_token";

// TODO: put your Trello API key here (same one you were using in background.js)
const TRELLO_KEY = "0ff5ac0bee3956878324b09b88fbf3c6";

const $status = document.getElementById("status");
const $debug = document.getElementById("debug");
const $btn = document.getElementById("connect");

function setStatus(msg) {
  $status.textContent = msg;
}

function showDebug(obj) {
  $debug.style.display = "block";
  $debug.textContent = typeof obj === "string" ? obj : JSON.stringify(obj, null, 2);
}

function extractTokenFromUrl(url) {
  const hash = url.split("#")[1] || "";
  const params = new URLSearchParams(hash);
  return params.get("token");
}

async function setStoredToken(token) {
  return new Promise((resolve) => chrome.storage.sync.set({ [TOKEN_STORAGE_KEY]: token }, resolve));
}

$btn.addEventListener("click", async () => {
  try {
    if (!TRELLO_KEY || TRELLO_KEY === "YOUR_TRELLO_API_KEY") {
      throw new Error("Missing Trello API key in src/auth.js");
    }

    setStatus("Opening Trello authorization…");

    const redirectUrl = chrome.identity.getRedirectURL("trello");
    const authUrl =
      "https://trello.com/1/authorize" +
      `?expiration=never` +
      `&name=${encodeURIComponent("ChatGPT→Trello MVP")}` +
      `&scope=read,write` +
      `&response_type=token` +
      `&callback_method=fragment` +
      `&key=${encodeURIComponent(TRELLO_KEY)}` +
      `&return_url=${encodeURIComponent(redirectUrl)}`;

    // Helpful if it fails to load
    console.log("[CGTB auth] authUrl:", authUrl);

    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, async (responseUrl) => {
      if (chrome.runtime.lastError) {
        setStatus("Auth failed: " + chrome.runtime.lastError.message);
        showDebug(chrome.runtime.lastError);
        return;
      }
      if (!responseUrl) {
        setStatus("Auth failed: No response URL");
        return;
      }

      const token = extractTokenFromUrl(responseUrl);
      if (!token) {
        setStatus("Auth failed: Could not extract token");
        showDebug({ responseUrl });
        return;
      }

      await setStoredToken(token);
      setStatus("Connected! You can close this tab and click Trello again in ChatGPT.");
      showDebug({ tokenSaved: true });
    });
  } catch (err) {
    setStatus("Error: " + (err?.message || String(err)));
    showDebug(err);
  }
});
