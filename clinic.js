// HOPRMS, the web app in clinic.html: shows the pages of HOPRMS, from hoprms.html on, in a frame, so the user stays in this page.
// They also work without this frame, which the staff of a clinic use. The address of its server,
// HOPRMS_ADDRESS, is in address.js. page.js opens this.
{
	// Where online.js keeps the token of HOPRMS.
	const HOPRMS_TOKEN = 'hoprms.token';
	// A token of the user management has dots, the ones that HOPRMS makes for the staff of a clinic have none.
	const isOwnToken = token => token !== null && token.includes('.');

	apps.hoprms = {
		title: 'HOPRMS - Outpatient System',
		short: 'HOPRMS',
		page: 'clinic.html',
		section: 'solutions',
		text: 'Runs an outpatient clinic from the booking to the bill.',
		catalog: 'hoprms',
		ready: HOPRMS_ADDRESS !== '',

		show(area) {
			let left = false;
			const status = paragraph('Opening HOPRMS...');
			status.className = 'app-note';
			status.setAttribute('role', 'status');
			area.append(status);

			signInManager().then(signedIn => {
				if (left) return;
				if (signedIn) status.remove();
				else {
					status.textContent = 'Sign in with the username that the manager of your clinic gave you. Is your clinic new here? ';
					const link = document.createElement('a');
					link.href = './#contact';
					link.textContent = 'Contact us';
					status.append(link);
				}
				const frame = document.createElement('iframe');
				frame.className = 'app-frame';
				frame.title = this.title;
				frame.src = 'hoprms.html';
				area.append(frame);
			});
			return () => { left = true; };
		}
	};

	// Account managers of a clinic have an account of this website, so they need not sign in again. Everybody else
	// has a username of the clinic, and HOPRMS asks for it. Returns whether there is a token for HOPRMS.
	async function signInManager() {
		const saved = localStorage.getItem(HOPRMS_TOKEN);
		if (saved && !isOwnToken(saved)) return true;
		try {
			const token = await accessToken();
			const response = await fetch(new URL('api/me', new URL(HOPRMS_ADDRESS, location.href)), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', 'X-HTTP-Method-Override': 'GET' },
				body: JSON.stringify({ token }),
				signal: AbortSignal.timeout(20000)
			});
			if (response.ok) {
				localStorage.setItem(HOPRMS_TOKEN, token);
				return true;
			}
		}
		catch (error) {
			console.error('HOPRMS did not answer:', error);
		}
		return saved !== null;
	}
}
