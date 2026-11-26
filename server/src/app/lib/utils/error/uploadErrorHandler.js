import multer from "multer";

import { AppError } from "./appError.js";
import ErrorCodes from "./errorCodes.js";

import { HTTP_STATUS } from "../../constants/index.js";

export default function uploadErrorHandler(error, req, res, next) {
	if (!(error instanceof multer.MulterError)) {
		return next(error);
	}

	let message;

	switch (error.code) {
		case "LIMIT_FILE_SIZE":
			message = "Image size must not exceed 5 MB.";
			break;

		case "LIMIT_FILE_COUNT":
			message = "Only one image can be uploaded at a time.";
			break;

		case "LIMIT_UNEXPECTED_FILE":
			message = 'The upload field must be named "avatar".';
			break;

		case "LIMIT_FIELD_COUNT":
		case "LIMIT_PART_COUNT":
			message = "Invalid multipart upload structure.";
			break;

		case "LIMIT_FIELD_KEY":
		case "LIMIT_FIELD_VALUE":
			message = "Invalid multipart field.";
			break;

		default:
			message = "The image upload request is invalid.";
	}

	return next(
		new AppError(
			message,
			HTTP_STATUS.BAD_REQUEST,
			ErrorCodes.VALIDATION_ERROR,
		),
	);
}
