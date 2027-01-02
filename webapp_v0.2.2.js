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
function singupBox() { openBox(container => showSignup(container)); }
function loginBox() { openBox(container => showLogin(container)); }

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
// next(container, text) is what the user wanted: it is shown after the login, and also after signing up instead.
function showForm(container, html, action, next) {
	container.innerHTML = html;
	const form = container.querySelector('form');
	form.addEventListener('submit', event => {
		// Without this the browser would load the page again, with the password in its address.
		event.preventDefault();
		const entries = Object.fromEntries(new FormData(form));
		whileBusy(form, () => action(entries));
	});
	const pages = { login: showLogin, signup: showSignup, forgot: showForgot };
	form.querySelectorAll('[data-open]').forEach(button => button.addEventListener('click', () => pages[button.dataset.open](container, next)));
	form.querySelector('[autofocus]')?.focus();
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

function showSignup(container, next = goToAccount) {
	const form = showForm(container, SIGNUP_FORM, async entries => {
		const username = entries.username.trim();
		const { email, country, password } = entries;
		if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(username)) {
			throw new Error('The username must have 3 to 30 letters, digits, dots, - or _, and start with a letter or digit.');
		}
		checkNewPassword(entries);
		if (password.toLowerCase() === username.toLowerCase()) throw new Error('The password must be different from the username.');
		const { registration } = await callUsers('POST', '/register', { username, email, country, password });
		showConfirm(container, registration, email, next);
	}, next);
	COUNTRY_CODES.map(code => ({ code, name: countryName(code) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'en'))
		.forEach(country => form.elements.country.add(new Option(country.name, country.code)));
}

// Asks for the emailed code. The right code creates the account and signs in.
function showConfirm(container, registration, email, next) {
	const form = showForm(container, CONFIRM_FORM, async ({ code }) => {
		startSignIn(await callUsers('POST', '/register/confirm', { registration, code: code.trim() }), false);
		await next(container, 'Welcome! Your account has been created.');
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

function showLogin(container, next = goToAccount) {
	showForm(container, LOGIN_FORM, async ({ username, password, keep }) => {
		startSignIn(await callUsers('POST', '/login', { username: username.trim(), password }), keep === 'on');
		await next(container);
	}, next);
}

function showForgot(container, next = goToAccount) {
	showForm(container, FORGOT_FORM, async ({ email }) => {
		const { reset } = await callUsers('POST', '/password/forgot', { email });
		showReset(container, reset, email, next);
	}, next);
}

function showReset(container, reset, email, next) {
	const form = showForm(container, RESET_FORM, async entries => {
		checkNewPassword(entries);
		startSignIn(await callUsers('POST', '/password/reset', { reset, code: entries.code.trim(), password: entries.password }), false);
		await next(container, 'Your new password has been saved.');
	});
	container.querySelector('#sentTo').textContent = email;
	onResend(form, async () => { ({ reset } = await callUsers('POST', '/password/forgot', { email })); });
}


// ---- Solutions and applications ----

// The single-page web apps of this website, besides the home page. Their scripts, such as cvod.js, add them, and each
// has its own page, which page.js opens. Each has:
//   title, short      its name, and a short one for the menu
//   page              its page, such as cvod.html
//   section, text     where it is on the home page, and what it does (not for the account)
//   catalog           its name in the catalog of the user management
//   ready             false while it is not online: then it cannot be opened
//   show(area)        fills the area, and can return what to do when the user leaves
const apps = {};

// When each user last used each of them, in this browser: {"username": {"cvod": milliseconds}}.
const USES = '3astec.uses';
const savedUses = () => JSON.parse(localStorage.getItem(USES)) ?? {};

// Opens the box with the login, from which new users can sign up. After either, it closes and next() runs.
function logInFor(app, next, text = `To use ${app.title}, log in or create an account.`) {
	openBox(container => {
		showLogin(container, () => {
			container.closest('dialog').close();
			next();
		});
		showMessage(container.querySelector('form'), text, true);
	});
}

// After a login that was not for something else. The account shows the text.
const NOTICE = '3astec.notice';

function goToAccount(container, text) {
	if (text) sessionStorage.setItem(NOTICE, text);
	location.assign('account.html');
}


// ---- Parts of pages ----

function button(text, className, action) {
	const element = document.createElement('button');
	element.type = 'button';
	element.className = className;
	element.textContent = text;
	element.addEventListener('click', action);
	return element;
}

function paragraph(text) {
	const element = document.createElement('p');
	element.textContent = text;
	return element;
}

// The menu of phones: the button opens it, and choosing something closes it.
document.addEventListener('DOMContentLoaded', () => {
	const menu = document.querySelector('nav');
	document.querySelector('.mobile-menu-btn').addEventListener('click', () => menu.classList.toggle('show'));
	menu.addEventListener('click', event => {
		if (event.target.closest('a, button')) menu.classList.remove('show');
	});
});


// ---- Being signed in ----

// The refresh token is kept in the browser: until the tab is closed, or for up to 30 days when the user
// chose to stay signed in. The access token works for 48 hours and is only kept here.
const SIGN_IN = '3astec.signin';
let access = null;
let refreshing = null; // the call for a new access token, while it is on its way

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
	// A page makes several calls at once. They wait for the same new token.
	refreshing ??= callUsers('POST', '/refresh', { refreshToken }).finally(() => { refreshing = null; });
	try {
		keepAccess(await refreshing, refreshToken);
	}
	catch (error) {
		if (error.status === 401) forgetSignIn();
		throw error;
	}
	return access.token;
}

// The username, which the access token has as "sub".
async function signedInName() {
	const claims = (await accessToken()).split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
	return JSON.parse(atob(claims)).sub;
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
	// A manager's token in HOPRMS is the one of this website, which has dots. The staff of a clinic have others.
	if (localStorage.getItem('hoprms.token')?.includes('.')) {
		localStorage.removeItem('hoprms.token');
		localStorage.removeItem('hoprms.user');
	}
	// So that the pages of the account and of the applications are closed, see page.js.
	document.dispatchEvent(new Event('logged-out'));
}

// Shows the buttons for users who are signed in, or the ones for users who are not.
function showSignInState() {
	document.body.classList.toggle('signed-in', savedSignIn() !== null);
}

document.addEventListener('DOMContentLoaded', showSignInState);
// Logging in or out in another tab, or on another page before the Back button.
window.addEventListener('storage', showSignInState);
window.addEventListener('pageshow', showSignInState);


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
