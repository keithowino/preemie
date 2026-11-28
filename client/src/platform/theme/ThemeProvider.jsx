import { useCallback, useEffect, useMemo, useState } from "react";
import ThemeContext from "./ThemeContext.jsx";
import { isValidTheme } from "@/lib/utils.js";

function readStoredTheme(storageKey, defaultTheme) {
	if (typeof window === "undefined") {
		return isValidTheme(defaultTheme) ? defaultTheme : "system";
	}

	try {
		const stored = window.localStorage.getItem(storageKey);

		if (isValidTheme(stored)) {
			return stored;
		}
	} catch {
		// Local storage may be unavailable in restricted browser contexts.
	}

	return isValidTheme(defaultTheme) ? defaultTheme : "system";
}

export function ThemeProvider({
	children,
	defaultTheme = "dark",
	storageKey = "preemie-ui-theme",
	...props
}) {
	const [theme, setThemeState] = useState(() =>
		readStoredTheme(storageKey, defaultTheme),
	);

	/**
	 * Applies the selected theme to local state and local storage.
	 *
	 * The selected value may be "system"; the resolved light/dark
	 * value is applied separately by the theme effect.
	 */
	const setTheme = useCallback(
		(nextTheme) => {
			if (!isValidTheme(nextTheme)) {
				throw new Error(
					'Invalid theme. Expected "light", "dark", or "system".',
				);
			}

			try {
				window.localStorage.setItem(storageKey, nextTheme);
			} catch {
				// Theme selection should still work if storage is unavailable.
			}

			setThemeState(nextTheme);
		},
		[storageKey],
	);

	/**
	 * Applies the selected theme to the document.
	 *
	 * When "system" is selected, subscribe to operating-system
	 * colour-scheme changes so the interface updates immediately.
	 */
	useEffect(() => {
		const root = window.document.documentElement;
		const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

		const applyTheme = () => {
			root.classList.remove("light", "dark");

			const resolvedTheme =
				theme === "system"
					? mediaQuery.matches
						? "dark"
						: "light"
					: theme;

			root.classList.add(resolvedTheme);
		};

		applyTheme();

		if (theme !== "system") {
			return undefined;
		}

		mediaQuery.addEventListener("change", applyTheme);

		return () => {
			mediaQuery.removeEventListener("change", applyTheme);
		};
	}, [theme]);

	const value = useMemo(
		() => ({
			theme,
			setTheme,
		}),
		[theme, setTheme],
	);

	return (
		<ThemeContext.Provider {...props} value={value}>
			{children}
		</ThemeContext.Provider>
	);
}
