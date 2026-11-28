import { z } from "zod";

const updateAvatarUrlRequestSchema = z
	.object({
		url: z
			.string()
			.trim()
			.min(1, "Avatar URL is required.")
			.max(2048, "Avatar URL is too long.")
			.pipe(z.url("Please provide a valid avatar URL."))
			.refine(
				(value) => {
					try {
						const parsedUrl = new URL(value);

						return (
							parsedUrl.protocol === "https:" &&
							!parsedUrl.username &&
							!parsedUrl.password
						);
					} catch {
						/**
						 * new URL() can throw for malformed input. We should catch
						 * that exception inside the refinement so malformed URLs
						 * remain ordinary validation failures rather than becoming
						 * server error
						 */
						return false;
					}
				},
				{
					message:
						"Avatar URL must use HTTPS and must not contain credentials.",
				},
			),
	})
	.strict();

export default updateAvatarUrlRequestSchema;
