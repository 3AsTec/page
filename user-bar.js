// Who is using the screens (picked on the start page), shared by all pages.
//   - window.HOPRMS.user / .role   for the page's own script ("doctor", "assistant", "accountant", "manager")
//   - window.HOPRMS.headers()      the X-HOPRMS-Role header to send with API calls
//   - a bar at the top of the page with "Change user", "Home" and "Sign out" (see online.js)
// Load it in <head> WITHOUT defer, so the page's script can read HOPRMS straight away.
// The choice is kept in localStorage (this browser, all tabs). It is not the login: the server allows
// only the roles that the account manager gave to the account, but it does not check the picked name.
(function () {
  const APPS = {
    doctors:     { title: "Doctors' Application",    role: "doctor" },
    assistants:  { title: "Assistants' Application", role: "assistant" },
    accounts:    { title: "Accountants' Application", role: "accountant" },
    manager:     { title: "Account Manager's Application", role: "manager" }, // no name to pick
  };
  const KEY = "hoprms.user";

  let user = null;
  try { user = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* ignore */ }
  if (user && !APPS[user.app]) user = null;

  window.HOPRMS = {
    user,
    role: user ? APPS[user.app].role : null,
    headers() { return this.role ? { "X-HOPRMS-Role": this.role } : {}; },
    signIn(app, person) { localStorage.setItem(KEY, JSON.stringify({ app, ...person })); },
    // Pages that need someone picked call this first; it returns false while leaving the page.
    requireUser() {
      if (user) return true;
      location.replace("hoprms.html");
      return false;
    },
  };

  function addBar() {
    const style = document.createElement("style");
    style.textContent = `
      .user-bar { max-width: 1000px; margin: 0 auto 1rem; display: flex; flex-wrap: wrap; gap: 0.5rem 1rem;
        align-items: center; justify-content: space-between; font-size: 0.85rem; color: #64748b;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .user-bar a { color: #0f766e; font-weight: 600; text-decoration: none; }
      .user-bar a:hover { text-decoration: underline; }
      .user-bar strong { color: #0f172a; }
      .user-bar .links { display: flex; gap: 1rem; }
      @media print { .user-bar { display: none; } }`;
    document.head.appendChild(style);

    const bar = document.createElement("div");
    bar.className = "user-bar";

    const who = document.createElement("span");
    if (user) {
      who.append(APPS[user.app].title + " • ");
      const name = document.createElement("strong");
      name.dir = "auto";
      name.textContent = user.name;
      who.append(name);
    } else {
      who.textContent = "HOPRMS — Outpatient System";
    }

    const links = document.createElement("span");
    links.className = "links";
    if (user && user.app !== "manager") {
      const change = document.createElement("a");
      change.href = "staff.html?app=" + encodeURIComponent(user.app);
      change.textContent = "Change user";
      links.append(change);
    }
    const home = document.createElement("a");
    home.href = "hoprms.html";
    home.textContent = "Home";
    links.append(home);
    const out = document.createElement("a");
    out.href = "hoprms.html";
    out.textContent = "Sign out";
    out.addEventListener("click", event => { event.preventDefault(); window.signOut(); });
    links.append(out);

    bar.append(who, links);
    document.body.prepend(bar);
  }

  if (document.body) addBar();
  else document.addEventListener("DOMContentLoaded", addBar);
})();
