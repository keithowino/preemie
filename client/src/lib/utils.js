import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const THEME_OPTIONS = [
	{
		value: "system",
		label: "System",
		description: "Follow your device's appearance preference.",
	},
	{
		value: "light",
		label: "Light",
		description: "Always use the light appearance.",
	},
	{
		value: "dark",
		label: "Dark",
		description: "Always use the dark appearance.",
	},
];

export function cn(...inputs) {
	return twMerge(clsx(inputs));
}

export function isValidTheme(theme) {
	let validateThemeOutput;

	const validateTheme = THEME_OPTIONS.find((item) => item.value === theme);

	if (validateTheme) {
		validateThemeOutput = true;
	} else {
		validateThemeOutput = false;
	}

	return validateThemeOutput;
}
