// ============================================================
// Focus Tab Guardian — Content Script
// Uses Shadow DOM so the overlay is fully style-isolated
// from the host page.
// ============================================================

(function () {
  'use strict';

  let shadowHost = null; // reference to the injected shadow root host

  function removeOverlay() {
    if (shadowHost) {
      shadowHost.remove();
      shadowHost = null;
    }
  }

  function showWarningDialog(hasFocusTab) {
    removeOverlay(); // remove any stale overlay first

    shadowHost = document.createElement('div');
    shadowHost.id = 'ftg-shadow-host';
    document.documentElement.appendChild(shadowHost);

    // Attach a closed shadow root so host-page styles can't pollute the dialog
    const shadow = shadowHost.attachShadow({ mode: 'closed' });

    // ---- Styles (scoped inside shadow DOM) ----
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; }

      .ftg-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.78);
        z-index: 2147483647;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        animation: ftgFadeIn 0.2s ease;
      }

      @keyframes ftgFadeIn {
        from { opacity: 0; }
        to   { opacity: 1; }
      }

      @keyframes ftgSlideIn {
        from { transform: translateY(-28px) scale(0.96); opacity: 0; }
        to   { transform: translateY(0)     scale(1);    opacity: 1; }
      }

      .ftg-card {
        background: #0f0f1c;
        border: 1.5px solid #e94560;
        border-radius: 20px;
        padding: 36px 32px 28px;
        text-align: center;
        width: 380px;
        max-width: 92vw;
        box-shadow:
          0 0  0 1px rgba(233,69,96,0.15),
          0 24px 80px rgba(233,69,96,0.22),
          0  4px 20px rgba(0,0,0,0.6);
        animation: ftgSlideIn 0.32s cubic-bezier(0.34, 1.28, 0.64, 1);
      }

      .ftg-icon {
        font-size: 54px;
        line-height: 1;
        margin-bottom: 14px;
      }

      .ftg-title {
        color: #e94560;
        font-size: 20px;
        font-weight: 700;
        letter-spacing: 0.4px;
        margin-bottom: 10px;
      }

      .ftg-body {
        color: #8892a4;
        font-size: 14px;
        line-height: 1.6;
        margin-bottom: 28px;
      }

      .ftg-body strong {
        color: #c0c8d8;
        font-weight: 600;
      }

      .ftg-btn {
        display: block;
        width: 100%;
        padding: 13px 18px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: 600;
        cursor: pointer;
        border: none;
        transition: all 0.18s ease;
        letter-spacing: 0.25px;
      }

      .ftg-btn-return {
        background: #e94560;
        color: #fff;
        margin-bottom: 10px;
      }
      .ftg-btn-return:hover  { background: #c93354; transform: translateY(-1px); box-shadow: 0 6px 20px rgba(233,69,96,0.35); }
      .ftg-btn-return:active { transform: translateY(0); box-shadow: none; }

      .ftg-btn-continue {
        background: transparent;
        color: #4a5568;
        border: 1.5px solid #252535 !important;
      }
      .ftg-btn-continue:hover { color: #8892a4; border-color: #3a3a55 !important; }

      .ftg-btn-disabled {
        background: transparent;
        color: #3a3a55;
        border: 1.5px solid #1e1e2e !important;
        cursor: default;
      }
    `;

    // ---- Dialog markup ----
    const backdrop = document.createElement('div');
    backdrop.className = 'ftg-backdrop';

    const card = document.createElement('div');
    card.className = 'ftg-card';

    const noFocusNote = hasFocusTab
      ? ''
      : '<br><small style="color:#555;">(No recorded focus tab to return to.)</small>';

    card.innerHTML = `
      <div class="ftg-icon">🎯</div>
      <p class="ftg-title">Focus Guardian Alert</p>
      <p class="ftg-body">
        You're leaving your <strong>focus tab</strong>.<br>
        Do you want to stay focused?${noFocusNote}
      </p>
      <button class="ftg-btn ${hasFocusTab ? 'ftg-btn-return' : 'ftg-btn-disabled'}" id="ftg-return">
        ↩&nbsp; Return to Focus Tab
      </button>
      <button class="ftg-btn ftg-btn-continue" id="ftg-continue">
        Continue Anyway
      </button>
    `;

    backdrop.appendChild(card);
    shadow.appendChild(style);
    shadow.appendChild(backdrop);

    // ---- Button handlers ----
    const returnBtn   = shadow.getElementById('ftg-return');
    const continueBtn = shadow.getElementById('ftg-continue');

    if (hasFocusTab) {
      returnBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ type: 'RETURN_TO_FOCUS' }, (resp) => {
          // If the focus tab is gone by now, just close the overlay
          removeOverlay();
        });
      });
    }

    continueBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'CONTINUE_ANYWAY' });
      removeOverlay();
    });
  }

  // ---- Listen for messages from the background service worker ----
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.type === 'SHOW_WARNING') {
      showWarningDialog(!!message.lastFocusTabId);
      sendResponse({ received: true });
    }
    return true; // keep message channel open
  });

})();
