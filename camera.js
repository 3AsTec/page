// The camera picture, which the applications with a camera share (cvod.js and barcode.js): it turns the camera on
// and off, draws on the picture, and sends pictures to the service with the user's token.

const CAMERA_COLOR = '#22c55e';

class CameraPicture {
	stream = null; // while the camera is on
	#timer = null;
	#left = false; // the user has left the application

	// wanted: what to ask the browser for, as in getUserMedia. started: the text when the camera is on.
	// interval(): the milliseconds from picture to picture. onFrame(): is called that often while the camera is on.
	constructor(area, { app, wanted, started, interval, onFrame, buttons = '' }) {
		area.innerHTML = `
			<div class="camera">
				<div class="camera-picture"><video autoplay playsinline muted></video><canvas class="camera-photo" hidden></canvas><canvas class="camera-overlay"></canvas></div>
				<div class="camera-buttons">
					<button type="button" class="btn camera-start">Start the camera</button>
					<button type="button" class="btn camera-stop" disabled>Stop</button>
					${buttons}
				</div>
				<p class="camera-status" role="status">The camera is off</p>
			</div>`;
		Object.assign(this, { app, wanted, started, interval, onFrame });
		this.picture = area.querySelector('.camera-picture');
		this.video = area.querySelector('video');
		this.photo = area.querySelector('.camera-photo');
		this.overlay = area.querySelector('.camera-overlay');
		this.startButton = area.querySelector('.camera-start');
		this.stopButton = area.querySelector('.camera-stop');
		this.status = area.querySelector('.camera-status');

		this.startButton.addEventListener('click', () => this.start());
		this.stopButton.addEventListener('click', () => this.stop('The camera is off'));
		const fit = () => this.fit(this.video.videoWidth, this.video.videoHeight);
		this.video.addEventListener('loadedmetadata', fit);
		this.video.addEventListener('resize', fit); // for example, a phone was turned
	}

	async start() {
		if (!navigator.mediaDevices) {
			this.say('The browser allows the camera only with https.');
			return;
		}
		this.startButton.disabled = true;
		this.say('Waiting for the camera...');
		try {
			const stream = await navigator.mediaDevices.getUserMedia({ video: this.wanted, audio: false });
			this.stream = stream;
			// The user left before allowing the camera. It must not stay on unseen.
			if (this.#left) return this.stop('');
			stream.getVideoTracks()[0].addEventListener('ended', () => { if (this.stream === stream) this.stop('The camera was disconnected'); });
			this.photo.hidden = true;
			this.clear();
			this.video.srcObject = stream;
			await this.video.play();
			if (this.stream !== stream) return;
			this.stopButton.disabled = false;
			this.say(this.started);
			this.setTimer();
		}
		catch (error) {
			if (this.#left) return;
			console.error('Camera failed:', error);
			this.stop('Cannot use the camera: ' + error.message);
		}
	}

	// Also for when the interval has changed.
	setTimer() {
		clearInterval(this.#timer);
		this.#timer = this.stream && setInterval(() => {
			if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) this.onFrame();
		}, this.interval());
	}

	stop(text) {
		clearInterval(this.#timer);
		this.stream?.getTracks().forEach(track => track.stop());
		this.stream = null;
		this.video.srcObject = null;
		this.clear();
		this.startButton.disabled = false;
		this.stopButton.disabled = true;
		this.say(text);
	}

	leave() {
		this.#left = true;
		this.stop('');
	}

	say(text) { this.status.textContent = text; }

	// Gives the picture its own shape, so nothing is cut off and the drawings fit.
	fit(width, height) {
		if (!width) return;
		this.picture.style.aspectRatio = `${width} / ${height}`;
		this.picture.style.maxWidth = `calc(60vh * ${width} / ${height})`;
	}

	clear() { this.overlay.getContext('2d').clearRect(0, 0, this.overlay.width, this.overlay.height); }

	// Clears the drawings and calls draw(context, width, height).
	draw(draw) {
		this.overlay.width = this.overlay.clientWidth;
		this.overlay.height = this.overlay.clientHeight;
		const context = this.overlay.getContext('2d');
		context.lineWidth = 3;
		context.strokeStyle = CAMERA_COLOR;
		context.font = '14px system-ui, sans-serif';
		draw(context, this.overlay.width, this.overlay.height);
	}

	// Says what went wrong with a picture. What the next picture cannot change stops the camera.
	failed(error) {
		console.error('The picture failed:', error);
		if (this.#left) return;
		if (error.status === 401 || !savedSignIn()) {
			this.stop('Please log in again.');
			if (!document.querySelector('#userBox[open]')) logInFor(this.app, () => this.say('You are logged in. Start again.'), 'Please log in again.');
		}
		else if (error.status === 402) {
			this.stop(error.message + ' ');
			const link = document.createElement('a');
			link.href = 'account.html#payment';
			link.textContent = 'Top up';
			this.status.append(link);
		}
		// The user's plan does not include the application.
		else if (error.status === 403) this.stop(error.message);
		else {
			this.clear();
			this.say('This did not work: ' + error.message);
		}
	}
}

// A label on the picture, just above the point.
function drawLabel(context, text, x, y) {
	const top = Math.max(0, y - 22);
	context.fillStyle = CAMERA_COLOR;
	context.fillRect(x, top, context.measureText(text).width + 10, 20);
	context.fillStyle = '#000';
	context.fillText(text, x + 5, top + 15);
}

// Draws the source, a video or a picture, smaller when a side is longer than maxSize.
function drawScaled(source, width, height, maxSize, canvas = document.createElement('canvas')) {
	const scale = Math.min(1, maxSize / Math.max(width, height));
	canvas.width = Math.round(width * scale);
	canvas.height = Math.round(height * scale);
	canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
	return canvas;
}

function toJpeg(canvas, quality) {
	return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Calls the service of an application as the user, and returns its answer. When the access token is refused, tries
// once more with a new one. Throws an error with a message for the user, and the status.
async function callApp(address, options) {
	let response = await callAppOnce(address, options);
	if (response.status === 401) {
		access = null;
		response = await callAppOnce(address, options);
	}
	const answer = await response.json().catch(() => null);
	if (response.ok && answer) return answer;
	const problem = new Error(answer?.error || (response.status === 429 ? 'Too many pictures at the moment.' : 'Something went wrong.'));
	problem.status = response.status;
	throw problem;
}

async function callAppOnce(address, options) {
	const headers = { ...options.headers, Authorization: 'Bearer ' + await accessToken() };
	try {
		return await fetch(address, { ...options, headers, signal: AbortSignal.timeout(35000) });
	}
	catch (error) {
		console.error('Cannot reach the application:', error);
		throw new Error('The service cannot be reached.');
	}
}

function sendPicture(address, picture) {
	return callApp(address, { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: picture });
}
