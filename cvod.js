// The address of object detection, which deploy.sh in CAP\CVOD\AWS-setup shows at the end. It ends with /cvod/detect.
// While it is empty, the page says "Coming soon" and has no button for the camera.
const CVOD_API = 'https://t0r5qo7zrb.execute-api.eu-north-1.amazonaws.com/cvod/detect';

// The camera of CVOD: shows the picture, sends it to CVOD, and draws the boxes that come back. It is made from
// CAP\CVOD\web\camera.js. The box, the sign-in and appPages are in webapp_v0.2.2.js.
if (CVOD_API) {
	const FRAME_INTERVAL_MS = 250; // at most 4 pictures per second
	const MAX_FRAME_SIZE = 640;    // the model does not use more
	const BOX_COLOR = '#22c55e';

	const CAMERA_PAGE = `
		<h2>Object Detection</h2>
		<div class="camera-picture"><video autoplay playsinline muted></video><canvas></canvas></div>
		<div class="camera-buttons">
			<button type="button" class="btn">Start</button>
			<button type="button" class="btn" disabled>Stop</button>
		</div>
		<p class="camera-status" role="status">Camera is off</p>`;

	const openButton = document.getElementById('openCamera');
	openButton.hidden = false;
	document.querySelector('#cvod .status').remove();
	openButton.addEventListener('click', () => openBox(container => savedSignIn() ? showCamera(container) : showLogin(container, showCamera)));
	appPages.cvod = showCamera;

	function showCamera(container) {
		const box = container.closest('dialog');
		box.classList.add('wide');
		container.innerHTML = CAMERA_PAGE;
		const picture = container.querySelector('.camera-picture');
		const video = container.querySelector('video');
		const overlay = container.querySelector('canvas');
		const [startButton, stopButton] = container.querySelectorAll('.camera-buttons button');
		const status = container.querySelector('.camera-status');
		const frame = document.createElement('canvas');

		let camera = null; // the MediaStream while the camera is on
		let timer = null;
		let busy = false;  // a picture is on its way

		async function start() {
			if (!navigator.mediaDevices) {
				status.textContent = 'The browser allows the camera only with https.';
				return;
			}
			startButton.disabled = true;
			status.textContent = 'Waiting for the camera...';
			try {
				const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
				camera = stream;
				// The box was closed before the user allowed the camera.
				if (!box.open || !video.isConnected) return stop('');
				stream.getVideoTracks()[0].addEventListener('ended', () => { if (camera === stream) stop('The camera was disconnected'); });
				video.srcObject = stream;
				await video.play();
				if (camera !== stream) return;
				stopButton.disabled = false;
				status.textContent = 'Camera is on';
				timer = setInterval(detect, FRAME_INTERVAL_MS);
			}
			catch (error) {
				console.error('Camera failed:', error);
				stop('Cannot use the camera: ' + error.message);
			}
		}

		function stop(text) {
			clearInterval(timer);
			camera?.getTracks().forEach(track => track.stop());
			camera = null;
			video.srcObject = null;
			clearBoxes();
			startButton.disabled = false;
			stopButton.disabled = true;
			status.textContent = text;
		}

		async function detect() {
			// The camera must not stay on unseen. The browser can report late that the box was closed, and openBox
			// removes an old box without closing it.
			if (!box.open || !video.isConnected) return stop('');
			if (busy || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
			busy = true;
			const current = camera;
			try {
				const { boxes } = await sendPicture(await takePicture());
				if (camera !== current) return; // stopped while waiting for the answer
				drawBoxes(boxes);
				status.textContent = boxes.length === 1 ? '1 object found' : `${boxes.length} objects found`;
			}
			catch (error) {
				console.error('Detection failed:', error);
				if (camera !== current) return;
				if (!savedSignIn() || error.status === 401) {
					stop('');
					box.classList.remove('wide');
					askToLogIn(container, showCamera);
				}
				// The plan does not include CVOD. More pictures would not change that.
				else if (error.status === 403) stop(error.message);
				else {
					clearBoxes();
					status.textContent = 'Detection failed: ' + error.message;
				}
			}
			finally {
				busy = false;
			}
		}

		function takePicture() {
			const scale = Math.min(1, MAX_FRAME_SIZE / Math.max(video.videoWidth, video.videoHeight));
			frame.width = Math.round(video.videoWidth * scale);
			frame.height = Math.round(video.videoHeight * scale);
			frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
			return new Promise(resolve => frame.toBlob(resolve, 'image/jpeg', 0.8));
		}

		function clearBoxes() {
			overlay.getContext('2d').clearRect(0, 0, overlay.width, overlay.height);
		}

		function drawBoxes(boxes) {
			overlay.width = overlay.clientWidth; // also clears it
			overlay.height = overlay.clientHeight;
			const context = overlay.getContext('2d');
			context.lineWidth = 2;
			context.font = '14px system-ui, sans-serif';
			for (const { x, y, width, height, label, confidence } of boxes) {
				const left = x * overlay.width, top = y * overlay.height;
				context.strokeStyle = BOX_COLOR;
				context.strokeRect(left, top, width * overlay.width, height * overlay.height);

				const text = `${label} ${Math.round(confidence * 100)}%`;
				const textTop = Math.max(0, top - 20);
				context.fillStyle = BOX_COLOR;
				context.fillRect(left, textTop, context.measureText(text).width + 10, 20);
				context.fillStyle = '#000';
				context.fillText(text, left + 5, textTop + 15);
			}
		}

		// Gives the picture the camera's own shape, so nothing is cut off and the boxes fit.
		function fitPicture() {
			if (!video.videoWidth) return;
			const shape = `${video.videoWidth} / ${video.videoHeight}`;
			picture.style.aspectRatio = shape;
			picture.style.maxWidth = `calc(60vh * ${shape})`;
		}

		startButton.addEventListener('click', start);
		stopButton.addEventListener('click', () => stop('Camera is off'));
		video.addEventListener('loadedmetadata', fitPicture);
		video.addEventListener('resize', fitPicture); // for example, a phone was turned
		box.addEventListener('close', () => stop(''));
	}

	// Returns CVOD's answer. When the access token is refused, tries once more with a new one.
	async function sendPicture(picture) {
		let response = await postPicture(picture);
		if (response.status === 401) {
			access = null;
			response = await postPicture(picture);
		}
		const answer = await response.json().catch(() => null);
		if (response.ok && answer) return answer;
		const problem = new Error(response.status === 429 ? 'Too many pictures at the moment.' : answer?.error || 'Something went wrong.');
		problem.status = response.status;
		throw problem;
	}

	async function postPicture(picture) {
		const headers = { 'Content-Type': 'image/jpeg', Authorization: 'Bearer ' + await accessToken() };
		try {
			return await fetch(CVOD_API, { method: 'POST', headers, body: picture, signal: AbortSignal.timeout(35000) });
		}
		catch (error) {
			console.error('Cannot reach CVOD:', error);
			throw new Error('The service cannot be reached.');
		}
	}
}
