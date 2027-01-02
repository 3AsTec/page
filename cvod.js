// The address of object detection, which deploy.sh in CAP\CVOD\AWS-setup shows at the end. It ends with /cvod/detect.
// While it is empty, the page says "Coming soon", and "Use it" cannot be used.
const CVOD_API = 'https://t0r5qo7zrb.execute-api.eu-north-1.amazonaws.com/cvod/detect';

// CVOD, the web app in cvod.html: shows the camera, sends its pictures to CVOD, and draws the boxes that come back.
// The camera is in camera.js, and page.js opens this.
apps.cvod = {
	title: 'CVOD - Object Detection',
	short: 'Object Detection',
	page: 'cvod.html',
	section: 'applications',
	text: 'Finds people, vehicles, animals and everyday objects in the camera picture.',
	catalog: 'cvod',
	ready: CVOD_API !== '',

	show(area) {
		const MAX_FRAME_SIZE = 640; // the model does not use more
		let busy = false;           // a picture is on its way

		const camera = new CameraPicture(area, {
			app: this,
			wanted: { facingMode: 'environment' }, // the camera at the back of a phone
			started: 'The camera is on',
			interval: () => 250, // at most 4 pictures per second
			onFrame: detect
		});

		async function detect() {
			if (busy) return;
			busy = true;
			const { stream, video } = camera;
			try {
				const frame = drawScaled(video, video.videoWidth, video.videoHeight, MAX_FRAME_SIZE);
				const { boxes } = await sendPicture(CVOD_API, await toJpeg(frame, 0.8));
				if (camera.stream !== stream) return; // stopped while waiting for the answer
				drawBoxes(boxes);
				camera.say(boxes.length === 1 ? '1 object found' : `${boxes.length} objects found`);
			}
			catch (error) {
				if (camera.stream === stream) camera.failed(error);
			}
			finally {
				busy = false;
			}
		}

		function drawBoxes(boxes) {
			camera.draw((context, width, height) => {
				for (const box of boxes) {
					const left = box.x * width, top = box.y * height;
					context.strokeRect(left, top, box.width * width, box.height * height);
					drawLabel(context, `${box.label} ${Math.round(box.confidence * 100)}%`, left, top);
				}
			});
		}

		return () => camera.leave();
	}
};
