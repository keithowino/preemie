import { useCallback, useEffect, useMemo, useState } from "react";

import IdentityContext from "./IdentityContext.jsx";

import identityService from "./identity.service.js";

import { sessionManager } from "../session/index.js";

import apiClient from "../api/apiClient.js";
import { refreshSession } from "../api/sessionRefresh.js";
import { isValidTheme } from "@/lib/utils.js";

import { useTheme } from "../theme/index.js";

/**
 * #### Why we are not implementing refresh yet
 * You have a refresh endpoint on the backend, but I recommend not implementing automatic token refresh in the IdentityProvider.
 *
 * Instead, it belongs to the HTTP infrastructure because every service (navigation, dashboard, configuration, future modules) relies on apiClient. A response interceptor can detect a 401, call /auth/refresh, update the SessionManager, and retry the original request transparently.
 *
 * Keeping refresh logic in the API client means the Identity layer remains focused on authentication workflows, while the networking layer handles token renewal. This separation matches the responsibilities you've established in the backend.
 */
export function IdentityProvider({ children }) {
	const [user, setUser] = useState(null);
	const [isLoading, setIsLoading] = useState(true);

	const [sessions, setSessions] = useState([]);
	const [isLoadingSessions, setIsLoadingSessions] = useState(false);
	const [sessionsError, setSessionsError] = useState(null);

	const [preferences, setPreferences] = useState(null);
	const [isLoadingPreferences, setIsLoadingPreferences] = useState(false);

	const { setTheme } = useTheme();

	const [presence, setPresence] = useState(null);
	const [isLoadingPresence, setIsLoadingPresence] = useState(false);

	const isAuthenticated = user !== null;

	/**
	 * Synchronizes the authenticated user with an updated user object
	 * returned by the backend.
	 *
	 * @param {object} updatedUser
	 * @returns {object} Updated user.
	 */
	const synchronizeUser = useCallback((updatedUser) => {
		if (
			!updatedUser ||
			typeof updatedUser !== "object" ||
			Array.isArray(updatedUser)
		) {
			throw new Error("The server returned an invalid user object.");
		}

		setUser((currentUser) =>
			currentUser ? { ...currentUser, ...updatedUser } : updatedUser,
		);

		return updatedUser;
	}, []);

	/**
	 * Synchronizes an account-specific value in both its dedicated
	 * provider state and the authenticated user object.
	 *
	 * @param {"preferences"|"presence"} key
	 * @param {object} value
	 */
	const synchronizeAccountState = useCallback((key, value) => {
		if (!value || typeof value !== "object" || Array.isArray(value)) {
			throw new Error(`The server returned invalid ${key} data.`);
		}

		if (key === "preferences") {
			setPreferences(value);
		}

		if (key === "presence") {
			setPresence(value);
		}

		setUser((currentUser) =>
			currentUser ? { ...currentUser, [key]: value } : currentUser,
		);

		return value;
	}, []);

	/**
	 * Retrieves the authenticated user's preferences.
	 *
	 * @returns {Promise<object>}
	 */
	const loadPreferences = useCallback(async () => {
		setIsLoadingPreferences(true);

		try {
			const result = await identityService.getPreferences();

			synchronizeAccountState("preferences", result);

			const savedTheme = result?.appearance?.theme;

			if (isValidTheme(savedTheme)) {
				setTheme(savedTheme);
			}

			return result;
		} finally {
			setIsLoadingPreferences(false);
		}
	}, [setTheme, synchronizeAccountState]);

	/**
	 * Retrieves the authenticated user's presence information.
	 *
	 * @returns {Promise<object>}
	 */
	const loadPresence = useCallback(async () => {
		setIsLoadingPresence(true);

		try {
			const result = await identityService.getPresence();

			return synchronizeAccountState("presence", result);
		} finally {
			setIsLoadingPresence(false);
		}
	}, [synchronizeAccountState]);

	const restoreSession = useCallback(async () => {
		setIsLoading(true);

		try {
			if (!sessionManager.hasAccessToken()) {
				if (!sessionManager.hasRefreshToken()) {
					setUser(null);

					setPreferences(null);
					setPresence(null);

					return;
				}

				/**
				 * Restore the access token using the existing refresh mechanism.
				 */
				await refreshSession(apiClient);
			}

			const currentUser = await identityService.me();

			setUser(currentUser);

			/**
			 * Preference loading must not invalidate an otherwise valid
			 * authenticated session if the preferences request fails.
			 */
			await Promise.all([
				loadPreferences().catch(() => null),
				loadPresence().catch(() => null),
			]);
		} catch (error) {
			const status = error?.status ?? error?.response?.status;

			/**
			 * Clear credentials only when the server explicitly rejects
			 * the session.
			 */
			if (status === 401 || status === 403) {
				sessionManager.clearSession();
			}

			setUser(null);

			setPreferences(null);
			setPresence(null);
		} finally {
			setIsLoading(false);
		}
	}, [loadPreferences, loadPresence]);

	useEffect(() => {
		restoreSession();
	}, [restoreSession]);

	useEffect(() => {
		return sessionManager.subscribe((event) => {
			if (event.type === "session:cleared") {
				setUser(null);
				setSessions([]);
				setSessionsError(null);

				setPreferences(null);
				setPresence(null);
			}
		});
	}, []);

	/**
	|--------------------------------------------------
	| Authentication
	|--------------------------------------------------
	*/

	/**
	 * Establishes an authenticated session and retrieves its user profile.
	 *
	 * If any step fails after authentication begins, the local session is
	 * cleared to prevent tokens from remaining without a confirmed user.
	 *
	 * @param {object} result - Authentication response data.
	 * @returns {Promise<object>} The authenticated user's profile.
	 */
	const completeAuthentication = useCallback(
		async (result) => {
			try {
				setUser(null);

				setPreferences(null);
				setPresence(null);

				sessionManager.saveSession({
					accessToken: result.accessToken,
					refreshToken: result.refreshToken,
				});

				const authenticatedUser = await identityService.me();

				setUser(authenticatedUser);

				/**
				 * Load persisted preferences after authentication.
				 * A preference-loading failure should not invalidate login.
				 */
				await Promise.all([
					loadPreferences().catch(() => null),
					loadPresence().catch(() => null),
				]);

				return authenticatedUser;
			} catch (error) {
				sessionManager.clearSession();

				setUser(null);

				setPreferences(null);
				setPresence(null);

				throw error;
			} finally {
				setIsLoading(false);
			}
		},
		[loadPreferences, loadPresence],
	);

	/**
	 * Authenticates an existing user.
	 *
	 * @param {object} credentials - Login credentials.
	 * @returns {Promise<object>} The authenticated user's profile.
	 */
	const login = useCallback(
		async (credentials) => {
			const result = await identityService.login(credentials);

			return completeAuthentication(result);
		},
		[completeAuthentication],
	);

	/**
	 * Registers a new user and establishes an authenticated session.
	 *
	 * @param {object} command - Registration details.
	 * @returns {Promise<object>} The registered user's profile.
	 */
	const register = useCallback(
		async (command) => {
			const result = await identityService.register(command);

			return completeAuthentication(result);
		},
		[completeAuthentication],
	);

	const logout = useCallback(async () => {
		try {
			if (sessionManager.hasRefreshToken()) {
				await identityService.logout(sessionManager.getRefreshToken());
			}
		} finally {
			sessionManager.clearSession();
			setUser(null);
			setSessions([]);
			setSessionsError(null);

			setPreferences(null);
			setPresence(null);
		}
	}, []);

	/**
	|--------------------------------------------------
	| Profile management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's profile.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updateProfile = useCallback(
		async (command) => {
			const updatedUser = await identityService.updateProfile(command);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	|--------------------------------------------------
	| Avatar management
	|--------------------------------------------------
	*/

	/**
	 * Uploads a new avatar for the authenticated user.
	 *
	 * @param {File} file
	 * @returns {Promise<object>}
	 */
	const uploadAvatar = useCallback(
		async (file) => {
			const updatedUser = await identityService.uploadAvatar(file);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	 * Sets an external avatar URL for the authenticated user.
	 *
	 * @param {string} url
	 * @returns {Promise<object>}
	 */
	const updateAvatarUrl = useCallback(
		async (url) => {
			const updatedUser = await identityService.updateAvatarUrl(url);

			return synchronizeUser(updatedUser);
		},
		[synchronizeUser],
	);

	/**
	 * Removes the authenticated user's avatar.
	 *
	 * @returns {Promise<object>}
	 */
	const removeAvatar = useCallback(async () => {
		const updatedUser = await identityService.removeAvatar();

		return synchronizeUser(updatedUser);
	}, [synchronizeUser]);

	/**
	|--------------------------------------------------
	| Preferences management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's preferences.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updatePreferences = useCallback(
		async (command) => {
			const result = await identityService.updatePreferences(command);

			synchronizeAccountState("preferences", result);

			const savedTheme = result?.appearance?.theme;

			if (isValidTheme(savedTheme)) {
				setTheme(savedTheme);
			}

			return result;
		},
		[setTheme, synchronizeAccountState],
	);

	/**
	|--------------------------------------------------
	| Presence management
	|--------------------------------------------------
	*/

	/**
	 * Updates the authenticated user's presence information.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updatePresence = useCallback(
		async (command) => {
			const result = await identityService.updatePresence(command);

			return synchronizeAccountState("presence", result);
		},
		[synchronizeAccountState],
	);

	/**
	|--------------------------------------------------
	| Session management
	|--------------------------------------------------
	*/

	/**
	 * Retrieves the authenticated user's active sessions.
	 *
	 * @returns {Promise<Array<object>|null>}
	 */
	const loadSessions = useCallback(async () => {
		setIsLoadingSessions(true);
		setSessionsError(null);

		try {
			const result = await identityService.sessions();

			setSessions(result);

			return result;
		} catch (error) {
			setSessionsError(error);

			return null;
		} finally {
			setIsLoadingSessions(false);
		}
	}, []);

	/**
	 * Revokes a specific session and refreshes the session collection.
	 *
	 * @param {string} sessionId
	 * @returns {Promise<void>}
	 */
	const revokeSession = useCallback(
		async (sessionId) => {
			const targetSession = sessions.find(
				(session) => session.id === sessionId,
			);

			if (targetSession?.current) {
				throw new Error(
					"The current session cannot be revoked through this operation.",
				);
			}

			await identityService.revokeSession(sessionId);

			await loadSessions();
		},
		[sessions, loadSessions],
	);

	/**
	 * Revokes all active sessions except the current session.
	 *
	 * @returns {Promise<void>}
	 */
	const revokeOtherSessions = useCallback(async () => {
		await identityService.revokeOtherSessions();

		await loadSessions();
	}, [loadSessions]);

	/**
	|--------------------------------------------------
	| Context value
	|--------------------------------------------------
	*/

	const value = useMemo(
		() => ({
			user,
			isLoading,
			isAuthenticated,

			sessions,
			isLoadingSessions,
			sessionsError,

			preferences,
			isLoadingPreferences,

			presence,
			isLoadingPresence,

			login,
			register,
			logout,
			restoreSession,

			updateProfile,

			uploadAvatar,
			updateAvatarUrl,
			removeAvatar,

			loadPreferences,
			updatePreferences,

			loadPresence,
			updatePresence,

			loadSessions,
			revokeSession,
			revokeOtherSessions,
		}),
		[
			user,
			isLoading,
			isAuthenticated,
			sessions,
			isLoadingSessions,
			sessionsError,
			preferences,
			isLoadingPreferences,
			presence,
			isLoadingPresence,
			login,
			register,
			logout,
			restoreSession,
			updateProfile,
			uploadAvatar,
			updateAvatarUrl,
			removeAvatar,
			loadPreferences,
			updatePreferences,
			loadPresence,
			updatePresence,
			loadSessions,
			revokeSession,
			revokeOtherSessions,
		],
	);

	return (
		<IdentityContext.Provider value={value}>
			{children}
		</IdentityContext.Provider>
	);
}
