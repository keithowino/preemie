import { useState } from "react";

import { useIdentity } from "@/platform/index.js";

import { Loader, MetaDataInsert, Section, THEME_OPTIONS } from "@/lib/index.js";
import { Text } from "@/components/ui/typography/Text.jsx";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field.jsx";
import { Button } from "@/components/ui/button.jsx";
import { SectionHeader } from "@/components/ui/custom/index.js";

/** Preferences such as theme and notifications live here. */

export default function AccountSettingsPage() {
	const {
		preferences,
		isLoadingPreferences,
		loadPreferences,
		updatePreferences,
	} = useIdentity();

	const [isSaving, setIsSaving] = useState(false);
	const [settingsError, setSettingsError] = useState(null);
	const [settingsSuccess, setSettingsSuccess] = useState(null);
	const [isReloading, setIsReloading] = useState(false);

	const savedTheme = preferences?.appearance?.theme ?? null;

	/**
	 * Persists the selected appearance preference.
	 *
	 * IdentityProvider synchronizes the returned preferences
	 * and applies the saved theme through ThemeProvider.
	 *
	 * @param {string} nextTheme
	 */
	const handleThemeChange = async (nextTheme) => {
		if (nextTheme === savedTheme || isSaving) return;

		setSettingsError(null);
		setSettingsSuccess(null);
		setIsSaving(true);

		try {
			await updatePreferences({
				appearance: {
					theme: nextTheme,
				},
			});

			setSettingsSuccess("Your appearance preference has been saved.");
		} catch (error) {
			setSettingsError(
				error?.message ?? "Unable to save your appearance preference.",
			);
		} finally {
			setIsSaving(false);
		}
	};

	/**
	 * Retries loading preferences if the initial request failed.
	 */
	const handleReloadPreferences = async () => {
		setSettingsError(null);
		setSettingsSuccess(null);
		setIsReloading(true);

		try {
			await loadPreferences();
		} catch (error) {
			setSettingsError(
				error?.message ?? "Unable to load your account settings.",
			);
		} finally {
			setIsReloading(false);
		}
	};

	const isLoading = isLoadingPreferences || isReloading;

	return (
		<>
			<MetaDataInsert title="Account Settings" />

			<Section>
				<SectionHeader
					desc="Manage your account preferences and personalize your
						Preemie experience."
					label="Settings"
					level={3}
				/>

				<div className="mt-8 max-w-2xl space-y-8">
					{/* Appearance preferences */}
					<section className="space-y-5">
						<SectionHeader
							desc="Choose how Preemie looks when you use the
								application."
							label="Appearance"
							level={4}
						/>

						<Field>
							<FieldLabel htmlFor="appearance-theme">
								Theme
							</FieldLabel>

							<select
								id="appearance-theme"
								name="appearance.theme"
								value={savedTheme ?? ""}
								onChange={(event) =>
									handleThemeChange(event.target.value)
								}
								disabled={isLoading || isSaving || !preferences}
								className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
							>
								<option value="" disabled>
									Select a theme
								</option>

								{THEME_OPTIONS.map((option) => (
									<option
										key={option.value}
										value={option.value}
									>
										{option.label}
									</option>
								))}
							</select>

							<FieldDescription>
								{THEME_OPTIONS.find(
									(option) => option.value === savedTheme,
								)?.description ??
									"Select how the application should appear."}
							</FieldDescription>
						</Field>

						{isSaving && (
							<Loader
								msg="Saving your appearance preference..."
								type="inline"
							/>
						)}

						{settingsError && (
							<div
								role="alert"
								className="text-sm text-destructive"
							>
								{settingsError}
							</div>
						)}

						{settingsSuccess && (
							<Text className="text-emerald-600">
								{settingsSuccess}
							</Text>
						)}
					</section>

					{/* Preference loading and recovery */}

					{isLoading && (
						<Loader
							msg="Loading account preferences..."
							type="inline"
						/>
					)}

					{!isLoading && !preferences && (
						<div className="space-y-3">
							<Text>
								Your account preferences could not be loaded.
								Please try again.
							</Text>

							<Button
								type="button"
								variant="outline"
								onClick={handleReloadPreferences}
								disabled={isReloading}
							>
								{isReloading
									? "Loading..."
									: "Retry loading settings"}
							</Button>
						</div>
					)}
				</div>
			</Section>
		</>
	);
}
