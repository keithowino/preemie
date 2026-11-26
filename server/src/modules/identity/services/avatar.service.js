import {
	AppError,
	ErrorCodes,
	HTTP_STATUS,
	IMAGE_SOURCE,
} from "../../../app/index.js";

import imageStorageService from "../../../app/lib/services/imageStorage/index.js";

import { userRepository } from "../repositories/index.js";
import { userPresenter } from "../presenters/index.js";

class AvatarService {
	async findAccount(userId) {
		const user = await userRepository.findById(userId);

		if (!user) {
			throw new AppError(
				"Account not found.",
				HTTP_STATUS.NOT_FOUND,
				ErrorCodes.NOT_FOUND,
			);
		}

		return user;
	}

	/**
	 * Deletes an old uploaded avatar.
	 *
	 * External URLs are references to resources owned elsewhere,
	 * so they must never be deleted through our storage provider.
	 *
	 * Cleanup failure must not undo a successful database update.
	 */
	async cleanupUploadedAvatar(avatar) {
		if (
			avatar?.source !== IMAGE_SOURCE.UPLOAD ||
			!avatar?.storage?.provider ||
			!avatar?.storage?.key
		) {
			return;
		}

		try {
			await imageStorageService.deleteUserAvatarImage({
				storage: avatar.storage,
			});
		} catch (error) {
			console.warn(
				"[AVATAR CLEANUP] Failed to delete an old avatar:",
				error.message,
			);
		}
	}

	/**
	 * Uploads and assigns a new avatar.
	 */
	async uploadAvatar(userId, file) {
		const user = await this.findAccount(userId);
		const previousAvatar = user.avatar;

		const uploadedImage = await imageStorageService.uploadUserAvatarImage({
			file,
			userId,
		});

		const newAvatar = {
			url: uploadedImage.url,
			source: IMAGE_SOURCE.UPLOAD,
			storage: uploadedImage.storage,
			metadata: uploadedImage.metadata,
		};

		let updatedUser;

		try {
			updatedUser = await userRepository.updateAvatar(userId, newAvatar);

			if (!updatedUser) {
				throw new AppError(
					"Account not found.",
					HTTP_STATUS.NOT_FOUND,
					ErrorCodes.NOT_FOUND,
				);
			}
		} catch (error) {
			// The new asset is not referenced by MongoDB.
			// Attempt to remove it to avoid an orphaned upload.
			await this.cleanupUploadedAvatar(newAvatar);

			throw error;
		}

		// The new avatar is now persisted.
		// It is safe to clean up the previous uploaded asset.
		await this.cleanupUploadedAvatar(previousAvatar);

		return userPresenter.present(updatedUser);
	}

	/**
	 * Assigns an externally hosted avatar URL.
	 */
	async setExternalAvatar(userId, url) {
		const user = await this.findAccount(userId);
		const previousAvatar = user.avatar;

		const externalAvatar = {
			url,
			source: IMAGE_SOURCE.EXTERNAL,
		};

		const updatedUser = await userRepository.updateAvatar(
			userId,
			externalAvatar,
		);

		if (!updatedUser) {
			throw new AppError(
				"Account not found.",
				HTTP_STATUS.NOT_FOUND,
				ErrorCodes.NOT_FOUND,
			);
		}

		await this.cleanupUploadedAvatar(previousAvatar);

		return userPresenter.present(updatedUser);
	}

	/**
	 * Removes the avatar reference from the account.
	 */
	async removeAvatar(userId) {
		const user = await this.findAccount(userId);

		if (!user.avatar) {
			return userPresenter.present(user);
		}

		const previousAvatar = user.avatar;

		const updatedUser = await userRepository.removeAvatar(userId);

		if (!updatedUser) {
			throw new AppError(
				"Account not found.",
				HTTP_STATUS.NOT_FOUND,
				ErrorCodes.NOT_FOUND,
			);
		}

		await this.cleanupUploadedAvatar(previousAvatar);

		return userPresenter.present(updatedUser);
	}
}

export default new AvatarService();
