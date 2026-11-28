## **Step 2 — Update&#x20;**`IdentityProvider`

Your existing provider already handles authentication and session management. We will extend it rather than introduce another account-management context.

The provider will expose operations for:

| Area        | Operations                                        | State synchronization                        |
| ----------- | ------------------------------------------------- | -------------------------------------------- |
| Profile     | `updateProfile`                                   | Updates `user`                               |
| Avatar      | `uploadAvatar`, `updateAvatarUrl`, `removeAvatar` | Updates `user.avatar`                        |
| Preferences | `loadPreferences`, `updatePreferences`            | Updates `preferences` and `user.preferences` |
| Presence    | `loadPresence`, `updatePresence`                  | Updates `presence` and `user.presence`       |

The important distinction is that the backend returns the updated user for profile and avatar operations, but returns the preferences or presence object for those respective operations. We will handle those response shapes separately.

**Implementation approach:** update the provider's state only after the corresponding service operation succeeds. If an API request fails, the existing authenticated user state remains unchanged and the error propagates to the component that initiated the operation.

### **1. Replace&#x20;**`IdentityProvider.jsx`

**File:** `client/src/platform/identity/IdentityProvider.jsx`

```
import { useCallback, useEffect, useMemo, useState } from "react";

import IdentityContext from "./IdentityContext.jsx";

import identityService from "./identity.service.js";

import { sessionManager } from "../session/index.js";

import apiClient from "../api/apiClient.js";
import { refreshSession } from "../api/sessionRefresh.js";

export function IdentityProvider({ children }) {
	const [user, setUser] = useState(null);
	const [isLoading, setIsLoading] = useState(true);

	const [sessions, setSessions] = useState([]);
	const [isLoadingSessions, setIsLoadingSessions] = useState(false);
	const [sessionsError, setSessionsError] = useState(null);

	const [preferences, setPreferences] = useState(null);
	const [isLoadingPreferences, setIsLoadingPreferences] = useState(false);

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
			currentUser
				? { ...currentUser, ...updatedUser }
				: updatedUser,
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
		if (
			!value ||
			typeof value !== "object" ||
			Array.isArray(value)
		) {
			throw new Error(`The server returned invalid ${key} data.`);
		}

		if (key === "preferences") {
			setPreferences(value);
		}

		if (key === "presence") {
			setPresence(value);
		}

		setUser((currentUser) =>
			currentUser
				? { ...currentUser, [key]: value }
				: currentUser,
		);

		return value;
	}, []);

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

				await refreshSession(apiClient);
			}

			const currentUser = await identityService.me();

			setUser(currentUser);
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
	}, []);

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
	 * @param {object} result
	 * @returns {Promise<object>}
	 */
	const completeAuthentication = useCallback(async (result) => {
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
	}, []);

	/**
	 * Authenticates an existing user.
	 *
	 * @param {object} credentials
	 * @returns {Promise<object>}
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
	 * @param {object} command
	 * @returns {Promise<object>}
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
	 * Retrieves the authenticated user's preferences.
	 *
	 * @returns {Promise<object>}
	 */
	const loadPreferences = useCallback(async () => {
		setIsLoadingPreferences(true);

		try {
			const result = await identityService.getPreferences();

			return synchronizeAccountState("preferences", result);
		} finally {
			setIsLoadingPreferences(false);
		}
	}, [synchronizeAccountState]);

	/**
	 * Updates the authenticated user's preferences.
	 *
	 * @param {object} command
	 * @returns {Promise<object>}
	 */
	const updatePreferences = useCallback(
		async (command) => {
			const result = await identityService.updatePreferences(command);

			return synchronizeAccountState("preferences", result);
		},
		[synchronizeAccountState],
	);

	/**
	|--------------------------------------------------
	| Presence management
	|--------------------------------------------------
	*/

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
```

### **2.&#x20;**`IdentityContext.jsx`**&#x20;— no change required**

Your existing context is already sufficient. It does not need to declare each operation individually because the provider supplies the context value.

**File:** `client/src/platform/identity/IdentityContext.jsx`

```
import { createContext } from "react";

const IdentityContext = createContext(null);

export default IdentityContext;
```

### **3. How the synchronization works**

For example, when a profile component calls:

```
const { updateProfile } = useIdentity();

await updateProfile({
	displayName: "New Display Name",
});
```

The provider calls the service, receives the updated user, and synchronizes its `user` state. Components consuming `useIdentity()` then receive the updated profile without needing to reload the page.

The same principle applies to avatar operations.

Preferences and presence use their own state because their backend endpoints return those objects rather than the complete user. The provider also synchronizes those values into `user.preferences` and `user.presence`.

One deliberate choice: `loadPreferences()` and `loadPresence()` are explicit operations. We are not automatically making additional requests every time a session is restored. The relevant settings or account UI can load the data when needed.

### **4. Verification before moving to the next step**

After saving the provider, run your frontend development server and check for compilation errors.

Also verify that your existing `useIdentity()` hook still reads from `IdentityContext` and that the provider remains mounted around the application.

**Before we proceed to Step 3 — profile editing and account UI integration**, I would like you to share the current `useIdentity` hook and the relevant `ThemeProvider` implementation. We need to inspect how theme state is currently managed before connecting persisted preferences to it; otherwise, we risk creating two competing sources of truth.
