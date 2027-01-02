// Account manager's page: performance, packages, price lists, staff and users.
//   GET   /api/manager/performance?from=&to=        the figures
//   GET   /api/services, /api/price-lists           services and packages, and the further price lists
//   POST/PATCH /api/services, /api/manager/packages, /api/manager/price-lists
//   GET   /api/manager/staff, POST/PATCH /api/manager/doctors and /api/manager/staff
//   GET/POST/PUT /api/manager/users, POST .../remove, .../password and .../confirm   who may use HOPRMS, and as what
//   GET   /api/manager/balance                      the money on the manager's account at 3A's Tec
// The server allows all this only to users with the role "manager".

if (!window.HOPRMS.user || window.HOPRMS.role !== "manager") {
  location.replace("hoprms.html");
  throw new Error("Not the manager's application");
}

const ROLE_LABELS = { doctor: "Doctor", assistant: "Assistant", accountant: "Accountant", manager: "Account manager" };
const $ = id => document.getElementById(id);

const state = { services: [], lists: [], users: [], doctors: [], report: null, lines: [], editing: null, asked: null };

// ---------- Helpers ----------

async function api(path, method, body) {
  const response = await fetch(path, {
    method,
    headers: window.HOPRMS.headers(),
    body: body && JSON.stringify(body)
  });
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(answer.error || `Request failed (${response.status})`);
  return answer;
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

function showError(message, box = $("error")) {
  box.textContent = message;
  box.hidden = !message;
}

// Amounts are added in fils (1/1000 JOD) as whole numbers, so nothing is lost to rounding.
const fils = amount => Math.round(Number(amount) * 1000);
const plain = f => (f / 1000).toFixed(f % 10 === 0 ? 2 : 3);
const jod = f => `${(f / 1000).toLocaleString("en", { minimumFractionDigits: f % 10 === 0 ? 2 : 3 })} JOD`;
const isAmount = text => /^\d{1,6}(\.\d{1,3})?$/.test(text);
// Keeps a name's writing direction to itself, see acc.js.
const own = name => `\u2068${name}\u2069`;

const cell = (text, className = "") => el("td", { textContent: text, className, dir: className ? "" : "auto" });
const emptyRow = (columns, text) => el("tr", {}, [el("td", { colSpan: columns, className: "muted", textContent: text })]);

for (const dialog of document.querySelectorAll("dialog")) {
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
}

function open(dialog) {
  showError("", $(dialog).querySelector(".error-banner"));
  $(dialog).showModal();
}

// Does the work when the dialog's form is sent, with its buttons disabled. Shows an error inside it, else closes it.
function onSave(dialog, work) {
  $(dialog).querySelector("form").addEventListener("submit", async event => {
    event.preventDefault();
    const buttons = [...$(dialog).querySelectorAll("button")];
    const error = $(dialog).querySelector(".error-banner");
    showError("", error);
    buttons.forEach(b => { b.disabled = true; });
    try {
      await work();
      $(dialog).close();
    } catch (err) {
      showError(err.message, error);
    } finally {
      buttons.forEach(b => { b.disabled = false; });
    }
  });
}

// ---------- Performance ----------

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function choosePeriod() {
  const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const days = {
    30: [new Date(y, m, d - 29), now],
    month: [new Date(y, m, 1), now],
    lastMonth: [new Date(y, m - 1, 1), new Date(y, m, 0)],
    year: [new Date(y, 0, 1), now],
    lastYear: [new Date(y - 1, 0, 1), new Date(y - 1, 11, 31)]
  }[$("period").value];
  if (!days) return;
  $("from").value = iso(days[0]);
  $("to").value = iso(days[1]);
}

let reportNumber = 0;

async function loadPerformance() {
  const from = $("from").value, to = $("to").value;
  if (!from || !to) return; // a date is being typed
  const mine = ++reportNumber;
  const report = await api(`api/manager/performance?from=${from}&to=${to}`);
  if (mine !== reportNumber) return; // the dates were changed meanwhile
  state.report = report;
  renderPerformance();
}

// "before: 120, +12%"
function compare(now, before, format) {
  const change = before > 0 ? `, ${now >= before ? "+" : "−"}${Math.abs(Math.round((now - before) * 100 / before))}%` : "";
  return `before: ${format(before)}${change}`;
}

function renderPerformance() {
  const { current: c, previous: p, doctors, services, methods } = state.report;
  const count = n => n.toLocaleString("en");
  const missed = r => r.completed + r.no_show ? r.no_show / (r.completed + r.no_show) : 0;
  const percent = x => `${(x * 100).toFixed(1)}%`;
  const figure = (label, value, small) => el("li", {}, [el("strong", { textContent: label }), value, el("small", { textContent: small })]);
  $("figures").replaceChildren(
    figure("Completed visits", count(c.completed), compare(c.completed, p.completed, count)),
    figure("Patients seen", count(c.patients), compare(c.patients, p.patients, count)),
    figure("Billed", jod(fils(c.billed)), compare(fils(c.billed), fils(p.billed), jod)),
    figure("Patients paid", jod(fils(c.collected)), `cash ${plain(fils(methods.cash))}, CliQ ${plain(fils(methods.cliq))}, card ${plain(fils(methods.card))}`),
    figure("Patients still owe", jod(fils(c.pending)), compare(fils(c.pending), fils(p.pending), jod)),
    figure("Share of insurers", jod(fils(c.insurance)), compare(fils(c.insurance), fils(p.insurance), jod)),
    figure("Did not come", percent(missed(c)), `${count(c.no_show)} visits; before: ${percent(missed(p))}`),
    figure("Completed, not billed yet", count(c.unbilled), `cancelled: ${count(c.cancelled)}; still open: ${count(c.upcoming + c.checked_in + c.in_clinic)}`));
  $("figuresNote").textContent = `All amounts belong to the visits from ${c.from} to ${c.to}, whenever they were paid. “Before” is ${p.from} to ${p.to}. `
    + "HOPRMS does not record whether insurers have paid their share.";

  renderCharts();
  $("seriesUnit").textContent = state.report.unit === "month" ? "Month" : "Day";
  $("seriesRows").replaceChildren(...state.report.series.map(s => el("tr", {}, [
    cell(periodName(s.start)), cell(count(s.completed), "number"), cell(jod(fils(s.billed)), "number")])));

  $("doctorRows").replaceChildren(...doctors.map(d => el("tr", {}, [cell(d.name),
    ...[d.completed, d.no_show, d.cancelled, d.unbilled].map(n => cell(count(n), "number")),
    ...[d.billed, d.collected, d.pending].map(a => cell(jod(fils(a)), "number"))])));

  $("serviceRows").replaceChildren(...services.map(s => {
    const name = cell(s.name);
    if (s.package) name.append(el("span", { className: "tag", textContent: "Package" }));
    return el("tr", {}, [name, cell(count(s.qty), "number"), cell(jod(fils(s.billed)), "number"),
      cell(fils(c.billed) ? percent(fils(s.billed) / fils(c.billed)) : "–", "number")]);
  }));
  if (services.length === 0) $("serviceRows").append(emptyRow(4, "Nothing was billed in this period."));
}

function periodName(start) {
  const date = new Date(`${start}T00:00`);
  return state.report.unit === "month" ? date.toLocaleDateString("en", { month: "short", year: "numeric" })
    : date.toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" });
}

function renderCharts() {
  const each = state.report.unit === "month" ? "month" : "day";
  $("billedTitle").textContent = `Billed for each ${each} (JOD)`;
  $("visitsTitle").textContent = `Completed visits for each ${each}`;
  columns($("billedChart"), s => fils(s.billed) / 1000, v => jod(Math.round(v * 1000)));
  columns($("visitsChart"), s => s.completed, v => `${v} ${v === 1 ? "visit" : "visits"}`);
}

const compact = v => v >= 10000 ? `${v / 1000}K` : v.toLocaleString("en");

// Steps of 1, 2 or 5 (times 10, 100...), so that about four lines reach the largest value.
function step(max) {
  const size = 10 ** Math.floor(Math.log10(max / 4));
  return Math.max(1, [1, 2, 5, 10].map(n => n * size).find(s => s * 4 >= max));
}

function columns(box, value, format) {
  const series = state.report.series;
  const width = box.clientWidth, height = box.clientHeight;
  if (!width) return; // not visible
  const svg = (tag, attributes, text = "") => {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const name in attributes) node.setAttribute(name, attributes[name]);
    node.textContent = text;
    return node;
  };
  const values = series.map(value);
  const max = Math.max(...values);
  const lines = step(max || 4), top = Math.max(lines, Math.ceil(max / lines) * lines);
  const left = 44, bottom = height - 20, full = bottom - 20; // room for the number on the highest column
  const y = v => bottom - v / top * full;
  const slot = (width - left) / series.length;
  const bar = Math.max(1, Math.min(24, slot - 2));

  const root = svg("svg", { width, height, role: "img", "aria-label": `${box.parentElement.querySelector("figcaption").textContent}. The same as a table is below.` });
  for (let v = 0; v <= top; v += lines) {
    root.append(svg("line", { class: "grid", x1: left, x2: width, y1: y(v), y2: y(v) }),
      svg("text", { x: left - 6, y: y(v) + 4, "text-anchor": "end" }, compact(v)));
  }
  const every = Math.ceil(series.length / Math.max(1, Math.floor((width - left) / 58)));
  const highest = values.indexOf(max);
  series.forEach((s, n) => {
    const x = left + slot * n, middle = x + slot / 2, v = values[n];
    const area = svg("rect", { class: "slot", x, y: 0, width: slot, height: bottom });
    area.addEventListener("pointermove", event => showTooltip(event, `${periodName(s.start)}: ${format(v)}`));
    area.addEventListener("pointerleave", () => { $("tooltip").hidden = true; });
    root.append(area);
    if (v > 0) {
      const h = Math.max(1, v / top * full), r = Math.min(4, bar / 2, h);
      root.append(svg("path", { class: "bar", "pointer-events": "none",
        d: `M${middle - bar / 2},${bottom} v${r - h} q0,${-r} ${r},${-r} h${bar - 2 * r} q${r},0 ${r},${r} v${h - r} z` }));
      if (n === highest) {
        const label = svg("text", { class: "top", y: y(v) - 5, "text-anchor": "middle", "pointer-events": "none" }, compact(Math.round(v)));
        label.setAttribute("x", Math.min(Math.max(middle, left + 16), width - 16));
        root.append(label);
      }
    }
    if (n % every === 0) {
      const date = new Date(`${s.start}T00:00`);
      const text = date.toLocaleDateString("en", state.report.unit === "month" ? { month: "short" } : { day: "numeric", month: "short" });
      root.append(svg("text", { x: Math.min(Math.max(middle, left + 14), width - 20), y: height - 4, "text-anchor": "middle" }, text));
    }
  });
  box.replaceChildren(root);
}

function showTooltip(event, text) {
  const tip = $("tooltip");
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = `${Math.min(event.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.max(8, event.clientY - 36)}px`;
}

$("period").addEventListener("change", () => { choosePeriod(); show(); });
for (const id of ["from", "to"]) $(id).addEventListener("change", () => { $("period").value = "own"; show(); });
let resizing;
addEventListener("resize", () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => { if (state.report) renderCharts(); }, 150);
});

// ---------- Services, packages and prices ----------

async function loadPrices() {
  [state.services, state.lists] = await Promise.all([api("api/services"), api("api/price-lists")]);
}

const serviceOf = id => state.services.find(s => s.id === id);

// A field that saves its amount when it is left. "save" gets the text, and may refuse it.
function priceField(label, value, placeholder, save) {
  const input = el("input", { className: "price", value, placeholder, inputMode: "decimal", autocomplete: "off" });
  input.setAttribute("aria-label", label);
  input.addEventListener("keydown", event => { if (event.key === "Enter") input.blur(); });
  input.addEventListener("change", async () => {
    input.classList.remove("saved");
    showError(""); // not after saving: another field can have reported something meanwhile
    try {
      const text = input.value.trim();
      if (!isAmount(text) && !(placeholder && !text)) throw new Error("Enter a price like 12.50.");
      await save(text);
      value = text && plain(fils(text));
      input.classList.add("saved");
    } catch (err) {
      showError(`${label}: ${err.message}`);
    }
    input.value = value;
  });
  return input;
}

function offeredField(service) {
  const box = el("input", { type: "checkbox", checked: service.active });
  box.setAttribute("aria-label", `${service.name} is offered`);
  box.addEventListener("change", async () => {
    try {
      Object.assign(service, await api(`api/services/${service.id}`, "PATCH", { active: box.checked }));
      showError("");
    } catch (err) {
      showError(`${own(service.name)}: ${err.message}`);
    }
    box.checked = service.active;
  });
  return box;
}

async function loadPackages() {
  await loadPrices();
  const packages = state.services.filter(s => s.contents);
  $("packageRows").replaceChildren(...packages.map(p => {
    const price = el("td", { className: "number", textContent: jod(fils(p.unitPrice)) });
    const less = singly(p.contents) - fils(p.unitPrice);
    if (less > 0) price.append(el("small", { textContent: `${jod(less)} less` }));
    return el("tr", {}, [cell(p.name),
      el("td", {}, [el("ul", {}, p.contents.map(l => el("li", { dir: "auto", textContent: `${own(serviceOf(l.serviceId).name)}${l.qty > 1 ? ` × ${l.qty}` : ""}` })))]),
      cell(jod(singly(p.contents)), "number"), price, el("td", {}, [offeredField(p)]),
      el("td", {}, [el("button", { type: "button", className: "btn", textContent: "Change…", onclick: () => openPackage(p) })])]);
  }));
  if (packages.length === 0) $("packageRows").append(emptyRow(6, "No packages yet."));
}

const singly = lines => lines.reduce((sum, l) => sum + fils(serviceOf(l.serviceId).unitPrice) * l.qty, 0);
const validQty = line => Number.isInteger(line.qty) && line.qty >= 1 && line.qty <= 999;

function openPackage(p) {
  state.editing = p;
  state.lines = p ? p.contents.map(l => ({ ...l })) : [];
  $("packageTitle").textContent = p ? "Change package" : "New package";
  $("packageName").value = p ? p.name : "";
  $("packageName").disabled = !!p;
  $("packagePrice").value = p ? plain(fils(p.unitPrice)) : "";
  renderLines();
  open("packageDialog");
}

function renderLines() {
  $("packageLines").replaceChildren(...state.lines.map(line => {
    const { name, unitPrice } = serviceOf(line.serviceId);
    const qty = el("input", { type: "number", min: 1, max: 999, value: line.qty });
    qty.setAttribute("aria-label", `Quantity of ${name}`);
    qty.addEventListener("input", () => { line.qty = Number(qty.value); renderSum(); });
    const remove = el("button", { type: "button", className: "btn", textContent: "Remove", onclick: () => {
      state.lines = state.lines.filter(l => l !== line);
      renderLines();
    } });
    remove.setAttribute("aria-label", `Remove ${name}`);
    return el("div", { className: "bill-line" }, [el("span", { textContent: name, dir: "auto" }),
      el("span", { className: "muted", textContent: jod(fils(unitPrice)) }), qty, remove]);
  }));
  const free = state.services.filter(s => s.active && !s.contents && !state.lines.some(l => l.serviceId === s.id));
  $("addService").replaceChildren(el("option", { value: "", textContent: "Choose a service…" }),
    ...free.map(s => el("option", { value: s.id, textContent: `${own(s.name)} — ${jod(fils(s.unitPrice))}` })));
  renderSum();
}

function renderSum() {
  $("packageSum").textContent = state.lines.every(validQty) ? jod(singly(state.lines)) : "—";
}

function addChosenLine() {
  const id = Number($("addService").value);
  if (!id) return;
  state.lines.push({ serviceId: id, qty: 1 });
  renderLines();
}

$("addLine").addEventListener("click", addChosenLine);
$("newPackage").addEventListener("click", () => openPackage(null));

onSave("packageDialog", async () => {
  addChosenLine(); // a service that was chosen but not added yet is meant to be in the package
  const name = $("packageName").value.trim(), unitPrice = $("packagePrice").value.trim();
  if (!name) throw new Error("Enter the name of the package.");
  if (state.lines.length === 0) throw new Error("Add at least one service.");
  if (!state.lines.every(validQty)) throw new Error("Quantities must be whole numbers from 1 to 999.");
  if (!isAmount(unitPrice)) throw new Error("Enter a package price like 12.50.");
  const p = state.editing;
  if (p) {
    await api(`api/manager/packages/${p.id}`, "PATCH", { items: state.lines });
    if (fils(unitPrice) !== fils(p.unitPrice)) await api(`api/services/${p.id}`, "PATCH", { unitPrice });
  } else {
    await api("api/manager/packages", "POST", { name, unitPrice, items: state.lines });
  }
  await show();
});

async function loadPriceLists() {
  await loadPrices();
  const chosen = $("priceList").value;
  $("priceList").replaceChildren(el("option", { value: "", textContent: "Standard" }),
    ...state.lists.map(l => el("option", { value: l.id, textContent: l.active ? l.name : `${own(l.name)} (not used)` })));
  $("priceList").value = state.lists.some(l => String(l.id) === chosen) ? chosen : "";
  renderPrices();
}

const chosenList = () => state.lists.find(l => String(l.id) === $("priceList").value);

function renderPrices() {
  const list = chosenList();
  $("renameList").hidden = $("listActiveLabel").hidden = $("listPriceHead").hidden = !list;
  if (list) $("listActive").checked = list.active;
  $("listPriceHead").textContent = list ? `${own(list.name)} (JOD)` : "";
  $("priceNote").textContent = (list ? "A service without its own price here costs as much as in the standard list. " : "")
    + "A price is saved when you leave its field. Bills already made keep their prices.";
  $("priceRows").replaceChildren(...state.services.map(s => {
    const name = cell(s.name);
    if (s.contents) name.append(el("span", { className: "tag", textContent: "Package" }));
    const standard = plain(fils(s.unitPrice));
    const row = [name, el("td", { className: "number" }, [list ? standard : priceField(s.name, standard, "", async unitPrice => {
      Object.assign(s, await api(`api/services/${s.id}`, "PATCH", { unitPrice }));
    })])];
    if (list) {
      const special = list.prices[s.id];
      row.push(el("td", { className: "number" }, [priceField(s.name, special === undefined ? "" : plain(fils(special)), standard, async text => {
        Object.assign(list, await api(`api/manager/price-lists/${list.id}`, "PATCH", { prices: { [s.id]: text || null } }));
      })]));
    }
    return el("tr", {}, [...row, el("td", {}, [offeredField(s)])]);
  }));
  if (state.services.length === 0) $("priceRows").append(emptyRow(4, "No services yet."));
}

$("priceList").addEventListener("change", renderPrices);
$("listActive").addEventListener("change", async () => {
  try {
    await api(`api/manager/price-lists/${chosenList().id}`, "PATCH", { active: $("listActive").checked });
  } catch (err) {
    $("listActive").checked = chosenList().active;
    return showError(err.message);
  }
  await show();
});

// The dialog with a name; "save" gets the name and, if asked for, the price.
let saveName;
function openName(title, name, withPrice, save) {
  $("nameTitle").textContent = title;
  $("nameText").value = name;
  $("namePrice").value = "";
  $("namePriceRow").hidden = !withPrice;
  saveName = async () => {
    const text = $("nameText").value.trim(), price = $("namePrice").value.trim();
    if (!text) throw new Error("Enter a name.");
    if (withPrice && !isAmount(price)) throw new Error("Enter a price like 12.50.");
    await save(text, price);
  };
  open("nameDialog");
}
onSave("nameDialog", () => saveName());

$("newService").addEventListener("click", () => openName("New service", "", true, async (name, unitPrice) => {
  await api("api/services", "POST", { name, unitPrice });
  await show();
}));
$("newList").addEventListener("click", () => openName("New price list", "", false, async name => {
  const list = await api("api/manager/price-lists", "POST", { name });
  await show();
  $("priceList").value = list.id;
  renderPrices();
}));
$("renameList").addEventListener("click", () => openName("Rename price list", chosenList().name, false, async name => {
  await api(`api/manager/price-lists/${chosenList().id}`, "PATCH", { name });
  await show();
}));

// ---------- Doctors, assistants and accountants ----------

const doctorName = d => `Dr. ${d.firstName} ${d.lastName || ""}`.trim();
const personName = p => p.role === "doctor" ? doctorName(p) : `${p.firstName} ${p.lastName || ""}`.trim();
const personFields = [...$("personForm").querySelectorAll("input[name]")];

async function loadStaff() {
  const { doctors, staff } = await api("api/manager/staff");
  state.doctors = doctors;
  const people = [...doctors.map(d => ({ ...d, role: "doctor" })), ...staff];
  const order = p => (p.active ? 0 : 10) + ["doctor", "assistant", "accountant"].indexOf(p.role);
  people.sort((a, b) => order(a) - order(b)); // within a role it stays the order in which they were added
  $("staffRows").replaceChildren(...people.map(p => {
    const name = cell(personName(p));
    if (!p.active) name.append(el("span", { className: "tag", textContent: "Left" }));
    const doctor = doctors.find(d => d.id === p.doctorId);
    const details = p.role === "doctor" ? [p.speciality, p.department, p.booked && `${p.booked} booked ${p.booked === 1 ? "visit" : "visits"}`]
      : [p.title, doctor && `works with ${own(doctorName(doctor))}${doctor.active ? "" : " (left)"}`, p.phone && own(p.phone)];
    return el("tr", {}, [name, cell(ROLE_LABELS[p.role]), cell(details.filter(Boolean).join(" • ")),
      el("td", {}, [el("button", { type: "button", className: "btn", textContent: "Change…", onclick: () => openPerson(p) })])]);
  }));
  if (people.length === 0) $("staffRows").append(emptyRow(4, "Nobody yet."));
}

function openPerson(p) {
  state.editing = p;
  $("personTitle").textContent = p ? "Change person" : "Add person";
  $("personRole").value = p ? p.role : "doctor";
  $("personRole").disabled = !!p;
  for (const field of personFields) field.value = p && p[field.name] || "";
  const doctors = state.doctors.filter(d => d.active || p && d.id === p.doctorId);
  $("personDoctor").replaceChildren(el("option", { value: "", textContent: "Choose a doctor…" }),
    ...doctors.map(d => el("option", { value: d.id, textContent: doctorName(d) })));
  $("personDoctor").value = p && p.doctorId || "";
  $("personActive").checked = !p || p.active;
  $("personActiveRow").hidden = !p;
  renderPerson();
  open("personDialog");
}

// Shows what belongs to the chosen role, and what it means when somebody leaves.
function renderPerson() {
  const role = $("personRole").value, p = state.editing;
  for (const row of $("personForm").querySelectorAll("[data-for]")) row.hidden = !row.dataset.for.split(" ").includes(role);
  $("personLeaves").textContent = $("personActive").checked ? "" : "The name can no longer be chosen, but stays on earlier visits and payments. "
    + (role === "doctor" ? "Nothing new can be booked with this doctor. " : "")
    + (p.booked ? `Visits that are still booked: ${p.booked}. They stay booked, so an assistant must cancel them or agree on something else. ` : "")
    + "To stop the person from signing in, also remove the account under Users.";
}

$("newPerson").addEventListener("click", () => openPerson(null));
$("personRole").addEventListener("change", renderPerson);
$("personActive").addEventListener("change", renderPerson);

onSave("personDialog", async () => {
  const role = $("personRole").value, p = state.editing;
  const values = { active: $("personActive").checked };
  for (const field of personFields) if (!field.closest("[hidden]")) values[field.name] = field.value.trim();
  if (!values.firstName) throw new Error("Enter the first name.");
  if (role === "doctor" && !(values.speciality && values.department)) throw new Error("Enter the speciality and the department.");
  if (role === "assistant") {
    values.doctorId = Number($("personDoctor").value);
    if (!values.doctorId) throw new Error("Choose the doctor whom this assistant works with.");
  }
  if (role !== "doctor") values.role = role;
  const path = `api/manager/${role === "doctor" ? "doctors" : "staff"}`;
  await (p ? api(`${path}/${p.id}`, "PATCH", values) : api(path, "POST", values));
  await show();
});

// ---------- Users ----------

async function loadUsers() {
  state.users = await api("api/manager/users");
  $("userRows").replaceChildren(...state.users.map(u => {
    const action = (textContent, onclick) => el("button", { type: "button", className: "btn", textContent, onclick });
    const actions = el("div", { className: "actions" }, [action("Change…", () => openUser(u))]);
    if (!u.registered) actions.append(action("New password…", () => openPassword(u)));
    actions.append(action("Remove", () => removeUser(u)));
    return el("tr", {}, [cell(u.username), cell(u.name), cell(u.roles.map(r => ROLE_LABELS[r]).join(", ")), el("td", {}, [actions])]);
  }));
}

$("userRoles").append(...Object.entries(ROLE_LABELS).map(([role, label]) =>
  el("label", {}, [el("input", { type: "checkbox", value: role }), ` ${label}`])));
const roleBoxes = [...$("userRoles").querySelectorAll("input")];

function openUser(u) {
  state.editing = u;
  $("userTitle").textContent = u ? "Change user" : "Add user";
  $("userUsername").value = u ? u.username : "";
  $("userUsername").disabled = !!u;
  $("userName").value = u ? u.name : "";
  $("userPassword").value = "";
  for (const box of roleBoxes) {
    box.checked = !!u && u.roles.includes(box.value);
    box.disabled = !!u && box.value === "manager"; // see showUserKind
  }
  showUserKind();
  open("userDialog");
}

// A manager has an own account at 3A's Tec, with an email address and a balance. Everybody else gets a password here.
function showUserKind() {
  const u = state.editing, manager = roleBoxes.some(b => b.checked && b.value === "manager");
  $("userPasswordRow").hidden = !!u || manager;
  $("userHint").textContent = u ? "Whether somebody is an account manager cannot be changed. For that, remove the user and add the person again."
    : manager ? "An account manager needs an own account: the person first registers at www.3astec.com, and signs in here with its password. Write the username exactly as it is registered. HOPRMS cannot check this, and whoever owns that account gets in."
    : "Tell the person the username and the password. They are only for HOPRMS.";
  $("userSave").textContent = u ? "Save user" : "Send me the code";
}
$("userRoles").addEventListener("change", showUserKind);
$("newUser").addEventListener("click", () => openUser(null));

onSave("userDialog", async () => {
  const username = $("userUsername").value.trim(), name = $("userName").value.trim();
  const roles = roleBoxes.filter(b => b.checked).map(b => b.value);
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/i.test(username)) throw new Error("Enter the username: 3 to 30 letters (a to z), digits, dots, hyphens or underscores.");
  if (!state.editing && state.users.some(u => u.username.toLowerCase() === username.toLowerCase())) throw new Error("This username is already in the list.");
  if (!name) throw new Error("Enter the name of the person.");
  if (roles.length === 0) throw new Error("Choose at least one role.");
  if (state.editing) {
    await api(`api/manager/users/${username}`, "PUT", { name, roles });
    return show();
  }
  const values = { username, name, roles };
  if (!roles.includes("manager")) values.password = checkedPassword($("userPassword"));
  await askForCode("api/manager/users", values, `add ${own(name)} (${username})`);
});

// As it was typed, also with spaces.
function checkedPassword(field) {
  if (field.value.length < 8) throw new Error("The password must have at least 8 characters.");
  return field.value;
}

function openPassword(u) {
  state.editing = u;
  $("passwordTitle").textContent = `New password for ${own(u.name)} (${u.username})`;
  $("newPassword").value = "";
  open("passwordDialog");
}

onSave("passwordDialog", () => {
  const u = state.editing;
  return askForCode(`api/manager/users/${u.username}/password`, { password: checkedPassword($("newPassword")) }, `set the new password of ${own(u.name)} (${u.username})`);
});

// The server emails a code to the manager, and does nothing before it is entered.
async function askForCode(path, values, purpose) {
  const answer = await api(path, "POST", values);
  state.asked = { path, values, purpose, request: answer.request };
  $("codeText").textContent = `To ${purpose}, enter the code that was sent to ${answer.sentTo}. It works for 15 minutes.`;
  $("code").value = "";
  if (!$("codeDialog").open) open("codeDialog");
  $("code").focus();
}

$("newCode").addEventListener("click", async () => {
  const { path, values, purpose } = state.asked;
  const error = $("codeDialog").querySelector(".error-banner");
  $("newCode").disabled = true;
  showError("", error);
  try {
    await askForCode(path, values, purpose);
    $("codeText").textContent += " Only the newest code counts.";
  } catch (err) {
    showError(err.message, error);
  } finally {
    $("newCode").disabled = false;
  }
});

onSave("codeDialog", async () => {
  const code = $("code").value.trim();
  if (!code) throw new Error("Enter the code from the email.");
  await api("api/manager/users/confirm", "POST", { request: state.asked.request, code });
  await show();
});
// The password must not stay in the page.
$("codeDialog").addEventListener("close", () => { state.asked = null; });

async function removeUser(u) {
  if (!confirm(`Remove ${u.name} (${u.username})? This person can then no longer use HOPRMS, also where they are signed in now. What was recorded stays.`)) return;
  try {
    await api(`api/manager/users/${u.username}/remove`, "POST");
  } catch (err) {
    return showError(err.message);
  }
  await show();
}

// ---------- Balance ----------

// The money is on the manager's own account at 3A's Tec, and is topped up there.
async function loadBalance() {
  const text = $("balance").firstElementChild;
  try {
    const { amount, currency } = await api("api/manager/balance");
    text.textContent = `Balance of your account: ${amount} ${currency}`;
  } catch (err) {
    text.textContent = `Your balance cannot be shown: ${err.message}`;
  }
}
// After topping up in the other tab.
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadBalance(); });
loadBalance();

// ---------- Parts of the page ----------

const PARTS = { performance: loadPerformance, packages: loadPackages, prices: loadPriceLists, staff: loadStaff, users: loadUsers };

// Shows the part in the address (#users) with its latest data.
async function show() {
  const part = PARTS[location.hash.slice(1)] ? location.hash.slice(1) : "performance";
  for (const id in PARTS) $(id).hidden = id !== part;
  for (const link of document.querySelectorAll(".tabs a")) {
    if (link.hash === `#${part}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  try {
    await PARTS[part]();
    showError("");
  } catch (err) {
    showError(`Could not load this part: ${err.message}`);
  }
}

addEventListener("hashchange", show);
choosePeriod();
show();
