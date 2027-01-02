// What the pages need when HOPRMS runs on AWS Lambda. Load it in <head> after address.js and before the other scripts.
//   - Every call of api/... goes to HOPRMS_ADDRESS, because the pages can also be on the website.
//   - Every call of api/... gets the user's token from the user management, as "token" in its JSON.
//     Without a token, or when the server refuses it (answer 401), it asks for the username and the
//     password, then repeats the request, so nothing that was typed on the page is lost.
//   - class LiveEvents, used like EventSource: a Lambda function cannot keep a connection open, so
//     it asks for new events every few seconds.
(function () {
  const KEY = "hoprms.token"; // in localStorage, for all tabs of this browser
  const fetchAnywhere = window.fetch.bind(window);
  const send = (url, options) => fetchAnywhere(new URL(url, new URL(HOPRMS_ADDRESS, location.href)), options);
  let signingIn = null; // one dialog for all requests that wait for it

  window.fetch = async (url, options = {}) => {
    if (!String(url).startsWith("api/")) return fetchAnywhere(url, options);
    // Before anybody types a password, which would go to the wrong server.
    if (!HOPRMS_ADDRESS) throw new Error("HOPRMS is not available yet.");
    while (true) {
      if (!localStorage.getItem(KEY)) {
        signingIn = signingIn || signIn().finally(() => { signingIn = null; });
        await signingIn;
      }
      const token = localStorage.getItem(KEY);
      const response = await send(url, withToken(options, token));
      if (response.status !== 401) return response;
      // Not when another tab has signed in again meanwhile.
      if (localStorage.getItem(KEY) === token) localStorage.removeItem(KEY);
    }
  };

  // Browsers cannot send JSON with GET, so such a request goes as POST and says that it only reads.
  function withToken(options, token) {
    const reads = !options.method || options.method === "GET";
    const headers = { ...options.headers, "Content-Type": "application/json" };
    if (reads) headers["X-HTTP-Method-Override"] = "GET";
    const values = options.body ? JSON.parse(options.body) : {};
    return { ...options, method: reads ? "POST" : options.method, headers, body: JSON.stringify({ ...values, token }) };
  }

  window.signOut = () => {
    localStorage.removeItem(KEY);
    localStorage.removeItem("hoprms.user"); // the name that was chosen, see user-bar.js
    location.href = "hoprms.html";
  };

  // Shows the dialog until there is a token.
  async function signIn() {
    if (!document.body) await new Promise(done => document.addEventListener("DOMContentLoaded", done));
    const dialog = document.createElement("dialog");
    dialog.style.cssText = `margin: auto; border: none; border-radius: 12px; padding: 1.5rem; width: min(380px, 94vw);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25); color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;`;
    const label = "display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.9rem; color: #64748b;";
    const field = "padding: 0.6rem 0.75rem; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 1rem;";
    dialog.innerHTML = `
      <form style="display: flex; flex-direction: column; gap: 0.9rem;">
        <h3 style="font-size: 1.15rem; margin: 0;">HOPRMS — Outpatient System</h3>
        <label style="${label}">Username
          <input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false" style="${field}"></label>
        <label style="${label}">Password
          <input name="password" type="password" required autocomplete="current-password" style="${field}"></label>
        <div role="alert" style="color: #991b1b; font-size: 0.85rem;" hidden></div>
        <button style="padding: 0.6rem 1rem; border-radius: 8px; border: none; background: #0f766e; color: #fff;
          font-size: 0.95rem; font-weight: 600; cursor: pointer;">Sign in</button>
      </form>`;
    const form = dialog.querySelector("form");
    const { username, password } = form.elements;
    const error = dialog.querySelector("[role=alert]");
    const button = dialog.querySelector("button");
    dialog.addEventListener("cancel", event => event.preventDefault()); // Esc: the page is useless without it
    document.body.append(dialog);
    dialog.showModal();

    let otherTab;
    await new Promise(done => {
      otherTab = event => { if (event.key === KEY && event.newValue) done(); };
      window.addEventListener("storage", otherTab);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        button.disabled = true;
        error.hidden = true;
        error.textContent = "";
        try {
          const response = await send("api/sign-in", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username: username.value.trim(), password: password.value })
          });
          const body = await response.json().catch(() => ({}));
          if (response.ok) {
            localStorage.setItem(KEY, body.token);
            return done();
          }
          error.textContent = body.error
            || (response.status === 429 ? "Too many attempts. Please wait a moment." : `Request failed (${response.status})`);
          password.select();
        } catch (e) {
          error.textContent = "The server is not reachable.";
        } finally {
          button.disabled = false;
          error.hidden = !error.textContent;
        }
      });
    });
    window.removeEventListener("storage", otherTab);
    dialog.close();
    dialog.remove();
  }
  const SECONDS_VISIBLE = 4;
  const SECONDS_HIDDEN = 15; // another tab is in front

  window.LiveEvents = class extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.last = null; // number of the last event seen
      this.connected = false;
      this.onopen = this.onerror = null;
      this.addEventListener("open", e => this.onopen && this.onopen(e));
      this.addEventListener("error", e => this.onerror && this.onerror(e));
      document.addEventListener("visibilitychange", () => { if (!document.hidden) this.ask(); });
      this.ask();
    }

    async ask() {
      if (this.asking) return;
      this.asking = true;
      clearTimeout(this.timer);
      try {
        const response = await fetch(this.last === null ? this.url : `${this.url}?after=${this.last}`);
        if (!response.ok) throw new Error(`Request failed (${response.status})`);
        const answer = await response.json();
        // Too much was missed: "error" and "open" again make the page load its data again.
        if (answer.missed) this.disconnected();
        this.last = answer.last;
        if (!this.connected) {
          this.connected = true;
          this.dispatchEvent(new Event("open"));
        }
        for (const e of answer.events) this.dispatchEvent(new MessageEvent(e.event, { data: JSON.stringify(e.data) }));
      } catch (e) {
        this.disconnected();
      } finally {
        this.asking = false;
        this.timer = setTimeout(() => this.ask(), 1000 * (document.hidden ? SECONDS_HIDDEN : SECONDS_VISIBLE));
      }
    }

    disconnected() {
      this.connected = false;
      this.dispatchEvent(new Event("error"));
    }
  };
})();
