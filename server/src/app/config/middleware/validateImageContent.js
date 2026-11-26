import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import { AppError, ErrorCodes, HTTP_STATUS } from "../../lib/index.js";

/**
 * --------------------------------------------------
 * Configuration
 * --------------------------------------------------
 */

const MAX_IMAGE_PIXELS = 20_000_000;

const ALLOWED_IMAGE_TYPES = {
	"image/jpeg": "jpeg",
	"image/png": "png",
	"image/webp": "webp",
};

/**
 * --------------------------------------------------
 * Image Content Validation
 * --------------------------------------------------
 */

async function validateImageContent(req, res, next) {
	try {
		const file = req.file;

		if (!file?.buffer) {
			return next(
				new AppError(
					"An avatar image is required.",
					HTTP_STATUS.BAD_REQUEST,
					ErrorCodes.VALIDATION_ERROR,
				),
			);
		}

		/**
		 * 1. Inspect the actual binary signature.
		 */

		const detectedType = await fileTypeFromBuffer(file.buffer);

		if (
			!detectedType ||
			!Object.hasOwn(ALLOWED_IMAGE_TYPES, detectedType.mime)
		) {
			throw new AppError(
				"The uploaded file must be a valid JPEG, PNG or WEBP image.",
				HTTP_STATUS.BAD_REQUEST,
				ErrorCodes.VALIDATION_ERROR,
			);
		}

		/**
		 * 2. Ensure declared and detected MIME types agree.
		 */

		if (file.mimetype !== detectedType.mime) {
			throw new AppError(
				"The uploaded file type does not match its actual contents.",
				HTTP_STATUS.BAD_REQUEST,
				ErrorCodes.VALIDATION_ERROR,
			);
		}

		/**
		 * 3. Decode and validate the image.
		 *
		 * Sharp applies EXIF orientation and re-encodes
		 * the image in its original supported format.
		 *
		 * Re-encoding also removes unnecessary metadata.
		 */

		const { data, info } = await sharp(file.buffer, {
			failOn: "error",
			limitInputPixels: MAX_IMAGE_PIXELS,
		})
			.rotate()
			.toBuffer({
				resolveWithObject: true,
			});

		/**
		 * 4. Validate decoded output.
		 */

		const expectedFormat = ALLOWED_IMAGE_TYPES[detectedType.mime];

		if (
			info.format !== expectedFormat ||
			!info.width ||
			!info.height ||
			info.width * info.height > MAX_IMAGE_PIXELS
		) {
			throw new AppError(
				"The uploaded image is invalid or exceeds the permitted dimensions.",
				HTTP_STATUS.BAD_REQUEST,
				ErrorCodes.VALIDATION_ERROR,
			);
		}

		/**
		 * 5. Replace the original buffer with the
		 * validated, re-encoded image.
		 */

		file.buffer = data;
		file.size = data.length;

		/**
		 * Attach trusted image metadata for the
		 * subsequent upload service.
		 */

		file.imageMetadata = {
			width: info.width,
			height: info.height,
			format: info.format,
			bytes: info.size,
		};

		next();
	} catch (error) {
		if (error instanceof AppError) {
			return next(error);
		}

		/**
		 * Sharp and file-type errors are not exposed
		 * directly to the API consumer.
		 */

		return next(
			new AppError(
				"The uploaded file could not be processed as a valid image.",
				HTTP_STATUS.BAD_REQUEST,
				ErrorCodes.VALIDATION_ERROR,
			),
		);
	}
}

export default validateImageContent;
