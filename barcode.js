// The address of barcode detection (CAP\cvbdr) on AWS, such as
// 'https://t0r5qo7zrb.execute-api.eu-north-1.amazonaws.com/cvbdr'. It ends with /cvbdr, without /read.
// While it is empty, the page says "Coming soon", and "Use it" cannot be used.
const BARCODE_API = '';

// Barcode detection, the web app in barcode.html: reads the codes in the camera picture or in a photo, draws a frame around them,
// and lists what they say. It does the same as CAP\cvbdr\web\camera.js, with the login of this website.
// The camera is in camera.js, and page.js opens this.
apps.barcode = {
	title: 'Barcode Detection and Reading',
	short: 'Barcodes',
	page: 'barcode.html',
	section: 'applications',
	text: 'Finds barcodes, QR codes and other 2D codes in a picture, and reads what they say.',
	catalog: 'cvbdr',
	ready: BARCODE_API !== '',

	show(area) {
		const SPACING = 1.02;        // a little slower than the limit, because pictures do not arrive evenly
		const MAX_FRAME_SIZE = 1280; // codes need more detail than objects
		const MAX_PHOTO_SIZE = 2000; // the service does not use more
		const MAX_BYTES = 1000000;   // the service accepts up to 1 MB
		const MAX_LISTED = 50;

		const camera = new CameraPicture(area, {
			app: this,
			// The camera at the back of a phone, in a size that shows small codes.
			wanted: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
			started: 'Point the camera at a code',
			interval: () => 1000 * SPACING / chosen(rate),
			onFrame: readFrame,
			buttons: '<button type="button" class="btn camera-choose">Read a photo</button><input type="file" accept="image/*" hidden>'
		});
		// The service refuses what is above the limits of the account. loadLimits puts them in "max".
		area.querySelector('.camera').insertAdjacentHTML('beforeend', `
			<h2>Codes</h2>
			<p class="codes-empty">What the codes say will be listed here.</p>
			<ul class="codes"></ul>
			<details class="camera-speed">
				<summary>Speed</summary>
				<label>Pictures per second <input type="number" name="rate" min="0.1" max="4" step="0.1" value="4"></label>
				<label>At the same time <input type="number" name="parallel" min="1" max="1" step="1" value="1"></label>
			</details>`);
		const list = area.querySelector('.codes');
		const empty = area.querySelector('.codes-empty');
		const rate = area.querySelector('[name=rate]');
		const parallel = area.querySelector('[name=parallel]');
		const photoFile = area.querySelector('[type=file]');

		let processing = 0; // how many pictures are on their way
		let lastSent = 0;
		let lastShown = 0;
		let photoNumber = 0;


		// ---- Pictures ----

		async function read(canvas) {
			let image = await toJpeg(canvas, 0.85);
			for (let quality = 0.7; image && image.size > MAX_BYTES && quality > 0.2; quality -= 0.2) image = await toJpeg(canvas, quality);
			return (await sendPicture(BARCODE_API + '/read', image)).barcodes;
		}

		async function readFrame() {
			if (processing >= chosen(parallel)) return;
			processing++;
			const { stream, video } = camera;
			const number = ++lastSent;
			try {
				const barcodes = await read(drawScaled(video, video.videoWidth, video.videoHeight, MAX_FRAME_SIZE));
				if (camera.stream !== stream) return; // stopped while waiting for the answer
				barcodes.forEach(addToList);
				if (number < lastShown) return; // a later picture was faster
				lastShown = number;
				drawFrames(barcodes);
				camera.say(barcodes.length ? countText(barcodes) : 'Point the camera at a code');
			}
			catch (error) {
				if (camera.stream === stream) camera.failed(error);
			}
			finally {
				processing--;
			}
		}

		async function readPhoto(file) {
			if (camera.stream) camera.stop('');
			const number = ++photoNumber;
			let bitmap;
			try {
				bitmap = await createImageBitmap(file);
			}
			catch (error) {
				camera.say('This file is not a picture that the browser can open.');
				return;
			}
			drawScaled(bitmap, bitmap.width, bitmap.height, MAX_PHOTO_SIZE, camera.photo);
			bitmap.close();
			camera.fit(camera.photo.width, camera.photo.height);
			camera.photo.hidden = false;
			camera.clear();
			camera.say('Reading...');
			// Something else can be started meanwhile.
			const isCurrent = () => number === photoNumber && !camera.stream;
			try {
				const barcodes = await read(camera.photo);
				if (!isCurrent()) return;
				drawFrames(barcodes);
				barcodes.forEach(addToList);
				camera.say(barcodes.length ? countText(barcodes) : 'No code was found in this photo.');
			}
			catch (error) {
				if (isCurrent()) camera.failed(error);
			}
		}


		// ---- What was read ----

		const countText = barcodes => barcodes.length === 1 ? '1 code read' : `${barcodes.length} codes read`;

		function drawFrames(barcodes) {
			camera.draw((context, width, height) => {
				for (const { corners, text, x, y } of barcodes) {
					context.beginPath();
					for (const [cornerX, cornerY] of corners) context.lineTo(cornerX * width, cornerY * height);
					context.closePath();
					context.stroke();
					drawLabel(context, text.length > 40 ? text.slice(0, 40) + '...' : text, x * width, y * height);
				}
			});
		}

		function addToList({ format, text }) {
			const key = `${format} ${text}`;
			if ([...list.children].some(item => item.dataset.key === key)) return;
			const item = document.createElement('li');
			item.dataset.key = key;
			const kind = document.createElement('span');
			kind.className = 'code-format';
			kind.textContent = format;
			item.append(kind, textElement(text));
			if (navigator.clipboard) {
				const copy = button('Copy', 'code-copy', async () => {
					await navigator.clipboard.writeText(text);
					copy.textContent = 'Copied';
					setTimeout(() => { copy.textContent = 'Copy'; }, 1500);
				});
				item.append(copy);
			}
			list.prepend(item);
			if (list.children.length > MAX_LISTED) list.lastChild.remove();
			empty.hidden = true;
		}

		// What a code says comes from strangers: it is only shown as text, and only web addresses are links.
		function textElement(text) {
			const isAddress = /^https?:\/\/\S+$/i.test(text);
			const element = document.createElement(isAddress ? 'a' : 'span');
			if (isAddress) {
				element.href = text;
				element.target = '_blank';
				element.rel = 'noopener noreferrer';
			}
			element.className = 'code-text';
			element.textContent = text;
			return element;
		}


		// ---- How many pictures are sent ----

		// What the user chose, or the nearest that is allowed.
		function chosen(field) {
			const value = Math.min(Number(field.max), Math.max(Number(field.min), Number(field.value) || Number(field.min)));
			return field === parallel ? Math.floor(value) : value;
		}

		function setLimit(field, limit) {
			field.max = limit;
			field.value = chosen(field);
		}

		// Without an answer, the fields keep what the service allows everyone.
		async function loadLimits() {
			try {
				const limits = await callApp(BARCODE_API + '/usage', { method: 'GET' });
				setLimit(rate, limits.framesPerSecond);
				setLimit(parallel, limits.parallelFrames);
				camera.setTimer();
			}
			catch (error) {
				console.warn('The limits are not known:', error.message);
			}
		}

		rate.addEventListener('change', () => {
			rate.value = chosen(rate);
			camera.setTimer();
		});
		parallel.addEventListener('change', () => { parallel.value = chosen(parallel); });
		area.querySelector('.camera-choose').addEventListener('click', () => photoFile.click());
		photoFile.addEventListener('change', () => {
			if (photoFile.files[0]) readPhoto(photoFile.files[0]);
			photoFile.value = ''; // so that the same file can be chosen again
		});
		loadLimits();

		return () => camera.leave();
	}
};
