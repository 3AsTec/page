// User management and payment, the web app in account.html: the dashboard, the balance with the payments, the
// profile, the plans, and the part for administrators. The part after # in the address says which one is shown.
// page.js opens this, after the login.
apps.account = {
	title: 'My Account',
	short: 'My Account',
	page: 'account.html',
	ready: true,

	// Before the login, for users who are back from PayPal.
	loginText: () => new URLSearchParams(location.search).has('payment') ? 'You are back from PayPal. Log in to see your balance and your payment.'
		: 'Log in to see your account, or create one.',

	show(area) {
		area.innerHTML = `
			<nav class="tabs" aria-label="Parts of the account">
				<a href="#dashboard">Dashboard</a>
				<a href="#payment">Payment</a>
				<a href="#profile">Profile</a>
				<a href="#admin" id="adminTab" hidden>Administration</a>
			</nav>
			<div class="account-view" id="accountView"></div>`;
		window.addEventListener('hashchange', showSection);

		const entries = new URLSearchParams(location.search);
		// PayPal sent the browser back with ?payment=... The address is made short, so that loading the page again does
		// not show the result again.
		if (entries.has('payment')) {
			history.replaceState(null, '', location.pathname + '#payment');
			notice = PAYMENT_RESULTS[entries.get('payment')] ?? '';
			// The access token still has the old plan. The next call gets a new one.
			access = null;
		}
		else {
			notice = sessionStorage.getItem(NOTICE) ?? '';
			sessionStorage.removeItem(NOTICE);
		}
		showSection();
		callSignedIn('GET', '/me').then(({ administrator }) => { document.getElementById('adminTab').hidden = !administrator; })
			.catch(error => console.warn('It is not known whether this is an administrator:', error.message));
		return () => window.removeEventListener('hashchange', showSection);
	}
};

const SECTIONS = {
	dashboard: showDashboard,
	payment: showPaymentSection,
	profile: view => showProfile(newCard(view)),
	plans: (view, text) => showPlans(newCard(view), text),
	'plan-payments': view => showPayments(newCard(view)),
	admin: view => showAdministration(newCard(view))
};

let notice = ''; // a text that the next section shows once

function showSection() {
	const asked = location.hash.slice(1);
	const name = Object.hasOwn(SECTIONS, asked) ? asked : 'dashboard';
	const view = document.getElementById('accountView');
	for (const tab of document.querySelectorAll('.tabs a')) {
		if (tab.hash === '#' + name) tab.setAttribute('aria-current', 'page');
		else tab.removeAttribute('aria-current');
	}
	const text = notice;
	notice = '';
	view.replaceChildren();
	window.scrollTo(0, 0);
	SECTIONS[name](view, text);
}

function openSection(name, text = '') {
	notice = text;
	if (location.hash === '#' + name) showSection();
	else location.hash = '#' + name;
}

function newCard(view) {
	const container = document.createElement('div');
	container.className = 'form-container contact-form';
	view.append(container);
	return container;
}


// ---- Dashboard ----

async function showDashboard(view, text) {
	const loaded = await loadPage(view, 'Dashboard', text, async () => {
		const [account, balance, statement, payments, offer] = await Promise.all([callSignedIn('GET', '/me'), callSignedIn('GET', '/me/balance'),
			callSignedIn('GET', '/me/transactions'), callSignedIn('GET', '/me/payments'), callUsers('GET', '/plans')]);
		return { account, balance, statement, payments, offer };
	});
	if (!loaded) return;
	const { account, balance, statement, payments, offer } = loaded;
	view.querySelector('h2').textContent = 'Welcome, ' + account.username;

	const cards = document.createElement('div');
	cards.className = 'status-cards';
	cards.append(balanceCard(balance), paymentCard(balance, statement.transactions, payments.payments));
	// Users pay from their balance. Plans are shown only when there are some to buy, or the user has one.
	const { tier, requestedTier } = account.subscription;
	if (tier !== 'free' || requestedTier || offer.tiers.some(plan => plan.tier !== 'free' && plan.price)) cards.append(planStatusCard(account.subscription));
	view.append(cards);

	const used = lastUses(account.username, statement.transactions);
	const inCatalog = new Set(offer.tiers.flatMap(plan => plan.addedApplications.map(app => app.name)));
	const allowed = new Set(account.applications.map(app => app.name));
	const groups = { used: [], available: [], later: [] };
	for (const [name, app] of Object.entries(apps).filter(([, app]) => app.section)) {
		// Those that are not in the catalog are open to every account.
		const included = !inCatalog.has(app.catalog) || allowed.has(app.catalog);
		const group = !app.ready ? 'later' : used[name] ? 'used' : 'available';
		groups[group].push(appCard(app, used[name], included));
	}
	addGroup(view, 'Used solutions and applications', groups.used, 'You have not used anything yet. Choose something below.');
	addGroup(view, 'Available solutions and applications', groups.available, 'You already use everything that is available.');
	if (groups.later.length > 0) addGroup(view, 'Coming soon', groups.later);
}

function statusCard(title, value, text, state = '') {
	const element = card(title);
	const line = paragraph(value);
	line.className = 'status-value ' + state;
	element.append(line, paragraph(text));
	return element;
}

function balanceCard(balance) {
	const empty = Number(balance.amount) <= 0;
	const element = statusCard('Balance', moneyText(balance), empty ? 'Top up to use what has a price.' : 'Ready to use.', empty ? 'waiting' : 'good');
	element.append(button('Top up', 'btn', () => openSection('payment')));
	return element;
}

// What came of the latest payment: for the balance, or for a plan.
function paymentCard({ openPayment, payPal }, transactions, planPayments) {
	if (openPayment && payPal) {
		const element = statusCard('Payment status', 'Not finished', 'You started a payment. If you approved it at PayPal, check it here.', 'waiting');
		element.append(button('Check my payment', 'btn', () => runAction(element, () => checkPayment(element))));
		element.insertAdjacentHTML('beforeend', MESSAGE);
		return element;
	}
	const topUp = transactions.find(({ type }) => type === 'top-up');
	const plan = planPayments.filter(({ tier }) => tier !== 'free').sort((a, b) => b.time.localeCompare(a.time))[0];
	if (!topUp && !plan) return statusCard('Payment status', 'No payments yet', 'There is nothing to pay.');
	const element = topUp && !(plan?.time > topUp.time)
		? statusCard('Payment status', 'Paid', `${moneyText(topUp)} on ${longDate(topUp.time.slice(0, 10))}. Nothing is waiting to be paid.`, 'good')
		: statusCard('Payment status', 'Paid', `${TIER_NAMES[plan.tier]} plan on ${longDate(plan.time.slice(0, 10))}. Nothing is waiting to be paid.`, 'good');
	element.append(button('See all payments', 'link-btn', () => openSection('payment')));
	return element;
}

function planStatusCard(subscription) {
	const { requestedTier } = subscription;
	const element = statusCard('Plan', planText(subscription),
		requestedTier ? `You asked for ${TIER_NAMES[requestedTier]}. It starts when your payment has arrived.` : 'Your plan now.', requestedTier ? 'waiting' : '');
	element.append(button('Plans', 'link-btn', () => openSection('plans')));
	return element;
}

// When the user last used each solution and application. page.js notes it in this browser. What was paid from the
// balance is on the statement, also when it was used on another device; its first page is enough for that.
function lastUses(username, transactions) {
	const uses = { ...savedUses()[username] };
	for (const [name, { catalog }] of Object.entries(apps)) {
		const charge = transactions.find(({ type, application }) => type === 'charge' && application === catalog);
		if (charge) uses[name] = Math.max(uses[name] ?? 0, Date.parse(charge.time));
	}
	return uses;
}

function appCard(app, lastUse, included) {
	const element = card(app.title);
	element.append(paragraph(app.text));
	if (lastUse) element.append(paragraph('Last used: ' + new Date(lastUse).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })));
	if (!app.ready) return element;
	if (!included) {
		element.append(paragraph('Not included in your plan.'), button('See the plans', 'btn', () => openSection('plans')));
		return element;
	}
	const link = document.createElement('a');
	link.className = 'btn';
	link.href = app.page;
	link.textContent = lastUse ? 'Open' : 'Use it';
	element.append(link);
	return element;
}

function addGroup(view, title, cards, emptyText) {
	view.append(heading(title));
	if (cards.length === 0) {
		view.append(paragraph(emptyText));
		return;
	}
	const list = document.createElement('div');
	list.className = 'status-cards';
	list.append(...cards);
	view.append(list);
}


// ---- Profile ----

async function showProfile(container, text = '') {
	const account = await loadPage(container, 'Profile', text, () => callSignedIn('GET', '/me'));
	if (!account) return;
	const details = document.createElement('dl');
	details.className = 'account-details';
	addDetail(details, 'Username', account.username);
	addDetail(details, 'Email', account.email);
	addDetail(details, 'Country', countryName(account.country));
	addDetail(details, 'Member since', longDate(account.created.slice(0, 10)));

	const box = document.createElement('div');
	container.append(details, box);
	const form = showForm(box, `
		<form>
			<h3>Change the password</h3>
			${field('currentPassword', 'Current password', 'type="password" autocomplete="current-password"')}
			${NEW_PASSWORD_FIELDS.replace('>Password', '>New password').replace('>Re-enter', '>Re-enter new')}
			${MESSAGE}
			<button type="submit" class="btn">Save the password</button>
		</form>`, async entries => {
		checkNewPassword(entries);
		const keep = localStorage.getItem(SIGN_IN) !== null;
		try {
			startSignIn(await callSignedIn('POST', '/me/password', { currentPassword: entries.currentPassword, newPassword: entries.password }), keep);
		}
		catch (error) {
			if (savedSignIn()) throw error;
			return askToLogIn(container);
		}
		form.reset();
		showMessage(form, 'Your new password has been saved. On other devices, you have to log in again.', true);
	});
}


// ---- Parts of the sections ----

// Shows the title, loads what the section needs, and then shows the text. Returns null when it could not be loaded.
async function loadPage(container, title, text, load) {
	container.innerHTML = '<h2></h2><p class="form-text" role="status">Loading...</p>';
	container.querySelector('h2').textContent = title;
	const status = container.querySelector('.form-text');
	try {
		const answer = await load();
		status.textContent = text;
		return answer;
	}
	catch (error) {
		// The user has gone to another section.
		if (!container.isConnected) return null;
		if (!savedSignIn()) askToLogIn(container);
		else {
			status.textContent = [text, error.message].filter(Boolean).join(' ');
			container.append(button('Try again', 'btn', () => showSection()));
		}
		return null;
	}
}

// For when the sign-in has ended.
function askToLogIn(container) {
	const card = document.createElement('div');
	card.className = 'form-container contact-form';
	document.getElementById('accountView').replaceChildren(card);
	showLogin(card, () => showSection());
	showMessage(card.querySelector('form'), 'Please log in again.');
}

function planText({ tier, paidUntil }) {
	return TIER_NAMES[tier] + (tier !== 'free' && paidUntil ? ', until ' + longDate(paidUntil) : '');
}

function addDetail(list, name, value) {
	const term = document.createElement('dt');
	term.textContent = name;
	const description = document.createElement('dd');
	description.textContent = value;
	list.append(term, description);
}

function heading(text) {
	const element = document.createElement('h3');
	element.textContent = text;
	return element;
}

function moneyText({ amount, currency }) {
	return `${amount} ${currency}`.trim();
}

// From a date such as 2027-01-31.
function longDate(day) {
	return new Date(day + 'T00:00:00Z').toLocaleDateString('en', { dateStyle: 'long', timeZone: 'UTC' });
}


// ---- Payment ----

// The balance with the top-up, beside it how it works, and below the statement.
function showPaymentSection(view, text) {
	view.innerHTML = `
		<div class="payment-content">
			<div class="form-container contact-form"></div>
			<div class="about-start">
				<h2>How it works</h2>
				<ol>
					<li><strong>Choose the amount</strong> You see your balance before you pay.</li>
					<li><strong>Pay at PayPal</strong> We send you to PayPal's own page. Your card and bank details stay there, and we never see them.</li>
					<li><strong>Come back here</strong> Your new balance is ready to use at once.</li>
				</ol>
				<p>You pay once. Nothing is charged again by itself.</p>
			</div>
			<div class="form-container contact-form"></div>
		</div>`;
	const [balance, statement] = view.querySelectorAll('.contact-form');
	showBalance(balance, text);
	showStatement(statement);
}


// ---- Administration ----

// Only for administrators; the service checks that for each call.
async function showAdministration(container) {
	showForm(container, `
		<form>
			<h2>Administration</h2>
			${field('username', 'Username', 'type="text" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus')}
			${MESSAGE}
			<button type="submit" class="btn">Show this user</button>
		</form>`, ({ username }) => openUser(container, username.trim()));
	container.append(button('Keys for applications', 'link-btn', () => showAppKeys(container)));

	const box = document.createElement('div');
	container.append(heading('All users'), box);
	box.insertAdjacentHTML('beforeend', '<ul class="account-apps"></ul>' + MESSAGE);
	let next;
	const more = button('Show more', 'btn', () => runAction(box, load));
	box.append(more);
	async function load() {
		const answer = await callSignedIn('GET', '/admin/users' + (next ? '?after=' + encodeURIComponent(next) : ''));
		next = answer.next;
		more.hidden = !next;
		box.querySelector('ul').append(...answer.users.map(user => {
			const item = document.createElement('li');
			item.append(button(user.username, 'user-btn', () => runAction(container, () => openUser(container, user.username))),
				paragraph([user.email, countryName(user.country), planText(user.subscription)].join(', ')));
			return item;
		}));
	}
	await runAction(box, load);
}

async function openUser(container, username) {
	showUser(container, await callSignedIn('GET', '/admin/users/' + encodeURIComponent(username)));
}

function showUser(container, user, text = '') {
	const form = showForm(container, `
		<form>
			<h2></h2>
			<p class="form-text"></p>
			<dl class="account-details"></dl>
			${field('amount', 'Amount (with - to take away)', 'type="text" inputmode="text" autocomplete="off" autofocus')}
			${field('note', 'Note, which the user can read', 'type="text" autocomplete="off" maxlength="200"').replace(' required', '')}
			${MESSAGE}
			<button type="submit" class="btn">Change the balance</button>
		</form>`, async ({ note }) => {
		const amount = enteredAmount(form);
		try {
			const changed = await callSignedIn('POST', `/admin/users/${encodeURIComponent(user.username)}/balance`, { amount, note });
			showUser(container, changed, `Recorded: ${amount}`);
		}
		catch (error) {
			// Without an answer, the change can have been made. Sending it again would make it twice.
			if (!error.status) throw new Error('There was no answer, so this may be recorded already. Show this user again and look at the newest changes before you repeat it.');
			throw error;
		}
	});
	form.querySelector('h2').textContent = user.username;
	form.querySelector('.form-text').textContent = text;
	const details = form.querySelector('dl');
	addDetail(details, 'Email', user.email);
	addDetail(details, 'Country', countryName(user.country));
	addDetail(details, 'Balance', moneyText(user.balance));

	const list = document.createElement('ul');
	list.className = 'account-apps';
	list.append(...user.transactions.map(transactionItem));
	container.append(button('Another user', 'link-btn', () => showAdministration(container)), heading('Newest changes'),
		user.transactions.length > 0 ? list : paragraph('There is nothing here yet.'));
}

function showAppKeys(container) {
	const form = showForm(container, `
		<form>
			<h2>Keys for applications</h2>
			<p class="form-text">With its key, the server of an application can take money from the balance of its users. A new key replaces the old one of this application at once.</p>
			${field('name', 'Application, such as cvbdr', 'type="text" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus')}
			${MESSAGE}
			<button type="submit" class="btn">Make a new key</button>
			<p class="form-text" id="appKey"></p>
		</form>`, async ({ name }) => {
		const { key } = await callSignedIn('POST', `/admin/apps/${encodeURIComponent(name.trim())}/key`);
		form.querySelector('#appKey').textContent = key;
		showMessage(form, 'Copy the key below now. It is not shown again. Never put it in a web page.', true);
	});
	container.append(button('Back', 'link-btn', () => showAdministration(container)));
}


// ---- Balance and top-up ----

// Users top up their balance, and the applications take the price of what is used from it.
async function showBalance(container, text = '') {
	const balance = await loadPage(container, 'Balance', text, () => callSignedIn('GET', '/me/balance'));
	if (!balance) return;
	const { payPal, openPayment, paymentInstructions } = balance;

	const amount = paragraph(moneyText(balance));
	amount.className = 'balance';
	container.append(amount, paragraph('The use of our solutions and applications is paid from your balance. You can top up at any time.'));
	container.insertAdjacentHTML('beforeend', MESSAGE);
	if (payPal && openPayment) container.append(unfinishedPayment(container));
	if (payPal) container.append(topUpForm(container, balance));
	if (paymentInstructions) {
		const other = card(payPal ? 'Other ways to pay' : 'Top up');
		other.append(paragraph(paymentInstructions));
		container.append(other);
	}
	if (!payPal && !paymentInstructions) container.append(paragraph('Paying with PayPal is not possible at the moment. To top up, please contact us.'));
}

const USUAL_AMOUNTS = [10, 20, 50, 100];

// Short, so that the label fits on a phone: 5 and not 5.00.
const withoutZeros = amount => amount.replace(/\.0+$/, '');

function topUpForm(container, { minimum, maximum, currency }) {
	const form = document.createElement('form');
	form.className = 'plan';
	form.innerHTML = '<h3>Top up</h3><div class="amounts"></div>' + field('amount', '', 'type="text" inputmode="decimal" autocomplete="off"')
		+ '<button type="submit" class="btn">Pay with PayPal</button>';
	form.querySelector('label').textContent = `Amount (${withoutZeros(minimum)} to ${withoutZeros(maximum)} ${currency})`;
	form.querySelector('.amounts').append(...USUAL_AMOUNTS.filter(amount => amount >= minimum && amount <= maximum)
		.map(amount => button(amount, '', () => { form.elements.amount.value = amount; })));
	form.addEventListener('submit', event => {
		event.preventDefault();
		runAction(container, () => pay(container, '/me/top-ups', { amount: enteredAmount(form) }));
	});
	return form;
}

// The service checks this again. Some people write 20,50.
function enteredAmount(form) {
	const amount = form.elements.amount.value.trim().replace(',', '.');
	if (!/^-?\d{1,9}(\.\d{1,6})?$/.test(amount)) throw new Error('Please enter an amount such as 20 or 20.50.');
	return amount;
}

function card(title) {
	const element = document.createElement('div');
	element.className = 'plan';
	element.append(heading(title));
	return element;
}

function unfinishedPayment(container) {
	const element = card('Unfinished payment');
	element.append(paragraph('You started a payment. If you approved it at PayPal, this completes it.'),
		button('Check my payment', 'btn', () => runAction(container, () => checkPayment(container))));
	return element;
}

const TRANSACTION_NAMES = { 'top-up': 'Top-up', charge: 'Use', refund: 'Given back', correction: 'Correction' };

async function showStatement(container) {
	const answer = await loadPage(container, 'Statement', '', () => callSignedIn('GET', '/me/transactions'));
	if (!answer) return;
	if (answer.transactions.length === 0) container.append(paragraph('There is nothing here yet.'));
	const list = document.createElement('ul');
	list.className = 'account-apps';
	container.append(list);
	container.insertAdjacentHTML('beforeend', MESSAGE);
	const more = button('Show more', 'btn', () => runAction(container, async () => {
		addPage(await callSignedIn('GET', '/me/transactions?after=' + encodeURIComponent(next)));
	}));
	container.append(more);

	let next;
	const addPage = page => {
		next = page.next;
		more.hidden = !next;
		list.append(...page.transactions.map(transactionItem));
	};
	addPage(answer);
}

function transactionItem({ time, type, amount, balance, currency, application, description }) {
	const item = document.createElement('li');
	item.className = 'transaction';
	const title = document.createElement('strong');
	title.textContent = [TRANSACTION_NAMES[type], application].filter(Boolean).join(': ');
	const sum = document.createElement('strong');
	sum.textContent = (amount.startsWith('-') ? '' : '+') + moneyText({ amount, currency });
	const day = new Date(time).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
	item.append(title, sum, paragraph([day, description].filter(Boolean).join(', ')), paragraph('Balance ' + balance));
	return item;
}


// ---- Plans and payment ----

// The user pays at PayPal, so no card or bank details are entered here. The service then sends the browser
// to paypal.html (PaymentPage in parameters.txt of usrman) with one of these words, as ?payment=completed, and
// that page sends it on to account.html.
const PAYMENT_RESULTS = {
	'completed': 'Your payment is complete.',
	'pending': 'PayPal is still checking your payment. Please check again later.',
	'not-charged': 'The payment was not made, so nothing was charged.',
	'refunded': 'This payment was refunded.',
	'contact-us': 'Your payment has arrived, but you already had a higher plan. Please contact us about this payment.',
	'unknown': 'We do not know yet what came of your payment. Please check it before you pay again.'
};

async function showPlans(container, text = '') {
	const loaded = await loadPage(container, 'Plans', text, async () => {
		const account = await callSignedIn('GET', '/me');
		return { account, offer: await callUsers('GET', '/plans?country=' + account.country) };
	});
	if (!loaded) return;
	const { account: { subscription }, offer } = loaded;

	container.append(paragraph('Your plan: ' + planText(subscription)));
	if (offer.payPal && subscription.openPayment) container.append(unfinishedPayment(container));
	container.insertAdjacentHTML('beforeend', MESSAGE);
	offer.tiers.filter(plan => plan.tier !== 'free').forEach(plan => container.append(planCard(container, plan, offer, subscription)));
	container.append(button('Payments for plans', 'link-btn', () => openSection('plan-payments')));
}

function planCard(container, plan, offer, subscription) {
	const { tier, title, price, addedApplications } = plan;
	const element = card(title);
	const period = offer.months === 1 ? '1 month' : offer.months + ' months';
	const priceLine = paragraph(price ? `${price} ${offer.currency} for ${period}` : 'Price on request');
	priceLine.className = 'price';
	element.append(priceLine);
	if (addedApplications.length > 0) element.append(paragraph('Adds: ' + addedApplications.map(app => app.title).join(', ')));

	const order = Object.keys(TIER_NAMES);
	const isCurrent = tier === subscription.tier;
	if (order.indexOf(tier) < order.indexOf(subscription.tier)) {
		element.append(paragraph('Included in your plan.'));
		return element;
	}
	const canPayOnline = offer.payPal && price;
	if (canPayOnline) {
		element.append(paragraph(isCurrent ? `Adds ${period} to the time you have left.`
			: subscription.tier !== 'free' ? `Starts at once and replaces the rest of your ${TIER_NAMES[subscription.tier]} plan.`
			: 'Starts at once.'));
		element.append(paragraph('You pay once. It does not renew by itself.'));
		element.append(button(isCurrent ? 'Renew with PayPal' : 'Pay with PayPal', 'btn',
			() => runAction(container, () => pay(container, '/me/payments', { tier }))));
	}
	if (subscription.requestedTier === tier) {
		element.append(paragraph('You asked for this plan. It starts when we have recorded your payment.'));
		if (offer.paymentInstructions) element.append(paragraph(offer.paymentInstructions));
	}
	else if (!canPayOnline || offer.paymentInstructions) {
		element.append(button(canPayOnline ? 'Pay another way' : isCurrent ? 'Ask to renew' : 'Ask for this plan', canPayOnline ? 'link-btn' : 'btn',
			() => runAction(container, () => askForPlan(container, tier))));
	}
	return element;
}

// Runs an action of a button in a page of the account. When the sign-in has ended, asks to log in.
function runAction(container, action) {
	return whileBusy(container, async () => {
		try {
			await action();
		}
		catch (error) {
			if (savedSignIn()) throw error;
			askToLogIn(container);
		}
	});
}

// Starts a payment for a plan or for the balance, and goes to PayPal.
async function pay(container, path, order) {
	const answer = await callSignedIn('POST', path, order);
	// An earlier payment had arrived already, so no new one was started.
	if (answer.status !== 'approve') return showPaymentAnswer(container, answer);
	const address = new URL(answer.approveUrl);
	if (address.protocol !== 'https:' || !/(^|\.)paypal\.com$/.test(address.hostname)) throw new Error('The payment page is not at PayPal, so it was not opened.');
	showMessage(container, 'Opening PayPal...', true);
	location.assign(address);
}

async function checkPayment(container) {
	return showPaymentAnswer(container, await callSignedIn('POST', '/me/payments/check'));
}

async function askForPlan(container, tier) {
	await callSignedIn('POST', '/me/subscription', { tier });
	await showPlans(container, 'We have received your request.');
}

function showPaymentAnswer(container, { message }) {
	// The access token still has the old plan. The next call gets a new one.
	access = null;
	openSection('payment', message);
}

async function showPayments(container) {
	const answer = await loadPage(container, 'Payments for plans', '', () => callSignedIn('GET', '/me/payments'));
	if (!answer) return;
	if (answer.payments.length === 0) container.append(paragraph('There are no payments yet.'));
	const list = document.createElement('ul');
	list.className = 'account-apps';
	for (const { time, recordedBy, tier, paidUntil, amount, note } of answer.payments) {
		const item = document.createElement('li');
		const title = document.createElement('strong');
		title.textContent = [longDate(time.slice(0, 10)), TIER_NAMES[tier], amount].filter(Boolean).join(' - ');
		item.append(title);
		if (paidUntil) item.append(paragraph('Paid until ' + longDate(paidUntil)));
		// Has the number of the payment at PayPal. The notes of administrators are not for the user.
		if (recordedBy === 'PayPal' && note) item.append(paragraph(note));
		list.append(item);
	}
	container.append(list, button('Back to the plans', 'link-btn', () => openSection('plans')));
}
