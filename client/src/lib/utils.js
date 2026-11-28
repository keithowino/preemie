import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

const THEME_VALUES = ["light", "dark", "system"];

export function cn(...inputs) {
	return twMerge(clsx(inputs));
}

export function isValidTheme(theme) {
	return THEME_VALUES.includes(theme);
}
