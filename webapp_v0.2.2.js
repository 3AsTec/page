// The address of the user management service. All its calls start with this.
const USERS_API = 'https://zivl7stwuh.execute-api.eu-north-1.amazonaws.com/users';

// Two-letter country codes (ISO 3166), which the service expects.
const COUNTRY_CODES = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
	+ 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR '
	+ 'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP '
	+ 'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ '
	+ 'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW '
	+ 'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ '
	+ 'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ');

const TIER_NAMES = { free: 'Free', basic: 'Basic', pro: 'Pro' };


// ---- The forms ----

const field = (name, label, attributes) =>
	`<div class="form-group"><input id="${name}" name="${name}" placeholder=" " required ${attributes}><label for="${name}">${label}</label></div>`;

const NEW_PASSWORD_FIELDS = field('password', 'Password (at least 8 characters)', 'type="password" autocomplete="new-password"')
	+ field('cpassword', 'Re-enter password', 'type="password" autocomplete="new-password"');
const CODE_FIELD = field('code', 'Code', 'type="text" inputmode="numeric" autocomplete="one-time-code" autofocus');
const MESSAGE = '<p class="form-message" role="alert"></p>';

const SIGNUP_FORM = `
	<form id="signupForm">
		<h2>Sign Up</h2>
		${field('username', 'Username', 'type="text" autocomplete="username" autocapitalize="none" spellcheck="false" autofocus')}
		${field('email', 'Email Address', 'type="email" autocomplete="email"')}
		<div class="form-group"><select id="country" name="country" required autocomplete="country"><option value=""></option></select><label for="country">Country</label></div>
		${NEW_PASSWORD_FIELDS}
		${MESSAGE}
		<button type="submit" class="btn">Create Account</button>
		<button type="button" class="link-btn" data-open="login">I already have an account</button>
	</form>`;

const CONFIRM_FORM = `
	<form id="codeForm">
		<h2>Confirm your email</h2>
		<p class="form-text">We sent a 6-digit code to <strong id="sentTo"></strong>. It works for 15 minutes. If the address is wrong, close this box and sign up again.</p>
		${CODE_FIELD}
		${MESSAGE}
		<button type="submit" class="btn">Confirm</button>
		<button type="button" class="link-btn" id="resendCode">Send a new code</button>
	</form>`;

const LOGIN_FORM = `
	<form id="loginForm">
		<h2>Login</h2>
		${field('username', 'Username or email address', 'type="text" autocomplete="username" autocapitalize="none" spellcheck="false" autofocus')}
		${field('password', 'Password', 'type="password" autocomplete="current-password"')}
		<label class="form-check"><input type="checkbox" name="keep"> Keep me signed in on this device</label>
		${MESSAGE}
		<button type="submit" class="btn">Login</button>
		<button type="button" class="link-btn" data-open="forgot">Forgot password?</button>
		<button type="button" class="link-btn" data-open="signup">Create an account</button>
	</form>`;

const FORGOT_FORM = `
	<form id="forgotForm">
		<h2>Forgot password</h2>
		<p class="form-text">Enter the email address of your account. We will send you a code to choose a new password.</p>
		${field('email', 'Email Address', 'type="email" autocomplete="email" autofocus')}
		${MESSAGE}
		<button type="submit" class="btn">Send the code</button>
		<button type="button" class="link-btn" data-open="login">Back to login</button>
	</form>`;

const RESET_FORM = `
	<form id="resetForm">
		<h2>Choose a new password</h2>
		<p class="form-text">We sent an 8-digit code to <strong id="sentTo"></strong>. It works for 15 minutes.</p>
		${CODE_FIELD}
		${NEW_PASSWORD_FIELDS}
		${MESSAGE}
		<button type="submit" class="btn">Save the password</button>
		<button type="button" class="link-btn" id="resendCode">Send a new code</button>
	</form>`;


// ---- The box ----

// Called by the buttons of the page.
function singupBox() { openBox(showSignup); }
function loginBox() { openBox(showLogin); }
function accountBox() { openBox(showAccount); }

// Opens the box and lets show(container) fill it.
function openBox(show) {
	// The browser can take a moment to remove a box that was just closed.
	document.getElementById('userBox')?.remove();
	const box = document.createElement('dialog');
	box.id = 'userBox';
	box.className = 'floating';
	box.innerHTML = '<button type="button" class="close-btn" aria-label="Close">&times;</button><div class="form-container"></div>';
	box.querySelector('.close-btn').addEventListener('click', () => box.close());
	// Removed when closed, so that no password stays in the page.
	box.addEventListener('close', () => box.remove());
	document.body.appendChild(box);
	loadBoxStyle(() => {
		if (!box.isConnected) return;
		show(box.querySelector('.form-container'));
		box.showModal();
	});
}

// Loads the style of the box the first time, then calls next, also when the style cannot be loaded.
function loadBoxStyle(next) {
	if (document.getElementById('boxStyle')) return next();
	const link = document.createElement('link');
	link.id = 'boxStyle';
	link.rel = 'stylesheet';
	link.href = 'sgnup.css';
	link.onload = link.onerror = next;
	document.head.appendChild(link);
}

// Puts a form in the box. When it is sent, action gets the entries; an error that it throws is shown.
function showForm(container, html, action) {
	container.innerHTML = html;
	const form = container.querySelector('form');
	form.addEventListener('submit', event => {
		// Without this the browser would load the page again, with the password in its address.
		event.preventDefault();
		const entries = Object.fromEntries(new FormData(form));
		whileBusy(form, () => action(entries));
	});
	const pages = { login: showLogin, signup: showSignup, forgot: showForgot };
	form.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => pages[button.dataset.open](container)));
	form.querySelector('[autofocus]').focus();
	return form;
}

// Runs an action with the buttons of the form off, so that nothing is sent twice, and shows its error.
async function whileBusy(form, action) {
	const buttons = form.querySelectorAll('button');
	showMessage(form, '');
	buttons.forEach(button => { button.disabled = true; });
	try {
		await action();
	}
	catch (error) {
		showMessage(form, error.message);
	}
	finally {
		buttons.forEach(button => { button.disabled = false; });
	}
}

function showMessage(form, text, good = false) {
	const message = form.querySelector('.form-message');
	message.textContent = text;
	message.classList.toggle('good', good);
	// The button can be far below the message.
	if (text) message.scrollIntoView({ block: 'nearest' });
}


// ---- Sign up ----

function showSignup(container) {
	const form = showForm(container, SIGNUP_FORM, async entries => {
		const username = entries.username.trim();
		const { email, country, password } = entries;
		if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(username)) {
			throw new Error('The username must have 3 to 30 letters, digits, dots, - or _, and start with a letter or digit.');
		}
		checkNewPassword(entries);
		if (password.toLowerCase() === username.toLowerCase()) throw new Error('The password must be different from the username.');
		const { registration } = await callUsers('POST', '/register', { username, email, country, password });
		showConfirm(container, registration, email);
	});
	COUNTRY_CODES.map(code => ({ code, name: countryName(code) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'en'))
		.forEach(country => form.elements.country.add(new Option(country.name, country.code)));
}

// Asks for the emailed code. The right code creates the account and signs in.
function showConfirm(container, registration, email) {
	const form = showForm(container, CONFIRM_FORM, async ({ code }) => {
		startSignIn(await callUsers('POST', '/register/confirm', { registration, code: code.trim() }), false);
		await showStart(container, 'Welcome! Your account has been created.');
	});
	container.querySelector('#sentTo').textContent = email;
	onResend(form, () => callUsers('POST', '/register/resend', { registration }));
}

function onResend(form, send) {
	form.querySelector('#resendCode').addEventListener('click', () => whileBusy(form, async () => {
		await send();
		form.elements.code.value = '';
		showMessage(form, 'A new code was sent. Use the newest one.', true);
	}));
}

// The service checks this again.
function checkNewPassword({ password, cpassword }) {
	if (password.length < 8) throw new Error('The password must have at least 8 characters.');
	if (password.length > 128) throw new Error('The password can have at most 128 characters.');
	if (password !== cpassword) throw new Error('The two passwords are not the same.');
}

function countryName(code) {
	return new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
}


// ---- Login and forgotten password ----

// After that, next(container) shows what the user wanted.
function showLogin(container, next = showStart) {
	showForm(container, LOGIN_FORM, async ({ username, password, keep }) => {
		startSignIn(await callUsers('POST', '/login', { username: username.trim(), password }), keep === 'on');
		await next(container);
	});
}

function showForgot(container) {
	showForm(container, FORGOT_FORM, async ({ email }) => {
		const { reset } = await callUsers('POST', '/password/forgot', { email });
		showReset(container, reset, email);
	});
}

function showReset(container, reset, email) {
	const form = showForm(container, RESET_FORM, async entries => {
		checkNewPassword(entries);
		startSignIn(await callUsers('POST', '/password/reset', { reset, code: entries.code.trim(), password: entries.password }), false);
		await showStart(container, 'Your new password has been saved.');
	});
	container.querySelector('#sentTo').textContent = email;
	onResend(form, async () => { ({ reset } = await callUsers('POST', '/password/forgot', { email })); });
}


// ---- My account ----

// Shows what a signed-in user sees first: the balance on paypal.html, and in the box the account.
function showStart(container, text) {
	return isPayPalPage(container) ? showBalance(container, text) : showAccount(container, text);
}

function isPayPalPage(container) { return container.id === 'topUp'; }

// Applications that open in this box instead of at their own address: the name, and the function that shows it.
// Their scripts, such as cvod.js, add them.
const appPages = {};

async function showAccount(container, greeting = '') {
	const loaded = await loadPage(container, 'My Account', greeting, async () => {
		const [account, offer] = await Promise.all([callSignedIn('GET', '/me'), callUsers('GET', '/plans')]);
		return { account, offer };
	});
	if (!loaded) return;
	const { account, offer } = loaded;

	const { tier, requestedTier } = account.subscription;
	// Users pay from their balance. Plans are shown only when there are some to buy, or the user has one.
	const hasPlans = tier !== 'free' || requestedTier || offer.tiers.some(plan => plan.tier !== 'free' && plan.price);
	const details = document.createElement('dl');
	details.className = 'account-details';
	addDetail(details, 'Username', account.username);
	addDetail(details, 'Email', account.email);
	addDetail(details, 'Country', countryName(account.country));
	addDetail(details, 'Balance', moneyText(account.balance));
	if (hasPlans) addDetail(details, 'Plan', planText(account.subscription));
	if (requestedTier) addDetail(details, 'Requested plan', TIER_NAMES[requestedTier] + ', waiting for payment');
	container.append(details,
		button('Balance and top-up', 'btn', () => location.assign('paypal.html')),
		button('Statement', 'link-btn', () => showStatement(container)));
	if (hasPlans) {
		container.append(button('Plans', 'link-btn', () => showPlans(container)),
			button('Payments for plans', 'link-btn', () => showPayments(container)));
	}
	if (account.administrator) container.append(button('Administration', 'link-btn', () => showAdministration(container)));
	container.append(heading('My applications'));

	if (account.applications.length === 0) {
		container.append(paragraph('There are no applications for you yet.'));
		return;
	}
	const list = document.createElement('ul');
	list.className = 'account-apps';
	for (const app of account.applications) {
		const link = document.createElement('a');
		link.href = app.address;
		link.textContent = app.title;
		const showApp = appPages[app.name];
		if (showApp) {
			link.href = '#' + app.name;
			link.addEventListener('click', event => {
				event.preventDefault();
				showApp(container);
			});
		}
		const item = document.createElement('li');
		item.append(link);
		if (app.description) item.append(paragraph(app.description));
		list.append(item);
	}
	container.append(list);
}

// Shows the title, loads what the page needs, and then shows the text. Returns null when it could not be loaded.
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
		if (!savedSignIn()) askToLogIn(container);
		else {
			status.textContent = [text, error.message].filter(Boolean).join(' ');
			container.append(button('Try again', 'btn', () => showStart(container)));
		}
		return null;
	}
}

// For when the sign-in has ended.
function askToLogIn(container, next) {
	showLogin(container, next);
	showMessage(container.querySelector('form'), 'Please log in again.');
}

function planText({ tier, paidUntil }) {
	return TIER_NAMES[tier] + (tier !== 'free' && paidUntil ? ', until ' + longDate(paidUntil) : '');
}

function button(text, className, action) {
	const element = document.createElement('button');
	element.type = 'button';
	element.className = className;
	element.textContent = text;
	element.addEventListener('click', action);
	return element;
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

function paragraph(text) {
	const element = document.createElement('p');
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
	container.append(button('Statement', 'link-btn', () => showStatement(container)));
	if (!isPayPalPage(container)) container.append(backButton(container));
}

function backButton(container) {
	return button(isPayPalPage(container) ? 'Back to my balance' : 'Back to my account', 'link-btn', () => showStart(container));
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
	container.append(more, backButton(container));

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


// ---- Administration ----

// Only for administrators; the service checks that for each call.
function showAdministration(container) {
	showForm(container, `
		<form>
			<h2>Administration</h2>
			${field('username', 'Username', 'type="text" autocomplete="off" autocapitalize="none" spellcheck="false" autofocus')}
			${MESSAGE}
			<button type="submit" class="btn">Show this user</button>
		</form>`, async ({ username }) => showUser(container, await callSignedIn('GET', '/admin/users/' + encodeURIComponent(username.trim()))));
	container.append(button('Keys for applications', 'link-btn', () => showAppKeys(container)),
		button('Back to my account', 'link-btn', () => showAccount(container)));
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


// ---- Plans and payment ----

// The user pays at PayPal, so no card or bank details are entered here. The service then sends the browser
// back to this page (PaymentPage in parameters.txt of usrman) with one of these words, as ?payment=completed.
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
	container.append(button('Back to my account', 'link-btn', () => showAccount(container)));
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

function showPaymentAnswer(container, { status, message }) {
	// The access token still has the old plan. The next call gets a new one.
	access = null;
	return showPaymentResult(container, status, message);
}

function showPaymentResult(container, status, message = PAYMENT_RESULTS[status]) {
	if (!savedSignIn()) {
		askToLogIn(container, () => showPaymentResult(container, status, message));
		showMessage(container.querySelector('form'), 'You are back from PayPal. Log in to see your balance and your payment.', true);
		return;
	}
	// After these the user may want to try or check again, which is done with the balance.
	const again = ['pending', 'not-charged', 'unknown'].includes(status);
	return again ? showBalance(container, message) : showStart(container, message);
}

// Fills paypal.html. PayPal sends the browser back there with ?payment=...
function showPayPalPage() {
	const entries = new URLSearchParams(location.search);
	const container = document.getElementById('topUp');
	if (!container) {
		// Applications send their users to /?top-up.
		if (entries.has('payment') || entries.has('top-up')) location.replace('paypal.html' + location.search);
		return;
	}
	// So that loading the page again does not show the result again.
	history.replaceState(null, '', location.pathname);
	const status = entries.get('payment');
	if (Object.hasOwn(PAYMENT_RESULTS, status)) showPaymentResult(container, status);
	else if (savedSignIn()) showBalance(container);
	else {
		showLogin(container);
		showMessage(container.querySelector('form'), 'Log in to see your balance and to top up.', true);
	}
}

document.addEventListener('DOMContentLoaded', showPayPalPage);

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
	container.append(list, button('Back to my account', 'link-btn', () => showAccount(container)));
}


// ---- Being signed in ----

// The refresh token is kept in the browser: until the tab is closed, or for up to 30 days when the user
// chose to stay signed in. The access token works for 48 hours and is only kept here.
const SIGN_IN = '3astec.signin';
let access = null;

function startSignIn(answer, keep) {
	forgetSignIn();
	const saved = { refreshToken: answer.refreshToken, until: Date.now() + answer.refreshExpiresIn * 1000 };
	(keep ? localStorage : sessionStorage).setItem(SIGN_IN, JSON.stringify(saved));
	keepAccess(answer, answer.refreshToken);
	showSignInState();
}

function keepAccess(answer, refreshToken) {
	access = { token: answer.accessToken, refreshToken, until: Date.now() + answer.expiresIn * 1000 };
}

function forgetSignIn() {
	access = null;
	sessionStorage.removeItem(SIGN_IN);
	localStorage.removeItem(SIGN_IN);
	showSignInState();
}

// Returns the saved sign-in, or null when nobody is signed in.
function savedSignIn() {
	const saved = JSON.parse(sessionStorage.getItem(SIGN_IN) || localStorage.getItem(SIGN_IN));
	return saved && saved.until > Date.now() ? saved : null;
}

async function accessToken() {
	const saved = savedSignIn();
	if (!saved) throw new Error('Please log in again.');
	const { refreshToken } = saved;
	// Another tab can have signed in as somebody else, so the token must belong to the saved sign-in.
	if (access && access.refreshToken === refreshToken && access.until > Date.now() + 30000) return access.token;
	try {
		keepAccess(await callUsers('POST', '/refresh', { refreshToken }), refreshToken);
	}
	catch (error) {
		if (error.status === 401) forgetSignIn();
		throw error;
	}
	return access.token;
}

// Calls the service as the user. When the access token is refused, tries once more with a new one.
async function callSignedIn(method, path, body) {
	try {
		return await callUsers(method, path, body, await accessToken());
	}
	catch (error) {
		if (error.status !== 401 || !savedSignIn()) throw error;
		access = null;
		return callUsers(method, path, body, await accessToken());
	}
}

// Called by the Log out button. This browser forgets the sign-in even when the service cannot be reached.
async function logOut() {
	try {
		await callSignedIn('POST', '/logout');
	}
	catch (error) {
		console.error('The service did not end the sign-in:', error);
	}
	forgetSignIn();
}

// Shows the buttons for users who are signed in, or the ones for users who are not.
function showSignInState() {
	document.body.classList.toggle('signed-in', savedSignIn() !== null);
}

document.addEventListener('DOMContentLoaded', showSignInState);
// Logging in or out in another tab.
window.addEventListener('storage', showSignInState);


// ---- The service ----

// Calls the service and returns its answer. Throws an error with a message for the user, and the status.
async function callUsers(method, path, body, token) {
	const headers = {};
	if (body) headers['Content-Type'] = 'application/json';
	if (token) headers.Authorization = 'Bearer ' + token;
	let response;
	try {
		response = await fetch(USERS_API + path, { method, headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(35000) });
	}
	catch (error) {
		console.error('Cannot reach the user service:', error);
		throw new Error('The service cannot be reached. Please try again later.');
	}
	if (response.status === 204) return null;
	const answer = await response.json().catch(() => null);
	if (response.ok && answer) return answer;
	const problem = new Error(answer?.error || (response.status === 429 ? 'Too many requests. Please try again in a moment.' : 'Something went wrong. Please try again later.'));
	problem.status = response.status;
	throw problem;
}
