// The frame of every web app besides the home page (account.html, clinic.html, cvod.html and barcode.html): the header
// with the menu, the login for visitors, and then the web app itself, which <body data-app="..."> names.
// Load it last. The sign-in and the list "apps" are in webapp_v0.2.2.js.
{
	const name = document.body.dataset.app;
	const app = apps[name];
	document.title = `${app.title} - 3A's Tec`;
	document.body.insertAdjacentHTML('afterbegin', `
		<header>
			<div class="container">
				<div class="header-content">
					<a class="logo" href="./"><img src="logo-header.png" alt="3AsTec" width="195" height="48"></a>
					<button type="button" class="mobile-menu-btn" aria-label="Menu">☰</button>
					<nav aria-label="Menu">
						<ul></ul>
						<div class="auth-buttons signed-in-only">
							<button type="button" class="auth-btn login-btn" onclick="logOut()">Log out</button>
						</div>
					</nav>
				</div>
			</div>
		</header>
		<main class="app-view">
			<div class="app-bar"><a></a><h1></h1></div>
			<div class="app-area"></div>
		</main>`);
	const back = document.querySelector('.app-bar a');
	back.textContent = '← Home';
	back.href = './' + (app.section ? '#' + app.section : '');
	document.querySelector('.app-bar h1').textContent = app.title;

	// The account first, then the others.
	const { account, ...others } = apps;
	const menu = document.querySelector('nav ul');
	for (const each of [account, ...Object.values(others)]) {
		if (!each.ready) continue;
		const link = document.createElement('a');
		link.href = each.page;
		link.textContent = each.short;
		if (each === app) link.setAttribute('aria-current', 'page');
		const item = document.createElement('li');
		item.append(link);
		menu.append(item);
	}

	const area = document.querySelector('.app-area');
	let leave = null;

	function close() {
		leave?.();
		leave = null;
		area.replaceChildren();
	}

	// text is from signing up or from a new password.
	function open(container, text) {
		if (text) sessionStorage.setItem(NOTICE, text);
		close();
		if (!app.ready) {
			const text = paragraph(`${app.title} is not online yet. `);
			text.className = 'app-note';
			const link = document.createElement('a');
			link.href = './#contact';
			link.textContent = 'Contact us';
			text.append(link);
			area.append(text);
		}
		else if (savedSignIn()) {
			if (app.section) noteUse().catch(error => console.warn('The use was not noted:', error));
			leave = app.show(area);
		}
		else {
			const card = document.createElement('div');
			card.className = 'form-container contact-form login-card';
			area.append(card);
			showLogin(card, open);
			showMessage(card.querySelector('form'), app.loginText?.() ?? `To use ${app.title}, log in or create an account.`, true);
		}
	}

	// For the dashboard, which shows what the user has used.
	async function noteUse() {
		const user = await signedInName();
		const uses = savedUses();
		uses[user] = { ...uses[user], [name]: Date.now() };
		localStorage.setItem(USES, JSON.stringify(uses));
	}

	document.addEventListener('logged-out', () => location.assign('./'));
	// Logged out in another tab: what belongs to the user must not stay on the screen.
	window.addEventListener('storage', () => { if (leave && !savedSignIn()) open(); });
	// The camera must not stay on. With the Back button, the browser can show the page again as it was.
	window.addEventListener('pagehide', close);
	window.addEventListener('pageshow', event => { if (event.persisted) open(); });
	open();
}
