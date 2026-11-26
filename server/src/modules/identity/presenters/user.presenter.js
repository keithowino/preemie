import { getId, PRESENCE_STATUS, THEME_STATUS } from "../../../app/index.js";

class UserPresenter {
	presentAvatar(avatar) {
		if (!avatar || !avatar.url) {
			return null;
		}

		return {
			url: avatar.url,

			source: avatar.source,

			storage: avatar.storage
				? {
						provider: avatar.storage.provider,
						key: avatar.storage.key,
					}
				: null,

			metadata: avatar.metadata
				? {
						width: avatar.metadata.width,
						height: avatar.metadata.height,
						format: avatar.metadata.format,
						bytes: avatar.metadata.bytes,
					}
				: null,
		};
	}

	present(user) {
		if (!user) {
			return null;
		}

		return {
			id: getId(user),
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,

			phone: user.phone ?? null,

			// avatar:
			// 	user.avatar && Object.keys(user.avatar).length > 0
			// 		? user.avatar
			// 		: null,

			avatar: this.presentAvatar(user.avatar),

			preferences: {
				appearance: {
					theme:
						user.preferences?.appearance?.theme ??
						THEME_STATUS.SYSTEM,
				},
			},

			presence: {
				status: user.presence?.status ?? PRESENCE_STATUS.AVAILABLE,
			},
		};
	}

	presentMany(users) {
		return users.map((user) => this.present(user));
	}
}

export default new UserPresenter();
