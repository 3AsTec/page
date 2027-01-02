// The pop-ups of the solutions and applications on the home page, and their button "Use it". The address says which
// one is open: #cvod opens <dialog id="cvodDetails">. So the Back button and links work.
// Load it last. The box, the sign-in and the list "apps" are in webapp_v0.2.2.js.
{
	function showDetails() {
		const name = location.hash.slice(1);
		// With the Back button, the address can change while a box is open.
		for (const box of document.querySelectorAll('dialog[open]')) {
			if (box.id !== name + 'Details') box.close();
		}
		const details = document.getElementById(name + 'Details');
		if (!details || details.open) return;
		document.querySelector(`.offer[href="#${name}"]`).scrollIntoView({ block: 'nearest' });
		details.showModal();
	}

	for (const details of document.querySelectorAll('.details')) {
		const name = details.id.replace('Details', '');
		const app = apps[name];
		details.querySelector('.close-btn').addEventListener('click', () => details.close());
		// A click beside the pop-up.
		details.addEventListener('click', event => { if (event.target === details) details.close(); });
		details.addEventListener('close', () => {
			// So that a click on the same one opens it again. Not when the user went somewhere else.
			if (location.hash === '#' + name) history.replaceState(null, '', '#' + app.section);
		});

		// Visitors log in first. Then the web app opens, which has its own page.
		const useButton = details.querySelector('.use-btn');
		useButton.addEventListener('click', () => {
			const use = () => location.assign(app.page);
			if (savedSignIn()) return use();
			details.close();
			logInFor(app, use);
		});
		// Until it is online, the page says "Coming soon", and the button cannot be used.
		useButton.disabled = !app.ready;
		details.classList.toggle('ready', app.ready);
		if (app.ready) document.querySelectorAll(`.offer[href="#${name}"] .status, #${details.id} .status`).forEach(status => status.remove());
	}

	window.addEventListener('hashchange', showDetails);

	// Applications send users who must top up to /?top-up.
	if (new URLSearchParams(location.search).has('top-up')) location.replace('account.html#payment');
	else showDetails();
}
