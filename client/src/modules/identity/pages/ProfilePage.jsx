import { useEffect, useRef, useState } from "react";
import { useForm } from "@tanstack/react-form";

import { useIdentity } from "@/platform/index.js";

import { Heading, MetaDataInsert, Section } from "@/lib/index.js";
import { Text } from "@/components/ui/typography/Text.jsx";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
} from "@/components/ui/field.jsx";
import { Input } from "@/components/ui/input.jsx";
import { Button } from "@/components/ui/button.jsx";

import AuthTextField from "../components/AuthTextField.jsx";

import { profileFormSchema } from "../validators/profileSchema.js";

import { PhoneInput } from "@/components/ui/phone-input.jsx";
import { displayName, getInitials } from "../utils/index.js";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@/components/ui/avatar.jsx";
import { FormError, SectionHeader } from "@/components/ui/custom/index.js";

export default function ProfilePage() {
	const { user, updateProfile, uploadAvatar, updateAvatarUrl, removeAvatar } =
		useIdentity();

	const avatarFileInputRef = useRef(null);

	// Profile form feedback
	const [submitError, setSubmitError] = useState(null);
	const [submitSuccess, setSubmitSuccess] = useState(null);

	// Avatar management state
	const [avatarUrlInput, setAvatarUrlInput] = useState(
		user?.avatar?.source === "EXTERNAL" ? user.avatar.url : "",
	);
	const [avatarError, setAvatarError] = useState(null);
	const [avatarSuccess, setAvatarSuccess] = useState(null);

	const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
	const [isSavingAvatarUrl, setIsSavingAvatarUrl] = useState(false);
	const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);

	const [hasAvatarLoadError, setHasAvatarLoadError] = useState(false);

	const avatarUrl = user?.avatar?.url ?? "";
	const hasAvatar = Boolean(avatarUrl) && !hasAvatarLoadError;

	const isAvatarMutating =
		isUploadingAvatar || isSavingAvatarUrl || isRemovingAvatar;

	// const displayName =
	// 	[user?.firstName, user?.lastName].filter(Boolean).join(" ") || "user";

	/**
	 * Keep the URL field synchronized with the saved avatar.
	 *
	 * Uploaded avatars do not populate the external URL field.
	 */
	useEffect(() => {
		setAvatarUrlInput(
			user?.avatar?.source === "EXTERNAL" ? (user.avatar.url ?? "") : "",
		);

		setHasAvatarLoadError(false);
	}, [user?.avatar?.url, user?.avatar?.source]);

	/**
	 * Uploads a selected image file.
	 *
	 * @param {React.ChangeEvent<HTMLInputElement>} event
	 */
	const handleAvatarUpload = async (event) => {
		const file = event.target.files?.[0];

		if (!file) return;

		setAvatarError(null);
		setAvatarSuccess(null);
		setIsUploadingAvatar(true);

		try {
			await uploadAvatar(file);

			setAvatarSuccess("Your profile picture has been updated.");
		} catch (error) {
			setAvatarError(
				error?.message ?? "Unable to upload your profile picture.",
			);
		} finally {
			setIsUploadingAvatar(false);

			// Allows the same file to be selected again if necessary.
			event.target.value = "";
		}
	};

	/**
	 * Saves an external HTTPS avatar URL.
	 *
	 * @param {React.FormEvent<HTMLFormElement>} event
	 */
	const handleAvatarUrlSubmit = async (event) => {
		event.preventDefault();

		setAvatarError(null);
		setAvatarSuccess(null);

		const url = avatarUrlInput.trim();

		if (!url) {
			setAvatarError("Please enter an avatar URL.");
			return;
		}

		try {
			const parsedUrl = new URL(url);

			if (parsedUrl.protocol !== "https:") {
				setAvatarError("Avatar URLs must use HTTPS.");
				return;
			}
		} catch {
			setAvatarError("Please enter a valid HTTPS URL.");
			return;
		}

		setIsSavingAvatarUrl(true);

		try {
			await updateAvatarUrl(url);

			setAvatarSuccess("Your external avatar has been saved.");
		} catch (error) {
			setAvatarError(error?.message ?? "Unable to save your avatar URL.");
		} finally {
			setIsSavingAvatarUrl(false);
		}
	};

	/**
	 * Removes the current avatar.
	 */
	const handleAvatarRemoval = async () => {
		setAvatarError(null);
		setAvatarSuccess(null);
		setIsRemovingAvatar(true);

		try {
			await removeAvatar();

			setAvatarUrlInput("");
			setHasAvatarLoadError(false);

			setAvatarSuccess("Your profile picture has been removed.");
		} catch (error) {
			setAvatarError(
				error?.message ?? "Unable to remove your profile picture.",
			);
		} finally {
			setIsRemovingAvatar(false);
		}
	};

	/**
	|--------------------------------------------------
	| Profile information form
	|--------------------------------------------------
	*/

	const form = useForm({
		defaultValues: {
			firstName: user?.firstName ?? "",
			lastName: user?.lastName ?? "",
			phone: user?.phone ?? "",
		},

		validators: {
			onSubmit: profileFormSchema,
			onChange: profileFormSchema,
			onBlur: profileFormSchema,
		},

		onSubmit: async ({ value }) => {
			setSubmitError(null);
			setSubmitSuccess(null);

			try {
				await updateProfile({
					firstName: value.firstName.trim(),
					lastName: value.lastName.trim(),
					phone: value.phone?.trim() ?? "",
				});

				setSubmitSuccess("Your profile has been updated.");
			} catch (error) {
				setSubmitError(
					error?.message ?? "Unable to update your profile.",
				);
			}
		},
	});

	return (
		<>
			<MetaDataInsert title="My Profile" />

			<Section>
				<SectionHeader
					desc="Manage your personal information and how it appears
						across Preemie."
					label="Profile"
					level={3}
				/>

				<div className="mt-8 max-w-2xl space-y-10">
					{/* Avatar management */}
					<section className="space-y-5">
						<SectionHeader
							desc="Choose an image to represent your account, or
								use an image hosted at an external HTTPS URL."
							label="Profile picture"
							level={4}
						/>

						<div className="flex items-center gap-4">
							<div
								className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-2xl font-semibold"
								aria-label="Profile picture preview"
							>
								<Avatar className="size-full object-cover">
									<AvatarImage src={avatarUrl} />
									<AvatarFallback>
										{getInitials(user)}
									</AvatarFallback>
								</Avatar>
							</div>

							<div className="min-w-0 space-y-1">
								<p className="font-medium">
									{displayName(user)}
								</p>

								<Text className="text-sm">
									{user?.avatar?.source === "UPLOAD"
										? "Uploaded image"
										: user?.avatar?.source === "EXTERNAL"
											? "External image"
											: "No profile picture"}
								</Text>
							</div>
						</div>

						<input
							ref={avatarFileInputRef}
							type="file"
							accept="image/*"
							className="sr-only"
							onChange={handleAvatarUpload}
							disabled={isAvatarMutating}
							tabIndex={-1}
						/>

						<div className="flex flex-wrap gap-2">
							<Button
								type="button"
								variant="outline"
								disabled={isAvatarMutating}
								onClick={() =>
									avatarFileInputRef.current?.click()
								}
							>
								{isUploadingAvatar
									? "Uploading image..."
									: "Upload image"}
							</Button>

							<Button
								type="button"
								variant="outline"
								disabled={!avatarUrl || isAvatarMutating}
								onClick={handleAvatarRemoval}
							>
								{isRemovingAvatar
									? "Removing image..."
									: "Remove picture"}
							</Button>
						</div>

						{/* External avatar URL */}
						<form
							onSubmit={handleAvatarUrlSubmit}
							noValidate
							className="space-y-3"
						>
							<Field>
								<FieldLabel htmlFor="avatar-url">
									External avatar URL
								</FieldLabel>

								<Input
									id="avatar-url"
									type="url"
									value={avatarUrlInput}
									onChange={(event) =>
										setAvatarUrlInput(event.target.value)
									}
									placeholder="https://example.com/avatar.jpg"
									autoComplete="url"
									disabled={isAvatarMutating}
								/>

								<FieldDescription>
									Provide a publicly accessible HTTPS image
									URL.
								</FieldDescription>
							</Field>

							<div className="flex justify-end">
								<Button
									type="submit"
									disabled={
										isAvatarMutating ||
										!avatarUrlInput.trim()
									}
								>
									{isSavingAvatarUrl
										? "Saving URL..."
										: "Save avatar URL"}
								</Button>
							</div>
						</form>

						{avatarError && (
							<FormError clearError={setAvatarError}>
								{avatarError}
							</FormError>
						)}

						{avatarSuccess && (
							<Text className="text-sm text-emerald-600">
								{avatarSuccess}
							</Text>
						)}
					</section>

					{/* Profile information */}
					<section className="space-y-5">
						<SectionHeader
							desc="Update the personal information associated with
								your account."
							label="Personal information"
							level={4}
						/>

						<form
							id="update-profile-form"
							noValidate
							onSubmit={(event) => {
								event.preventDefault();
								event.stopPropagation();
								form.handleSubmit();
							}}
						>
							<FieldGroup>
								<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
									<AuthTextField
										autoComplete="given-name"
										fieldName="firstName"
										form={form}
										label="First name"
										maxLength={50}
										placeholder="John"
										required
									/>

									<AuthTextField
										autoComplete="additional-name"
										fieldName="lastName"
										form={form}
										label="Last name"
										maxLength={50}
										placeholder="Doe"
									/>
								</div>

								{/* Email is read-only */}
								<Field>
									<FieldLabel htmlFor="profile-email">
										Email address
									</FieldLabel>

									<Input
										id="profile-email"
										type="email"
										value={user?.email ?? ""}
										disabled
									/>

									<FieldDescription>
										Your email address cannot currently be
										changed here.
									</FieldDescription>
								</Field>

								<AuthTextField
									as={PhoneInput}
									autoComplete="tel"
									fieldName="phone"
									form={form}
									label="Phone number"
									placeholder="+712345678"
									type="tel"
								/>

								{submitError && (
									<FormError clearError={setSubmitError}>
										{submitError}
									</FormError>
								)}

								{submitSuccess && (
									<Text className="text-sm text-emerald-600">
										{submitSuccess}
									</Text>
								)}

								<form.Subscribe
									selector={(state) => ({
										isSubmitting: state.isSubmitting,
									})}
								>
									{({ isSubmitting }) => (
										<div className="flex justify-end">
											<Button
												type="submit"
												disabled={isSubmitting}
											>
												{isSubmitting
													? "Saving changes..."
													: "Save changes"}
											</Button>
										</div>
									)}
								</form.Subscribe>
							</FieldGroup>
						</form>
					</section>
				</div>
			</Section>
		</>
	);
}
