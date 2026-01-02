// src/content.js

const EXT_ATTR = "data-cgtb-injected";

/**
 * Heuristic selector for "assistant" message blocks.
 * ChatGPT’s DOM changes; we’ll evolve this as needed.
 */
function findAssistantMessageNodes() {
  // Common patterns: articles, message containers, and elements with markdown content.
  // We try multiple approaches and dedupe.
  const candidates = new Set();

  // Approach A: "article" containers often represent turns/messages
  document.querySelectorAll("article").forEach((a) => candidates.add(a));

  // Approach B: markdown blocks inside messages
  document.querySelectorAll(".markdown, [data-message-author-role]").forEach((n) =>
    candidates.add(n.closest("article") || n)
  );

  return [...candidates].filter(Boolean);
}

function isLikelyAssistantMessage(node) {
  // ChatGPT often includes data-message-author-role="assistant" somewhere in the subtree
  const roleNode = node.querySelector?.('[data-message-author-role="assistant"]');
  if (roleNode) return true;

  // Fallback: many assistant messages contain .markdown
  const hasMarkdown = !!node.querySelector?.(".markdown");
  return hasMarkdown;
}

function getMessageText(node) {
  // Prefer markdown text if present; fallback to node innerText.
  const md = node.querySelector?.(".markdown");
  const text = (md ? md.innerText : node.innerText) || "";
  return text.trim();
}

function ensurePositioned(node) {
  const style = window.getComputedStyle(node);
  if (style.position === "static") {
    node.style.position = "relative";
  }
}

function findActionBar(messageNode) {
  // Try to locate the row containing the action icons by anchoring on common aria-labels.
  // These labels can vary, so we try multiple.
  const actionBtn =
    messageNode.querySelector('button[aria-label="Copy"]') ||
    messageNode.querySelector('button[aria-label*="Copy"]') ||
    messageNode.querySelector('button[aria-label*="Regenerate"]') ||
    messageNode.querySelector('button[aria-label*="Thumb"]') ||
    messageNode.querySelector('button[aria-label*="Share"]');

  if (!actionBtn) return null;

  // Usually the action bar is the immediate parent or grandparent of these buttons
  // (a flex row). Walk up a few levels to find a container with multiple buttons.
  let el = actionBtn.parentElement;
  for (let i = 0; i < 5 && el; i++) {
    const buttonCount = el.querySelectorAll?.("button").length || 0;
    if (buttonCount >= 3) return el;
    el = el.parentElement;
  }

  return actionBtn.parentElement;
}

function injectButton(messageNode) {
  if (messageNode.getAttribute(EXT_ATTR) === "1") return;

  // Only inject if we can find the action bar; otherwise we’ll fall back to bottom append.
  const actionBar = findActionBar(messageNode);

  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "cgtb-btn-inline";
  btn.textContent = "Extract to Trello";

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();

    const text = getMessageText(messageNode);

    const payload = {
      type: "CGTB_EXTRACTED_MESSAGE",
      text,
      url: window.location.href,
      extractedAt: new Date().toISOString()
    };

    console.log("[CGTB] Extracted message:", payload);
    
    chrome.runtime.sendMessage(payload, (resp) => {
      if (chrome.runtime.lastError) {
        console.warn("[CGTB] sendMessage failed:", chrome.runtime.lastError.message);
        return;
      }
      if (resp?.needsAuth) {
        console.log("[CGTB] Opened Trello auth tab. Approve, then click Trello again.");
        return;
      }
      if (resp?.needsBoard) {
        console.log("[CGTB] Opened board picker. Choose a board, then click Trello again.");
        return;
      }
      if (!resp?.ok) {
        console.warn("[CGTB] background error:", resp?.error);
        return;
      }
      console.log("[CGTB] Ready:", resp);
    });


  });

  if (actionBar) {
    // Insert it at the end of the action icons row
    actionBar.appendChild(btn);
    messageNode.setAttribute(EXT_ATTR, "1");
  } else {
    // Fallback: append at bottom if action bar not found
    messageNode.appendChild(btn);
    messageNode.setAttribute(EXT_ATTR, "1");
  }
}


function scanAndInject() {
  const nodes = findAssistantMessageNodes();
  for (const node of nodes) {
    if (isLikelyAssistantMessage(node)) injectButton(node);
  }
}

// Initial scan
scanAndInject();

// ChatGPT is a SPA; observe DOM changes and rescan.
const observer = new MutationObserver(() => {
  // Throttle by rAF so we don’t go crazy on rapid DOM mutations.
  window.requestAnimationFrame(scanAndInject);
});

observer.observe(document.documentElement, {
  childList: true,
  subtree: true
});
