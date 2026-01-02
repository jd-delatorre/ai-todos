// src/trello_auth_content.js

(function () {
  const text = document.body?.innerText || "";

  // Trello token page usually contains:
  // "You have granted access ... via the token below:"
  if (!/token below/i.test(text) && !/you have granted access/i.test(text)) return;

  // Find a long token-like string
  const tokenMatch = text.match(/\b[a-zA-Z0-9]{64,}\b/);
  if (!tokenMatch) return;

  const token = tokenMatch[0];

  chrome.runtime.sendMessage({ type: "CGTB_TRELLO_TOKEN_FOUND", token }, (resp) => {
    if (chrome.runtime.lastError) {
      console.warn("[CGTB trello_auth_content] sendMessage error:", chrome.runtime.lastError.message);
      return;
    }
    console.log("[CGTB trello_auth_content] token sent:", resp);
  });
})();
