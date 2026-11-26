import {
	AppError,
	asyncHandler,
	ErrorCodes,
	HTTP_STATUS,
	success,
	validateRequest,
} from "../../../app/index.js";

import {
	updateProfileRequestSchema,
	updatePreferencesRequestSchema,
	updatePresenceRequestSchema,
	updateAvatarUrlRequestSchema,
} from "../validators/index.js";

import { accountService, avatarService } from "../services/index.js";

class AccountController {
	updateProfile = asyncHandler(async (req, res) => {
		const { body } = validateRequest(
			{
				body: updateProfileRequestSchema,
			},
			req,
		);

		const user = await accountService.updateProfile(req.user._id, body);

		return success(res, user, "Profile updated successfully.");
	});

	getPreferences = asyncHandler(async (req, res) => {
		const preferences = await accountService.getPreferences(req.user._id);

		return success(res, preferences, "Preferences retrieved successfully.");
	});

	updatePreferences = asyncHandler(async (req, res) => {
		const { body } = validateRequest(
			{
				body: updatePreferencesRequestSchema,
			},
			req,
		);

		const preferences = await accountService.updatePreferences(
			req.user._id,
			body,
		);

		return success(res, preferences, "Preferences updated successfully.");
	});

	getPresence = asyncHandler(async (req, res) => {
		const presence = await accountService.getPresence(req.user._id);

		return success(res, presence, "Presence retrieved successfully.");
	});

	updatePresence = asyncHandler(async (req, res) => {
		const { body } = validateRequest(
			{
				body: updatePresenceRequestSchema,
			},
			req,
		);

		const presence = await accountService.updatePresence(
			req.user._id,
			body,
		);

		return success(res, presence, "Presence updated successfully.");
	});

	uploadAvatar = asyncHandler(async (req, res) => {
		if (!req.file) {
			throw new AppError(
				"An avatar image must be provided.",
				HTTP_STATUS.BAD_REQUEST,
				ErrorCodes.BAD_REQUEST,
			);
		}

		const user = await avatarService.uploadAvatar(req.user._id, req.file);

		return success(res, user, "Avatar uploaded successfully.");
	});

	updateAvatarUrl = asyncHandler(async (req, res) => {
		const { body } = validateRequest(
			{
				body: updateAvatarUrlRequestSchema,
			},
			req,
		);

		const user = await avatarService.setExternalAvatar(
			req.user._id,
			body.url,
		);

		return success(res, user, "Avatar updated successfully.");
	});

	removeAvatar = asyncHandler(async (req, res) => {
		const user = await avatarService.removeAvatar(req.user._id);

		return success(res, user, "Avatar removed successfully.");
	});
}

export default new AccountController();
