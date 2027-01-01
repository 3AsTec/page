// The address of the contact service, which deploy.sh in CAP\contact shows at the end.
const CONTACT_API = 'https://bfpmc4h2s3.execute-api.eu-north-1.amazonaws.com/contact';

// The contact form of the page. whileBusy and showMessage are in webapp_v0.2.2.js.
{
	const form = document.getElementById('contactForm');
	const { message } = form.elements;

	const showCount = () => {
		document.getElementById('contactCount').textContent = `${message.value.length} of ${message.maxLength} characters`;
	};
	message.addEventListener('input', showCount);

	// Links to the form that already know the topic.
	for (const link of document.querySelectorAll('a[data-topic]')) {
		link.addEventListener('click', () => { form.elements.topic.value = link.dataset.topic; });
	}

	form.addEventListener('submit', event => {
		// Without this the browser would load the page again, with the message in its address.
		event.preventDefault();
		whileBusy(form, async () => {
			await sendMessage(Object.fromEntries(new FormData(form)));
			form.reset();
			showCount();
			showMessage(form, 'Thank you. Your message has been sent.', true);
		});
	});

	// Throws an error with a message for the visitor when it was not sent.
	async function sendMessage(entries) {
		let response;
		try {
			response = await fetch(CONTACT_API, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(entries),
				signal: AbortSignal.timeout(30000)
			});
		}
		catch (error) {
			console.error('Cannot reach the contact service:', error);
			throw new Error('The service cannot be reached. Please try again later.');
		}
		if (response.ok) return;
		const answer = await response.json().catch(() => null);
		throw new Error(answer?.error || (response.status === 429 ? 'Too many messages at once. Please try again in a moment.' : 'Something went wrong. Please try again later.'));
	}
}
